// Where the Content portal reads and writes the repo. Every store has the same four methods:
//   read(branch, path)          -> { sha, buffer } or null
//   readDir(branch, dir)        -> [{ path, sha, text }] for the files directly in dir
//   commit(branch, changes, message)   changes: [{ path, buffer }] (buffer null deletes the file)
//   branches                    -> { draft, live } names
// GitHubStore talks to GitHub with a key only the server holds; MemoryStore is for the tests;
// LocalStore keeps both branches on disk for the local preview (scripts/dev-server.mjs).
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

// git's own id for a file's contents, so every store compares files the same way
const blobSha = (buf) => crypto.createHash('sha1').update('blob ' + buf.length + '\0').update(buf).digest('hex');
const toBuffer = (b) => (Buffer.isBuffer(b) ? b : Buffer.from(String(b), 'utf8'));
const inDir = (p, dir) => p.startsWith(dir + '/') && !p.slice(dir.length + 1).includes('/');

class MemoryStore {
  // files: { main: { path: text }, dev: { path: text } }
  constructor(files, branches) {
    this.branches = branches || { draft: 'dev', live: 'main' };
    this.data = {};
    for (const [b, map] of Object.entries(files)) {
      this.data[b] = new Map(Object.entries(map).map(([p, t]) => [p, toBuffer(t)]));
    }
    this.commits = [];
  }
  async read(branch, p) {
    const buf = this.data[branch].get(p);
    return buf ? { sha: blobSha(buf), buffer: buf } : null;
  }
  async readDir(branch, dir) {
    return [...this.data[branch].entries()].filter(([p]) => inDir(p, dir)).sort(([a], [b]) => a.localeCompare(b))
      .map(([p, buf]) => ({ path: p, sha: blobSha(buf), text: buf.toString('utf8') }));
  }
  async commit(branch, changes, message) {
    for (const c of changes) {
      if (c.buffer == null) this.data[branch].delete(c.path);
      else this.data[branch].set(c.path, toBuffer(c.buffer));
    }
    this.commits.push({ branch, message, paths: changes.map((c) => c.path) });
  }
}

class LocalStore {
  // the draft branch is the working folder itself (so the local preview shows Drafts); the live
  // branch is a copy kept in .portal-local/live, made from the working folder the first time
  constructor(root, branches) {
    this.root = root;
    this.branches = branches || { draft: 'dev', live: 'main' };
    this.liveDir = path.join(root, '.portal-local', 'live');
    if (!fs.existsSync(this.liveDir)) {
      fs.mkdirSync(this.liveDir, { recursive: true });
      fs.cpSync(path.join(root, 'content'), path.join(this.liveDir, 'content'), { recursive: true });
    }
  }
  dirOf(branch) { return branch === this.branches.draft ? this.root : this.liveDir; }
  // a file inside the branch's folder, or an error for any path that would leave it
  file(branch, p) {
    const base = path.resolve(this.dirOf(branch));
    const f = path.resolve(base, p);
    if (!f.startsWith(base + path.sep)) throw new Error('Path outside the site: ' + p);
    return f;
  }
  async read(branch, p) {
    const f = this.file(branch, p);
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) return null;
    const buf = fs.readFileSync(f);
    return { sha: blobSha(buf), buffer: buf };
  }
  async readDir(branch, dir) {
    const d = this.file(branch, dir);
    if (!fs.existsSync(d)) return [];
    return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name).sort().map((name) => {
      const buf = fs.readFileSync(path.join(d, name));
      return { path: dir + '/' + name, sha: blobSha(buf), text: buf.toString('utf8') };
    });
  }
  async commit(branch, changes, message) {
    for (const c of changes) {
      const f = this.file(branch, c.path);
      if (c.buffer == null) { fs.rmSync(f, { force: true }); continue; }
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, toBuffer(c.buffer));
    }
    console.log('[portal] ' + branch + ': ' + message);
  }
}

class GitHubStore {
  // repo 'owner/name'; token: a fine-grained token with Contents read and write on that repo only
  constructor({ repo, token, branches, fetchImpl }) {
    if (!repo || !token) throw new Error('The portal needs GITHUB_REPO and GITHUB_TOKEN in the secret settings.');
    this.repo = repo;
    this.token = token;
    this.branches = branches || { draft: 'dev', live: 'main' };
    this.fetch = fetchImpl || fetch;
  }
  async api(method, url, body) {
    const res = await this.fetch(url.startsWith('http') ? url : 'https://api.github.com' + url, {
      method,
      headers: { authorization: 'Bearer ' + this.token, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'telestore-portal' },
      body: body ? JSON.stringify(body) : undefined
    });
    if (res.status === 404 && method === 'GET') return null;
    const data = res.status === 204 ? null : await res.json();
    if (!res.ok) {
      const err = new Error('GitHub ' + method + ' ' + url + ': ' + res.status + ' ' + ((data && data.message) || ''));
      err.status = res.status;
      throw err;
    }
    return data;
  }
  async read(branch, p) {
    const d = await this.api('GET', '/repos/' + this.repo + '/contents/' + p.split('/').map(encodeURIComponent).join('/') + '?ref=' + encodeURIComponent(branch));
    if (!d || Array.isArray(d) || d.type !== 'file') return null;
    // files over 1 MB come back without content: fetch the blob instead
    const b64 = d.content ? d.content : (await this.api('GET', '/repos/' + this.repo + '/git/blobs/' + d.sha)).content;
    return { sha: d.sha, buffer: Buffer.from(b64, 'base64') };
  }
  // one GraphQL request returns every file in the folder with its text
  async readDir(branch, dir) {
    const [owner, name] = this.repo.split('/');
    const q = 'query($o:String!,$n:String!,$e:String!){repository(owner:$o,name:$n){object(expression:$e){... on Tree{entries{name type oid object{... on Blob{text}}}}}}}';
    const d = await this.api('POST', '/graphql', { query: q, variables: { o: owner, n: name, e: branch + ':' + dir } });
    if (d.errors) throw new Error('GitHub: ' + d.errors.map((e) => e.message).join('; '));
    const tree = d.data.repository.object;
    if (!tree) return [];
    return tree.entries.filter((e) => e.type === 'blob').map((e) => ({ path: dir + '/' + e.name, sha: e.oid, text: e.object ? e.object.text : null }))
      .sort((a, b) => a.path.localeCompare(b.path));
  }
  // one commit with every change, made through git's own objects; retried if the branch moved
  async commit(branch, changes, message) {
    const R = '/repos/' + this.repo;
    for (let attempt = 0; attempt < 3; attempt++) {
      const ref = await this.api('GET', R + '/git/ref/heads/' + encodeURIComponent(branch));
      const head = await this.api('GET', R + '/git/commits/' + ref.object.sha);
      const tree = [];
      for (const c of changes) {
        if (c.buffer == null) { tree.push({ path: c.path, mode: '100644', type: 'blob', sha: null }); continue; }
        const blob = await this.api('POST', R + '/git/blobs', { content: toBuffer(c.buffer).toString('base64'), encoding: 'base64' });
        tree.push({ path: c.path, mode: '100644', type: 'blob', sha: blob.sha });
      }
      const newTree = await this.api('POST', R + '/git/trees', { base_tree: head.tree.sha, tree });
      const who = { name: 'TeleStore portal', email: 'telestore-portal@users.noreply.github.com' };
      const commit = await this.api('POST', R + '/git/commits', { message, tree: newTree.sha, parents: [head.sha], author: who, committer: who });
      try {
        await this.api('PATCH', R + '/git/refs/heads/' + encodeURIComponent(branch), { sha: commit.sha, force: false });
        return;
      } catch (e) {
        if (e.status !== 422 || attempt === 2) throw e;   // someone else saved first: build on top of theirs
      }
    }
  }
}

module.exports = { MemoryStore, LocalStore, GitHubStore, blobSha };

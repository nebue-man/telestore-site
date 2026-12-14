// First Owner account, or any account by hand: node scripts/portal-hash.mjs
// Asks for the details and prints the account to put in PORTAL_ACCOUNTS (Vercel secret settings).
// After the first account exists, the Owner can make passwords inside the portal (Accounts).
import readline from 'node:readline/promises';
import { createRequire } from 'node:module';
const auth = createRequire(import.meta.url)('../api/_lib/auth.js');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const email = (await rl.question('Email: ')).trim();
const name = (await rl.question('Name (kept in the secret settings only): ')).trim();
const code = (await rl.question('Editor code, e.g. E1: ')).trim();
const role = (await rl.question('Role (owner, publisher or editor): ')).trim();
const password = await rl.question('Password (at least ' + auth.MIN_PASSWORD + ' characters): ');
rl.close();
const account = { email, name, code, role, hash: auth.hashPassword(password) };
auth.parseAccounts(JSON.stringify([account]));   // stops here with the reason if anything is wrong
console.log('\nAdd this to the list in PORTAL_ACCOUNTS (keep the [ ] around the list):\n\n' + JSON.stringify(account) + '\n');

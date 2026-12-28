/* Liquid transition for the Home Slideshow's ads: a plain-JS port of React Bits <LiquidDrag /> (WebGL2).
   It draws an ad's title and product picture, and moves to the next ad behind a bending, glassy edge that
   follows a drag. assets/slideshow.js owns the slides, buttons, clock and keyboard, and tells this what to show.
   What differs from the component: it moves between any two ads (the Slideshow can hold other kinds of
   slides in between), and the heights of title and picture are set by the Slideshow for each screen size.

   LiquidDrag.create(canvas, items, options) -> null without WebGL2, else
     rest(i)              show ad i at once
     go(i, dir)           move to ad i; dir 1 comes from the right, -1 from the left
     refresh()            draw again (size or places changed)
     dispose()
   items: { title, image, color (background), ink (title colour), scale }
   options: neighbour(dir) -> ad beside the current one, or -1; onCommit(dir) a drag passed the halfway point;
     onMove(bool) the edge is on its way; onLive(bool) the canvas has something to show;
     place: { titleY, imageY, titleSize, imageSize } */
(function () {
  'use strict';
  var DURATION = 850, MAX_DPR = 2, MAX_PIXELS = 2400000;
  var DISTORTION = 1, DISPERSION = 1, SHINE = 1;
  var FONT = '800 200px Inter, "Helvetica Neue", Arial, sans-serif', SPACING = -8;

  var VERTEX = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
  var FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 fragColor;
uniform sampler2D titleA, titleB, imageA, imageB;
uniform vec3 bgA, bgB;
uniform vec2 sizes, places;
uniform vec3 layoutA, layoutB;
uniform vec3 effects;
uniform float aspect, progress, velocity, pointerY;

float bell(float x) { return exp(-x * x); }

vec3 layer(sampler2D tex, vec2 p, float split, vec3 base) {
  vec2 dx = dFdx(p), dy = dFdy(p);
  vec4 c = textureGrad(tex, p, dx, dy);
  if (split < 0.00005) return c.rgb + base * (1.0 - c.a);
  vec4 r = textureGrad(tex, p - vec2(split, 0.0), dx, dy);
  vec4 b = textureGrad(tex, p + vec2(split, 0.0), dx, dy);
  return vec3(r.r, c.g, b.b) + base * (1.0 - vec3(r.a, c.a, b.a));
}

vec3 slide(vec2 p, float offset, vec3 bg, sampler2D title, sampler2D product, vec3 metrics, float split) {
  float scale = min(1.0, aspect / 1.9);
  float unit = min(1.0, aspect * 0.8);
  vec2 light = (p - vec2(0.5 - offset * 0.2, 0.30)) * vec2(aspect, 1.0);
  vec3 color = bg + 0.094 * exp(-2.55 * dot(light, light));

  vec2 t = (p - vec2(0.5 - offset * 0.2422, places.x + 0.084 * abs(offset))) * vec2(aspect, 1.0);
  t.y += 0.07 * offset * t.x;
  float textWidth = min(0.26 * scale * metrics.x * sizes.x, 0.86 * aspect);
  vec2 q = t / max(0.001, textWidth) * vec2(1.0, metrics.y) + 0.5;
  color = layer(title, q, split / max(0.001, textWidth), color);

  vec2 i = (p - vec2(0.5 - offset * 0.26, places.y)) * vec2(aspect, 1.0);
  float side = max(0.001, 1.094 * unit * sizes.y * metrics.z);
  return layer(product, i / side + 0.5, split / side, color);
}

void main() {
  float amount = smoothstep(0.0, 0.18, min(progress, 1.0 - progress));
  float speed = clamp(velocity, -3.0, 3.0);
  float y = uv.y - pointerY;
  float bow = bell(y * 3.45);
  float curl = cos(uv.y * 6.28 - 0.45) * 0.017;
  float edge = 1.125 - 1.25 * progress + amount * (curl + 0.035 * speed - 0.185 * tanh(speed * 0.62) * bow);
  float d = uv.x - edge;
  float w = 1.0 + 0.08 * sin(uv.y * 5.4 - progress * 4.0) - 0.16 * bow;
  float x = d / w;
  float lens = bell(x * (14.0 + 2.0 * bow));
  float band = bell(x * 6.2);
  vec2 p = uv;
  p.x += (x * 1.22 * lens - 0.004 * sin(x * 48.0) * band + 0.012 * speed * band) * amount * effects.x;
  p.y += (y * 0.023 * lens + 0.013 * sin(uv.y * 7.5 + x * 21.0) * band) * amount * effects.x;
  float split = (0.006 * lens + 0.0018 * band) * effects.y * amount;
  float mixEdge = smoothstep(-0.014, 0.014, d);
  vec3 color;
  if (mixEdge < 1.0) color = slide(p, progress, bgA, titleA, imageA, layoutA, split);
  if (mixEdge > 0.0) {
    vec3 other = slide(p, progress - 1.0, bgB, titleB, imageB, layoutB, split);
    color = mixEdge == 1.0 ? other : mix(color, other, mixEdge);
  }
  float ridge = x + 0.023 * cos(uv.y * 6.28) + 0.008 + 0.008 * sin(uv.y * 14.0);
  float glint = smoothstep(-1.25, 1.25, speed);
  float gleam = 0.19 * bell(ridge * 63.0) + 0.095 * bell(ridge * 34.0);
  gleam += mix(0.23, 0.035, glint) * bell((ridge + 0.083) * 90.0);
  gleam += mix(0.052, 0.223, glint) * bell((ridge - 0.134) * 92.0);
  gleam += 0.075 * bell((ridge - 0.207) * 52.0) + 0.061 * bell((ridge + 0.174) * 44.0);
  color += amount * effects.z * (gleam * (1.0 - color * 0.62) + 0.13 * band * (0.53 - color));
  fragColor = vec4(color, 1.0);
}`;

  function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }

  // the width of a title set at 200px; the Slideshow sizes its plain-HTML title with it too
  var ruler = document.createElement('canvas').getContext('2d');
  function measure(title) {
    ruler.font = FONT;
    if ('letterSpacing' in ruler) ruler.letterSpacing = SPACING + 'px';
    return Math.max(730, ruler.measureText(title).width + 48);
  }

  function makeProgram(gl) {
    var program = gl.createProgram();
    [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].forEach(function (s) {
      var shader = gl.createShader(s[0]);
      gl.shaderSource(shader, s[1]);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); return null; }
    gl.useProgram(program);
    return program;
  }

  function createRenderer(canvas, items, refresh) {
    var gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
    var program = gl && makeProgram(gl);
    if (!program) return null;
    var u = {};
    ['aspect', 'progress', 'velocity', 'pointerY', 'bgA', 'bgB', 'layoutA', 'layoutB', 'sizes', 'places', 'effects']
      .forEach(function (k) { u[k] = gl.getUniformLocation(program, k); });
    ['titleA', 'imageA', 'titleB', 'imageB'].forEach(function (name, i) { gl.uniform1i(gl.getUniformLocation(program, name), i); });
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    var buffer = document.createElement('canvas'), ctx = buffer.getContext('2d');
    var cache = new Map();

    function upload(texture) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    function paintTitle(i, entry) {
      var full = measure(items[i].title);
      buffer.width = Math.round(clamp(canvas.width * 1.5, 960, 1536));
      buffer.height = Math.round(buffer.width / 3);
      ctx.font = FONT;
      if ('letterSpacing' in ctx) ctx.letterSpacing = SPACING + 'px';
      var width = ctx.measureText(items[i].title).width;
      var h = ctx.measureText('H').actualBoundingBoxAscent;
      ctx.translate(buffer.width / 2, buffer.height / 2);
      ctx.scale(buffer.width / full, buffer.width / full);
      ctx.fillStyle = items[i].ink;
      ctx.fillText(items[i].title, -(width + SPACING) / 2, h / 2);
      entry.metrics = [full / 200, buffer.width / buffer.height, items[i].scale || 1];
      upload(entry.title);
    }
    function paintImage(entry) {
      var image = entry.image, side = Math.round(clamp(canvas.width * 1.25, 768, 1280));
      buffer.width = buffer.height = side;
      if (image.naturalWidth) {
        var scale = 0.8 * side / Math.max(image.naturalWidth, image.naturalHeight * 1.5);
        var w = image.naturalWidth * scale, h = image.naturalHeight * scale;
        ctx.imageSmoothingQuality = 'high';
        ctx.shadowColor = 'rgba(0,0,0,0.28)'; ctx.shadowBlur = side * 0.045; ctx.shadowOffsetY = side * 0.024;
        ctx.drawImage(image, (side - w) / 2, (side - h) / 2, w, h);
        ctx.shadowColor = 'rgba(0,0,0,0.18)'; ctx.shadowBlur = side * 0.012; ctx.shadowOffsetY = side * 0.013;
        ctx.drawImage(image, (side - w) / 2, (side - h) / 2, w, h);
      }
      upload(entry.product);
    }
    function load(i) {
      if (cache.has(i)) return cache.get(i);
      var hex = items[i].color.slice(1);
      var entry = { title: gl.createTexture(), product: gl.createTexture(), image: new Image(), ready: false,
        bg: [0, 2, 4].map(function (k) { return parseInt(hex.slice(k, k + 2), 16) / 255; }) };
      cache.set(i, entry);
      paintTitle(i, entry);
      // a picture that can't be loaded leaves the title on its own, rather than a stuck Slideshow
      entry.image.onload = entry.image.onerror = function () { paintImage(entry); entry.ready = true; refresh(); };
      entry.image.decoding = 'async';
      entry.image.src = items[i].image;
      return entry;
    }
    function drop(i, entry) {
      entry.image.onload = entry.image.onerror = null;
      gl.deleteTexture(entry.title);
      gl.deleteTexture(entry.product);
      cache.delete(i);
    }
    return {
      ready: function (i) { return load(i).ready; },
      // free every ad but these, so a long Slideshow doesn't fill the graphics memory
      keep: function (list) { cache.forEach(function (entry, i) { if (list.indexOf(i) < 0) drop(i, entry); }); },
      repaintTitles: function () { cache.forEach(function (entry, i) { paintTitle(i, entry); }); },
      draw: function (ia, ib, progress, speed, y, place) {
        var a = load(ia), b = load(ib);
        [a.title, a.product, b.title, b.product].forEach(function (t, i) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
        gl.uniform3fv(u.bgA, a.bg); gl.uniform3fv(u.bgB, b.bg);
        gl.uniform3fv(u.layoutA, a.metrics); gl.uniform3fv(u.layoutB, b.metrics);
        gl.uniform2f(u.sizes, place.titleSize, place.imageSize);
        gl.uniform2f(u.places, place.titleY, place.imageY);
        gl.uniform3f(u.effects, DISTORTION, DISPERSION, SHINE);
        gl.uniform1f(u.aspect, canvas.width / canvas.height);
        gl.uniform1f(u.progress, progress); gl.uniform1f(u.velocity, speed); gl.uniform1f(u.pointerY, y);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      dispose: function () { cache.forEach(function (entry, i) { drop(i, entry); }); gl.deleteProgram(program); }
    };
  }

  function create(canvas, items, options) {
    var host = canvas.parentNode;
    var renderer = createRenderer(canvas, items, refresh);
    if (!renderer) return null;
    // s runs from -1 (the ad on the left, beside[-1]) through 0 (cur) to 1 (the ad on the right, beside[1])
    var cur = -1, beside = {}, s = 0, target = 0, velocity = 0, pointerY = 0.5;
    var tween = null, drag = null, queued = null, frame = 0, last = 0, live = false, moving = false;

    function refresh() { if (!frame) frame = requestAnimationFrame(tick); }
    function setLive(v) { if (v !== live) { live = v; options.onLive(v); } }
    function setMoving(v) { if (v !== moving) { moving = v; options.onMove(v); } }
    function settle() {
      if (tween && tween.to) cur = beside[tween.to];
      tween = null; s = target = velocity = 0;
    }

    function tick(now) {
      frame = 0;
      var dt = clamp((now - last) / 1000, 0.001, 0.05), before = s;
      last = now;
      if (cur < 0 || !renderer) return;
      if (drag) {
        // a stiff spring follows the pointer
        var offset = s - target, decay = Math.exp(-20 * dt), travel = (velocity + 20 * offset) * dt;
        s = target + (offset + travel) * decay;
        velocity = (velocity - 20 * travel) * decay;
        if (Math.abs(target - s) < 0.0001 && Math.abs(velocity) < 0.001) { s = target; velocity = 0; }
      } else if (tween) {
        // wait for the next ad's picture before setting off
        if (tween.to && !renderer.ready(beside[tween.to])) { tween.start = now; }
        else {
          var t = tween.length <= 0 ? 1 : clamp((now - tween.start) / tween.length, 0, 1);
          var ease = t * t * (3 - 2 * t);
          if (tween.momentum !== null) {
            var slope = 1 - tween.momentum;
            ease = (1 - (1 + 7 * t * slope) * Math.exp(-7 * t)) / (1 - (1 + 7 * slope) * Math.exp(-7));
          }
          s = tween.from + (tween.to - tween.from) * ease;
          velocity += ((s - before) / dt - velocity) * (1 - Math.exp(-dt / 0.035));
          if (t === 1) {
            settle();
            if (queued) { var q = queued; queued = null; if (q.i !== cur) start(q.i, q.dir); }
          }
        }
      }
      var width = host.clientWidth, height = host.clientHeight;
      if (!width || !height) return;
      var dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR, Math.sqrt(MAX_PIXELS / (width * height)));
      var w = Math.round(width * dpr), h = Math.round(height * dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      var a = s < 0 ? beside[-1] : cur, b = s > 0 ? beside[1] : cur;
      if (renderer.ready(a) && renderer.ready(b)) {
        renderer.draw(a, b, s < 0 ? 1 + s : s, velocity, pointerY, options.place);
        setLive(true);
      }
      if (!s && !tween && !drag && live) {
        var near = [cur, options.neighbour(1), options.neighbour(-1)].filter(function (i) { return i >= 0; });
        renderer.keep(near);
        near.forEach(renderer.ready);     // fetch the ads on either side
      }
      setMoving(Math.abs(s) > 0.04);
      if (tween || (drag && (s !== target || Math.abs(velocity) > 0.001))) refresh();
    }

    function start(i, dir) {
      beside[dir] = i;
      pointerY = 0.5;
      last = performance.now();
      tween = { from: s, to: dir, start: last, length: DURATION, momentum: null };
      target = dir;
      refresh();
    }

    function down(e) {
      if (!e.isPrimary || e.button !== 0 || tween || cur < 0 || !live || !options.canDrag() || e.target.closest('a,button')) return;
      beside = { '1': options.neighbour(1), '-1': options.neighbour(-1) };
      var box = host.getBoundingClientRect();
      drag = { id: e.pointerId, x: e.clientX, time: e.timeStamp, speed: 0, box: box };
      pointerY = clamp((e.clientY - box.top) / box.height, 0, 1);
      host.setPointerCapture(e.pointerId);
      host.classList.add('is-grabbed');
      options.onHold(true);
    }
    function move(e) {
      if (!drag || drag.id !== e.pointerId) return;
      var value = clamp((drag.x - e.clientX) / drag.box.width, -1, 1);
      if (value && beside[value > 0 ? 1 : -1] < 0) value = 0;    // the slide on that side is not an ad
      var speed = (value - target) * 1000 / Math.max(8, e.timeStamp - drag.time);
      drag.speed = 0.4 * drag.speed + 0.6 * speed;
      drag.time = e.timeStamp;
      drag.pull = (drag.x - e.clientX);
      pointerY = clamp((e.clientY - drag.box.top) / drag.box.height, 0, 1);
      target = value;
      refresh();
    }
    function up(e) {
      if (!drag || drag.id !== e.pointerId) return;
      var d = drag, delta = target, lead = target - s;
      drag = null;
      host.classList.remove('is-grabbed');
      options.onHold(false);
      var dropped = e.type === 'pointerup';
      // pulled towards a slide that is not an ad: let the Slideshow crossfade to it
      if (!delta && dropped && Math.abs(d.pull || 0) >= 40 && beside[d.pull > 0 ? 1 : -1] < 0) { options.onCommit(d.pull > 0 ? 1 : -1, false); return; }
      var flick = e.timeStamp - d.time < 100 && Math.abs(d.speed) > 0.55 && Math.abs(delta) > 0.025 && d.speed * delta > 0;
      var to = dropped && (Math.abs(delta) > 0.15 || flick) ? (delta > 0 ? 1 : -1) : 0;
      last = performance.now();
      tween = { from: s, to: to, start: last, length: s === to ? 0 : DURATION * 0.94, momentum: s === to ? null : clamp(1.38 * lead / (to - s), 0, 1) };
      target = to;
      refresh();
      if (to) options.onCommit(to, true);
    }
    function lost(e) { e.preventDefault(); renderer = null; tween = drag = queued = null; s = target = velocity = 0; setMoving(false); setLive(false); }
    function restored() { renderer = createRenderer(canvas, items, refresh); refresh(); }
    function fontsReady() { if (renderer) { renderer.repaintTitles(); refresh(); } }

    var observer = window.ResizeObserver ? new ResizeObserver(refresh) : null;
    if (observer) observer.observe(host);
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', fontsReady);
    var events = [[host, 'pointerdown', down], [host, 'pointermove', move], [host, 'pointerup', up], [host, 'pointercancel', up],
      [host, 'lostpointercapture', up], [canvas, 'webglcontextlost', lost], [canvas, 'webglcontextrestored', restored]];
    events.forEach(function (e) { e[0].addEventListener(e[1], e[2]); });

    return {
      rest: function (i) { tween = queued = null; s = target = velocity = 0; cur = i; refresh(); },
      go: function (i, dir) {
        if (!renderer || cur < 0) { this.rest(i); return; }
        if (tween) {
          // pressed again on the way: finish quickly, then carry on to the newest choice
          var now = performance.now();
          tween = { from: s, to: tween.to, start: now, length: 160, momentum: null };
          queued = { i: i, dir: dir };
          refresh();
        } else if (i !== cur) start(i, dir);
      },
      refresh: refresh,
      dispose: function () {
        cancelAnimationFrame(frame);
        if (observer) observer.disconnect();
        if (document.fonts && document.fonts.removeEventListener) document.fonts.removeEventListener('loadingdone', fontsReady);
        events.forEach(function (e) { e[0].removeEventListener(e[1], e[2]); });
        if (renderer) renderer.dispose();
        renderer = null;
      }
    };
  }

  window.LiquidDrag = { create: create, measure: measure };
})();

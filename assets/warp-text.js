/* WarpText for the Home hero's rotating white word ("simple." / "genuine." / "yours.").
   Ported from React Bits <WarpText /> (MIT, reactbits.dev) to plain JavaScript and raw WebGL2:
   the fragment shader is the original, unchanged; ogl is replaced by the few WebGL calls it made.
   The words still change every few seconds, but by warping out and settling back in instead of sliding.
   Without WebGL2 nothing changes: the original CSS slide stays.
   Hook: <span class="rot" data-warp-text> with its words as <span>s inside .rot-in. */
(function () {
  'use strict';

  var OPTS = {
    warpStrength: 0.08, warpScale: 1.7, speed: 0.55, lens: 0 /* bulge */,
    pointerInfluence: 0.42, pointerStrength: 0.38, refraction: 0.018, chromatic: 0.35,
    idleDrift: 0.2, ripple: 1, clickRipple: true
  };
  var INTRO_MS = 1600, OUT_MS = 450, HOLD_MS = 2600, RIPPLE_LIFE = 1.6;

  var VERT = '#version 300 es\nin vec2 position;\nin vec2 uv;\nout vec2 vUv;\nvoid main() {\n  vUv = uv;\n  gl_Position = vec4(position, 0.0, 1.0);\n}\n';

  var FRAG = `#version 300 es
precision highp float;

uniform sampler2D uTextTexture;
uniform vec2 uResolution;
uniform vec2 uPointer;
uniform float uPointerActive;
uniform float uTime;
uniform float uWarpStrength;
uniform float uWarpScale;
uniform float uSpeed;
uniform float uPointerInfluence;
uniform float uPointerStrength;
uniform float uRefraction;
uniform float uChromatic;
uniform float uRipple;
uniform float uMotion;
uniform float uLens;
uniform float uIntro;
uniform float uReveal;
uniform float uBackdrop;
uniform vec4 uClicks[4];

in vec2 vUv;
out vec4 fragColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);

  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));

  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 4; i++) {
    value += amplitude * noise(p);
    p *= 2.02;
    amplitude *= 0.5;
  }
  return value;
}

vec4 sampleText(vec2 uv) {
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    return vec4(0.0);
  }
  return texture(uTextTexture, uv);
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  float time = uTime * uSpeed;
  float scale = max(uWarpScale, 0.001);

  vec2 drift = vec2(time * 0.055, -time * 0.045);
  float n1 = fbm(uv * scale * 3.1 + drift);
  float n2 = fbm((uv + 19.17) * scale * 3.4 - drift.yx);
  vec2 ambient = (vec2(n1, n2) - 0.5) * (uWarpStrength * 0.045 * uMotion + uIntro * 0.18);

  vec2 pointerDelta = uv - uPointer;
  vec2 aspectDelta = vec2(pointerDelta.x * aspect, pointerDelta.y);
  float dist = length(aspectDelta);
  float radius = max(uPointerInfluence, 0.001);
  float t = clamp(dist / radius, 0.0, 1.0);
  float lens = smoothstep(radius, 0.0, dist) * uPointerActive;
  float bulge = t * (1.0 - t) * (1.0 - t) * 6.75 * uPointerActive;
  vec2 dir = dist > 0.0001 ? vec2(aspectDelta.x / aspect, aspectDelta.y) / dist : vec2(0.0);

  float rippleWave = sin(dist * 28.0 - time * 4.2) * 0.5 + 0.5;
  float rippleRing = (rippleWave - 0.5) * uRipple;
  vec2 pointerWarp = dir * rippleRing * bulge * uPointerStrength * 0.016;

  if (uLens > 1.5) {
    float twist = (1.0 - t) * (1.0 - t) * uPointerActive * uPointerStrength * 2.4;
    float s = sin(twist);
    float c = cos(twist);
    vec2 turned = vec2(aspectDelta.x * c - aspectDelta.y * s, aspectDelta.x * s + aspectDelta.y * c);
    pointerWarp += vec2(turned.x / aspect, turned.y) - pointerDelta;
  } else {
    float side = uLens > 0.5 ? -1.0 : 1.0;
    pointerWarp -= dir * side * bulge * uPointerStrength * 0.045;
  }

  vec2 shock = vec2(0.0);
  float shockLight = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 click = uClicks[i];
    if (click.w <= 0.0) continue;
    vec2 clickDelta = uv - click.xy;
    vec2 clickAspect = vec2(clickDelta.x * aspect, clickDelta.y);
    float clickDist = length(clickAspect);
    float age = click.z;
    float offset = (clickDist - age * 0.9) / (0.06 + age * 0.06);
    float fade = 1.0 - smoothstep(0.0, 1.6, age);
    float energy = exp(-offset * offset) * fade * smoothstep(0.0, 0.08, age) * click.w;
    vec2 clickDir = clickDist > 0.0001 ? vec2(clickAspect.x / aspect, clickAspect.y) / clickDist : vec2(0.0);
    shock -= clickDir * offset * energy * 0.09;
    shockLight += energy;
  }

  vec2 bend = pointerWarp + shock;
  vec2 rest = uv + ambient;
  vec2 splitDir = ambient + bend;
  float splitLen = length(splitDir);
  splitDir = splitLen > 0.00001 ? splitDir / splitLen : vec2(0.7071, 0.7071);
  vec2 split = splitDir * uRefraction * 0.16 * (0.35 + lens * 1.65 + uIntro * 3.0);
  float dispersion = uChromatic * 0.5;

  vec3 ink = vec3(0.0);
  vec3 cover = vec3(0.0);
  vec3 weight = vec3(0.0);
  for (int i = 0; i < 7; i++) {
    float k = 1.0 - float(i) / 3.0;
    vec4 tap = sampleText(rest + bend * (1.0 + dispersion * k) + split * k);
    vec3 band = vec3(max(k, 0.0), 1.0 - abs(k), max(-k, 0.0));
    ink += tap.rgb * band;
    cover += tap.a * band;
    weight += band;
  }
  ink /= weight;
  cover /= weight;
  float a = max(max(cover.r, cover.g), cover.b);
  vec3 color = ink + (a - cover) * uBackdrop;
  color = min(color + (lens + shockLight * 0.5) * cover.g * 0.055, vec3(a));
  fragColor = vec4(color, a) * uReveal;
}
`;

  var smooth = function (v) { return v * v * (3 - 2 * v); };

  function compile(gl, type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    return sh;
  }

  function mount(rot) {
    var words = [];
    rot.querySelectorAll('.rot-in > span').forEach(function (s) {
      var w = s.textContent.trim();
      if (w && words.indexOf(w) < 0) words.push(w);
    });
    if (!words.length) return;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    var canvas = document.createElement('canvas');
    canvas.className = 'warp-word';
    canvas.setAttribute('aria-hidden', 'true');
    var gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true });
    if (!gl) return;   // the CSS slide stays

    var prog, loc = {};
    try {
      prog = gl.createProgram();
      gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    } catch (e) { console.warn('WarpText: WebGL setup failed, keeping the plain text.', e); return; }

    gl.useProgram(prog);
    ['uTextTexture', 'uResolution', 'uPointer', 'uPointerActive', 'uTime', 'uWarpStrength', 'uWarpScale', 'uSpeed',
     'uPointerInfluence', 'uPointerStrength', 'uRefraction', 'uChromatic', 'uRipple', 'uMotion', 'uLens', 'uIntro',
     'uReveal', 'uBackdrop', 'uClicks'].forEach(function (n) { loc[n] = gl.getUniformLocation(prog, n === 'uClicks' ? 'uClicks[0]' : n); });

    // one big triangle over the canvas (ogl's Triangle)
    var buf = function (name, data) {
      var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      var l = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    };
    var vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    buf('position', [-1, -1, 3, -1, -1, 3]);
    buf('uv', [0, 0, 2, 0, 0, 2]);

    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(loc.uTextTexture, 0);
    gl.uniform1f(loc.uWarpStrength, OPTS.warpStrength);
    gl.uniform1f(loc.uWarpScale, OPTS.warpScale);
    gl.uniform1f(loc.uSpeed, OPTS.speed);
    gl.uniform1f(loc.uPointerInfluence, OPTS.pointerInfluence);
    gl.uniform1f(loc.uPointerStrength, OPTS.pointerStrength);
    gl.uniform1f(loc.uRefraction, OPTS.refraction);
    gl.uniform1f(loc.uChromatic, OPTS.chromatic);
    gl.uniform1f(loc.uRipple, OPTS.ripple);
    gl.uniform1f(loc.uLens, OPTS.lens);
    gl.uniform1f(loc.uMotion, reduce ? 0 : 1);
    gl.uniform1f(loc.uBackdrop, 0);   // light text: no backdrop fill
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);   // premultiplied
    gl.clearColor(0, 0, 0, 0);

    // hand the word over to the canvas: the DOM words stay for layout and screen readers
    rot.classList.add('rot--gl');
    rot.appendChild(canvas);

    var wordIx = 0, pad = { x: 0, y: 0 }, size = { w: 1, h: 1 }, dpr = 1;

    function rasterize() {
      var span = rot.querySelector('.rot-in > span');
      var cs = getComputedStyle(span), rb = rot.getBoundingClientRect();
      var fs = parseFloat(cs.fontSize) || 72;
      pad.x = Math.round(fs * 0.35); pad.y = Math.round(fs * 0.3);
      size.w = rb.width + pad.x * 2; size.h = rb.height + pad.y * 2;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.style.left = -pad.x + 'px'; canvas.style.top = -pad.y + 'px';
      canvas.style.width = size.w + 'px'; canvas.style.height = size.h + 'px';
      canvas.width = Math.max(1, Math.round(size.w * dpr)); canvas.height = Math.max(1, Math.round(size.h * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(loc.uResolution, canvas.width, canvas.height);

      var c = document.createElement('canvas');
      c.width = canvas.width; c.height = canvas.height;
      var ctx = c.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = cs.fontWeight + ' ' + fs + 'px ' + cs.fontFamily;
      ctx.fillStyle = cs.getPropertyValue('--warp-ink') || '#ffffff';
      ctx.shadowColor = 'rgba(20,60,110,.35)'; ctx.shadowBlur = 18 * dpr; ctx.shadowOffsetY = 2 * dpr;
      ctx.textBaseline = 'alphabetic';
      var ls = cs.letterSpacing === 'normal' ? 0 : parseFloat(cs.letterSpacing) || 0;
      var m = ctx.measureText('Hg');
      var asc = m.fontBoundingBoxAscent || fs * 0.97, desc = m.fontBoundingBoxDescent || fs * 0.24;
      var lh = parseFloat(cs.lineHeight) || rb.height;
      var y = pad.y + (lh - (asc + desc)) / 2 + asc;   // the DOM baseline, so the word sits on "made"'s line
      var x = pad.x;
      Array.from(words[wordIx]).forEach(function (ch) { ctx.fillText(ch, x, y); x += ctx.measureText(ch).width + ls; });

      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    }

    var pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, active: 0, target: 0 };
    var clicks = [[.5, .5, 0, 0], [.5, .5, 0, 0], [.5, .5, 0, 0], [.5, .5, 0, 0]], slot = 0;
    canvas.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      var r = canvas.getBoundingClientRect();
      pointer.tx = (e.clientX - r.left) / r.width; pointer.ty = 1 - (e.clientY - r.top) / r.height; pointer.target = 1;
    });
    canvas.addEventListener('pointerleave', function () { pointer.target = 0; });
    canvas.addEventListener('pointerdown', function (e) {
      if (!OPTS.clickRipple) return;
      var r = canvas.getBoundingClientRect(), k = clicks[slot];
      slot = (slot + 1) % 4;
      k[0] = (e.clientX - r.left) / r.width; k[1] = 1 - (e.clientY - r.top) / r.height; k[2] = 0; k[3] = reduce ? 0.35 : 1;
    });

    // phases: 'in' (intro settle) -> 'hold' -> 'out' (warp away) -> next word -> 'in'
    var phase = reduce ? 'hold' : 'in', phaseT = 0, start = performance.now(), last = 0, raf = 0, visible = true, ready = false;

    function frame(now) {
      raf = 0;
      var dt = last ? Math.min(now - last, 50) : 16; last = now;
      var t = (now - start) / 1000;
      if (ready) phaseT += dt;
      var intro = 0, reveal = 1;
      if (phase === 'in') {
        var p = Math.min(1, phaseT / INTRO_MS), s = 1 - p;
        intro = s * s * s; reveal = smooth(Math.min(1, p / 0.45));
        if (p >= 1) { phase = 'hold'; phaseT = 0; }
      } else if (phase === 'hold') {
        if (!reduce && words.length > 1 && phaseT >= HOLD_MS) { phase = 'out'; phaseT = 0; }
      } else if (phase === 'out') {
        var q = Math.min(1, phaseT / OUT_MS);
        intro = q * q * q; reveal = 1 - smooth(q);
        if (q >= 1) { wordIx = (wordIx + 1) % words.length; rasterize(); phase = 'in'; phaseT = 0; }
      }

      var drift = OPTS.idleDrift, engaged = pointer.target > 0;
      var ix = 0.5 + Math.sin(t * 0.33) * (0.08 + drift * 0.2), iy = 0.5 + Math.cos(t * 0.27) * (0.06 + drift * 0.2);
      var follow = 1 - Math.exp(-dt / (engaged ? 130 : 470));
      pointer.x += ((engaged ? pointer.tx : ix) - pointer.x) * follow;
      pointer.y += ((engaged ? pointer.ty : iy) - pointer.y) * follow;
      pointer.active += ((engaged ? 1 : drift) - pointer.active) * (1 - Math.exp(-dt / 270));
      var flat = [];
      clicks.forEach(function (k) { if (k[3] > 0) { k[2] += dt / 1000; if (k[2] > RIPPLE_LIFE) k[3] = 0; } flat.push(k[0], k[1], k[2], k[3]); });

      gl.uniform2f(loc.uPointer, pointer.x, pointer.y);
      gl.uniform1f(loc.uPointerActive, reduce ? pointer.active * 0.35 : pointer.active);
      gl.uniform1f(loc.uTime, reduce ? 0 : t);
      gl.uniform1f(loc.uIntro, intro);
      gl.uniform1f(loc.uReveal, ready ? reveal : 0);
      gl.uniform4fv(loc.uClicks, flat);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (visible && !document.hidden) raf = requestAnimationFrame(frame);
    }
    function wake() { if (!raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } }

    new ResizeObserver(function () { rasterize(); }).observe(rot);
    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; wake(); }).observe(rot);
    document.addEventListener('visibilitychange', wake);
    canvas.addEventListener('webglcontextlost', function (e) {   // give the page its text back
      e.preventDefault(); if (raf) cancelAnimationFrame(raf); raf = -1; rot.classList.remove('rot--gl'); canvas.remove();
    });

    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(function () {
      rasterize(); ready = true; wake();
    });
  }

  // support.js renders the page itself, so the hero word may not exist yet: mount it when it appears
  var done = typeof WeakSet === 'function' ? new WeakSet() : null;
  function scan() {
    var found = false;
    document.querySelectorAll('[data-warp-text]').forEach(function (el) {
      found = true;
      if (done && done.has(el)) return;
      if (done) done.add(el);
      mount(el);
    });
    return found;
  }
  if (!scan()) {
    var mo = new MutationObserver(function () { if (scan()) mo.disconnect(); });
    mo.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(function () { mo.disconnect(); }, 15000);
  }
})();

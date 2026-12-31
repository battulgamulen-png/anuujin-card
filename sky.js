// 3D тэнгэр: WebGL-ээр зурсан өнгөний шилжилт, үүл, нар/сар, гүнтэй одод, цас/бороо,
// Далианы далай (сарны гэрлийн зам), ".lg" хавтангуудын шингэн шил, өглөөний кино.
// Гаднын сан ашиглаагүй (Хятадад CDN удаан байж болзошгүй тул).
(() => {
  const canvas = document.getElementById('sky');
  const params = new URLSearchParams(location.search);
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const PHASES = {
    night: { c1: '#0a0f26', c2: '#1a2150', c3: '#3b3068', stars: 1, scheme: 'dark' },
    dawn: { c1: '#8ea3da', c2: '#efbcbc', c3: '#fde3c2', stars: 0.12, scheme: 'light' },
    day: { c1: '#6c9ad6', c2: '#a9cbea', c3: '#e3eff7', stars: 0, scheme: 'light' },
    dusk: { c1: '#1d1c4c', c2: '#6a4a8c', c3: '#e69c7c', stars: 0.5, scheme: 'dark' },
  };
  const HORIZON = 0.18; // далайн түвшин (дэлгэцийн өндрийн хувь)
  const target = { c1: hex(PHASES.night.c1), c2: hex(PHASES.night.c2), c3: hex(PHASES.night.c3), stars: 1, cloud: 0.25, precip: 0, kind: 0, moon: 1, orb: [0.8, 0.9], moonPhase: 0.3 };
  const cur = JSON.parse(JSON.stringify(target));
  const cam = [0, 0], camPointer = [0, 0], camPage = [0, 0];
  let travel = 0, travelVel = 0;
  // Кино: камер оддын зүг өгсөөд үүл нэвтлэн буцаж бууна
  const INTRO_HIGH = 1.9, INTRO_UP = 1100, INTRO_DOWN = 3400;
  let intro = null, introCam = 0;

  const Sky = window.Sky = {
    ok: false,
    glass: false, // шингэн шил идэвхтэй эсэх (сул утсан дээр унтарна)
    PHASES,
    setPhase(name) {
      const p = PHASES[name];
      target.c1 = hex(p.c1); target.c2 = hex(p.c2); target.c3 = hex(p.c3); target.stars = p.stars;
      document.body.dataset.sky = name;
      document.body.dataset.scheme = p.scheme;
    },
    setOrb(x, y, isMoon) { target.orb = [x, y]; target.moon = isMoon ? 1 : 0; },
    setMoonPhase(p) { target.moonPhase = p; cur.moonPhase = p; },
    setWeather({ cloud = 0.25, precip = 'none' } = {}) {
      target.cloud = cloud;
      target.precip = precip === 'none' ? 0 : 1;
      if (precip !== 'none') { target.kind = precip === 'rain' ? 1 : 0; cur.kind = target.kind; }
    },
    setPage(index, total) { camPage[0] = (index - (total - 1) / 2) * 0.22; },
    boost(direction) { travelVel += 2.2; camPage[1] = direction * 0.08; setTimeout(() => { camPage[1] = 0; }, 300); },
    enableTilt() {
      if (this.tiltAsked || typeof DeviceOrientationEvent === 'undefined') return;
      this.tiltAsked = true;
      const listen = () => window.addEventListener('deviceorientation', (e) => {
        if (e.gamma === null || e.beta === null) return;
        camPointer[0] = Math.max(-1, Math.min(1, e.gamma / 30)) * 0.6;
        camPointer[1] = -Math.max(-1, Math.min(1, (e.beta - 45) / 30)) * 0.6;
      });
      if (typeof DeviceOrientationEvent.requestPermission === 'function') DeviceOrientationEvent.requestPermission().then((s) => { if (s === 'granted') listen(); }).catch(() => {});
      else listen();
    },
    // Кино тоглуулна: onGreet нь бууж эхэлснээс хойш мэндчилгээ гаргах үед, onDone нь дуусахад дуудагдана
    intro({ onGreet, onDone } = {}) {
      if (!this.ok) { if (onGreet) onGreet(); if (onDone) onDone(); return; }
      intro = { start: performance.now(), onGreet, onDone, greeted: false, done: false, skip: null };
    },
    skipIntro() {
      if (!intro || intro.done) return;
      intro.skip = { start: performance.now(), from: introCam };
      if (!intro.greeted && intro.onGreet) { intro.greeted = true; intro.onGreet(); }
      intro.done = true;
      if (intro.onDone) intro.onDone();
    },
    get introPlaying() { return !!intro && !intro.done; },
  };

  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) { document.body.classList.add('no-webgl'); return; }
  Sky.ok = true;

  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const program = (vs, fs) => {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); }
    return { p, u };
  };
  const QUAD_VS = 'attribute vec2 aPos; void main(){ gl_Position = vec4(aPos, 0., 1.); }';
  const MAX_GLASS = 12;

  let skyProg, starProg, fallProg, glassProg;
  try {
    skyProg = program(QUAD_VS, `precision highp float;
      uniform vec2 uRes; uniform float uTime, uMoon, uPhase, uCloud, uIntro, uLite; uniform vec3 uC1, uC2, uC3; uniform vec2 uOrb, uCam;
      const float H = ${HORIZON.toFixed(3)};
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0., a = .5; for(int i = 0; i < 5; i++){ v += a*noise(p); p = p*2.03 + vec2(11.3, 7.1); a *= .5; } return v; }
      vec3 skyAt(vec2 uv){
        float aspect = uRes.x / uRes.y;
        float y = uv.y + uCam.y * .05 + uIntro;
        vec2 p = vec2((uv.x - .5) * aspect, y - .5);
        vec3 col = mix(uC3, uC2, smoothstep(0., .55, y));
        col = mix(col, uC1, smoothstep(.42, 1., y));
        col *= 1. - .45 * smoothstep(1., 2., y);
        // Нар / сар: бөмбөрцөг шиг гэрэлтүүлэгтэй
        vec2 o = vec2((uOrb.x - .5) * aspect, uOrb.y - .5) - uCam * .035;
        vec2 d = (p - o) / .052; float r = length(d);
        vec3 glowCol = mix(vec3(1., .86, .62), vec3(.78, .82, 1.), uMoon);
        col += glowCol * (.30*exp(-r*1.2) + .10*exp(-r*.38)) * mix(1., .6, uMoon);
        if (r < 1.06) {
          float z = sqrt(max(0., 1. - r*r)); vec3 n = vec3(d, z);
          vec3 sun = mix(vec3(1., .98, .88), vec3(1., .82, .52), r*r);
          float ang = uPhase * 6.28318;
          vec3 L = normalize(vec3(sin(ang), .15, -cos(ang)));
          float lit = smoothstep(-.04, .22, dot(n, L));
          float crater = fbm(d*2.6 + vec2(3., 1.)) * .5 + fbm(d*6.) * .22;
          vec3 moonCol = vec3(.97, .95, .88) * (.66 + crater*.5) * (.82 + .18*z);
          vec3 moon = mix(col + moonCol*.05, moonCol, lit);
          col = mix(col, mix(sun, moon, uMoon), smoothstep(1.03, .96, r));
        }
        // Үүл: хоёр давхарга, камер хөдлөхөд өөр хурдаар шилжинэ
        vec2 q = vec2(p.x*1.1 + uTime*.010 + uCam.x*.12, y*2.4);
        float n1 = fbm(q*1.5 + vec2(0., 3.));
        float n2 = fbm(q*3.0 + vec2(uTime*.018 + uCam.x*.28, 9.));
        float band = smoothstep(.02, .42, y) * smoothstep(1.08, .6, y);
        float cl = smoothstep(1.02 - uCloud*.62, 1.36 - uCloud*.5, n1*.8 + n2*.45 + .12) * band;
        col = mix(col, mix(uC3, vec3(1.), .5) + glowCol*.08, cl * .62);
        col += uC3 * .10 * exp(-y*6.);
        return col;
      }
      void main(){
        vec2 uv = gl_FragCoord.xy / uRes;
        float aspect = uRes.x / uRes.y;
        float off = uCam.y * .05 + uIntro;
        float y = uv.y + off, x = uv.x * aspect;
        vec3 col = skyAt(uv);
        // Далиан: далай, тэнгэр усанд тусаж давалгаагаар хэлбэлзэнэ, сарны гэрлийн зам гялалзана
        if (y < H) {
          float depth = H - y;
          float persp = 1. / (depth * 14. + .12);
          float w = noise(vec2(x * persp * 2.5, uTime * .7 + persp * 1.5)) - .5;
          w += .55 * (noise(vec2(x * persp * 6., uTime * 1.2 - persp * 2.5)) - .5);
          vec3 refl = uLite > .5 ? mix(uC3, uC2, .35) : skyAt(vec2(uv.x + w * .03 * (depth * 5. + .15), 2. * H - y - off + w * .012));
          col = mix(refl * .78, mix(uC1, uC2, .35) * .7, smoothstep(0., .22, depth) * .5);
          float ox = (uOrb.x - .5) * aspect - uCam.x * .035;
          float dx = abs((uv.x - .5) * aspect - ox);
          float path = exp(-dx * dx * 260.) * (uMoon * .9 + .35) * (1. - smoothstep(0., .2, depth) * .4);
          float glint = smoothstep(.78, .95, noise(vec2(x * 120., depth * 900. + uTime * 3.)));
          col += vec3(1., .95, .85) * path * (glint * .9 + .1);
          col = mix(col, uC3 * 1.05, .4 * exp(-depth * 60.));
        }
        // Кино: камер үүлэн дундуур бууна
        float fly = sin(clamp((uIntro - .1) / 1.2, 0., 1.) * 3.14159);
        if (fly > 0.) {
          float n = fbm(vec2(x * 1.3, uv.y * 1.5 + uIntro * 4.5));
          col = mix(col, mix(uC3, vec3(1.), .6), smoothstep(.42, .72, n) * fly * .9);
        }
        vec2 pv = vec2((uv.x - .5) * aspect, uv.y - .5);
        col *= 1. - .20*dot(pv, pv);
        col += (hash(gl_FragCoord.xy + uTime) - .5) / 255.;
        gl_FragColor = vec4(col, 1.);
      }`);
    starProg = program(
      `attribute vec4 aP; uniform float uTime, uAspect, uDpr, uAlpha, uTravel, uIntro; uniform vec2 uCam; varying float vA; varying float vS;
      void main(){
        float z = mod(aP.z - uTravel, 9.) + 1.;
        vec2 xy = (aP.xy - uCam * 1.6) / z;
        xy.y -= uIntro * 2.6 / z;
        float ny = mod(xy.y * 1.3 + 1.15, 2.3) - 1.15;
        gl_Position = vec4(xy.x*1.3/uAspect, ny, 0., 1.);
        float fade = smoothstep(1., 2.4, z) * smoothstep(10., 8., z);
        float tw = .62 + .38*sin(uTime*(.8 + aP.w*2.2) + aP.w*40.);
        vA = uAlpha * fade * tw; vS = aP.w;
        gl_PointSize = uDpr * (1.7 + 7.5/z) * (.55 + aP.w);
      }`,
      `precision mediump float; uniform highp float uMask, uResY; varying float vA; varying float vS;
      void main(){ if (gl_FragCoord.y / uResY < uMask) discard;
        float d = length(gl_PointCoord - .5); float a = smoothstep(.5, 0., d); a *= a;
        vec3 c = mix(vec3(1., .93, .82), vec3(.82, .88, 1.), vS);
        gl_FragColor = vec4(c, a * vA); }`);
    fallProg = program(
      `attribute vec4 aP; uniform float uTime, uAspect, uDpr, uAlpha, uKind; uniform vec2 uCam; varying float vA;
      void main(){
        float sp = mix(.42, 3.4, uKind) * (.6 + aP.w*.8);
        float y = mod(aP.y - uTime*sp, 10.) - 5.;
        float x = aP.x + sin(uTime*(.5 + aP.w) + aP.w*30.) * .2 * (1. - uKind);
        vec2 xy = (vec2(x, y) - uCam*.9) / aP.z;
        gl_Position = vec4(xy.x*1.3/uAspect, xy.y*1.3, 0., 1.);
        gl_PointSize = uDpr * mix(1.5 + 10./aP.z, 4. + 30./aP.z, uKind);
        vA = uAlpha * smoothstep(6.6, 3., aP.z);
      }`,
      `precision mediump float; uniform highp float uKind; varying float vA;
      void main(){ vec2 c = gl_PointCoord - .5;
        float snow = smoothstep(.5, .08, length(c));
        float rain = smoothstep(.05, 0., abs(c.x + c.y*.12)) * smoothstep(.5, .15, abs(c.y));
        gl_FragColor = vec4(vec3(1.), mix(snow*.85, rain*.5, uKind) * vA); }`);
    // Шингэн шил: тэнгэрийн зургийг ирмэгээр нь хугалж, өнгийг бага зэрэг салгаж, гэрлийн тусгал нэмнэ.
    // uMeta = (булангийн радиус, дарагдсан хэмжээ, тунгалаг байдал, -)
    glassProg = program(QUAD_VS, `precision highp float;
      uniform sampler2D uTex; uniform vec2 uRes; uniform float uDpr, uLight;
      uniform vec4 uRect[${MAX_GLASS}]; uniform vec4 uMeta[${MAX_GLASS}]; uniform int uCount;
      float sdf(vec2 p, vec2 hs, float r){ vec2 q = abs(p) - (hs - r); return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
      void main(){
        vec2 frag = gl_FragCoord.xy;
        vec3 col = texture2D(uTex, frag / uRes).rgb;
        for (int i = 0; i < ${MAX_GLASS}; i++) {
          if (i >= uCount) break;
          vec2 c = uRect[i].xy, hs = uRect[i].zw * .5;
          float r = uMeta[i].x, press = uMeta[i].y, alpha = uMeta[i].z;
          vec2 p = frag - c; float d = sdf(p, hs, r);
          if (d > 0.) col *= 1. - .22 * alpha * exp(-max(0., sdf(p + vec2(0., 10. * uDpr), hs, r)) / (14. * uDpr));
          if (d > 1.) continue;
          float cov = clamp(.5 - d, 0., 1.); // ирмэгийг зөөлрүүлнэ
          vec2 e = vec2(1., 0.);
          vec2 n = normalize(vec2(sdf(p + e.xy, hs, r) - sdf(p - e.xy, hs, r), sdf(p + e.yx, hs, r) - sdf(p - e.yx, hs, r)) + 1e-5);
          float bezel = min((20. + 10. * press) * uDpr, min(hs.x, hs.y));
          float k = 1. - smoothstep(0., bezel, -d);
          float bend = k * k * (30. + 24. * press) * uDpr;
          vec2 off = -n * bend - p * (.05 + .04 * press);
          vec3 g;
          g.r = texture2D(uTex, (frag + off * 1.07) / uRes).r;
          g.g = texture2D(uTex, (frag + off) / uRes).g;
          g.b = texture2D(uTex, (frag + off * .93) / uRes).b;
          g = mix(g, vec3(1.), .05 + .08 * uLight);
          g += .08 * k;
          float rim = smoothstep(2.2 * uDpr, 0., -d);
          g += rim * (.25 + .75 * pow(max(0., dot(n, normalize(vec2(-.6, .8)))), 2.)) * .85;
          g += rim * pow(max(0., dot(n, normalize(vec2(.6, -.8)))), 3.) * .3;
          col = mix(col, g, alpha * cov);
        }
        gl_FragColor = vec4(col, 1.);
      }`);
  } catch (error) {
    console.error(error);
    Sky.ok = false; document.body.classList.add('no-webgl');
    return;
  }

  const buffer = (data) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); return b; };
  const quad = buffer([-1, -1, 1, -1, -1, 1, 1, 1]);
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const STARS = small ? 520 : 900, FALL = small ? 260 : 420;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const starData = [], fallData = [];
  for (let i = 0; i < STARS; i++) starData.push(rnd(-9, 9), rnd(-8, 8), rnd(0, 9), Math.random());
  for (let i = 0; i < FALL; i++) fallData.push(rnd(-8, 8), rnd(0, 10), rnd(1, 6.5), Math.random());
  const starBuf = buffer(starData), fallBuf = buffer(fallData);

  // Сул утас: эхний секундүүдэд хурдыг хэмжиж, удаан бол шил, далайн тусгалыг хялбаршуулна (?glass=1 бол үргэлж асаалттай)
  let lite = params.get('lite') === '1';
  const forceGlass = params.get('glass') === '1';
  const setGlass = (on) => { Sky.glass = on; document.body.classList.toggle('lg-on', on); };
  setGlass(!lite);
  // Сүүлийн 120 кадрын дөрөвний нэгээс илүү нь удаан бол эхлээд нарийвчлалыг бууруулна, дараа нь шилийг унтраана
  const slowFrames = [];
  let perfFrom = performance.now() + 2000;
  let frameNo = 0;

  // Тэнгэр бүдэг, зөөлөн тул дэлгэцийн нягтралаас бага нарийвчлалаар зурж, CSS-ээр томруулна (утсанд 2 дахин хөнгөн)
  let dpr = Math.min(window.devicePixelRatio || 1, Number(params.get('scale')) || 1);
  let tex = null, fbo = null;
  const resize = () => {
    const w = Math.round(window.innerWidth * dpr), h = Math.round(window.innerHeight * dpr);
    if (canvas.width === w && canvas.height === h && tex) return;
    canvas.width = w; canvas.height = h;
    if (tex) gl.deleteTexture(tex);
    if (fbo) gl.deleteFramebuffer(fbo);
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };
  window.addEventListener('resize', resize);
  resize();

  window.addEventListener('mousemove', (e) => {
    camPointer[0] = (e.clientX / window.innerWidth - 0.5) * 0.9;
    camPointer[1] = -(e.clientY / window.innerHeight - 0.5) * 0.9;
  });

  // Шилэн хавтан дээр дарахад бага зэрэг хотойно
  const press = new WeakMap();
  const radiusOf = new WeakMap();
  let pressed = null;
  window.addEventListener('pointerdown', (e) => { pressed = e.target.closest && e.target.closest('.lg'); });
  const release = () => { pressed = null; };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  const app = document.getElementById('app');
  const glassRects = new Float32Array(MAX_GLASS * 4), glassMeta = new Float32Array(MAX_GLASS * 4);
  const glassEls = document.getElementsByClassName('lg');
  // Шил сүүлд зурснаас хөдөлсөн эсэх: хөдлөөгүй бол завсрын кадрт дахин зурахгүй (утасны график чипийн ажил хоёр дахин багасна)
  const drawnRects = new Float32Array(MAX_GLASS * 4), drawnMeta = new Float32Array(MAX_GLASS * 4);
  let drawnCount = -1;
  const glassMoved = (count) => {
    let moved = count !== drawnCount;
    for (let i = 0; i < count * 4 && !moved; i++) moved = Math.abs(glassRects[i] - drawnRects[i]) > .05 || Math.abs(glassMeta[i] - drawnMeta[i]) > .002;
    return moved;
  };
  const collectGlass = (dt) => {
    const H = canvas.height, vw = window.innerWidth, vh = window.innerHeight;
    const appAlpha = app ? parseFloat(getComputedStyle(app).opacity) : 1;
    let n = 0;
    for (const el of glassEls) {
      if (n >= MAX_GLASS) break;
      const b = el.getBoundingClientRect();
      if (b.width < 2 || b.height < 2 || b.bottom < 0 || b.top > vh || b.right < 0 || b.left > vw) continue;
      const style = getComputedStyle(el);
      let alpha = parseFloat(style.opacity);
      if (app && app.contains(el)) alpha *= appAlpha;
      if (alpha < 0.02) continue;
      const pv = press.get(el) || 0;
      const next = pv + ((el === pressed ? 1 : 0) - pv) * (1 - Math.exp(-dt * 12));
      press.set(el, next);
      if (!radiusOf.has(el)) radiusOf.set(el, parseFloat(style.borderTopLeftRadius) || 0);
      const radius = Math.min(radiusOf.get(el), b.height / 2, b.width / 2);
      glassRects.set([(b.left + b.width / 2) * dpr, H - (b.top + b.height / 2) * dpr, b.width * dpr, b.height * dpr], n * 4);
      glassMeta.set([radius * dpr, next, alpha, 0], n * 4);
      n += 1;
    }
    return n;
  };

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.15 : 1;
  const mix = (a, b, k) => a + (b - a) * k;
  const easeIn = (t) => t * t * t, easeOut = (t) => 1 - Math.pow(1 - t, 3);
  let last = performance.now(), time = 0;
  const bind = (prog, buf, size) => {
    gl.useProgram(prog.p); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const loc = gl.getAttribLocation(prog.p, size === 2 ? 'aPos' : 'aP');
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  };
  const updateIntro = (now) => {
    if (!intro) { introCam = 0; return; }
    if (intro.skip) {
      const t = Math.min(1, (now - intro.skip.start) / 500);
      introCam = intro.skip.from * (1 - easeOut(t));
      if (t >= 1) intro = null;
      return;
    }
    const t = now - intro.start;
    if (t < INTRO_UP) introCam = INTRO_HIGH * easeIn(t / INTRO_UP);
    else {
      const down = Math.min(1, (t - INTRO_UP) / INTRO_DOWN);
      introCam = INTRO_HIGH * (1 - easeOut(down));
      if (!intro.greeted && down > 0.5) { intro.greeted = true; if (intro.onGreet) intro.onGreet(); }
      if (down >= 1) {
        if (!intro.done) { intro.done = true; if (intro.onDone) intro.onDone(); }
        intro = null;
      }
    }
  };
  const frame = (now) => {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    const rawDt = (now - last) / 1000;
    const dt = Math.min(0.05, rawDt); last = now;
    time += dt * calm;
    // Хурд хэмжих
    if (!forceGlass && !lite && now > perfFrom) {
      slowFrames.push(rawDt > 1 / 40 ? 1 : 0);
      if (slowFrames.length >= 120) {
        const share = slowFrames.reduce((a, b) => a + b, 0) / slowFrames.length;
        slowFrames.length = 0;
        if (share > 0.25) {
          if (dpr > 0.76) { dpr = 0.75; resize(); } else { lite = true; setGlass(false); }
          perfFrom = now + 1500;
        }
      }
    }
    frameNo += 1;
    updateIntro(now);
    const k = 1 - Math.exp(-dt * 1.1), kc = 1 - Math.exp(-dt * 3.2);
    for (const key of ['c1', 'c2', 'c3']) for (let i = 0; i < 3; i++) cur[key][i] = mix(cur[key][i], target[key][i], k);
    for (const key of ['stars', 'cloud', 'precip', 'moon']) cur[key] = mix(cur[key], target[key], k);
    cur.orb[0] = mix(cur.orb[0], target.orb[0], k); cur.orb[1] = mix(cur.orb[1], target.orb[1], k);
    cam[0] = mix(cam[0], camPointer[0] + camPage[0], kc); cam[1] = mix(cam[1], camPointer[1] + camPage[1], kc);
    travelVel = mix(travelVel, 0, 1 - Math.exp(-dt * 2.4));
    travel += dt * calm * (0.035 + travelVel);

    const W = canvas.width, H = canvas.height, aspect = W / H;
    const useGlass = Sky.glass;
    const drawSky = frameNo % 2 === 1 || introCam > 0.001 || frameNo < 3;
    if (!drawSky && !useGlass) return; // зурахгүй кадрт өмнөх зураг хэвээр харагдана
    if (drawSky) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, useGlass ? fbo : null);
    gl.viewport(0, 0, W, H);
    gl.disable(gl.BLEND);
    bind(skyProg, quad, 2);
    let u = skyProg.u;
    gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uTime, time);
    gl.uniform3fv(u.uC1, cur.c1); gl.uniform3fv(u.uC2, cur.c2); gl.uniform3fv(u.uC3, cur.c3);
    gl.uniform2f(u.uOrb, cur.orb[0], cur.orb[1]); gl.uniform2f(u.uCam, cam[0], cam[1]);
    gl.uniform1f(u.uMoon, cur.moon); gl.uniform1f(u.uPhase, cur.moonPhase); gl.uniform1f(u.uCloud, cur.cloud);
    gl.uniform1f(u.uIntro, introCam); gl.uniform1f(u.uLite, lite ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.enable(gl.BLEND);
    const starAlpha = Math.max(cur.stars * (1 - cur.cloud * 0.5), Math.min(1, introCam / 1.2));
    if (starAlpha > 0.01) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      bind(starProg, starBuf, 4); u = starProg.u;
      gl.uniform1f(u.uTime, time); gl.uniform1f(u.uAspect, aspect); gl.uniform1f(u.uDpr, dpr);
      gl.uniform1f(u.uAlpha, starAlpha); gl.uniform1f(u.uTravel, travel); gl.uniform2f(u.uCam, cam[0], cam[1]);
      gl.uniform1f(u.uIntro, introCam); gl.uniform1f(u.uResY, H); gl.uniform1f(u.uMask, HORIZON + 0.01 - cam[1] * 0.05 - introCam);
      gl.drawArrays(gl.POINTS, 0, STARS);
    }
    if (cur.precip > 0.01) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      bind(fallProg, fallBuf, 4); u = fallProg.u;
      gl.uniform1f(u.uTime, time); gl.uniform1f(u.uAspect, aspect); gl.uniform1f(u.uDpr, dpr);
      gl.uniform1f(u.uAlpha, cur.precip); gl.uniform1f(u.uKind, cur.kind); gl.uniform2f(u.uCam, cam[0], cam[1]);
      gl.drawArrays(gl.POINTS, 0, FALL);
    }
    }
    if (!useGlass) return;

    // Тэнгэрийн зургийг шилээр харж дэлгэцэнд гаргана. Шоуны үед нүүр нуугдсан тул шил хайхгүй
    const hiddenApp = drawnCount === 0 && document.body.classList.contains('ny-on');
    const count = hiddenApp ? 0 : collectGlass(dt);
    if (!drawSky && !glassMoved(count)) return;
    drawnRects.set(glassRects); drawnMeta.set(glassMeta); drawnCount = count;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.BLEND);
    bind(glassProg, quad, 2); u = glassProg.u;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(u.uTex, 0); gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uDpr, dpr);
    gl.uniform1f(u.uLight, document.body.dataset.scheme === 'light' ? 1 : 0);
    gl.uniform4fv(u.uRect, glassRects); gl.uniform4fv(u.uMeta, glassMeta); gl.uniform1i(u.uCount, count);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  requestAnimationFrame(frame);
})();

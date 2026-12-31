// 2027 оны шоу: хөгжим, мессежүүд, муурны салют
// "Auld Lang Syne" (ардын ая) ксилофон, том-па басс, исгэрээгээр тоглоомтой хувилбар. Файл хэрэггүй, хөтөч өөрөө тоглуулна.
const NyMusic = (() => {
  const BEAT = 60 / 120;
  const bar = (a, b, c, d) => [[a, 1.5], [b, .5], [c, 1], [d, 1]];
  const [C, D, F, G, A, C5, D5] = [60, 62, 65, 67, 69, 72, 74];
  const MELODY = [[C, 1],
    ...bar(F, F, F, A), ...bar(G, F, G, A), ...bar(F, F, A, C5), [D5, 3], [D5, 1],
    ...bar(C5, A, A, F), ...bar(G, F, G, A), ...bar(F, D, D, C), [F, 3], [D5, 1],
    ...bar(C5, A, A, F), ...bar(G, F, G, D5), ...bar(C5, A, A, C5), [D5, 3], [D5, 1],
    ...bar(C5, A, A, F), ...bar(G, F, G, A), ...bar(F, D, D, C), [F, 3]];
  const CH = { F: [41, 53, 57, 60], C: [36, 52, 55, 58], B: [46, 53, 58, 62], D: [38, 53, 57, 62] };
  const CHORDS = 'FCFBFCDFFCFBFCDF';
  const LENGTH = 65 * BEAT;
  const hz = (m) => 440 * 2 ** ((m - 69) / 12);
  const SW = (beat) => { const n = Math.floor(beat), k = beat - n; return (n + (k < .5 ? k * 4 / 3 : 2 / 3 + (k - .5) * 2 / 3)) * BEAT; }; // дэгэлзсэн (свинг) хэмнэл
  // partials: [давтамжийн үржигч, чанга, урт]
  const note = (ctx, out, midi, t, vol, decay, partials, type = 'sine') => {
    if (t < ctx.currentTime - .02) return; // дундаас нь орвол өнгөрсөн нотыг алгасна
    partials.forEach(([mult, gain, len]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = hz(midi) * mult;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol * gain, t + .005);
      g.gain.exponentialRampToValueAtTime(.0001, t + decay * len);
      o.connect(g).connect(out); o.start(t); o.stop(t + decay * len + .03);
    });
  };
  const XYLO = [[1, 1, 1], [3.98, .3, .25]], PLUCK = [[1, 1, 1]];
  // Исгэрээ: нот руугаа доороос нь гулсаж орно
  const whistle = (ctx, out, midi, t, vol, dur) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), v = ctx.createOscillator(), d = ctx.createGain(), f = hz(midi);
    o.frequency.setValueAtTime(f * .9, t); o.frequency.exponentialRampToValueAtTime(f, t + .06);
    v.frequency.value = 6; d.gain.value = f * .008; v.connect(d).connect(o.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .03); g.gain.setValueAtTime(vol, t + dur * .6); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g).connect(out);
    for (const x of [o, v]) { x.start(t); x.stop(t + dur + .02); }
  };
  // Сэгсрүүр
  const shake = (ctx, out, t, vol) => {
    if (t < ctx.currentTime - .02) return;
    if (!ctx.nyNoise) { ctx.nyNoise = ctx.createBuffer(1, ctx.sampleRate * .05, ctx.sampleRate); const d = ctx.nyNoise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2; }
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = ctx.nyNoise; f.type = 'highpass'; f.frequency.value = 6000; g.gain.value = vol;
    n.connect(f).connect(g).connect(out); n.start(t);
  };
  const schedule = (ctx, out, t, round = 0) => {
    const sing = round % 2 === 1; // хоёр дахь тойрогт исгэрнэ
    let at = 0;
    MELODY.forEach(([m, beats]) => {
      const x = t + SW(at);
      if (sing) { whistle(ctx, out, m + 12, x, .11, SW(at + beats) - SW(at) - .04); note(ctx, out, m + 24, x, .035, .25, PLUCK); }
      else {
        note(ctx, out, m + 12, x, .32, .55, XYLO);
        if (beats === 1.5) note(ctx, out, m + 12, t + SW(at + 1), .14, .3, XYLO); // урт нотыг дэгээж давтана
      }
      at += beats;
    });
    [...CHORDS].forEach((name, i) => {
      const [bass, ...tri] = CH[name], b0 = 1 + i * 4;
      // Том-па, том-па: басс 1, 3 дээр, аккорд 2, 4 дээр
      [[0, bass + 12], [2, (name === 'C' ? 43 : bass + 7 > 50 ? bass - 5 : bass + 7) + 12]].forEach(([b, m]) => note(ctx, out, m, t + SW(b0 + b), .25, .34, PLUCK, 'triangle'));
      [1, 3].forEach((b) => tri.forEach((m) => note(ctx, out, m + 12, t + SW(b0 + b), .065, .16, PLUCK, 'triangle')));
      [.5, 1, 2.5, 3].forEach((b) => shake(ctx, out, t + SW(b0 + b), b % 1 ? .05 : .09));
      // Удаан нотны завсар өгсөж гүйх жижиг хариу
      if (i % 4 === 3) [[1, 0], [1.5, 1], [2, 2], [2.5, 0]].forEach(([b, k], n) => note(ctx, out, tri[k] + (n === 3 ? 36 : 24), t + SW(b0 + b), .1, .3, XYLO));
    });
  };
  // ── "Jingle Bells" (1857, ардын болсон): тоолол, пуужингийн нислэгт. Нэг секундэд яг хоёр цохилт ──
  const TRIADS = { C: [48, 64, 67, 72], F: [53, 65, 69, 72], G: [55, 65, 67, 71] };
  const jingle = (ctx, out, t, beat, notes, chords) => {
    let at = 0;
    notes.forEach(([m, len]) => { note(ctx, out, m + 12, t + at * beat, .3, .5, XYLO); at += len; });
    [...chords].forEach((name, i) => {
      const [bass, ...tri] = TRIADS[name];
      [0, 2].forEach((b) => note(ctx, out, bass + (b && name !== 'G' ? 7 : 0), t + (i * 4 + b) * beat, .25, .3, PLUCK, 'triangle'));
      [1, 3].forEach((b) => tri.forEach((m) => note(ctx, out, m, t + (i * 4 + b) * beat, .06, .16, PLUCK, 'triangle')));
      for (let b = 0; b < 8; b++) shake(ctx, out, t + (i * 4 + b / 2) * beat, b % 2 ? .07 : .15); // чарганы хонх
    });
  };
  // Сүүлийн 10 секунд: эхлэл нь t, сүүлийн 2 секундэд өгсөөд... 00:00-д таг болно
  const scheduleCount = (ctx, out, t) => {
    const [C, D, E, G] = [60, 62, 64, 67];
    jingle(ctx, out, t, .5, [[E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, .5], [E, 4], ...[67, 69, 71, 72, 74, 76, 77, 78].map((m) => [m, .5])], 'CCCCG');
    for (let i = 0; i < 10; i++) note(ctx, out, [72, 74, 76, 79, 81, 84, 86, 88, 91, 93][i] + 12, t + i, .07, .7, XYLO); // тоо бүрт хонх
  };
  // Нислэг: сүүлийн нот нь пуужин дэлбэрэх агшинд бууна
  const scheduleFly = (ctx, out, t, seconds) => {
    const beat = seconds / 12, [C, D, E, F, G] = [60, 62, 64, 65, 67];
    jingle(ctx, out, t, beat, [[F, 1], [F, 1], [F, 1.5], [F, .5], [F, 1], [E, 1], [E, 1], [E, .5], [E, .5], [G, 1], [G, 1], [F, 1], [D, 1], [C, 1]], 'FCG');
    [48, 60, 64, 67, 72].forEach((m) => note(ctx, out, m, t + seconds, .12, .9, PLUCK, 'triangle'));
  };
  // Шүхэр: найгаж буух зуур уруудах хонхнууд
  const scheduleDrift = (ctx, out, t, seconds) => [96, 91, 93, 88, 91, 86, 88, 84, 86, 81, 84, 79].forEach((m, i) => note(ctx, out, m, t + seconds * i / 12, .09, .7, XYLO));
  // Хуурцаг ухраах: ая нь хойноосоо урагшаа, шуугиантай хурдан тоглоно
  const scheduleRewind = (ctx, out, t, seconds) => {
    const back = [...MELODY, ...MELODY].reverse(), step = seconds / back.length;
    back.forEach(([m], i) => { note(ctx, out, m + 24 + (i % 3), t + i * step, .1, .06, PLUCK, 'triangle'); if (i % 2) shake(ctx, out, t + i * step, .09); });
  };
  const build = (ctx) => {
    const master = ctx.createGain(), bus = ctx.createGain(), delay = ctx.createDelay(1), fb = ctx.createGain(), soft = ctx.createBiquadFilter();
    delay.delayTime.value = BEAT * 2 / 3; fb.gain.value = .12; soft.type = 'lowpass'; soft.frequency.value = 2400;
    bus.connect(master); bus.connect(soft).connect(delay).connect(fb).connect(delay); fb.connect(master); master.connect(ctx.destination);
    return { bus, master };
  };
  let ctx, graph, timer;
  return {
    LENGTH, schedule, scheduleCount, scheduleFly, build,
    arm() { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); return ctx.resume(); }, // товшилтын үед дуудна
    play() {
      if (!ctx || graph) return;
      graph = build(ctx);
      graph.master.gain.setValueAtTime(.9, ctx.currentTime);
      let next = ctx.currentTime + .1, round = 0;
      const loop = () => { schedule(ctx, graph.bus, next, round++); next += LENGTH; timer = setTimeout(loop, (next - ctx.currentTime - 1) * 1000); };
      loop();
    },
    // Нэг удаагийн хэсгүүд: хөдөлгөөнтэйгөө яг давхцана
    part(kind, seconds) {
      if (!ctx) return;
      this.stop(.15);
      graph = build(ctx);
      graph.master.gain.setValueAtTime(.9, ctx.currentTime);
      if (kind === 'count') scheduleCount(ctx, graph.bus, ctx.currentTime + seconds - 10); // seconds: 00:00 хүртэл үлдсэн
      if (kind === 'fly') scheduleFly(ctx, graph.bus, ctx.currentTime, seconds);
      if (kind === 'rewind') scheduleRewind(ctx, graph.bus, ctx.currentTime, seconds);
      if (kind === 'drift') scheduleDrift(ctx, graph.bus, ctx.currentTime, seconds);
    },
    // Жижиг дуу чимээ: бүгдийг хөтөч өөрөө үүсгэнэ
    sfx(kind) {
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const noise = (dur, type, f0, f1, vol, shape) => {
        const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * shape(i / d.length);
        const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        src.buffer = buf; f.type = type; f.frequency.setValueAtTime(f0, now); f.frequency.exponentialRampToValueAtTime(f1, now + dur); g.gain.value = vol;
        src.connect(f).connect(g).connect(ctx.destination); src.start(now);
      };
      const tone = (f0, f1, at, dur, vol, type = 'sine') => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.setValueAtTime(f0, now + at); o.frequency.exponentialRampToValueAtTime(f1, now + at + dur);
        g.gain.setValueAtTime(0, now + at); g.gain.linearRampToValueAtTime(vol, now + at + .01); g.gain.exponentialRampToValueAtTime(.0001, now + at + dur);
        o.connect(g).connect(ctx.destination); o.start(now + at); o.stop(now + at + dur + .02);
      };
      if (kind === 'fuse') noise(1.1, 'highpass', 3500, 5000, .16, () => (Math.random() < .12 ? 1 : .12));
      if (kind === 'puff') { noise(.4, 'lowpass', 900, 120, .5, (k) => (1 - k) ** 2); tone(330, 150, .12, .5, .12, 'triangle'); }
      if (kind === 'cricket') for (let i = 0; i < 6; i++) tone(4300, 4200, (i % 3) * .07 + (i > 2 ? .6 : 0), .05, .035);
      if (kind === 'launch') { noise(1.5, 'bandpass', 300, 3200, .7, (k) => Math.min(1, k * 12) * (1 - k)); tone(260, 1500, 0, 1.1, .07); }
      if (kind === 'boom') { noise(1, 'lowpass', 1400, 60, .8, (k) => (1 - k) ** 3); tone(110, 38, 0, .6, .4); }
      if (kind === 'clap') noise(2.6, 'bandpass', 1300, 1700, 1.1, (k) => (Math.random() < .035 ? 1 : .05) * Math.min(1, k * 8) * (1 - k)); // алга ташилт
      if (kind === 'scratch') { noise(.28, 'bandpass', 2600, 350, 1, (k) => 1 - k); tone(900, 140, 0, .22, .12, 'sawtooth'); }
      if (kind === 'hop') tone(320, 560, 0, .12, .07);
      if (kind === 'talk') { const f = 620 + Math.random() * 260; tone(f, f * 1.45, 0, .09, .1, 'triangle'); tone(f * 1.45, f * .95, .09, .14, .09, 'triangle'); }
      if (kind === 'land') { tone(520, 780, 0, .12, .09); tone(780, 1040, .1, .2, .08); }
    },
    soften() { graph?.master.gain.setTargetAtTime(.5, ctx.currentTime, 1.2); }, // салах үгийн үед намсна
    stop(fade = .5) {
      if (!graph) return;
      clearTimeout(timer);
      const g = graph.master; graph = null;
      g.gain.setTargetAtTime(0, ctx.currentTime, fade);
      setTimeout(() => g.disconnect(), 3000);
    },
    state: () => ({ ctx: ctx?.state, playing: !!graph }),
  };
})();

// Мессежүүд доороос дээш урсана. Уншигдсан мессеж бүр од болж, эцэст нь Мэлхийн орд болно.
const LETTERS = [ // Ануужингийн илгээсэн мессежүүд, үг нь яг хэвээрээ
  ['10.01 · 15:28', '15 tsagt sersneer udur ehlelee. Uhvel taarna😏'],
  ['10.07 · 02:21', 'Tenuun- Hudlaa daa'],
  ['10.10 · 18:09', 'Мундаг\nHuvaaria sn hrnaaa'],
  ['10.17 · 17:37', 'Gadaa boroo orj bn shal t1 gunigtain bn.\nUb night-HAIRIIN BOROO'],
  ['10.23 · 00:02', 'Tsas zarimdaa haylah durtai- The compass\nTsas ih orje'],
  ['11.07 · 00:22', 'Vhee yu'],
];
const NyLetters = (() => {
  const NS = 'http://www.w3.org/2000/svg', speed = 34;
  // Мэлхийн орд: дунд одноос гурван салаа
  const C = [100, 62], SEG = [[[112, 6], [104, 40]], [[104, 40], C], [C, [30, 106]], [C, [168, 112]]];
  const main = [[112, 6], [104, 40], C, [30, 106], [168, 112]];
  const spots = [...main];
  for (let n = 0; spots.length < LETTERS.length; n++) {
    const [a, b] = SEG[[2, 3, 0, 1][n % 4]], k = [.5, .28, .74, .14, .87, .4, .62][Math.floor(n / 4) % 7], j = (Math.sin(n * 12.9) * 7) * (n >= 4 ? 1 : .3);
    spots.push([a[0] + (b[0] - a[0]) * k + j, a[1] + (b[1] - a[1]) * k + j * .6]);
  }
  const root = document.createElement('div');
  root.className = 'lt';
  root.innerHTML = `<svg class="lt-sky" viewBox="0 0 200 120" aria-hidden="true">${SEG.map(([a, b]) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" pathLength="1"/>`).join('')}</svg>
    <div class="lt-roll" tabindex="0"><div class="lt-pad"></div><h2>Надад ирүүлсэн<br /><em>мессежүүд</em></h2><div class="lt-list"></div>
    <div class="lt-pad"></div></div>`;
  document.body.append(root);
  const svg = root.querySelector('svg'), roll = root.querySelector('.lt-roll'), list = root.querySelector('.lt-list');
  LETTERS.forEach(([date, text]) => {
    const item = document.createElement('article');
    const d = document.createElement('time'), p = document.createElement('p'); d.textContent = date; p.textContent = text; item.append(d, p);
    list.append(item);
  });
  const items = [...list.children];
  const addStar = (i) => {
    const [x, y] = spots[i], g = document.createElementNS(NS, 'g');
    g.setAttribute('transform', `translate(${x} ${y})`);
    g.innerHTML = `<path class="lt-star" style="--d:${(i % 5) * .5}s" d="M0-${i < 5 ? 6 : 4}L1.1-1.1 ${i < 5 ? 6 : 4} 0 1.1 1.1 0 ${i < 5 ? 6 : 4}-1.1 1.1-${i < 5 ? 6 : 4} 0-1.1-1.1Z"/>`;
    svg.append(g);
  };
  const light = (i) => { // мессежээс од руу гэрэл нисэж очно
    const from = items[i].getBoundingClientRect(), m = svg.getScreenCTM(), [x, y] = spots[i], tx = m.a * x + m.e, ty = m.d * y + m.f;
    const dot = document.createElement('i'); dot.className = 'lt-dot'; root.append(dot);
    dot.animate([{ transform: `translate(${from.left + from.width / 2}px, ${Math.max(ty + 60, from.bottom)}px) scale(.4)`, opacity: 0 }, { opacity: 1, offset: .25 }, { transform: `translate(${tx}px, ${ty}px)`, opacity: 1 }], { duration: 1100, easing: 'cubic-bezier(.3, 0, .2, 1)' }).onfinish = () => { dot.remove(); addStar(i); };
  };
  let on = false, done, y = 0, last = 0, holdUntil = 0, down = false, lit;
  const hold = (ms) => { holdUntil = performance.now() + ms; };
  roll.addEventListener('pointerdown', () => { down = true; });
  for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { if (down) { down = false; hold(1200); } });
  roll.addEventListener('touchstart', () => { down = true; }, { passive: true });
  for (const e of ['touchend', 'touchcancel']) roll.addEventListener(e, () => { down = false; hold(1800); });
  roll.addEventListener('wheel', () => hold(1500), { passive: true });
  // Одод холбогдож Мэлхийн орд болоод, өөрөө нүүр хуудас руу буцна
  const finish = () => {
    if (root.classList.contains('ended')) return;
    for (let i = LETTERS.length; i < 5; i++) addStar(i);
    svg.classList.add('joined'); root.classList.add('ended');
    setTimeout(() => NyMusic.stop(1), 3600);
    setTimeout(() => { on = false; done?.(); }, 4800);
  };
  const tick = (now) => {
    if (!on) return;
    requestAnimationFrame(tick);
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (down || now < holdUntil) y = roll.scrollTop; else { y += speed * dt; roll.scrollTop = y; }
    const line = roll.getBoundingClientRect().top + roll.clientHeight * .16;
    items.forEach((item, i) => { if (!lit.has(i) && item.querySelector('p').getBoundingClientRect().bottom < line) { lit.add(i); light(i); } });
    if (lit.size === items.length && roll.scrollTop >= roll.scrollHeight - roll.clientHeight - 2) finish();
  };
  return {
    // Мессежүүд доошоо хурдтай ухарч, одод нь нэг нэгээрээ унтарна
    rewind(ms, after) {
      on = false; root.classList.remove('ended'); svg.classList.remove('joined'); root.classList.add('show');
      const from = roll.scrollHeight - roll.clientHeight, t0 = performance.now(), stars = [...svg.querySelectorAll('g')];
      const step = (now) => {
        const k = Math.max(0, Math.min(1, (now - t0) / ms));
        roll.scrollTop = from * (1 - k * k * (3 - 2 * k));
        while (stars.length && stars.length > svg.dataset.n * (1 - k)) stars.pop().remove();
        if (k < 1) { requestAnimationFrame(step); return; }
        root.classList.remove('show'); after();
      };
      svg.dataset.n = stars.length; requestAnimationFrame(step);
    },
    open(after) {
      done = after; lit = new Set(); y = 0; down = false;
      svg.classList.remove('joined'); svg.querySelectorAll('g').forEach((g) => g.remove()); root.classList.remove('ended');
      document.body.classList.add('ny-on', 'cs-quiet'); root.classList.add('show'); roll.scrollTop = 0;
      if (!NyMusic.state().playing) NyMusic.play(); on = true; last = performance.now(); hold(1500); requestAnimationFrame(tick);
    },
  };
})();

// Муурны салют: асахгүй → «пүд» → шагайна → нисээд 2027 гэж бичнэ → шүхрээрээ бууна
{
  const el = (cls, tag = 'div') => Object.assign(document.createElement(tag), { className: cls });
  const NEW_YEAR = Date.UTC(2026, 11, 31, 16); // 1-1-ний 00:00 (Улаанбаатар, Далиан)
  const SHOW_ENDS = Date.UTC(2027, 0, 31, 16); // 1-р сарын эцэс хүртэл дахин үзэх товчтой, дараа нь өөрөө алга болно
  const SEEN_KEY = 'anuujin-ny27';
  const CAT_SAYS = [
    '27 ондоо аз жаргалаар дүүрэн байгаарай хүүхдээ 🥳✨',
    'Аа мөн амжилт бүтээл ихтэй, арвин их мөнгөтэй, хичээл номыг уйлуулсан жил болгээ 🏆',
    'Энэ маань хэдхэн сар ч гэсэн, багахан ч гэсэн хэрэг болсон байх аа гэж найдаж байна аа 🐱💛',
    'Харамсалтай нь энэ сайтаа маргааш 14:00 цагт, анх нээсэн цагтаа хаахаар боллоо, уучлаараай 🥲',
    'Баяртай! 👋',
  ];
  const TWIST = ['Хаана ч гэж байхгүй шүү 😹', 'Энэ сайт хэзээ ч хаагдахгүй ээ, өдөр болгон ороорой 💖', 'Анхаарал хандуулсан явдалд талархъя']; // хамгийн төгсгөлд кино шиг ухраагаад хэлнэ: сайт хаагдахгүй
  const box = el('ny'), num = el('ny-num');
  box.append(num);
  const stage = el('cs'), canvas = el('', 'canvas'), hill = el('cs-hill'), rocket = el('cs-rocket'), flash = el('cs-flash'), hint = el('cs-hint'), speech = el('cs-speech');
  const merry = el('cs-merry'), kid = el('cs-merry cs-kid');
  merry.textContent = 'Ануужин хүүхдэд'; kid.textContent = 'шинэ оны мэндээ ✦';
  const WORD = .5, READ = 2; // үг бүр дууны цохилт дээр (120 bpm), дараа нь уншиж амжих хугацаа (сек)
  const say = (text) => { speech.innerHTML = text.split(' ').map((w) => `<span>${w}</span>`).join(' '); speech.classList.add('show'); };
  rocket.innerHTML = '<svg viewBox="0 0 28 92"><path d="M14 58v34" stroke="#c9a77a" stroke-width="3"/><path d="M5 50l-5 14h9zM23 50l5 14h-9z" fill="#7fb2e5"/><path d="M5 20h18v38H5z" fill="#e4566f"/><path d="M5 29h18v6H5zM5 42h18v6H5z" fill="#ffe2b0"/><path d="M14 0l12 21H2z" fill="#ffd166"/></svg>';
  const cat = mascot.cloneNode(true);
  cat.removeAttribute('id'); cat.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
  cat.tabIndex = -1;
  hint.textContent = 'дарж сэрээ';
  stage.append(canvas, merry, kid, hill, rocket, cat, speech, flash, hint);
  document.body.append(box, stage);
  const face = (...names) => { cat.className = ['mascot', 'cold', 'snowy', ...names].join(' '); };
  face();

  const g = canvas.getContext('2d'), ink = document.createElement('canvas'), ig = ink.getContext('2d');
  const dpr = Math.min(devicePixelRatio || 1, 2);
  let W, H, G, RX, path;
  const skyTop = () => H * (H < 640 ? .07 : Math.max(.12, Math.min(.24, .12 + (H - 740) / 1000))); // намхан дэлгэцэд бичиг муурны үгтэй давхцахгүй
  const skyWidth = () => Math.min(W * .8, 460, H * .17 / 1.6 * 5.05); // хажуу тийш эргүүлсэн утсанд ч багтана
  const makePath = () => {
    const total = skyWidth(), w = total / 5.05, gap = w * .35, x0 = (W - total) / 2, y0 = skyTop();
    const arc = (cx, cy, rx, ry, a, b) => Array.from({ length: 41 }, (_, i) => { const t = (a + (b - a) * i / 40) * Math.PI / 180; return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]; });
    const two = [...arc(.5, .46, .46, .46, 185, 390), [.02, 1.6], [1, 1.6]], zero = arc(.5, .8, .48, .8, -90, 270), seven = [[0, 0], [1, 0], [.34, 1.6]];
    path = [];
    [two, zero, two, seven].forEach((digit, i) => {
      const pts = digit.map(([x, y]) => [x0 + i * (w + gap) + x * w, y0 + y * w]);
      if (i) pts.unshift(path.at(-1).slice(0, 2));
      for (let k = 1; k < pts.length; k++) {
        const [ax, ay] = pts[k - 1], [bx, by] = pts[k], n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 2));
        for (let j = 1; j <= n; j++) path.push([ax + (bx - ax) * j / n, ay + (by - ay) * j / n, !(i && k === 1)]);
      }
    });
  };
  const resize = () => {
    W = innerWidth; H = innerHeight; G = H * .81; RX = W / 2 + 48;
    for (const c of [canvas, ink]) { c.width = W * dpr; c.height = H * dpr; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); ig.setTransform(dpr, 0, 0, dpr, 0, 0);
    makePath();
    merry.style.top = `${skyTop() + skyWidth() / 5.05 * 1.6 + 8}px`;
    kid.style.top = `${merry.offsetTop + merry.offsetHeight - 8}px`;
    const side = H < 480; // хажуу тийш: үгийн хөөс муурны хажууд гарна
    speech.classList.toggle('side', side);
    speech.style.left = side ? `${W / 2 + 30}px` : '50%';
    speech.style.bottom = `${H - G + (side ? 22 : 116)}px`;
    write(0, lastPen); // хэмжээ өөрчлөгдөхөд зурсан "2027" алга болохгүй
  };
  // "2027"-гийн цэгүүдийг from..to хүртэл зурна
  const write = (from, to) => {
    ig.fillStyle = '#fff1cf'; ig.shadowColor = '#ffb95e'; ig.shadowBlur = 16 * dpr;
    for (let i = from; i <= to; i++) { const [x, y, pen] = path[Math.min(i, path.length - 1)]; if (!pen) continue; for (let j = 0; j < 2; j++) { ig.beginPath(); ig.arc(x + (Math.random() - .5) * 5, y + (Math.random() - .5) * 5, .9 + Math.random() * 1.5, 0, 7); ig.fill(); } }
  };
  let lastPen = -1;
  resize();
  addEventListener('resize', () => { const k = lastPen / Math.max(1, path.length - 1); lastPen = -1; resize(); if (k >= 0) { lastPen = Math.round(k * (path.length - 1)); write(0, lastPen); } });
  document.fonts?.ready.then(resize);

  const ease = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
  const span = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
  const mix = (a, b, k) => a + (b - a) * k;
  let parts = [];
  const spark = (x, y, n, power, colors, extra = {}) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = Math.random() * power;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: .3 + Math.random() * .5, size: 1 + Math.random() * 1.6, color: colors[i % colors.length], gravity: 160, ...extra });
    }
  };
  const GOLD = ['#fff6d8', '#ffd166', '#ff9f5a'], PARTY = ['#ffd166', '#ff8fab', '#8ecbff', '#c9b8ff', '#ffffff'];
  const smoke = (x, y, n, size, color = '176,180,205') => { for (let i = 0; i < n; i++) parts.push({ x, y, vx: (Math.random() - .5) * 60, vy: -20 - Math.random() * 50, life: 0, max: .9 + Math.random() * .8, size: size * (.6 + Math.random() * .8), color, smoke: true, gravity: -20 }); };

  // Секундээр: цаг бүрт нэг удаа болох үйлдлүүд
  const T = { fuse1: .5, dud1: 1.7, fuse2: 3.3, puff: 4.4, creep: 5.9, peek: 7, relit: 8, go: 8.45, off: 9.4, write: 9.9, done: 16.2, land: 20.2 };
  let writing = merry, merryAt = 0, clock = null, fired = new Set(), last = 0, asleep = false, reading = false, counting = false;
  let seen = false, sootyDay = ''; // шоуг үзсэн өдөр нь нүүрний муур тортогтойгоо үлдэнэ
  try { sootyDay = localStorage.getItem(SEEN_KEY) || ''; seen = !!sootyDay; } catch { /* хувийн горим */ }
  const cues = [
    [T.fuse1, () => NyMusic.sfx('fuse')],
    [T.dud1 + .5, () => { NyMusic.sfx('cricket'); }],
    [T.fuse2, () => { NyMusic.sfx('fuse'); face('squint'); }],
    [T.puff, () => { NyMusic.sfx('puff'); smoke(RX, G - 20, 16, 13); face('wide'); }],
    [T.puff + .8, () => face()],
    [T.peek, () => { face('squint'); NyMusic.sfx('cricket'); }],
    [T.relit, () => { NyMusic.sfx('fuse'); face('wide'); }],
    [T.go, () => { NyMusic.sfx('launch'); smoke(RX, G - 6, 34, 20, '225,228,245'); spark(RX, G - 10, 60, 260, GOLD); }],
    [T.write, () => { if (!$('#fx') && !reduceMotion) startFireworks(); document.body.classList.remove('cs-quiet'); NyMusic.part('fly', T.done - T.write); fastUntil = Date.now() + 60000; }],
    [T.done, () => { NyMusic.sfx('boom'); const [x, y] = path.at(-1); spark(x, y, 150, 340, PARTY, { max: 1.3, size: 2.4 }); smoke(x, y, 12, 14, '90,86,110'); flash.animate([{ opacity: .75 }, { opacity: 0 }], 600); face('sooty', 'rainy', 'wide'); dropConfetti(); setTimeout(dropConfetti, 700); }],
    [T.done + .6, () => NyMusic.part('drift', T.land - T.done - .6)],
    [T.land + .3, () => { NyMusic.stop(.2); NyMusic.play(); }], // муур ярих аялгуу
    [T.done + .9, () => { merry.classList.add('show'); writing = merry; merryAt = performance.now(); }],
    [T.done + 2.8, () => { kid.classList.add('show'); writing = kid; merryAt = performance.now(); }],
    [T.done + 1.6, () => face('sooty', 'rainy')],
    [T.land, () => { NyMusic.sfx('land'); face('sooty'); smoke(W / 2 - 30, G, 8, 9, '235,238,255'); }],
  ];
  // Муурны үг: мөр бүр тусдаа, үг бүрт ам нь хөдөлж "мяв" гэнэ
  for (let i = 1; i <= 5; i++) cues.push([-4 + i * .5, () => NyMusic.sfx('hop')]); // орж ирэхдээ цохилт бүрт дэгээнэ
  const talkWord = (i) => { speech.children[i].classList.add('on'); NyMusic.sfx('talk'); cat.classList.remove('talk'); void cat.offsetWidth; cat.classList.add('talk'); };
  let at = T.land + .9;
  CAT_SAYS.forEach((text, n) => {
    cues.push([at, () => { say(text); if (n === CAT_SAYS.length - 2) NyMusic.soften(); if (n === CAT_SAYS.length - 1) face('sooty', 'bye'); }]); // баяртай гэхдээ даллана
    text.split(' ').forEach((_, i) => cues.push([at + .5 + i * WORD, () => talkWord(i)]));
    at += .5 + text.split(' ').length * WORD + READ;
    cues.push([at - .3, () => speech.classList.remove('show')]);
  });
  const BYE = at;
  // ── Нүүрний товч: он солигдтол түгжээтэй, дараа нь шоуг дахин үзнэ ──
  const row = el('ny-row'), farewell = el('special-badge countdown cs-left', 'button'), toast = el('ny-toast');
  farewell.type = 'button';
  farewell.innerHTML = '<span></span><b></b>';
  toast.setAttribute('role', 'status');
  row.append(farewell, toast);
  $('#homeTitle').after(row);
  const opened = () => Date.now() >= NEW_YEAR;
  let toastTimer;
  const notYet = () => {
    toast.textContent = 'Хаха, дарна гэж мэдсиймаа 😹\nОн солигдох үед нээгдэнэ, okayy 👌\nХарин он солигдох үед заавал\u00a0ороорой\u00a0🙏🥺'; toast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 6000);
  };
  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  const renderRow = () => {
    setText(farewell.firstChild, opened() ? '🎆 Мэндчилгээг дахин үзэх' : '🐾 Битгий дар');
    setText(farewell.lastChild, opened() ? '▶ 🐱' : '🔒');
  };
  // Сайтын өөрийн дуу тоглож байвал түр зогсооно
  const hushSite = () => { document.activeElement?.blur?.(); try { if (playing) yt.pauseVideo(); } catch { /* тоглуулагч бэлэн биш */ } };
  const night = () => { hushSite(); override.phase = 'night'; applySky(); };
  farewell.onclick = () => {
    if (!opened()) { notYet(); return; }
    if (clock !== null) return;
    NyMusic.arm(); night(); open(); reset(-4); NyMusic.part('count', 4);
  };
  const readLetters = () => { clock = null; reading = true; night(); stage.classList.remove('show'); NyLetters.open(rewind); };
  const goHome = () => {
    clock = null; reading = false; stage.classList.remove('show'); document.body.classList.remove('ny-on', 'cs-quiet'); box.classList.remove('show');
    setTimeout(() => { if (clock !== null) return; merry.classList.remove('show'); kid.classList.remove('show'); ig.clearRect(0, 0, W, H); }, 900);
    override.phase = 'auto'; applySky(); renderRow(); go(0); homeCat();
    setTimeout(() => { if (clock === null) chat(SOOT_LINES[0]); }, 1600);
  };
  // ── Ухраалт: мессежүүд → «Баяртай» → «...хаахаар боллоо» дээр зогсоод, муур үнэнээ хэлнэ ──
  const rew = el('ny-rew'); rew.innerHTML = '<b>◀◀ REW</b><i></i>'; document.body.append(rew);
  const BACK = BYE + 1, CUT = BACK + .55, STOP = CUT + .45, LETTERS_BACK = 2.4;
  let tape;
  const rewind = () => {
    let sec = 150; clearInterval(tape);
    tape = setInterval(() => { sec = Math.max(0, sec - 2); rew.lastChild.textContent = `00:0${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; }, 45);
    document.body.classList.add('ny-tape'); rew.classList.add('show');
    NyMusic.part('rewind', LETTERS_BACK + STOP - BACK);
    NyLetters.rewind(LETTERS_BACK * 1000, () => {
      reading = false; stage.classList.add('show'); document.body.classList.remove('cs-quiet');
      fired = new Set(cues.flatMap(([when], i) => (when < BACK ? [i] : [])));
      clock = performance.now() - BACK * 1000;
    });
  };
  const allWords = (cls, on = true) => [...speech.children].forEach((w) => w.classList.toggle(cls, on));
  cues.push(
    [BACK, () => { face('sooty', 'bye'); say(CAT_SAYS.at(-1)); allWords('on'); }],
    [BACK + .25, () => speech.lastElementChild.classList.remove('on')],
    [BACK + .4, () => allWords('on', false)],
    [CUT, () => { face('sooty'); say(CAT_SAYS.at(-2)); allWords('on'); }],
    [STOP, () => { clearInterval(tape); document.body.classList.remove('ny-tape'); rew.classList.remove('show'); NyMusic.stop(.02); NyMusic.sfx('scratch'); face('sooty', 'wide'); }],
    [STOP + 1.1, () => { NyMusic.sfx('hop'); [...speech.children].forEach((w, i) => setTimeout(() => w.classList.add('no'), i * 45)); }], // «хаахаар боллоо» дээр зураас татна
    [STOP + 2.3, () => speech.classList.remove('show')],
    [STOP + 2.5, () => { NyMusic.stop(.05); NyMusic.play(); }],
  );
  let tw = STOP + 2.6;
  TWIST.forEach((text, n) => {
    const words = text.split(' ').length;
    cues.push([tw, () => { face('sooty'); say(text); }]);
    for (let i = 0; i < words; i++) cues.push([tw + .5 + i * WORD, () => talkWord(i)]);
    const final = n === TWIST.length - 1;
    // Төгсгөлд нь муур тонгойж ёсолно
    if (final) cues.push([tw + .7 + words * WORD, () => { face('sooty', 'bow'); NyMusic.sfx('clap'); dropConfetti(); setTimeout(dropConfetti, 700); }]);
    tw += .5 + words * WORD + (final ? 0 : READ);
    if (!final) cues.push([tw - .3, () => speech.classList.remove('show')]);
  });
  const DONE = tw;
  cues.push([DONE, () => { seen = true; sootyDay = dalianNow().date; try { localStorage.setItem(SEEN_KEY, sootyDay); } catch { /* хувийн горим */ } }]);
  cues.push([DONE + 3.4, () => { speech.classList.remove('show'); NyMusic.stop(.8); }], [DONE + 4.2, () => goHome()]);
  cues.push([BYE, readLetters]); // даллаж байхад нь мессежүүд рүү шууд уусна: хоосон завсар гарвал дууслаа гэж бодоод гарчихна
  const pathAt = (k) => path[Math.max(0, Math.min(path.length - 1, Math.floor(k * (path.length - 1))))];
  const put = (node, x, y, rot, scale, w, h, stretch = 1) => { node.style.transform = `translate(${x - w / 2}px, ${y - h}px) rotate(${rot}deg) scale(${scale / Math.sqrt(stretch)}, ${scale * stretch})`; };

  const draw = (now) => {
    requestAnimationFrame(draw);
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!stage.classList.contains('show')) return;
    const t = clock === null ? -99 : (now - clock) / 1000;
    if (clock !== null) cues.forEach(([at, run], i) => { if (t >= at && !fired.has(i)) { fired.add(i); run(); } });
    const home = W / 2 - 34;
    let cx = home, cy = G, rot = 0, cs = 1, stretch = 1, rx = RX, ry = G + 4, rr = 0, rs = 1, rocketOn = t < T.done;
    if (t < -90) { if (asleep) stretch = 1 + Math.sin(now / 900) * .02; else { cx = home; } }
    else if (t < 0) { const k = span(t, -4, -1.5); cx = mix(-70, home, k); const hop = k < 1 ? Math.abs(Math.sin(k * Math.PI * 5)) : 0; cy = G - hop * 24; rot = k < 1 ? Math.sin(k * Math.PI * 10) * 5 : 0; }
    else if (t < T.go) {
      const reach = Math.max(ease(span(t, .1, .4)) * (1 - ease(span(t, .7, 1))), ease(span(t, 2.9, 3.2)) * (1 - ease(span(t, 3.5, 3.8))));
      cx += reach * 14; rot = reach * 9;
      if (t > T.dud1 && t < 2.9) rot = -Math.sin(span(t, 1.9, 2.8) * Math.PI) * 7;
      const jolt = span(t, T.puff, T.puff + .45);
      if (jolt > 0) { cx -= ease(jolt) * 26; cy -= Math.sin(jolt * Math.PI) * 34; }
      if (t > T.creep) { const k = span(t, T.creep, T.peek); cx = mix(home - 26, RX - 38, k); cy -= Math.abs(Math.sin(k * Math.PI * 4)) * 6; rot = ease(span(t, T.peek, T.peek + .5)) * 17; }
      if (t > T.relit) { rot = 17 - ease(span(t, T.relit, T.relit + .15)) * 22; stretch = 1.1; }
      if (t > T.puff && t < T.puff + .3) ry -= Math.sin(span(t, T.puff, T.puff + .3) * Math.PI) * 14;
      if (t > T.puff) rr = ease(span(t, T.puff, T.puff + .5)) * 8;
      if (t > T.relit) rx += Math.sin(t * 90) * 2;
    } else if (t < T.done) {
      let p, q;
      if (t < T.off) { const k = span(t, T.go, T.off); p = [RX + Math.sin(k * 14) * 16, G - (k ** 1.7) * (G + 160), false]; rr = Math.cos(k * 14) * 14; q = [p[0] - 4, p[1] + 34]; rs = cs = mix(1, .7, k); rot = Math.sin(t * 22) * 16; }
      else {
        const k = span(t, T.write, T.done), entry = span(t, T.off, T.write), a = pathAt(k), b = pathAt(k + .012), c = pathAt(k - .012);
        p = entry < 1 ? [mix(-90, path[0][0], ease(entry)), mix(H * .5, path[0][1], ease(entry)), false] : a;
        rr = entry < 1 ? 50 : Math.atan2(b[1] - c[1], b[0] - c[0]) * 180 / Math.PI + 90;
        const back = (rr + 90) * Math.PI / 180;
        rs = .48; cs = .5; q = [p[0] + Math.cos(back) * 34, p[1] + Math.sin(back) * 34 + 24]; rot = Math.sin(t * 13) * 24;
        if (entry >= 1) {
          const to = Math.floor(k * (path.length - 1));
          write(lastPen + 1, to);
          lastPen = to;
        }
      }
      stretch = 1.08; [cx, cy] = q; rx = p[0]; ry = p[1] + 46 * rs;
      spark(p[0] + Math.sin(rr * Math.PI / 180) * -40 * rs, p[1] + Math.cos(rr * Math.PI / 180) * 40 * rs, 4, 70, GOLD);
    } else {
      const [ex, ey] = path.at(-1), k = span(t, T.done, T.land), s = ease(k);
      cs = mix(.5, 1, s); cx = mix(ex, home, s) + Math.sin(k * 11) * 26 * (1 - k); cy = mix(ey + 24, G, k ** 1.15); rot = Math.cos(k * 11) * 11 * (1 - k);
      const b = span(t, T.land, T.land + .5); if (b > 0 && b < 1) stretch = 1 - Math.sin(b * Math.PI) * .16;
      if (t > T.land + .5 && !cat.classList.contains('bow')) rot = Math.sin((t - T.land - .4) * Math.PI * 2) * 3.5 * ease(span(t, T.land + .5, T.land + 1.5)); // дуундаа найгана
    }
    put(cat, cx, cy, rot, cs, 96, 104, stretch);
    rocket.style.visibility = rocketOn ? 'visible' : 'hidden';
    rocket.style.transform = `translate(${rx - 14}px, ${ry - 46 * rs - 46}px) rotate(${rr}deg) scale(${rs})`;

    g.clearRect(0, 0, W, H);
    g.globalAlpha = t > T.done ? .9 + Math.sin(now / 260) * .1 : 1; g.drawImage(ink, 0, 0, W, H); g.globalAlpha = 1;
    // Залгуур: ноцож буй оч
    if (t < T.go) {
      const lit = Math.max(...[[T.fuse1, T.dud1], [T.fuse2, T.puff], [T.relit, T.go]].map(([a, b]) => (t >= a && t < b ? span(t, a, b) : -1)));
      if (lit >= 0) { const x = mix(RX - 30, RX - 4, lit), y = G - 8 - Math.sin(lit * Math.PI) * 8; spark(x, y, 3, 90, GOLD, { max: .25 }); }
    }
    // Тэнгэрийн бичиг бичигдэх үед үзүүрээр нь оч гүйнэ
    const wrote = (now - merryAt) / (writing === kid ? 1100 : 1700);
    if (merryAt && wrote < 1) { const m = writing.getBoundingClientRect(); spark(m.left + m.width * wrote, m.top + m.height * (.5 + Math.sin(wrote * 40) * .16), 4, 80, GOLD); }
    parts = parts.filter((p) => {
      p.life += dt; if (p.life >= p.max) return false;
      p.vy += p.gravity * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const k = 1 - p.life / p.max;
      g.fillStyle = p.smoke ? `rgba(${p.color}, ${k * .5})` : p.color; g.globalAlpha = p.smoke ? 1 : Math.min(1, k * 1.8);
      g.beginPath(); g.arc(p.x, p.y, p.smoke ? p.size * (1.7 - k) : p.size, 0, 7); g.fill(); g.globalAlpha = 1;
      return true;
    });
  };
  requestAnimationFrame(draw);

  const reset = (from) => { speech.classList.remove('show'); fired = new Set(); lastPen = -1; parts = []; ig.clearRect(0, 0, W, H); merryAt = 0; merry.classList.remove('show'); kid.classList.remove('show'); face(); clock = performance.now() - from * 1000; cues.forEach(([when], i) => { if (when < from - .2) fired.add(i); }); };
  const open = () => { document.body.classList.add('ny-on', 'cs-quiet'); stage.classList.add('show'); };
  // Хожуу орвол: муур пуужингийнхаа хажууд хүлээсээр унтчихсан
  const waitForHer = () => {
    night(); asleep = true; face('sleeping'); clock = null; open(); hint.classList.add('show'); stage.style.pointerEvents = 'auto';
    stage.addEventListener('click', () => {
      NyMusic.arm(); hint.classList.remove('show'); stage.style.pointerEvents = '';
      face('wide'); NyMusic.sfx('hop');
      setTimeout(() => { asleep = false; reset(0); }, 900);
    }, { once: true });
  };

  // 00:00-ийн тоолол
  let shown = null, settled = 0, beat = 0, turned = Date.now() >= NEW_YEAR;
  const countdown = () => {
    const ms = NEW_YEAR - Date.now(), left = Math.max(0, Math.ceil(ms / 1000));
    if (left === shown) return;
    if (shown === null) { counting = true; night(); NyMusic.part('count', Math.max(0, ms) / 1000); } // тоолол эхлэхтэй зэрэг дуу эхэлнэ
    shown = left;
    document.body.classList.add('ny-on'); box.classList.add('show');
    if (left <= 4 && clock === null) { open(); reset(-Math.max(0, ms) / 1000); }
    num.className = 'ny-num'; void num.offsetWidth;
    if (left > 0) { num.textContent = left; num.classList.add('beat'); setTimeout(countdown, ms - (left - 1) * 1000 + 2); return; } // тоо дууны цохилттойгоо яг зэрэг солигдоно
    counting = false; num.textContent = '';
    NyMusic.stop(.02); // яг 00:00-д... юу ч болохгүй
  };

  // Шоуны үед утасны дэлгэц унтрахаас сэргийлнэ
  let wake = null;
  const keepAwake = async (want) => {
    if (want && !wake && !document.hidden && navigator.wakeLock) {
      wake = {};
      try { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } catch { wake = null; }
    } else if (!want && wake?.release) wake.release();
  };
  // ── Нүүрний муур: 12-31-ний орой догдолж тоолно, шоуны дараа тортогтойгоо үлдэнэ ──
  const EVE_LINES = [ // [хэдэн минут үлдэхэд, юу гэх]
    [1, 'бараг боллоо!!! 🙀'],
    [3, 'дуугаа нээчихсэн үү? 🔊'],
    [10, 'одоо битгий гараарай!! 🙀'],
    [30, 'хагас цаг ч үлдсэнгүй, догдлоод болохгүй нь 😿'],
    [60, 'нэг цаг ч хүрэхгүй үлдлээ! нэг юм бэлдэж байгаа, шагайж болохгүй шүү 👀'],
    [180, 'удахгүй шүү, унтаж болохгүй ✨'],
  ];
  const SOOT_LINES = ['пуужин их чанга байлаа шүү 😵‍💫', 'тортогоо арилгаж чадахгүй л байна 😿', 'дахиад нисэх үү? би бол бэлэн 🚀', 'үс минь ингэж босдоггүй байсан юм 🙀'];
  const chat = (text) => { mascotBounce(); mascotSay(text); clearTimeout(bubbleTimer); bubbleTimer = setTimeout(() => $('#mascotBubble').classList.remove('show'), 5000); };
  const eveStage = () => { const m = (NEW_YEAR - Date.now()) / 60000; return m > 0 ? EVE_LINES.find(([max]) => m <= max) : undefined; };
  let toldStage = null, stageWait = 0, sootNext = 0;
  mascotSaid.add('sleep-2026-12-31'); // энэ шөнө «сайн унтаарай» гэж хэлэхгүй
  const homeCat = () => {
    const stage = eveStage(), sooty = sootyDay === dalianNow().date, late = Date.now() - NEW_YEAR;
    mascot.classList.toggle('sooty', sooty);
    mascot.classList.toggle('thrilled', !!stage && stage[0] <= 10);
    if (stage || (late >= 0 && late < 2 * 3600000)) mascot.classList.remove('sleeping');
    if (!stage || stage === toldStage || mascot.classList.contains('hidden') || document.hidden) { stageWait = 0; return; }
    if (++stageWait > 40) { toldStage = stage; stageWait = 0; chat(stage[1]); } // «сайн уу» гэснийх нь дараа
  };
  mascot.addEventListener('click', () => {
    const stage = eveStage();
    if (stage) chat(stage[1]);
    else if (mascot.classList.contains('sooty') && !mascot.classList.contains('sleeping')) chat(SOOT_LINES[sootNext = (sootNext + 1) % SOOT_LINES.length]);
  });
  const tick = () => {
    const now = Date.now(), busyNow = clock !== null || asleep || reading || counting;
    if (now >= SHOW_ENDS && !busyNow) { row.remove(); return; }
    renderRow();
    if (now >= NEW_YEAR && !turned) { // хуудас нээлттэй байхад он солигдвол гарчиг, огноо шинэчлэгдэнэ
      turned = true;
      const { date, weekday } = dalianNow(), line = $('#todayLine'), rest = line.textContent.split(' · ')[2];
      if (date === '2027-01-01') { $('#homeTitle').innerHTML = 'Ануужинд<br /><em>Шинэ жилийн мэнд!</em>'; if (rest) line.textContent = `${WEEKDAYS[weekday]} · 01.01 · ${rest}`; }
    }
    if (beat++ % 10 === 0) keepAwake(busyNow || (!locked && now > NEW_YEAR - 600000 && now < NEW_YEAR));
    if (locked || $('#p-lock').classList.contains('active') || document.body.classList.contains('intro')) { settled = 0; return; }
    if (!busyNow) homeCat();
    if (!counting && shown === null && NEW_YEAR - now > 10000 && NEW_YEAR - now <= 10110) { setTimeout(tick, NEW_YEAR - now - 10000 + 1); return; }
    if (counting || (now < NEW_YEAR && NEW_YEAR - now <= 10000)) { countdown(); return; }
    if (now >= NEW_YEAR && !seen && !busyNow) { if (++settled > 14) { settled = 0; waitForHer(); } } else settled = 0;
  };
  tick();
  setInterval(tick, 100);

  // iPhone дээр дуу товшилтын дараа л гардаг тул шинэ жилийн үеэр товшилт бүрт бэлдэнэ
  const arm = () => { const now = Date.now(); if (now > NEW_YEAR - 6 * 3600000 && now < SHOW_ENDS) NyMusic.arm()?.catch?.(() => {}); };
  for (const type of ['touchend', 'click', 'keydown']) document.addEventListener(type, arm, { passive: true });

  // Дундуур нь өөр апп руу орвол шоу зогссон газраасаа үргэлжилнэ
  let hiddenAt = null;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = performance.now(); return; }
    if (hiddenAt !== null && clock !== null) clock += performance.now() - hiddenAt;
    hiddenAt = null;
  });
}

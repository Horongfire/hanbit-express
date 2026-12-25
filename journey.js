/* Hanbit Express, the route film: chapter buttons, and the clock, distance and
   route rail that ride on the film. The film itself lives in film.js. */
(() => {
  const $ = (s) => document.querySelector(s);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------- chapter buttons travel through the film ---------- */
  document.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (!go || !window.film) return;
    e.preventDefault();
    window.film.jump(go.dataset.go, 0.3);
  });

  /* ---------- the route: 17:40 in Seoul to 20:17 in Busan over the whole film ---------- */
  const plan = JSON.parse($('#filmPlan').textContent);
  const total = plan.reduce((n, s) => n + s.len, 0);
  // the train is in Busan at the end of 'arrive'; what comes after is the evening
  const ride = plan.slice(0, plan.findIndex((s) => s.id === 'arrive') + 1).reduce((n, s) => n + s.len, 0);
  const DEPART = 17 * 60 + 40, ARRIVE = 20 * 60 + 17, TABLE = 20 * 60 + 45, KM = 417;
  const stops = [...document.querySelectorAll('.stop')];
  stops.forEach((el) => el.style.setProperty('--at', el.dataset.at));
  const clock = $('#clock'), km = $('#km'), route = $('.route'), svg = $('#routeInk');
  const phone = matchMedia('(max-width: 48rem)');
  const NS = 'http://www.w3.org/2000/svg';

  /* ---------- the ink map ----------
     The line is a hand-drawn curve from Seoul to Busan: a faint pencil guide
     the whole way, inked behind the train. Sleepers, the Han, the mountains
     and the sea get inked as the train reaches them. Points are (t, u): t runs
     Seoul to Busan, u is the sideways swing of the line. */
  const LINE = [[0, 0.15], [0.07, 0.05], [0.2, 0.3], [0.32, 0.22], [0.389, 0.34], [0.5, 0.58], [0.62, 0.46], [0.74, 0.74], [0.86, 0.66], [1, 0.95]];
  const STATION_T = [0, 0.389, 1];
  let geo = null, drawn = -1, late = 0;

  // a little seeded wobble so the two ink strokes never sit exactly on each other
  const rand = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  function catmull(pts, steps) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      for (let k = 0; k < steps; k++) {
        const t = k / steps, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map((d) => 0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t3)));
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  const el = (tag, attrs, parent = svg) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.appendChild(n); return n; };
  const d = (pts) => 'M' + pts.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('L');

  function build() {
    const r = route.getBoundingClientRect();
    const W = r.width, H = r.height, flat = phone.matches;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.replaceChildren();
    // (t, u) to screen: tall rail on the right on a desktop, a strip across the top on a phone
    const map = flat ? ([t, u]) => [t * W, 4 + u * 12] : ([t, u]) => [W * (0.6 + 0.36 * u), t * H];
    const curve = catmull(LINE.map(map), 14);
    // length along the curve, and where each control point lands on it
    const lens = [0];
    for (let i = 1; i < curve.length; i++) lens.push(lens[i - 1] + Math.hypot(curve[i][0] - curve[i - 1][0], curve[i][1] - curve[i - 1][1]));
    const L = lens[lens.length - 1];
    const ctrlLen = LINE.map((_, i) => lens[i * 14]);
    // scroll progress (time) to length, through the control points' own t
    const lenAt = (p) => {
      let i = 1; while (i < LINE.length - 1 && LINE[i][0] < p) i++;
      const a = LINE[i - 1][0], b = LINE[i][0];
      return ctrlLen[i - 1] + (ctrlLen[i] - ctrlLen[i - 1]) * ((p - a) / (b - a || 1));
    };
    const pointAt = (len) => {
      let i = 1; while (i < lens.length - 1 && lens[i] < len) i++;
      const f = (len - lens[i - 1]) / (lens[i] - lens[i - 1] || 1);
      const a = curve[i - 1], b = curve[i];
      return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, ang: Math.atan2(b[1] - a[1], b[0] - a[0]) };
    };

    el('path', { d: d(curve), class: 'ink-guide' });
    const inks = [11, 29].map((seed, j) => {
      const rnd = rand(seed);
      const wob = curve.map((q) => [q[0] + (rnd() - 0.5) * 1.4 + (j ? 0.7 : -0.3), q[1] + (rnd() - 0.5) * 1.4]);
      const n = el('path', { d: d(wob), class: j ? 'ink-line ink-line-2' : 'ink-line' });
      n.style.strokeDasharray = `${L * 1.02} ${L * 1.02}`;
      return n;
    });

    // sleepers: a short tick across the line every few pixels
    const ties = [];
    for (let len = 6; len < L - 4; len += flat ? 8 : 9) {
      const q = pointAt(len), nx = -Math.sin(q.ang) * 3.4, ny = Math.cos(q.ang) * 3.4;
      ties.push({ len, n: el('line', { x1: q.x - nx, y1: q.y - ny, x2: q.x + nx, y2: q.y + ny, class: 'ink-tie' }) });
    }

    // landmarks along the way: drawn in once the train reaches them (desktop only, a phone strip has no room)
    const marks = [];
    if (!flat) {
      const add = (at, path) => { const n = el('path', { d: path, class: 'ink-mark', pathLength: 1 }); marks.push({ len: lenAt(at), n }); };
      const s = pointAt(lenAt(0.05));
      // the Han: a wavy line crossing the track just south of Seoul
      let wave = `M${s.x - 58} ${s.y + 4}`;
      for (let k = 0; k < 9; k++) wave += `q 4 ${k % 2 ? 4 : -4} 8 0`;
      add(0.03, wave + ` M${s.x - 50} ${s.y + 11}` + 'q 4 -3 8 0'.repeat(5));
      // the mountains between Daejeon and Busan: three pen peaks with a little shading
      const m = pointAt(lenAt(0.64));
      const peak = (x, y, w, h) => `M${x - w} ${y}L${x - w * 0.2} ${y - h}L${x + w * 0.1} ${y - h * 0.7}L${x + w} ${y}M${x - w * 0.2} ${y - h}l-2 ${h * 0.5}m4 ${-h * 0.35}l-2 ${h * 0.55}`;
      add(0.56, peak(m.x - 62, m.y - 6, 14, 22) + peak(m.x - 38, m.y + 4, 11, 15) + peak(m.x - 80, m.y + 10, 9, 11));
      // the sea at Busan
      const b = pointAt(L);
      add(0.93, [0, 1, 2].map((k) => `M${b.x - 44 + k * 6} ${b.y + 26 + k * 7}` + 'q 4 -3 8 0'.repeat(5 - k)).join(''));
    }

    // stations: a dot on the line, and the label beside it
    const dots = stops.map((st, i) => {
      const q = pointAt(lenAt(STATION_T[i]));
      st.style.left = `${q.x}px`; st.style.top = `${q.y}px`;
      return el('circle', { cx: q.x, cy: q.y, r: 4, class: 'ink-station' });
    });
    const train = el('g', { class: 'ink-train' });
    el('rect', { x: -10, y: -3.5, width: 20, height: 7, rx: 3.5 }, train);
    geo = { L, lenAt, pointAt, inks, ties, marks, dots, train };
    drawn = -1;
  }

  function paint(p) {
    const min = Math.round(DEPART + (ARRIVE - DEPART) * p + (TABLE - ARRIVE) * late);
    clock.textContent = `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
    km.textContent = Math.round(KM * p);
    stops.forEach((st, i) => {
      const on = p >= Number(st.dataset.at) - 0.002;
      st.classList.toggle('passed', on);
      if (geo) geo.dots[i].classList.toggle('passed', on);
    });
    if (!geo) return;
    const len = geo.lenAt(p);
    if (Math.abs(len - drawn) < 0.25) return;
    drawn = len;
    geo.inks.forEach((n) => { n.style.strokeDashoffset = `${geo.L * 1.02 - len}`; });
    geo.ties.forEach((t) => t.n.classList.toggle('on', t.len <= len));
    geo.marks.forEach((m) => m.n.classList.toggle('on', m.len <= len + 2));
    const q = geo.pointAt(Math.max(len, 0.01));
    geo.train.setAttribute('transform', `translate(${q.x.toFixed(1)} ${q.y.toFixed(1)}) rotate(${(q.ang * 180 / Math.PI).toFixed(1)})`);
  }

  /* ---------- the departure board ----------
     Each row is a fixed run of letter tiles. When the text changes, the
     tiles that change spin through random letters and settle one after
     another from the left, like a split-flap board. */
  const board = [...document.querySelectorAll('.board-row')];
  const W_ROW = 20, GLYPHS = 'ABCDEFGHIJKLMNOPRSTUVWXYZ0123456789:';
  const reduceMo = matchMedia('(prefers-reduced-motion: reduce)');
  const tiles = board.map((row) => Array.from({ length: W_ROW }, () => { const t = document.createElement('span'); t.className = 'flap'; t.textContent = ' '; row.appendChild(t); return t; }));
  const shown = board.map(() => ' '.repeat(W_ROW)), timers = board.map(() => []);
  function flip(r, text) {
    text = text.toUpperCase().padEnd(W_ROW).slice(0, W_ROW);
    if (text === shown[r]) return;
    timers[r].forEach(clearInterval); timers[r] = [];
    shown[r] = text;
    tiles[r].forEach((t, i) => {
      const goal = text[i];
      if (reduceMo.matches || t.textContent === goal) { t.textContent = goal; t.classList.remove('spin'); return; }
      let n = 5 + Math.round(i * 1.1 + Math.random() * 3);
      t.classList.add('spin');
      const id = setInterval(() => {
        if (--n <= 0) { clearInterval(id); t.textContent = goal; t.classList.remove('spin'); return; }
        t.textContent = GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }, 42);
      timers[r].push(id);
    });
  }
  // the second row follows the journey
  const statusAt = (q) => q < 0.02 ? 'BOARDING  PLATFORM 7' : q < 0.389 ? 'NEXT DAEJEON  18:41' : q < 0.98 ? 'NEXT BUSAN    20:17' : late < 0.62 ? 'ARRIVED BUSAN 20:17' : 'TABLE FOR TWO 20:45';
  setTimeout(() => { flip(0, '17:40  HBX 101 BUSAN'); setTimeout(() => flip(1, statusAt(p)), 450); }, 600);

  let p = 0;
  const rebuild = () => { build(); paint(p); };
  rebuild();
  new ResizeObserver(rebuild).observe(route);
  phone.addEventListener('change', rebuild);
  if (window.film) window.film.on((pos) => { p = clamp(pos / ride, 0, 1); late = clamp((pos - ride) / (total - ride), 0, 1); paint(p); if (shown[1].trim()) flip(1, statusAt(p)); });
})();

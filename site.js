/* Hanbit Express: a four-car train crossing a viaduct at dusk, Seoul to Busan.
   The train stands still and the country runs past it. Travel is toward +x. */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { venue } from './venue/engine.js';

const V3 = THREE.Vector3;
const CAR = 25, GAP = 1.2, FLOOR = 1.25, HALF = 1.7, SPEED = 42;
const cars = [0, 1, 2, 3].map((i) => (1.5 - i) * (CAR + GAP)); // centre x of car 1..4
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

function canvasTex(w, h, draw, repeat = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = 8;
  return t;
}
function rnd(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

/* ---------- sky dome with a low sun ---------- */
function sky(group, sunDir) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: sunDir } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform vec3 uSun; varying vec3 vD;
      void main(){
        float h = clamp(vD.y, -0.2, 1.0);
        vec3 col = mix(vec3(1.0,0.56,0.32), vec3(0.36,0.33,0.52), smoothstep(0.0, 0.22, h));
        col = mix(col, vec3(0.08,0.1,0.2), smoothstep(0.2, 0.75, h));
        col = mix(col, vec3(0.16,0.12,0.16), smoothstep(0.0, -0.15, h));
        float s = max(dot(vD, normalize(uSun)), 0.0);
        col += vec3(1.0,0.62,0.35) * pow(s, 18.0) * 0.9 + vec3(1.0,0.85,0.6) * pow(s, 900.0) * 6.0;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1800, 48, 24), mat); dome.renderOrder = -1; group.add(dome);
}

/* ---------- one car: lower body always drawn, upper body only from inside ---------- */
function car(ctx, cx, n, upper) {
  const { group, M } = ctx;
  const white = new THREE.MeshStandardMaterial({ color: '#eef0f2', roughness: 0.35, metalness: 0.15 });
  const inner = new THREE.MeshStandardMaterial({ color: '#d9d6cf', roughness: 0.8 });
  const carpet = new THREE.MeshStandardMaterial({ color: '#3a3f4a', roughness: 0.95 });
  const stripe = new THREE.MeshStandardMaterial({ color: '#ff8a4c', roughness: 0.4 });
  const add = (geo, mat, x, y, z, parent = group) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  const L = CAR;
  // underframe, floor, side walls to the window sill, ends
  add(new THREE.BoxGeometry(L, 0.8, 3.1), M.roof, cx, 0.85, 0);
  add(new THREE.BoxGeometry(L, 0.08, 3.2), carpet, cx, FLOOR, 0);
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(L, 1.0, 0.08), white, cx, FLOOR + 0.4, s * HALF);
    add(new THREE.BoxGeometry(L - 0.2, 0.9, 0.04), inner, cx, FLOOR + 0.45, s * (HALF - 0.06));
    add(new THREE.BoxGeometry(L, 0.12, 0.02), stripe, cx, FLOOR + 0.62, s * (HALF + 0.045));
  }
  for (const e of [-1, 1]) add(new THREE.BoxGeometry(0.1, 2.4, 3.4), white, cx + e * (L / 2), FLOOR + 1.0, 0);
  // vestibule partitions with a glass door
  for (const e of [-1, 1]) {
    const x = cx + e * (L / 2 - 2.6);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.08, 2.2, 1.1), inner, x, FLOOR + 1.1, s * 1.15);
  }
  // upper body: window band, pillars, roof, racks, light strip
  const glass = new THREE.MeshStandardMaterial({ color: '#1c2a33', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.1, depthWrite: false });
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(L, 0.85, 0.02), glass, cx, FLOOR + 1.32, s * HALF, upper);
    for (let x = -L / 2 + 0.6; x <= L / 2 - 0.4; x += 1.96) add(new THREE.BoxGeometry(0.34, 0.85, 0.12), white, cx + x, FLOOR + 1.32, s * HALF, upper);
    add(new THREE.BoxGeometry(L, 0.5, 0.08), white, cx, FLOOR + 2.0, s * HALF, upper);
    add(new THREE.BoxGeometry(L - 5.4, 0.05, 0.42), M.steel, cx, FLOOR + 1.98, s * (HALF - 0.28), upper);
  }
  const roof = add(new THREE.CylinderGeometry(HALF, HALF, L, 24, 1, true, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.42, 1), white, cx, FLOOR + 2.25, 0, upper);
  roof.material = new THREE.MeshStandardMaterial({ color: '#eef0f2', roughness: 0.4, side: THREE.DoubleSide });
  add(new THREE.BoxGeometry(L - 5.4, 0.03, 0.25), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff1dc').multiplyScalar(1.3), toneMapped: false }), cx, FLOOR + 2.68, 0, upper);
  // car number on the end wall
  void n;
}
function nose(ctx, x, dir) {
  const white = new THREE.MeshStandardMaterial({ color: '#eef0f2', roughness: 0.3, metalness: 0.15 });
  const g = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(-Math.PI / 2 * dir).scale(11, 1.85, HALF);
  const m = new THREE.Mesh(g, white); m.position.set(x, FLOOR + 0.9, 0); m.castShadow = true; ctx.group.add(m);
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(10, 0.8, 3.1), ctx.M.roof); skirt.position.set(x + dir * 4.6, 0.85, 0); ctx.group.add(skirt);
}

function build(ctx) {
  const { group, out, P, M, lite, scene } = ctx;
  const sun = new V3(0.8, 0.09, 0.55).normalize();
  sky(group, sun);
  const upper = new THREE.Group(); group.add(upper);

  cars.forEach((cx, i) => car(ctx, cx, i + 1, upper));
  nose(ctx, cars[0] + CAR / 2, 1); nose(ctx, cars[3] - CAR / 2, -1);
  // gangways between cars
  for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(GAP + 0.2, 2.4, 2.6), M.roof); m.position.set((cars[i] + cars[i + 1]) / 2, FLOOR + 1.0, 0); group.add(m); }

  /* seats: car 2 is first class (2+1), the rest standard (2+2) */
  const letters = {};
  cars.forEach((cx, i) => {
    const first = i === 1;
    const sec = P.block(out, {
      code: String(i + 1), zone: first ? 'First class, 2+1 seats' : 'Standard, 2+2 seats', price: first ? 72 : 46,
      origin: new V3(cx + CAR / 2 - 3.6, FLOOR + 0.04, first ? 0.24 : 0), yaw: Math.PI / 2,
      rows: first ? 15 : 18, cols: first ? 3 : 4, pitch: first ? 1.15 : 0.98, step: first ? 0.58 : 0.52, gaps: [2], gap: first ? 0.82 : 0.66,
      rowName: (r) => String(r + 1),
    });
    sec.kind = 'coach'; sec.label = `Car ${i + 1}`;
    letters[sec.code] = first ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D'];
    sec.view = { pos: new V3(cx - 5, 21, -10), target: new V3(cx, FLOOR, 0) };
  });
  ctx.letters = letters;

  /* the line: a viaduct deck with rails and sleepers that scroll */
  const DECK = -0.2;
  const ballast = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#4b4743'; g.fillRect(0, 0, w, h);
    const R = rnd(5); for (let i = 0; i < 9000; i++) { const v = 50 + R() * 60; g.fillStyle = `rgb(${v},${v - 4},${v - 8})`; g.fillRect(R() * w, R() * h, 2, 2); }
    g.fillStyle = '#6d6a66'; for (let x = 0; x < w; x += 32) g.fillRect(x, 40, 14, 176);
  }, [600 / 8, 1]);
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(600, 4.2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: ballast, roughness: 0.95 }));
  deck.position.y = DECK + 0.25; deck.receiveShadow = true; group.add(deck);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(600, 1.6, 12), new THREE.MeshStandardMaterial({ color: '#8f8d89', roughness: 0.9 })); slab.position.y = DECK - 0.6; slab.receiveShadow = true; group.add(slab);
  for (const z of [-0.72, 0.72]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(600, 0.16, 0.08), M.steel); rail.position.set(0, DECK + 0.38, z); group.add(rail); }
  for (const z of [-6, 6]) { const wall = new THREE.Mesh(new THREE.BoxGeometry(600, 1.1, 0.25), new THREE.MeshStandardMaterial({ color: '#a29f9a', roughness: 0.9 })); wall.position.set(0, DECK + 0.55, z); group.add(wall); }
  const ground = canvasTex(1024, 1024, (g, w, h) => {
    const R = rnd(11); g.fillStyle = '#26261d'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { const c = ['#30301f', '#3a3622', '#2a3020', '#463b26', '#2f2c1f'][Math.floor(R() * 5)]; g.fillStyle = c; g.fillRect(R() * w, R() * h, 60 + R() * 200, 40 + R() * 160); }
    for (let i = 0; i < 30000; i++) { g.fillStyle = `rgba(0,0,0,${R() * 0.15})`; g.fillRect(R() * w, R() * h, 2, 2); }
  }, [6, 6]);
  const land = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: ground, roughness: 1 }));
  land.position.y = -12; land.receiveShadow = true; group.add(land);
  const river = new THREE.Mesh(new THREE.PlaneGeometry(3600, 160).rotateX(-Math.PI / 2).rotateY(0.5), new THREE.MeshStandardMaterial({ color: '#2b2f3c', roughness: 0.1, metalness: 0.8 }));
  river.position.set(0, -11.9, -260); group.add(river);

  /* things that pass the window, in three copies so they wrap without a jump */
  const PERIOD = 300, passing = new THREE.Group(); group.add(passing);
  const R = rnd(29), mats = new THREE.Matrix4(), q = new THREE.Quaternion();
  const piers = [], masts = [], trees = [];
  for (let x = 0; x < PERIOD; x += 30) piers.push(x);
  for (let x = 0; x < PERIOD; x += 50) masts.push(x);
  for (let i = 0; i < (lite ? 220 : 420); i++) { const x = R() * PERIOD, z = (R() < 0.5 ? -1 : 1) * (18 + Math.pow(R(), 0.7) * 170); trees.push([x, z, 7 + R() * 8]); }
  const copies = [-1, 0, 1, 2];
  const inst = (geo, mat, list, place) => {
    const im = new THREE.InstancedMesh(geo, mat, list.length * copies.length); let k = 0;
    for (const c of copies) for (const item of list) { place(item, c * PERIOD); im.setMatrixAt(k++, mats); }
    im.castShadow = true; im.receiveShadow = true; passing.add(im); return im;
  };
  const concrete = new THREE.MeshStandardMaterial({ color: '#8f8d89', roughness: 0.9 });
  inst(new THREE.BoxGeometry(3, 11, 6), concrete, piers, (x, o) => mats.makeTranslation(x + o, -6.6, 0));
  inst(new THREE.BoxGeometry(0.35, 7.5, 0.35), M.steel, masts.flatMap((x) => [[x, -5.2], [x, 5.2]]), ([x, z], o) => mats.makeTranslation(x + o, 3.4, z));
  inst(new THREE.BoxGeometry(0.12, 0.12, 10.4), M.steel, masts, (x, o) => mats.makeTranslation(x + o, 6.6, 0));
  // trees: pines and broadleaf trees with lumpy crowns, every one turned, sized and tinted on its own (autumn, low sun)
  const lumpy = (geo, seed, amp) => { // push each vertex along its normal by a little hash noise
    const p = geo.attributes.position, n = geo.attributes.normal, h = (x, y, z) => { const v = Math.sin(x * 12.9 + y * 78.2 + z * 37.7 + seed) * 43758.5; return v - Math.floor(v); };
    for (let i = 0; i < p.count; i++) { const k = (h(p.getX(i), p.getY(i), p.getZ(i)) - 0.5) * amp; p.setXYZ(i, p.getX(i) + n.getX(i) * k, p.getY(i) + n.getY(i) * k, p.getZ(i) + n.getZ(i) * k); }
    geo.computeVertexNormals(); return geo;
  };
  const blob = (r, x, y, z, seed) => { const g = new THREE.IcosahedronGeometry(r, 1); g.deleteAttribute('uv'); g.deleteAttribute('normal'); const m = mergeVertices(g); m.computeVertexNormals(); return lumpy(m, seed, r * 0.4).translate(x, y, z); };
  const clean = (g) => { g = g.index ? g.toNonIndexed() : g; if (g.attributes.uv) g.deleteAttribute('uv'); return g; };
  const broadleaf = mergeGeometries([new THREE.CylinderGeometry(0.035, 0.06, 0.5, 6).translate(0, 0.25, 0), blob(0.34, 0, 0.62, 0, 1), blob(0.26, 0.2, 0.52, 0.08, 2), blob(0.27, -0.18, 0.56, -0.1, 3), blob(0.24, 0.04, 0.84, 0.02, 4), blob(0.22, -0.06, 0.5, 0.22, 5)].map(clean));
  const pineParts = [new THREE.CylinderGeometry(0.03, 0.06, 0.35, 6).translate(0, 0.17, 0)];
  for (let i = 0; i < 6; i++) { const t = i / 5; pineParts.push(lumpy(new THREE.ConeGeometry(0.42 - t * 0.3, 0.34, 10, 2), 9 + i, 0.08).rotateY(i * 1.3).translate(0, 0.32 + t * 0.62, 0)); }
  const pine = mergeGeometries(pineParts.map(clean));
  const leafMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 });
  leafMat.onBeforeCompile = (sh) => { // break the crowns into leaf clusters: 3D value noise on the object-space position
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vLeaf;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vLeaf = position * 14.0;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vLeaf;
      float lh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float ln(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(lh(i), lh(i + vec3(1,0,0)), f.x), mix(lh(i + vec3(0,1,0)), lh(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(lh(i + vec3(0,0,1)), lh(i + vec3(1,0,1)), f.x), mix(lh(i + vec3(0,1,1)), lh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float leaf = ln(vLeaf) * 0.6 + ln(vLeaf * 2.7) * 0.4;
      diffuseColor.rgb *= 0.35 + 1.1 * smoothstep(0.2, 0.85, leaf);`);
  };
  const autumn = ['#3d4a25', '#4f5a29', '#6b6a2c', '#8c6a2a', '#9a4f26', '#6e3a20', '#44502a'].map((c) => new THREE.Color(c));
  const evergreen = ['#1e2a1b', '#243220', '#2b3824'].map((c) => new THREE.Color(c));
  const forest = (geo, list, palette, widen) => {
    const im = new THREE.InstancedMesh(geo, leafMat, list.length * copies.length); let k = 0;
    for (const c of copies) list.forEach(([x, z, hgt, turn, tone, lean]) => {
      q.setFromEuler(new THREE.Euler(lean, turn, lean * 0.6));
      mats.compose(new V3(x + c * PERIOD, -12, z), q, new V3(hgt * widen * (0.85 + tone * 0.3), hgt, hgt * widen * (0.85 + (1 - tone) * 0.3)));
      im.setMatrixAt(k, mats); im.setColorAt(k++, palette[Math.floor(tone * palette.length) % palette.length].clone().multiplyScalar(0.8 + ((x * 7.3) % 1) * 0.4));
    });
    im.castShadow = true; im.receiveShadow = true; passing.add(im); return im;
  };
  const pines = [], broad = [];
  trees.forEach(([x, z, h]) => (R() < 0.35 ? pines : broad).push([x, z, R() < 0.35 ? h * 1.2 : h, R() * 6.3, R(), (R() - 0.5) * 0.08]));
  // clumps: a few small trees around each broadleaf so the woods read as stands, not dots
  broad.slice().forEach(([x, z, h]) => { if (R() < 0.5) for (let j = 0; j < 2; j++) broad.push([x + (R() - 0.5) * 9, z + (R() - 0.5) * 9, h * (0.55 + R() * 0.4), R() * 6.3, R(), (R() - 0.5) * 0.1]); });
  forest(broadleaf, broad, autumn, 0.95);
  forest(pine, pines, evergreen, 0.5);

  /* far ridges, hazy layers that do not move (too far for parallax) */
  [[-1500, '#3a2f3e', '#59475a', 230, 3], [1300, '#33293a', '#4d3e50', 190, 7], [-2100, '#45384a', '#6a5566', 320, 11]].forEach(([z, low, high, top, seed]) => {
    const g = new THREE.PlaneGeometry(7000, 1, 280, 1), pos = g.attributes.position, col = [];
    const ridge = (x) => { let y = 0, a = 1, f = 1 / 900; for (let i = 0; i < 5; i++) { y += a * Math.sin(x * f + seed * (i + 1)) * Math.cos(x * f * 0.7 + seed); a *= 0.5; f *= 2.1; } return y; };
    const c0 = new THREE.Color(low), c1 = new THREE.Color(high);
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), isTop = pos.getY(i) > 0; pos.setY(i, isTop ? top * (0.55 + 0.45 * ridge(x)) : -20); const c = isTop ? c1 : c0; col.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
    m.position.set(0, -12, z); m.renderOrder = -0.5; group.add(m);
  });
  // overhead wire
  for (const z of [-0.0]) { const wire = new THREE.Mesh(new THREE.BoxGeometry(1200, 0.03, 0.03), M.steel); wire.position.set(0, 6.2, z); group.add(wire); }

  const town = new THREE.Group(); town.position.y = -12; group.add(town);
  P.city(town, { inner: 520, outer: 1700, count: lite ? 400 : 800, seed: 33, warm: '#ffc68c', cool: '#c8d6ff', fog: '#3a3448' });
  // warm cabin light, one lamp per car
  cars.forEach((cx) => { const l = new THREE.PointLight('#ffe7c9', 14, 16, 1.6); l.position.set(cx, FLOOR + 2.4, 0); group.add(l); });
  scene.fog.color.set('#4a3a4a');

  ctx.tick((dt, now, { camera }) => {
    const d = reduce ? 0 : (now / 1000) * SPEED;
    passing.position.x = -(d % PERIOD);
    ballast.offset.x = (d / 8) % 1;
    ground.offset.x = ((d / 600) * 1) % 1;
    const p = camera.position, inside = cars.some((cx) => Math.abs(p.x - cx) < CAR / 2 && Math.abs(p.z) < HALF && p.y < FLOOR + 2.8);
    upper.visible = inside;
    ctx.hemi.intensity = inside ? 0.3 : 0.8; scene.environmentIntensity = inside ? 0.15 : 0.45;
  });
}

const L = { '2': ['A', 'B', 'C'] };
const letter = (s) => (L[s.section.code] || ['A', 'B', 'C', 'D'])[s.num - 1];
const windowSeat = (s) => { const l = letter(s); return l === 'A' || l === (s.section.code === '2' ? 'C' : 'D'); };

await Promise.all(['800 92px Archivo'].map((f) => document.fonts.load(f))).catch(() => {});
window.venueDemo = venue({
  build,
  seatName: (s) => `Seat ${s.rowName}${letter(s)}, ${windowSeat(s) ? 'window' : 'aisle'}`,
  ticketSeat: (s) => `Car ${s.section.code} / ${s.rowName}${letter(s)}`,
  priceOf: (s, sec) => sec.price + (windowSeat(s) ? 4 : 0),
  focusFor: (s) => new V3(s.pos.x + 7, FLOOR + 1.4, Math.sign(s.pos.z || 1) * 9),
  tint: (s) => (s.section.code === '2' ? '#5a2433' : null),
  sky: '#4a3a4a', fog: 0.0026,
  accent: '#ff9a5c', seatColor: '#26324f', takenColor: '#3a3c42', concrete: '#a29f9a', roofColor: '#2b2f36',
  keyPos: new V3(160, 45, 110), key: 2.6, keyColor: '#ffd2a6', hemi: 0.8, hemiSky: '#a7a4c9', hemiGround: '#3b3226', env: 0.45, bloom: 0.45,
  radius: 75, maxDistance: 300, maxPolar: 1.52, nearRange: 40,
  overview: { pos: new V3(70, 62, 112), target: new V3(-4, 0, 0) },
  near: 25, far: 140, exposureNear: 0.85, exposureFar: 0.95,
  eyeHeight: 1.12, seatLens: 60, upholstery: true,
  sectionWord: 'Car', freeWord: 'Orange',
  code: 'HX',
});

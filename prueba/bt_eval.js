// Backtest del rumbo con el código real de la app: predicción vs llegada real de la tormenta.
const fs = require('fs'), zlib = require('zlib'), vm = require('vm');
const src = fs.readFileSync(process.argv[2] || 'prueba/site/app.js', 'utf8');
const chunk = src.slice(src.indexOf('const raySub'), src.indexOf('function polar('));
let NOW = 0; class FDate extends Date { static now() { return NOW; } }
const ctx = { Date: FDate, Math, console }; vm.createContext(ctx);
vm.runInContext(chunk + '\nthis.rayosNear = rayosNear; this.raySub = raySub; this.TRK = TRK;', ctx);
const AGE = 3, GRID = +(process.env.GRID || 0.15), STEP = +(process.env.STEP || 5), HIT_KM = 10;
const kmd = (la1, lo1, la2, lo2) => Math.hypot((la1 - la2) * 111.2, (lo1 - lo2) * 111.2 * Math.cos(la1 * Math.PI / 180));
function run(name, opts) {
  Object.assign(ctx.TRK, opts);
  const E = JSON.parse(zlib.gunzipSync(fs.readFileSync(`prueba/bt/${name}.json.gz`)));
  const byM = new Map(), bins = new Map(); // bins: celda de 0,1° + minuto -> rayos
  for (const [m, la, lo, n] of E.f) {
    if (!byM.has(m)) byM.set(m, []); byM.get(m).push([la / 100, lo / 100, n]);
    const k = m + ':' + Math.floor(la / 10) + ':' + Math.floor(lo / 10); if (!bins.has(k)) bins.set(k, []); bins.get(k).push([la / 100, lo / 100, n]);
  }
  const cache = new Map();
  const cntM = (lat, lon, m) => { // rayos a ≤10 km en el minuto m
    const ck = m + ':' + lat.toFixed(2) + ':' + lon.toFixed(2); if (cache.has(ck)) return cache.get(ck);
    let s = 0; const bi = Math.floor(lat * 10), bj = Math.floor(lon * 10);
    for (let i = bi - 1; i <= bi + 1; i++) for (let j = bj - 2; j <= bj + 2; j++) for (const [la, lo, n] of bins.get(m + ':' + i + ':' + j) || []) if (kmd(lat, lon, la, lo) <= HIT_KM) s += n;
    cache.set(ck, s); return s;
  };
  const cnt = (lat, lon, a, b) => { let s = 0; for (let m = a; m < b; m++) s += cntM(lat, lon, m); return s; };
  const arrival = (lat, lon, from, H) => { let w = cnt(lat, lon, from, from + 5); for (let m = from; m <= from + H; m++) { if (w >= 3) return m - from; w += cntM(lat, lon, m + 5) - cntM(lat, lon, m); } return null; };
  const R = [];
  for (let t0 = E.m0 + 40; t0 + AGE + 75 <= E.m1; t0 += STEP) {
    const f = []; for (let m = t0 - 39; m <= t0; m++) for (const [la, lo, n] of byM.get(m) || []) f.push([Math.round(la * 100), Math.round(lo * 100), t0 - m, n]);
    if (f.length < 20) continue;
    const d = { t0, f }; NOW = (t0 + AGE) * 60e3;
    const fb = new Map(); for (const x of f) { const k = Math.floor(x[0] / 10) + ':' + Math.floor(x[1] / 10); if (!fb.has(k)) fb.set(k, []); fb.get(k).push(x); }
    const sub = (lat, lon) => { const out = [], bi = Math.floor(lat * 10), bj = Math.floor(lon * 10); for (let i = bi - 6; i <= bi + 6; i++) for (let j = bj - 7; j <= bj + 7; j++) for (const x of fb.get(i + ':' + j) || []) out.push(x); return ctx.raySub({ t0, f: out }, lat, lon); };
    const rec = f.filter(x => x[2] < 10), cand = new Set();
    for (const [la, lo] of rec) for (let i = -4; i <= 4; i++) for (let j = -5; j <= 5; j++) cand.add((Math.round(la / 100 / GRID) + i) + ',' + (Math.round(lo / 100 / GRID) + j));
    for (const key of cand) {
      const [gi, gj] = key.split(',').map(Number), lat = gi * GRID, lon = gj * GRID;
      const r = ctx.rayosNear(sub(lat, lon), lat, lon), mv = r.mv, from = t0 + AGE;
      const over = cnt(lat, lon, from - 10, from) >= 3, arr = arrival(lat, lon, from, 75);
      R.push({ k: mv ? mv.k : 'nada', eta: mv?.eta, ts: mv?.ts, over, arr });
    }
  }
  return R;
}
function report(R, label) {
  const by = k => R.filter(r => r.k === k), pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '-';
  const ac = by('acerca').filter(r => r.eta > 0), hits = ac.filter(r => r.arr != null && r.arr <= r.eta + 15);
  const err = hits.map(r => r.arr - r.eta).sort((a, b) => a - b), med = a => a.length ? a[a.length >> 1].toFixed(0) : '-';
  const lleg = by('acerca').filter(r => r.eta === 0), enc = by('encima'), pasa = by('pasa'), aleja = by('aleja');
  const ev = R.filter(r => !r.over && r.arr != null && r.arr >= 5 && r.arr <= 45);
  const c = {}; for (const r of ev) c[r.k] = (c[r.k] || 0) + 1;
  console.log(`\n== ${label} · ${R.length} casos`);
  console.log(`clases: ${Object.entries(R.reduce((m, r) => (m[r.k] = (m[r.k] || 0) + 1, m), {})).map(([k, v]) => k + ' ' + v).join(', ')}`);
  console.log(`"Se acerca, llegaría en N min": ${ac.length} · aciertos ${pct(hits.length, ac.length)} · error mediano ${med(err)} min (p25 ${err.length ? err[err.length >> 2] : '-'}, p75 ${err.length ? err[(3 * err.length) >> 2] : '-'}) · |err|≤10: ${pct(hits.filter(r => Math.abs(r.arr - r.eta) <= 10).length, ac.length)}`);
  console.log(`"Llegando": ${lleg.length} · llegó en ≤15 min ${pct(lleg.filter(r => r.arr != null && r.arr <= 15).length, lleg.length)}`);
  console.log(`"Encima": ${enc.length} · había rayos a ≤10 km ${pct(enc.filter(r => r.over).length, enc.length)}`);
  console.log(`"Pasaría de costado": ${pasa.length} · igual llegó a ≤10 km ${pct(pasa.filter(r => r.arr != null && r.arr <= (r.ts || 30) + 15).length, pasa.length)}`);
  console.log(`"Se aleja": ${aleja.length} · igual llegó en ≤45 min ${pct(aleja.filter(r => r.arr != null && r.arr <= 45).length, aleja.length)}`);
  const a45 = rs => pct(rs.filter(r => r.arr != null && r.arr <= 45).length, rs.length);
  console.log(`Llegó en ≤45 min, por clase (sin estar encima): ${['acerca', 'lejos', 'pasa', 'mueve', 'quieta', 'aleja', 'nada'].map(k => k + ' ' + a45(R.filter(r => r.k === k && !r.over))).join(', ')} · base (con tormenta a ≤60 km) ${a45(R.filter(r => r.k !== 'nada' && !r.over))}`);
  console.log(`Tormentas que llegaron en 5–45 min (sin estar encima): ${ev.length} · qué dijo la app: ${Object.entries(c).map(([k, v]) => k + ' ' + pct(v, ev.length)).join(', ')}`);
}
const names = fs.readdirSync('prueba/bt').filter(f => f.endsWith('.json.gz')).map(f => f.replace('.json.gz', ''));
const variants = JSON.parse(process.env.VARIANTS || '[{}]');
for (const v of variants) {
  let all = [];
  for (const n of names) { const R = run(n, v); if (variants.length === 1) report(R, n); all = all.concat(R); }
  report(all, 'TOTAL ' + JSON.stringify(v));
}

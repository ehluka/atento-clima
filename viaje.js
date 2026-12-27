'use strict';
/* Atento Clima — Viaje: el clima en la ruta a la hora en que pasás por cada punto.
   Ruta: OSRM (servidor público). Pronóstico: Open-Meteo (varios puntos en una sola consulta).
   Usa funciones de app.js: hailLevel, stormLevel, windLevel, WMO, LVL, getSMN, getRayos, raySub, rayosNear, inPoly, isAdv, esc, norm, ls, $. */

const LS_TRIP = 'ac.trip', LS_TAB = 'ac.tab', LS_TN = 'ac.tnames';
const LVC = ['--ok', '--low', '--mid', '--high'];
const capS = t => t ? cap(t) : '';
const cssv = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
let trip = ls.get(LS_TRIP, null);            // { from: {name, lat, lon}, to: {...}, dep: ms }
let tripData = null;                          // { route, pts, fc, smn, ray }
let tripMap = null, leafletP = null;

/* ---------- Solapas ---------- */
function setTab(t) {
  document.body.dataset.tab = t; ls.set(LS_TAB, t);
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  if (t === 'viaje') initViaje();
}
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => setTab(b.dataset.tab));

/* ---------- Formulario ---------- */
const hhmm = ms => new Date(ms).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });
function whenTxt(ms) {
  const d = new Date(ms), today = new Date(), dd = Math.round((new Date(d.toDateString()) - new Date(today.toDateString())) / 864e5);
  const day = dd === 0 ? 'hoy' : dd === 1 ? 'mañana' : d.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric' });
  return `${day} ${hhmm(ms)} h`;
}
const localInput = ms => { const d = new Date(ms - new Date(ms).getTimezoneOffset() * 6e4); return d.toISOString().slice(0, 16); };

function initViaje() {
  const box = $('#viaje');
  if (box.dataset.ready) return;
  box.dataset.ready = 1;
  const dep = trip?.dep && trip.dep > Date.now() - 36e5 ? trip.dep : Math.ceil(Date.now() / 18e5) * 18e5;
  box.innerHTML = `
  <section class="card trip-form">
    <h3>¿Cómo viene el clima en la ruta?</h3>
    <div class="tf"><span class="tl">Desde</span><div class="ac"><input id="tFrom" type="search" autocomplete="off" placeholder="Ciudad o “Mi ubicación”"><ul class="results" id="tFromR"></ul></div></div>
    <div class="tf"><span class="tl">Hasta</span><div class="ac"><input id="tTo" type="search" autocomplete="off" placeholder="Ciudad de destino"><ul class="results" id="tToR"></ul></div></div>
    <div class="tf"><span class="tl">Salida</span><input id="tDep" type="datetime-local" value="${localInput(dep)}" min="${localInput(Date.now() - 36e5)}" max="${localInput(Date.now() + 6 * 864e5)}"></div>
    <button class="btn" id="tGo">Ver el clima en la ruta</button>
  </section>
  <div id="tOut"></div>`;
  const sel = { from: trip?.from || null, to: trip?.to || null };
  if (sel.from) $('#tFrom').value = sel.from.name;
  if (sel.to) $('#tTo').value = sel.to.name;
  for (const k of ['from', 'to']) {
    const inp = $(k === 'from' ? '#tFrom' : '#tTo'), res = $(k === 'from' ? '#tFromR' : '#tToR');
    let tmo;
    const pick = p => { sel[k] = p; inp.value = p.name; res.innerHTML = ''; };
    const quick = () => {
      const opts = [{ name: '📍 Mi ubicación', gps: true }, ...places.map(p => ({ name: p.name, lat: p.lat, lon: p.lon }))];
      res.innerHTML = opts.map((p, i) => `<li><button type="button" data-i="${i}">${esc(p.name)}</button></li>`).join('');
      res.querySelectorAll('button').forEach(b => b.onclick = () => pick(opts[b.dataset.i]));
    };
    inp.addEventListener('focus', () => { if (!inp.value.trim()) quick(); });
    inp.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== inp) res.innerHTML = ''; }, 250));
    inp.addEventListener('keydown', e => { if (e.key === 'Escape') res.innerHTML = ''; });
    let seq = 0;
    inp.addEventListener('input', () => {
      sel[k] = null; clearTimeout(tmo);
      const q = inp.value.trim(), my = ++seq;
      if (q.length < 2) { quick(); return; }
      tmo = setTimeout(async () => {
        try {
          const rs = await geoSearch(q);
          if (my !== seq || document.activeElement !== inp) return; // llegó tarde: ya se escribió otra cosa o se salió del campo
          res.innerHTML = rs.length ? rs.map((p, i) => `<li><button type="button" data-i="${i}">${esc(p.name)}<small> · ${esc(p.sub)}</small></button></li>`).join('') : '<li class="muted">Sin resultados</li>';
          res.querySelectorAll('button').forEach(b => b.onclick = () => pick(rs[b.dataset.i]));
        } catch { if (my === seq && document.activeElement === inp) res.innerHTML = '<li class="muted">No se pudo buscar</li>'; }
      }, 350);
    });
    sel['_' + k] = async () => { // si escribió y no eligió de la lista, se toma el primer resultado
      const q = inp.value.trim();
      if (q.length < 2) return null;
      clearTimeout(tmo); seq++; // la búsqueda en curso ya no debe abrir la lista
      const rs = await geoSearch(q).catch(() => { throw new Error('No se pudo buscar la ciudad. Probá de nuevo en un rato.'); });
      if (rs[0]) pick(rs[0]);
      return rs[0] || null;
    };
  }
  $('#tGo').onclick = async () => {
    try {
      for (const k of ['from', 'to']) if (!sel[k] && !(await sel['_' + k]())) throw new Error(`No encontré ${k === 'from' ? 'el origen' : 'el destino'}: escribí una ciudad y elegila de la lista.`);
      const depMs = new Date($('#tDep').value).getTime();
      if (!isFinite(depMs)) throw new Error('Elegí el día y la hora de salida.');
      if (depMs < new Date().setHours(0, 0, 0, 0)) throw new Error('Esa fecha ya pasó. Elegí una salida de hoy en adelante.');
      const pt = async p => p.gps ? { name: (gpsName.name || 'Mi ubicación'), ...(gpsCoords || await getGPS()) } : p;
      const from = await pt(sel.from), to = await pt(sel.to);
      if (distKm(from.lat, from.lon, to.lat, to.lon) < 3) throw new Error('El origen y el destino son el mismo lugar.');
      trip = { from: { name: from.name, lat: from.lat, lon: from.lon }, to: { name: to.name, lat: to.lat, lon: to.lon }, dep: depMs };
      ls.set(LS_TRIP, trip);
      await runTrip();
    } catch (e) { $('#tOut').innerHTML = `<section class="card"><p>${esc(e.message || e)}</p></section>`; }
  };
  if (trip?.from && trip?.to) { trip.dep = dep; runTrip(); }
}

// Reintenta hasta 2 veces ante cortes de red, 429 o errores del servidor (un 4xx es definitivo)
async function getRetry(url, tries = 3) {
  for (let i = 1; ; i++) {
    try { return await getJSON(url); } catch (e) {
      if (i >= tries || (/^HTTP 4/.test(e.message) && e.message !== 'HTTP 429')) throw e;
      await new Promise(r => setTimeout(r, 800 * i));
    }
  }
}

// Ciudades de Argentina y países vecinos (para viajes a Chile, Uruguay, etc.); primero las de Argentina
const NEAR_CC = ['AR', 'CL', 'UY', 'PY', 'BO', 'BR'];
async function geoSearch(q) {
  const j = await getRetry(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=20&language=es&format=json`);
  return (j.results || []).filter(r => NEAR_CC.includes(r.country_code)).sort((a, b) => (a.country_code !== 'AR') - (b.country_code !== 'AR')).slice(0, 8)
    .map(r => ({ name: r.name, sub: [r.admin2, r.admin1, r.country_code !== 'AR' ? r.country : ''].filter(Boolean).join(', '), lat: r.latitude, lon: r.longitude }));
}

/* ---------- Ruta y pronóstico ---------- */
async function runTrip() {
  const out = $('#tOut');
  out.innerHTML = '<p class="muted center">Armando la ruta…</p>';
  const { from, to } = trip;
  let route;
  try {
    const j = await getRetry(`https://router.project-osrm.org/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}?overview=full&geometries=geojson&annotations=duration,distance`);
    route = j.routes?.[0];
    if (!route) throw 0;
  } catch { out.innerHTML = '<section class="card"><p>No se pudo armar la ruta. Probá de nuevo en un rato.</p></section>'; return; }
  // Puntos cada ~1/12 del recorrido (entre 15 y 40 km), con distancia y tiempo acumulados
  const C = route.geometry.coordinates, A = route.legs[0].annotation, km = [0], sec = [0];
  for (let i = 0; i < A.distance.length; i++) { km.push(km[i] + A.distance[i] / 1000); sec.push(sec[i] + A.duration[i]); }
  const total = km[km.length - 1], step = Math.min(40, Math.max(15, total / 12)), pts = [];
  for (let i = 0, next = 0; i < C.length; i++) if (km[i] >= next || i === C.length - 1) { pts.push({ i, lat: C[i][1], lon: C[i][0], km: km[i], s: sec[i] }); next = km[i] + step; }
  if (pts.length > 1 && pts[pts.length - 1].km - pts[pts.length - 2].km < step / 3) pts.splice(pts.length - 2, 1);
  out.innerHTML = '<p class="muted center">Buscando el pronóstico en la ruta…</p>';
  const days = Math.min(7, Math.ceil((trip.dep + 3 * 36e5 + route.duration * 1e3 - Date.now()) / 864e5) + 1);
  const h = 'temperature_2m,precipitation_probability,precipitation,weather_code,wind_gusts_10m,cape,lifted_index,freezing_level_height,is_day';
  let fc, smn = null, ray = null;
  try {
    const [f, s, r] = await Promise.allSettled([
      getRetry(`https://api.open-meteo.com/v1/forecast?latitude=${pts.map(p => p.lat.toFixed(3)).join(',')}&longitude=${pts.map(p => p.lon.toFixed(3)).join(',')}&hourly=${h}&timeformat=unixtime&timezone=auto&forecast_days=${Math.max(1, days)}`),
      getSMN(), getRayos()]);
    if (f.status !== 'fulfilled') throw 0;
    fc = Array.isArray(f.value) ? f.value : [f.value];
    if (s.status === 'fulfilled') smn = s.value;
    if (r.status === 'fulfilled') ray = r.value;
  } catch { out.innerHTML = '<section class="card"><p>No se pudo leer el pronóstico. Probá de nuevo en un rato.</p></section>'; return; }
  tripData = { route, pts, fc, smn, ray, C };
  renderTrip();
}

// Cómo está cada punto si salís a la hora `dep`
function evalTrip(dep) {
  const { pts, fc, smn, ray } = tripData, now = Date.now();
  return pts.map((p, k) => {
    const eta = dep + p.s * 1e3, H = fc[k].hourly, i = Math.max(0, Math.min(H.time.length - 1, Math.round((eta / 1e3 - H.time[0]) / 3600)));
    const x = { wc: H.weather_code[i], temp: H.temperature_2m[i], pp: H.precipitation_probability[i], mm: H.precipitation[i], gust: H.wind_gusts_10m[i], cape: H.cape?.[i], li: H.lifted_index?.[i], fl: H.freezing_level_height?.[i], day: H.is_day?.[i] ?? 1 };
    const off = eta / 1e3 > H.time[H.time.length - 1] + 3600;
    const out = { ...p, eta, x, hail: off ? 0 : hailLevel(x), storm: off ? 0 : stormLevel(x), wind: off ? 0 : windLevel(x.gust ?? 0), alerts: [], ray: null, off };
    // Alertas del SMN vigentes en ese punto a esa hora
    for (const a of smn?.alerts || []) {
      if (!a.polygons?.length || isAdv(a)) continue;
      const on = a.onset ? Date.parse(a.onset) : 0, ex = a.expires ? Date.parse(a.expires) : on + 864e5;
      if (eta < on - 18e5 || eta > ex) continue;
      if (a.polygons.some(pg => inPoly(p.lat, p.lon, pg))) out.alerts.push(a);
    }
    // Rayos ahora cerca de la ruta (solo para el tramo de la próxima hora)
    if (ray && eta - now <= 36e5 && eta >= now - 18e5) {
      const r = rayosNear(raySub(ray, p.lat, p.lon), p.lat, p.lon);
      if (r.age <= 20 && r.near && r.near.km <= 15) out.ray = r;
    }
    const al = Math.max(0, ...out.alerts.map(a => a.kind === 'acp' ? 3 : a.level || 1));
    out.lvl = Math.max(out.hail, out.storm, out.wind, al, out.ray ? Math.max(1, r_lvl(out.ray)) : 0);
    return out;
  });
}
const r_lvl = r => r.lvl || 0;

/* ---------- Nombres de los puntos (localidad más cercana, con caché) ---------- */
async function fillTripNames() {
  const els = [...document.querySelectorAll('.tn[data-k]')], cache = ls.get(LS_TN, {});
  for (const key of new Set(els.map(e => e.dataset.k))) {
    let n = cache[key];
    if (n === undefined) {
      try {
        const [lat, lon] = key.split(',');
        const j = await getJSON(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=es`);
        n = (j.locality || j.city || '').replace(/^(Departamento|Partido|Municipio)( de)? /i, '');
        cache[key] = n; ls.set(LS_TN, cache);
      } catch { continue; }
    }
    if (n) els.filter(e => e.dataset.k === key).forEach(e => e.textContent = n);
  }
}
const tnKey = p => p.lat.toFixed(2) + ',' + p.lon.toFixed(2);
const tnSpan = (p, fb) => { const n = ls.get(LS_TN, {})[tnKey(p)]; return `<span class="tn" data-k="${tnKey(p)}">${esc(n || fb)}</span>`; };

/* ---------- Pantalla ---------- */
function riskLine(e) {
  const out = [];
  if (e.off) return out;
  if (e.hail) out.push(`granizo: ${LVL[e.hail].toLowerCase()}`);
  if (e.storm) out.push(`tormenta: ${LVL[e.storm].toLowerCase()}`);
  if (e.x.pp >= 30 && !e.storm) out.push(`lluvia ${e.x.pp}%`);
  if ((e.x.gust ?? 0) >= 40) out.push(`ráfagas ${Math.round(e.x.gust)} km/h`);
  return out;
}
function renderTrip(dep = trip.dep) {
  trip.dep = dep; ls.set(LS_TRIP, trip);
  const { route, pts, C } = tripData, ev = evalTrip(dep), last = ev[ev.length - 1];
  const worst = ev.reduce((m, e) => e.lvl > m.lvl ? e : m, ev[0]);
  const dur = route.duration / 60, durTxt = dur >= 60 ? `${Math.floor(dur / 60)} h ${String(Math.round(dur % 60)).padStart(2, '0')} min` : `${Math.round(dur)} min`;
  const fb = (p, k) => k === 0 ? trip.from.name : k === ev.length - 1 ? trip.to.name : `km ${Math.round(p.km)}`;
  const wi = ev.indexOf(worst);
  const what = [[worst.hail, 'granizo'], [worst.storm, 'tormenta'], [worst.wind, 'ráfagas fuertes']].reduce((m, x) => x[0] > m[0] ? x : m, [0, '']);
  const offs = ev.filter(e => e.off).length, allOff = offs === ev.length;
  const head = allOff ? 'Todavía no hay pronóstico para este viaje'
    : worst.lvl === 0 ? (offs ? 'Sin riesgos a la vista en el tramo con pronóstico' : 'Sin riesgos a la vista en la ruta')
    : (what[0] >= worst.lvl ? `Riesgo ${LVL[what[0]].toLowerCase()} de ${what[1]}` : worst.alerts.length ? 'Alerta del SMN' : 'Rayos ahora') + ` cerca de ${tnSpan(worst, fb(worst, wi))} a las ${hhmm(worst.eta)}`;
  // Comparación de horarios de salida: -3 h a +3 h
  const opts = [];
  for (let o = -3; o <= 3; o++) {
    const d = dep + o * 36e5;
    if (d < Date.now() - 18e5) continue;
    const e2 = evalTrip(d);
    if (e2.some(e => e.off)) continue;
    opts.push({ d, lvl: Math.max(...e2.map(e => e.lvl)), o });
  }
  const best = opts.reduce((m, x) => x.lvl < m.lvl || (x.lvl === m.lvl && Math.abs(x.o) < Math.abs(m.o)) ? x : m, opts[0] || { lvl: 9, o: 9 });
  const tip = best && best.lvl < worst.lvl ? `Si salís ${best.o < 0 ? Math.abs(best.o) + ' h antes' : best.o + ' h después'} (${hhmm(best.d)} h), el riesgo en la ruta baja de ${LVL[worst.lvl].toLowerCase()} a ${LVL[best.lvl].toLowerCase()}.` : worst.lvl ? 'Cambiar el horario de salida no mejora mucho: es el mejor momento dentro de ±3 h.' : '';
  $('#tOut').innerHTML = `
  <section class="card trip-sum lvl-${worst.lvl}"${allOff ? ' style="border-left-color:#9ca3af"' : ''}>
    <div class="ts-route"><b>${esc(trip.from.name)}</b> → <b>${esc(trip.to.name)}</b></div>
    <div class="muted small">${Math.round(route.distance / 1000)} km · ${durTxt} · salida ${whenTxt(dep)} · llegada ${hhmm(last.eta)} h</div>
    ${offs ? `<div class="small t-2" style="margin-top:6px"><b>${allOff ? 'El pronóstico llega hasta 7 días. Volvé a consultar más cerca de la fecha.' : 'El pronóstico todavía no llega a la hora de paso del último tramo: esos puntos figuran sin datos.'}</b></div>` : ''}
    <div class="ts-head"><span class="dot2" style="background:${allOff ? '#9ca3af' : `var(${LVC[worst.lvl]})`}"></span><span>${head}</span></div>
  </section>
  <section class="card"><div id="tMap" class="tmap"></div>
    <div class="tleg muted small"><span><i style="background:var(--ok)"></i>Sin riesgo</span><span><i style="background:var(--low)"></i>Bajo</span><span><i style="background:var(--mid)"></i>Moderado</span><span><i style="background:var(--high)"></i>Alto</span></div></section>
  <section class="card"><h3>¿A qué hora conviene salir?</h3>
    <div class="deps">${opts.map(x => `<button class="dep ${x.d === dep ? 'on' : ''}" data-d="${x.d}"><span>${hhmm(x.d)}</span><i style="background:var(${LVC[x.lvl]})"></i><small>${LVL[x.lvl]}</small></button>`).join('')}</div>
    ${tip ? `<p class="small t-0"><b>${tip}</b></p>` : ''}
  </section>
  <section class="card"><h3>En el camino</h3>
    <ol class="tline">${ev.map((e, k) => {
      const rl = riskLine(e), al = e.alerts.map(a => `<span class="badge ${a.kind === 'acp' ? 'b-3' : 'b-' + (a.level || 1)}">${a.kind === 'acp' ? 'Aviso a muy corto plazo' : 'Alerta ' + (SMN_LVL[a.level] || '').toLowerCase()} · ${esc(capS(norm(a.event || '')))}</span>`).join(' ');
      return `<li class="tp"><span class="tt">${hhmm(e.eta)}</span><span class="td" style="background:${e.off ? '#9ca3af' : `var(${LVC[e.lvl]})`}"></span>
        <div class="tb"><div><b>${tnSpan(e, fb(e, k))}</b> <span class="muted small">· km ${Math.round(e.km)}</span></div>
        ${e.off ? '<div class="small muted">Sin pronóstico para esa hora todavía</div>' : ''}<div class="small" ${e.off ? 'hidden' : ''}>${wxIcon(e.x.wc, e.x.day, 18)} ${WMO[e.x.wc] || ''} · ${Math.round(e.x.temp)}°${rl.length ? ` · <b class="${Math.max(e.hail, e.storm, e.wind) ? 't-' + Math.max(e.hail, e.storm, e.wind) : ''}">${rl.join(' · ')}</b>` : ''}</div>
        ${al ? `<div class="tal">${al}</div>` : ''}${e.ray ? `<div class="small t-3"><b>⚡ Rayos ahora ${distTxt(e.ray.near)}</b></div>` : ''}</div></li>`;
    }).join('')}</ol>
    <p class="muted small">Pronóstico de Open-Meteo para la hora en que pasarías por cada punto, con las alertas del SMN y los rayos del satélite. Ruta: OSRM. Es orientativo: las tormentas de la tarde pueden adelantarse o moverse.</p>
  </section>`;
  document.querySelectorAll('.dep').forEach(b => b.onclick = () => { $('#tDep').value = localInput(+b.dataset.d); renderTrip(+b.dataset.d); });
  drawMap(ev, C);
  fillTripNames();
}

/* ---------- Mapa (Leaflet, cargado solo al usar Viaje) ---------- */
function loadLeaflet() {
  if (window.L) return Promise.resolve();
  return leafletP ||= new Promise((ok, ko) => {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'lib/leaflet/leaflet.css'; document.head.appendChild(l);
    const s = document.createElement('script'); s.src = 'lib/leaflet/leaflet.js'; s.onload = ok; s.onerror = ko; document.head.appendChild(s);
  });
}
async function drawMap(ev, C) {
  try { await loadLeaflet(); } catch { $('#tMap').innerHTML = '<p class="muted small center">No se pudo cargar el mapa.</p>'; return; }
  if (tripMap) { tripMap.remove(); tripMap = null; }
  tripMap = L.map('tMap', { zoomControl: false, attributionControl: true });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 14, attribution: '© OpenStreetMap' }).addTo(tripMap);
  const col = l => cssv(LVC[l]) || ['#15803d', '#eab308', '#f97316', '#dc2626'][l];
  const ll = C.map(c => [c[1], c[0]]);
  L.polyline(ll, { color: '#000', weight: 9, opacity: .25 }).addTo(tripMap);
  for (let k = 0; k < ev.length - 1; k++) {
    const seg = ll.slice(ev[k].i, ev[k + 1].i + 1);
    L.polyline(seg, { color: ev[k].off || ev[k + 1].off ? '#9ca3af' : col(Math.max(ev[k].lvl, ev[k + 1].lvl)), weight: 6, opacity: .95 }).addTo(tripMap);
  }
  ev.forEach((e, k) => L.circleMarker([e.lat, e.lon], { radius: k === 0 || k === ev.length - 1 ? 7 : 5, color: '#fff', weight: 2, fillColor: e.off ? '#9ca3af' : col(e.lvl), fillOpacity: 1 })
    .bindTooltip(`${hhmm(e.eta)} · ${e.off ? 'Sin pronóstico todavía' : WMO[e.x.wc] || ''}${riskLine(e).length ? ' · ' + riskLine(e).join(', ') : ''}`).addTo(tripMap));
  tripMap.fitBounds(L.latLngBounds(ll), { padding: [18, 18] });
}

setTab(ls.get(LS_TAB, 'clima'));

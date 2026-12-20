"""Auditoría de la solapa Viaje en el sitio publicado (o en prueba/site si SITE=local)."""
import json, os, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright
URL = 'https://ehluka.github.io/atento-clima/'
if os.environ.get('SITE') == 'local':
    srv = subprocess.Popen(['python3', '-m', 'http.server', '8765', '-d', 'prueba/site'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1); URL = 'http://localhost:8765/'
CASES = [  # nombre, desde, hasta, horas desde ahora, acción especial
    ('mza_sanrafael', 'Mendoza', 'San Rafael', 2, None), ('mza_bsas', 'Mendoza', 'Buenos Aires', 1, None),
    ('mza_lujan', 'Mendoza', 'Luján de Cuyo', 1, None), ('igual', 'Mendoza', 'Mendoza', 1, None),
    ('5dias', 'San Luis', 'Mendoza', 24 * 5 + 20, None), ('pasado', 'San Luis', 'Mendoza', -1, None),
    ('sin_elegir', 'San Luis', 'Mendoza', 1, 'noclick'), ('chile', 'Mendoza', 'Santiago', 1, None), ('fecha_vacia', 'San Luis', 'Mendoza', 1, 'nodate'), ('6dias', 'Mendoza', 'Buenos Aires', 24 * 6 + 6, None)]
def pick(pg, inp, res, name, click=True):
    pg.fill(inp, name)
    try: pg.wait_for_selector(f'{res} button:has(small)', timeout=20000)
    except Exception: return pg.inner_text(res).replace('\n', ' / ')[:120] or '(sin lista)'
    txt = pg.inner_text(res).replace('\n', ' / ')[:160]
    if click: pg.locator(f'{res} button:has(small)').first.click()
    return txt
with sync_playwright() as p:
    for bname, bt, dev in (('webkit', p.webkit, p.devices['iPhone 13']), ('chromium', p.chromium, None)):
        b = bt.launch()
        for name, a, z, hrs, act in (CASES if bname == 'chromium' else CASES[:3]):
          try:
              ctx = b.new_context(**(dev or dict(viewport=dict(width=390, height=844))), locale='es-AR', timezone_id='America/Argentina/Buenos_Aires',
                                  geolocation=dict(latitude=-32.89, longitude=-68.83), permissions=['geolocation'])
              ctx.add_init_script("localStorage.setItem('ac.tab', JSON.stringify('viaje'))")
              pg = ctx.new_page(); logs = []
              pg.on('pageerror', lambda e: logs.append('PAGEERR ' + str(e)[:200]))
              pg.on('response', lambda r: ('open-meteo' in r.url or 'osrm' in r.url) and r.status != 200 and logs.append(f'HTTP {r.status} {r.url[:70]} {r.text()[:120] if r.status < 500 else ""}'))
              pg.goto(URL); pg.wait_for_selector('#tFrom', timeout=20000)
              la = pick(pg, '#tFrom', '#tFromR', a); lz = pick(pg, '#tTo', '#tToR', z, act != 'noclick')
              if act == 'noclick': pg.keyboard.press('Escape')
              if act == 'nodate': pg.evaluate("document.querySelector('#tDep').value = ''")
              else: pg.evaluate(f"document.querySelector('#tDep').value = localInput(Math.ceil(Date.now() / 36e5) * 36e5 + {hrs} * 36e5)")
              t0 = time.time(); pg.click('#tGo')
              try: pg.wait_for_function("document.querySelector('#tOut') && !/Armando|Buscando/.test(document.querySelector('#tOut').innerText) && document.querySelector('#tOut').innerText.length > 5", timeout=45000)
              except Exception: pass
              pg.wait_for_timeout(2500)
              out = pg.inner_text('#tOut').replace('\n', ' | ')
              info = pg.evaluate("tripData && document.querySelector('.tline') ? {pts: tripData.pts.length, km: Math.round(tripData.route.distance/1000), min: Math.round(tripData.route.duration/60), offs: evalTrip(trip.dep).filter(e => e.off).length, first: tripData.pts[0], fc0: tripData.fc[3] && {t0: tripData.fc[3].hourly.time[0], n: tripData.fc[3].hourly.time.length}} : null")
              print(f'== {bname} · {name} ({time.time() - t0:.1f} s)\n  desde: {la[:90]}\n  hasta: {lz[:90]}\n  info: {info}\n  salida: {out[:420]}\n  errores: {logs}')
              if name in ('mza_sanrafael', 'mza_bsas') and bname == 'chromium':
                  pg.screenshot(path=f'prueba/au_{name}.png', full_page=True)
                  # Verificación del pronóstico: punto del medio, hora de paso vs consulta directa a Open-Meteo
                  chk = pg.evaluate("""(() => { const ev = evalTrip(trip.dep), k = Math.floor(ev.length / 2), e = ev[k];
                    return { lat: e.lat, lon: e.lon, eta: e.eta, wc: e.x.wc, temp: e.x.temp, pp: e.x.pp }; })()""")
                  u = f"https://api.open-meteo.com/v1/forecast?latitude={chk['lat']:.3f}&longitude={chk['lon']:.3f}&hourly=temperature_2m,precipitation_probability,weather_code&timeformat=unixtime&timezone=auto&forecast_days=7"
                  H = json.load(urllib.request.urlopen(u))['hourly']; i = min(range(len(H['time'])), key=lambda j: abs(H['time'][j] - chk['eta'] / 1000))
                  print(f"  verificación punto medio: app wc={chk['wc']} temp={chk['temp']} pp={chk['pp']} | directo {time.strftime('%d/%m %H:%M', time.gmtime(H['time'][i] - 3*3600))} wc={H['weather_code'][i]} temp={H['temperature_2m'][i]} pp={H['precipitation_probability'][i]}")
              ctx.close()
          except Exception as ex: print('  FALLÓ EL CASO', name, str(ex)[:200])
        b.close()

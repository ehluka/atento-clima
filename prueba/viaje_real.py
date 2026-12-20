"""Prueba la solapa Viaje (prueba/site) con ruta (OSRM), pronóstico (Open-Meteo), alertas y mapa reales."""
import os, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright
os.makedirs('prueba/site/data', exist_ok=True)
for f in ('alerts.json', 'rayos.json'):
    try: open('prueba/site/data/' + f, 'wb').write(urllib.request.urlopen('https://ehluka.github.io/atento-clima/data/%s?t=%d' % (f, time.time())).read())
    except Exception as e: print('sin', f, e)
srv = subprocess.Popen(['python3', '-m', 'http.server', '8765', '-d', 'prueba/site'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
TRIPS = [('San Luis', 'Juan', 'Mendoza', 'Capital', 'sl_mza'), ('Mendoza', 'Capital', 'San Rafael', 'San Rafael', 'mza_sr')]
with sync_playwright() as p:
    b = p.chromium.launch()
    for a, ah, z, zh, tag in TRIPS:
        for theme in ('light', 'dark'):
            ctx = b.new_context(locale='es-AR', timezone_id='America/Argentina/Buenos_Aires', viewport=dict(width=390, height=844), device_scale_factor=2, service_workers='block', color_scheme=theme,
                                geolocation=dict(latitude=-33.30, longitude=-66.34), permissions=['geolocation'])
            ctx.add_init_script("localStorage.setItem('ac.tab', JSON.stringify('viaje'))")
            pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
            pg.goto('http://localhost:8765/'); pg.wait_for_selector('#tFrom')
            for inp, res, name in (('#tFrom', '#tFromR', a), ('#tTo', '#tToR', z)):
                pg.fill(inp, name); pg.wait_for_selector(f'{res} button:has(small)', timeout=20000)
                print(' ', name, '→', pg.inner_text(res).replace('\n', ' / ')[:200]); pg.locator(f'{res} button:has(small)').first.click()
            pg.evaluate("document.querySelector('#tDep').value = localInput(Math.ceil(Date.now() / 36e5) * 36e5 + 2 * 36e5)")
            pg.click('#tGo')
            try: pg.wait_for_selector('.tline', timeout=40000)
            except Exception: print(tag, 'SIN RESULTADO', pg.inner_text('#tOut')[:300], errs); ctx.close(); continue
            pg.wait_for_timeout(5000)
            pg.screenshot(path=f'prueba/vj_{tag}_{theme}.png', full_page=True)
            if theme == 'light': print(tag, '|', pg.inner_text('.trip-sum').replace('\n', ' | '), '\n  horarios:', pg.inner_text('.deps').replace('\n', ' '), '\n  ruta:', pg.inner_text('.tline').replace('\n', ' ')[:900], '\n  errores:', errs)
            ctx.close()
    b.close()
srv.terminate()

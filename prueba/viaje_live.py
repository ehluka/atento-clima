"""Prueba la solapa Viaje en el sitio publicado, con WebKit (como iPhone) y Chromium."""
import sys
from playwright.sync_api import sync_playwright
URL = 'https://ehluka.github.io/atento-clima/'
with sync_playwright() as p:
    for name, bt, dev in (('webkit-iphone', p.webkit, p.devices['iPhone 13']), ('chromium', p.chromium, None)):
        b = bt.launch()
        opts = dict(dev or dict(viewport=dict(width=390, height=844)))
        ctx = b.new_context(**opts, locale='es-AR', timezone_id='America/Argentina/Buenos_Aires', geolocation=dict(latitude=-33.00, longitude=-68.87), permissions=['geolocation'])
        pg = ctx.new_page(); logs = []
        pg.on('pageerror', lambda e: logs.append('PAGEERR ' + str(e)))
        pg.on('console', lambda m: logs.append(f'{m.type}: {m.text}'[:200]))
        pg.on('requestfailed', lambda r: logs.append('FAIL ' + r.url[:120] + ' ' + str(r.failure)))
        pg.goto(URL); pg.wait_for_timeout(3000)
        print(f'== {name}: pestañas:', pg.locator('.tabs').count(), '| viaje.js:', pg.evaluate('typeof runTrip'))
        try:
            pg.click('.tabs button[data-tab=viaje]'); pg.wait_for_timeout(800)
            print('  tab:', pg.evaluate('document.body.dataset.tab'), '| form:', pg.locator('#tFrom').count())
            # 1) Mi ubicación -> Mendoza
            pg.click('#tFrom'); pg.wait_for_timeout(500)
            print('  lista al tocar:', pg.inner_text('#tFromR').replace('\n', ' / ')[:200])
            pg.locator('#tFromR button').first.click(); pg.wait_for_timeout(300)
            pg.fill('#tTo', 'San Luis'); pg.wait_for_selector('#tToR button:has(small)', timeout=15000)
            pg.locator('#tToR button:has(small)').first.click()
            pg.click('#tGo'); pg.wait_for_timeout(15000)
            print('  resultado:', pg.inner_text('#tOut').replace('\n', ' | ')[:400])
        except Exception as e:
            print('  ERROR', str(e)[:300])
        print('  logs:', [l for l in logs if 'goatcounter' not in l][:15])
        pg.screenshot(path=f'prueba/live_{name}.png', full_page=True)
        b.close()
# rerun
# rerun2

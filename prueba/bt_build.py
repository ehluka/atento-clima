"""Backtest: baja los rayos GOES-19 (GLM) de tormentas pasadas y guarda rayos por minuto en una grilla de 0,02°."""
import gzip, io, json, os, re, sys, time, urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
B = "https://noaa-goes19.s3.amazonaws.com"; UA = {"User-Agent": "AtentoClima/1.0"}
LAT0, LAT1, LON0, LON1 = -38.0, -28.0, -71.0, -61.0
EVENTS = {  # nombre: (inicio UTC, fin UTC) — incluye 40 min antes y 2 h después para la verdad
    "sl_19nov": ("2026-11-19T07:00", "2026-11-19T13:30"),
    "mza_15nov": ("2026-11-15T20:30", "2026-11-16T04:00"),
    "sl_08dic": ("2026-12-08T12:30", "2026-12-08T16:50"),
    "cuyo_16nov": ("2026-11-16T17:00", "2026-11-17T01:00"),
    "cuyo_07dic": ("2026-12-07T17:00", "2026-12-08T01:00"),
}
def get(u, tries=4):
    for n in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=40) as r: return r.read()
        except Exception:
            if n == tries - 1: raise
            time.sleep(2 * (n + 1))
def kmin(k): return int(datetime.strptime(re.search(r"_s(\d{13})", k).group(1), "%Y%j%H%M%S").replace(tzinfo=timezone.utc).timestamp() // 60)
def var(f, name):
    v = f[name]; a = v[:].astype("float64"); sf, ao = v.attrs.get("scale_factor"), v.attrs.get("add_offset")
    if sf is not None: a = a * float(sf.ravel()[0]) + (float(ao.ravel()[0]) if ao is not None else 0.0)
    return a
def one(k):
    import h5py
    with h5py.File(io.BytesIO(get(f"{B}/{k}")), "r") as f: la, lo = var(f, "flash_lat"), var(f, "flash_lon")
    m = (la >= LAT0) & (la <= LAT1) & (lo >= LON0) & (lo <= LON1)
    return kmin(k), [(int(round(a * 50)) * 2, int(round(b * 50)) * 2) for a, b in zip(la[m], lo[m])]
os.makedirs("prueba/bt", exist_ok=True)
for name, (a, b) in EVENTS.items():
    out = f"prueba/bt/{name}.json.gz"
    if os.path.exists(out): print(name, "ya estaba"); continue
    t0 = datetime.fromisoformat(a).replace(tzinfo=timezone.utc); t1 = datetime.fromisoformat(b).replace(tzinfo=timezone.utc)
    keys, h = [], t0.replace(minute=0)
    while h <= t1:
        x = get(f"{B}/?list-type=2&prefix=GLM-L2-LCFA/{h:%Y}/{h:%j}/{h:%H}/").decode(); keys += re.findall(r"<Key>([^<]+)</Key>", x); h += timedelta(hours=1)
    m0, m1 = int(t0.timestamp() // 60), int(t1.timestamp() // 60)
    keys = [k for k in keys if m0 <= kmin(k) <= m1]
    c, err, st = Counter(), 0, time.time()
    with ThreadPoolExecutor(32) as ex:
        for fu in [ex.submit(one, k) for k in keys]:
            try: m, pts = fu.result()
            except Exception: err += 1; continue
            for p, n in Counter(pts).items(): c[(m, p[0], p[1])] += n
    json.dump({"m0": m0, "m1": m1, "f": [[m, la, lo, n] for (m, la, lo), n in sorted(c.items())]}, gzip.open(out, "wt"))
    print(f"{name}: {len(keys)} archivos ({err} con error), {sum(c.values())} rayos, {time.time() - st:.0f} s")

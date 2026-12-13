"""Qué devuelve el servicio de nombres para puntos reales (para elegir el nombre más preciso)."""
import json, urllib.request
P = [('Luján ciudad', -33.04, -68.88), ('Chacras de Coria', -33.00, -68.87), ('Perdriel', -33.08, -68.88), ('Carrodilla', -32.97, -68.85),
     ('Potrerillos', -32.96, -69.20), ('Guaymallén', -32.89, -68.79), ('San Luis', -33.30, -66.34), ('Juana Koslay', -33.29, -66.25), ('Villa Nueva', -32.90, -68.78)]
for n, la, lo in P:
    j = json.load(urllib.request.urlopen(f"https://api.bigdatacloud.net/data/reverse-geocode-client?latitude={la}&longitude={lo}&localityLanguage=es", timeout=20))
    adm = [(a.get('adminLevel'), a.get('name')) for a in j.get('localityInfo', {}).get('administrative', [])]
    inf = [(i.get('description'), i.get('name')) for i in j.get('localityInfo', {}).get('informative', [])]
    print(f"{n}: city={j.get('city')!r} locality={j.get('locality')!r}\n  adm={adm}\n  inf={inf[:8]}")

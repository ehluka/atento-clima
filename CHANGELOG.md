# Historial de versiones — Atento Clima

App: https://ehluka.github.io/atento-clima/ · Repo: https://github.com/ehluka/atento-clima

## v1.18.2 — 26/12/2026
- Viaje sin pronóstico: con todos los puntos fuera del pronóstico el titular decía "Sin riesgos a la vista" en verde. Ahora "Todavía no hay pronóstico para este viaje" en gris; si falta solo un tramo, "Sin riesgos a la vista en el tramo con pronóstico". El globo del mapa tampoco muestra clima en esos puntos.
- Fecha de salida anterior a hoy: avisa "Esa fecha ya pasó" (antes mostraba el clima de hoy como si fuera de ese día).
- Buscador: una búsqueda en curso ya no vuelve a abrir la lista después de salir del campo o tocar "Ver el clima en la ruta".

## v1.18.1 — 26/12/2026
- Viaje, arreglos de la auditoría del 20/12: los puntos cuya hora de paso queda fuera del pronóstico salen en gris ("Sin pronóstico para esa hora todavía") con aviso arriba; antes mostraban datos de otra hora.
- Buscador: suma Chile, Uruguay, Paraguay, Bolivia y Brasil (primero Argentina); si no se elige de la lista toma el primer resultado; la lista se cierra al salir del campo o con Escape; una búsqueda vieja ya no pisa a la nueva.
- Avisos claros si origen y destino son el mismo lugar o falta la hora de salida. Texto "granizo: bajo · tormenta: moderado".
- `getRetry`: ruta, pronóstico y buscador reintentan hasta 2 veces ante cortes de red, 429 o errores 5xx.

## v1.18 — 20/12/2026
- Solapa "Viaje" (`viaje.js`): origen/destino (búsqueda de Open-Meteo, "Mi ubicación" y lugares guardados) y hora de salida. Ruta con OSRM (servidor público, con tiempo por tramo); puntos cada ~1/12 del recorrido (15–40 km); pronóstico por hora de Open-Meteo para todos los puntos en una sola consulta, a la hora estimada de paso. Riesgo por punto = máx(granizo, tormenta, viento, alerta SMN vigente a esa hora, rayos ahora a ≤15 km si pasás en la próxima hora).
- Mapa con Leaflet 1.9.4 (incluido en `lib/leaflet`, se carga solo al usar Viaje) y teselas de OpenStreetMap; ruta pintada por nivel; en modo oscuro las teselas se oscurecen con filtro.
- Comparación de horarios de salida (−3 h a +3 h) y sugerencia del más cercano con menor riesgo. Línea de tiempo con localidad (servicio de nombres, con caché), clima, temperatura y riesgos.
- Probado con datos reales (San Luis → Mendoza, 20/12) en modo claro y oscuro.
- Corrección (mismo día): el workflow de Pages copiaba una lista fija de archivos y no publicaba `viaje.js` ni `lib/` (la solapa no respondía). Agregados a la lista.

## v1.17.4 — 12/12/2026
- Nombre del GPS: se usa la localidad (`locality`, ej. Chacras de Coria, Perdriel, Villa Nueva) y aparte el departamento (`dep`, admin level 5) para el título ("Chacras de Coria, Luján de Cuyo") y para cruzar los avisos del SMN. Antes se mostraba el departamento y confundía con un lugar guardado del mismo nombre. La caché vieja sin `dep` se vuelve a pedir.

## v1.17.3 — 10/12/2026
- Proceso de datos: cada tanda arranca con la última copia buena de alerts.json (antes la primera descarga de cada tanda no tenía respaldo) y el índice del SMN se reintenta también ante 503/errores de red. Control de 24 h (08–09/12): el proceso se relanzó solo 3 veces sin huecos.

## v1.17.2 — 08/12/2026
- Avisos a muy corto plazo cercanos: si el polígono no cubre el lugar pero está a ≤15 km, o el aviso nombra el departamento (≤40 km), se muestra tarjeta naranja con distancia, figura en Alertas oficiales y sube tormenta/granizo a Moderado. Caso real 08/12 20:29: Santa Rosa y San Martín (Mendoza) nombradas en el aviso pero fuera del polígono.
- Titular con el rumbo: "Tormenta llegando desde el X" / "Tormenta encima de tu zona" cuando no hay otra cosa más importante.
- smn.py: el índice del SMN llegó mal formado (20:25) y se perdían todas las alertas comunes. Ahora reintenta 3 veces y, si falla, conserva las alertas de la última corrida buena (≤3 h; avisos a muy corto plazo ≤20 min), sin encadenar copias.

## v1.17.1 — 08/12/2026
- Aviso a muy corto plazo (ACP) del SMN ahora manda: tormenta → Alto, granizo → Alto si lo menciona (también la tarjeta de rayos si hay rayos a <20 km), ráfagas/viento → Moderado. "Alertas oficiales" lo lista (borde rojo) en vez de "Sin alertas vigentes". Caso real: 08/12 20:15, San Luis.

## v1.17 — 08/12/2026
- Rumbo de la tormenta (`stormTrack`): sigue el centro de los rayos de la tormenta más cercana cada 10 min (30–40 min hacia atrás), ajusta una recta y proyecta. Mensajes: encima / llegando / se mueve hacia tu zona / pasaría cerca / por ahora se aleja / casi quieta; flecha en el mapa. Descarta saltos entre tormentas (>120 km/h o recta que no ajusta) y rayos sueltos; el alcance considera el tamaño de la tormenta.
- Auditoría con backtest (5 tormentas reales de Cuyo, ~126.000 casos, código real de la app): "encima" acierta 90%; "se mueve hacia tu zona" → llegó en ≤45 min 47% (base 20%); hora exacta ±10 min solo ~20–25%, por eso no se muestran minutos; "se aleja" → igual llegó 10%.

## v1.16.1 — 08/12/2026
- El cron de GitHub casi dejó de disparar (3 a 8 h entre ejecuciones): el 08/12 los rayos llegaron a 399 min y las alertas SMN quedaron viejas ("No se pudieron leer"). Ahora `rayos-continuo.yml` se relanza solo al terminar (workflow_dispatch con GITHUB_TOKEN, permitido por GitHub), también trae las alertas SMN cada 10 min a la rama `datos`, y la app usa la copia más nueva sin error. El cron horario queda de respaldo.

## v1.16 — 19/11/2026
- Comparación en vivo con Piedra Libre (19/11 07:30, tormenta sobre San Luis): mismos datos (108 rayos en 5 min a <20 km, el más cercano a ~4 km), pero nosotros quedábamos en "moderado" y con datos de hace 5–10 min.
- Criterio rápido de rayos además del calibrado (10 km / 30 min): ≥30 rayos a <20 km en los últimos 5 min → moderado, ≥100 → alto; salto brusco en los últimos 10 min con rayos a <20 km → moderado. Con ≥100 y el más cercano a ≤10 km el titular dice "Tormenta fuerte encima de tu zona".
- Rayos a <20 km sin nivel: el titular dice "Rayos a unos N km: atento al cielo" en vez del pronóstico.
- Rayos siempre descargados frescos (sin caché por minuto) y refresco automático cada 3 min con la app abierta.

## v1.15.1 — 16/11/2026
- Resumen por día más corto (1–2 filas) y empieza con el significado del ícono en negrita (ej. "**Nublado.** Granizo bajo a las 23 h · ráfagas de 51 km/h.").

## v1.15 — 16/11/2026
- Rayos cada 5 min: el cron de GitHub se atrasaba hasta casi 3 h (la app mostraba "sin datos recientes, hace 147 min"). Nuevo workflow `rayos-continuo.yml`: queda corriendo ~5,5 h y publica `rayos.json` cada 5 min en la rama `datos` (un solo commit que se reemplaza); el cron horario solo lo relanza. La app lee esa copia (raw.githubusercontent.com) y la del sitio, y usa la más nueva.
- "Próximos días" desplegable: al tocar un día se ve un resumen armado con el pronóstico por hora (cielo, mín/máx, lluvia y franja horaria, tormentas, granizo, ráfagas, UV).
- Lugares: se saca "Departamento" del nombre del GPS, los chips se cortan con "…" y el botón "＋" pasa al principio (en Android quedaba fuera de pantalla).
- Zonas vecinas: se agrega la dirección ("A 6 km al noreste, Las Heras") y no se repite el nombre si es el mismo departamento del lugar.

## v1.14.1 — 15/11/2026
- Zonas vecinas con nombre: el aviso del SMN no trae el nombre de la zona, así que la app busca el departamento en la parte de la zona más cercana al lugar (5 km hacia adentro del borde) con el mismo servicio de nombres que usa para el GPS, y lo guarda para no repetir consultas. Ej. Ciudad de Mendoza: "A 7 km, Las Heras".

## v1.14 — 15/11/2026
- Comparada con Piedra Libre en 8 ciudades: las alertas del SMN coincidían, pero el titular y "Próximos días" seguían solo el pronóstico y contradecían la ficha de granizo (ej. San Rafael: titular "bajo", ficha "moderado"). Ahora el titular, el gráfico por hora y los próximos días suben con las alertas del SMN que mencionan granizo, igual que las fichas.
- Alertas en zonas vecinas: si una alerta del SMN no cubre el lugar pero su zona está a menos de 20 km, se lista aparte ("En zonas vecinas", con distancia y zona) y el titular lo menciona. No sube el nivel de riesgo.

## v1.13.1 — 14/11/2026
- Contador de visitas privado con GoatCounter (sin cookies ni datos personales; no cambia nada en pantalla).

## v1.13 — 14/11/2026
- Según la guía del SMN (Preguntas frecuentes del SAT): cada alerta muestra qué hacer según el color (amarillo "Informate", naranja "Preparate", rojo "Seguí las instrucciones oficiales"); en temperaturas extremas, el efecto en la salud.
- Advertencias (niebla, ceniza, polvo, humo): sin color, en violeta, y no suben el nivel de riesgo (antes salían como amarillo).

## v1.12 — 14/11/2026
- Alertas oficiales ordenadas: primero la vigente ("Vigente ahora"), después las próximas por fecha.
- Las fichas de riesgo (granizo, tormenta, viento) suben al nivel de las alertas del SMN de las próximas 24 h si son más altas que el pronóstico (amarillo = bajo, naranja = moderado, rojo = alto); granizo solo si la alerta lo menciona. La ficha indica "SMN · ahora" o la hora.

## v1.11 — 13/11/2026
- Nueva fila "Rayos cerca" (satélite GOES-19 de NOAA, sensor GLM): rayos a menos de 50 km en la última media hora, distancia del más cercano y nivel de granizo según los rayos a menos de 10 km (5 / 20 / 80). Niveles calibrados con 48 granizadas en aeropuertos de Cuyo y 900 tormentas sin granizo (2018-2026).
- Aviso de "salto brusco de rayos" (suele anticipar el granizo unos 25 min). Al tocar la fila se abre el detalle: mapa, rayos por minuto y cómo se calcula.
- Si hay rayos cerca, el titular de la cabecera lo avisa.
- Los rayos se actualizan en la publicación automática cada 5 min (scripts/rayos.py, con caché); si los datos tienen más de 20 min, la app avisa que no puede confirmar.
- Pie: fuentes con NOAA (GOES-19).
- Publicación más robusta: si el SMN frena las descargas, se publica lo que haya y el resto se baja en las corridas siguientes (antes podía trabar toda la publicación).
- Si el servidor responde con un error pasajero, la app instalada usa la copia guardada (antes podía verse sin estilos).

## v1.10 — 13/11/2026
- "Novedades" se abre en una ventana dentro de la app (antes llevaba a este archivo en el repo); texto pensado para el usuario.
- Pie sin links: fuentes como texto (Open-Meteo · SMN · USGS) y sin la frase de las alertas (el aviso ya está en la ficha de riesgo).

## v1.9 — 13/11/2026
- La tarjeta de alertas se titula "Alertas oficiales" con el subtítulo "Servicio Meteorológico Nacional (SMN)".

## v1.8 — 13/11/2026
- Niveles de granizo bien diferenciados: bajo en amarillo, moderado en naranja, alto en rojo (fichas, etiquetas y gráfico por hora), en modo claro y oscuro.
- Etiquetas amarillas y naranjas con texto oscuro para que se lean bien.
- "Por hora" también marca las horas con riesgo bajo (amarillo).

## v1.7 — 13/11/2026
- Modo claro más legible: fondo más marcado, fichas con sombra y borde, colores de nivel más oscuros (contraste 4,5 o más).
- Cabecera con degradé más oscuro para que el texto blanco se lea bien.
- Granizo resaltado: la ficha de granizo y las horas con riesgo llevan contorno naranja o rojo; etiquetas llenas en "Próximos días".
- "Próximos días" con columnas alineadas; íconos con contorno en modo claro; punto de alerta de la pestaña con aro blanco.

## v1.6 — 13/11/2026
- La pestaña de ubicación muestra el nombre del lugar (ej. "📍 Maipú") y la cabecera dice "Maipú, Mendoza · Ubicación actual" (fuente: BigDataCloud).
- Los lugares guardados muestran la localidad real en la cabecera.
- Con la provincia del GPS, también se reconocen alertas oficiales que vienen sin zona dibujada.

## v1.5 — 13/11/2026
- Botón de tema: automático (sigue al celular) / claro / oscuro. Recuerda la elección.

## v1.4 — 13/11/2026
- Cartel para instalar la app: botón "Instalar" en Android; pasos (Compartir → Agregar a inicio) en iPhone.

## v1.3 — 13/11/2026
- El buscador de lugares muestra solo localidades de Argentina.
- Probado y descartado: granizo con 3 modelos (GFS, ECMWF, ICON) y mapa de radar (RainViewer). Se quitaron porque confundían y no quedaban bien.

## v1.2 — 13/11/2026
- Avisos a muy corto plazo del SMN (tormenta en curso detectada por radar), destacados en rojo.
- Alertas del SMN actualizadas cada 5 min (antes 15).
- Corrección: el SMN publica las horas en UTC rotuladas como -03:00; las alertas se mostraban vigentes 3 h de más.
- Rediseño: íconos del clima propios y animados, cabecera con color según el cielo, paneles de riesgo, gráfico por hora y pronóstico a 7 días con riesgo de granizo por día.

## v1.1 — 13/11/2026
- Descarga de alertas del SMN más confiable: reintentos y caché para no superar el límite de pedidos.

## v1.0 — 13/11/2026
- Primera versión: app web instalable y gratuita.
- Ubicación por GPS + lugares guardados.
- Riesgo estimado de granizo, tormenta y viento (Open-Meteo), alertas oficiales del SMN, pronóstico por hora y sismos cercanos (USGS).
- Tema automático claro/oscuro.

## Ideas pendientes
- **Próximo:** que la actualización corra de verdad cada 5 min (GitHub corre la tarea programada cada ~45 min y los rayos quedan viejos). Propuesta: disparo externo cada 5 min (cron-job.org) con una clave de GitHub limitada a este repo.
- Calidad del aire / índice UV.
- Incendios cercanos (NASA FIRMS, requiere clave gratuita).
- Sismos del INPRES (a verificar si hay datos accesibles).

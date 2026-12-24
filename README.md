<p align="left"><img src="assets/brand/logo-on-dark.png" alt="Nubix" width="320"></p>

#

Dashboard meteorológico ligero para consultar pronósticos de 7 o 14 días: frontend en HTML, CSS y JavaScript vanilla, y un servidor mínimo en Node/Express que hace de proxy de Windguru y MET Norway.

**En vivo:** https://nubix-9efw.onrender.com (plan gratuito de Render: si estuvo un rato sin visitas, la primera carga puede tardar cerca de un minuto).

## Características

- **Mobile first:** pensado para el celular, sin scroll horizontal de página.
- **Buscador de ciudades:** escribí cualquier ciudad del mundo (con sugerencias, Argentina primero) y se muestra su pronóstico. Debajo hay accesos rápidos: tu ubicación, La Plata, Bariloche, Ingeniero Jacobacci y tus últimas 5 búsquedas.
- **Ubicación automática:** al entrar pide tu ubicación. Si negás el permiso se muestra La Plata.
- **Fuentes con respaldo:** se usa Windguru si hay un spot a 30 km o menos; si no, Open-Meteo. Si una fuente falla, se prueba la siguiente (Windguru → Open-Meteo → MET Norway) y la página avisa cuál se usó.
- **Ahora:** temperatura, sensación térmica, condición con su icono, viento, ráfagas, humedad y precipitación. El icono del clima es un GIF animado (`assets/weather/animated/`) solo en esta tarjeta; las próximas horas y la lista de días usan los PNG de `assets/weather/static/`. Si falta alguno, un emoji.
- **Qué ponerse:** sugerencia de atuendo según sensación térmica, viento, lluvia o nieve y lo que se espera el resto del día. Usa los iconos de `assets/outfits/` y, si falta alguno, un emoji.
- **Nieve:** avisa si va a nevar, cuándo (día y franja horaria) y cuánto. Con Windguru es una estimación (lluvia con temperaturas cercanas a 0 °C); con Open-Meteo es el dato directo.
- **Próximas horas:** tira horizontal de las próximas 36 horas.
- **Pronóstico de 7 o 14 días:** mínima/máxima, lluvia o nieve acumulada y viento por día.
- **Gráfico de temperatura** (desplegable) con humedad opcional.
- **Modo oscuro / claro:** respeta la preferencia del sistema y guarda tu elección.
- **Caché:** 10 minutos, en servidor y cliente.

## Stack

- **Frontend:** HTML, CSS y JavaScript vanilla (módulos ES, sin build), con [Chart.js](https://www.chartjs.org/) y la fuente Fredoka cargados desde CDN.
- **Backend local:** Node.js y Express, que actúa como proxy de Windguru para evitar el bloqueo por CORS.
- **Fuentes de datos:**
  - [Windguru](https://www.windguru.cz) (prioritaria, vía el proxy local).
  - [Open-Meteo](https://open-meteo.com) como respaldo y para buscar ciudades (geocodificación), llamado directamente desde el navegador. Su plan gratuito es solo para uso no comercial.
  - [MET Norway](https://api.met.no) (yr.no) como reserva, vía el proxy local. Llega a ~10 días y no informa nieve directamente.

## Requisitos

- Node.js 22 o superior (recomendado la versión LTS actual: 24 o 26). Node 18 y 20 ya no reciben parches de seguridad.
- npm

## Inicio rápido

```bash
npm install
npm start
```

Abrí `http://localhost:3000` en el navegador. Para usar otro puerto:

```bash
PORT=8080 npm start
```

### Variables de entorno

| Variable | Descripción |
|----------|-------------|
| `PORT` | Puerto del servidor (3000 por defecto). |
| `NUBIX_CONTACT` | Contacto (email o URL del proyecto) que se envía en el `User-Agent` a MET Norway, que lo exige. Sin esta variable `/api/metno` responde `503` y la reserva de MET Norway queda deshabilitada (las otras fuentes siguen funcionando). |

```bash
NUBIX_CONTACT="https://github.com/<usuario>/nubix" npm start
```

## Scripts

| Comando | Descripción |
|---------|-------------|
| `npm start` | Inicia el servidor en `PORT` (3000 si no está definido). |
| `npm test` | Ejecuta los tests con el runner nativo de Node (`node --test`). |

## Despliegue en Render

El sitio corre como *Web Service* de Render, conectado a la rama `main` de este repo: cada push a `main` lo redespliega.

| Campo | Valor |
|-------|-------|
| Runtime | Node |
| Build Command | `npm ci` |
| Start Command | `npm start` |
| Health Check Path | `/health` |

Variables de entorno (en *Environment* del servicio; `PORT` lo define Render):

| Variable | Valor |
|----------|-------|
| `NODE_VERSION` | `24` |
| `NUBIX_CONTACT` | URL o email de contacto que se envía a MET Norway (por ejemplo la URL del repo) |

Para verificar un despliegue: `/health` debe responder `200`, `/api/forecast?spotId=58361` debe devolver el pronóstico de Windguru y `/api/metno?lat=-34.92&lon=-57.95` debe responder `200` (con `503` falta `NUBIX_CONTACT`).

## API del servidor

| Endpoint | Descripción |
|----------|-------------|
| `GET /health` | Healthcheck para monitoreo o balanceadores. Responde `200` con `{ "status": "ok" }`. |
| `GET /api/forecast` | Pronóstico por hora en JSON (`{ source, spotId, tz, hourly: [...] }`). Lo usa el frontend. |
| `GET /api/windguru` | Pronóstico agregado por día en texto plano (ver más abajo). Se mantiene por compatibilidad. |
| `GET /api/metno?lat=&lon=` | Proxy de MET Norway (`locationforecast/2.0/complete`) con caché de al menos 10 minutos. `400` si `lat`/`lon` no son válidos, `503` si falta `NUBIX_CONTACT`, `502` si MET Norway falla. |

Cualquier otra ruta sirve archivos estáticos de la raíz del proyecto o, en su defecto, `index.html`.

### `GET /api/forecast` y `GET /api/windguru`

Ambos reciben los mismos parámetros:

| Parámetro | Requerido | Descripción |
|-----------|-----------|-------------|
| `spotId` | Sí | ID del spot en Windguru. Si falta, responde `400`. |
| `tz` | No (default `-3`) | Zona horaria para la agregación. `-3` equivale a `America/Argentina/Buenos_Aires`; cualquier otro valor usa UTC. |

El modelo (`all`, mezcla de modelos) y las variables solicitadas están fijos en `services/windguru.js`. Si Windguru falla o su respuesta no se puede interpretar, el endpoint responde `502` con el mensaje de error.

Spots configurados:

| Ubicación | Spot ID |
|-----------|---------|
| La Plata | `58361` |
| Ingeniero Jacobacci | `209865` |
| Bariloche | `64141` |

Ejemplo: `http://localhost:3000/api/windguru?spotId=58361`

Cada entrada de `hourly` tiene: `iso` (con offset), `tempC`, `rh`, `cloudPct`, `precipMm` (acumulado del paso), `stepHours` (1 o 3), `windKmh`, `gustKmh` y `windDirDeg`.

Agregar spots: Windguru no ofrece búsqueda por nombre ni por coordenadas, así que cada spot nuevo se agrega a mano en `js/spots.js`. El ID está en la URL del spot (`https://www.windguru.cz/<ID>`); para generar la entrada lista para pegar:

```bash
node scripts/windguru-spot.js 64141
```

(usa un endpoint no documentado de Windguru, solo para mantenimiento).

## Servicio Windguru (`services/windguru.js`)

Expone `getHourlyForecast(spotId, tz)` (JSON por hora) y `getForecastText(spotId, tz)`:

### `getForecastText(spotId, tz)` → `Promise<string>`

Pide los datos horarios a `micro.windguru.cz`, los agrega por día y devuelve un texto plano con el mismo formato que parsea el frontend.

- **Cabecera:** `Date TMP RH LCLD MCLD HCLD APCP1 APCP SNOW WSP GUST WDIR`
- **Cuerpo:** dos líneas por día (`00h` y `12h`) para 14 días, con valores separados por espacios: temperatura mínima/máxima, humedad, nubosidad, precipitación y viento (WSP/GUST en km/h, WDIR en grados).
  Ejemplo: `Sat  7. 00h  20 69 25 25 25 0 0 0 31 0 109`
- **Caché:** 10 minutos por clave `(spotId, tz)`.
- **Errores:** la promesa se rechaza con `Error` si falla la petición o la respuesta no se puede interpretar.

Si cambiás las columnas del texto generado, actualizá también el parser de `index.html`.

## Estructura del proyecto

```
.
├── assets/           # Ver assets/README.md
│   ├── brand/        # Logos, mascota y favicons
│   ├── ui/           # Iconos de la interfaz (ubicación, modo claro/oscuro)
│   ├── outfits/      # Iconos de atuendos (<clave>.png)
│   └── weather/      # Iconos del clima: animated/ (GIF + loading.gif) y static/ (PNG de respaldo)
├── css/              # Tokens (paleta del logo) y estilos
├── js/               # Frontend (módulos ES)
│   ├── main.js       # Estado y orquestación
│   ├── providers/    # Windguru, Open-Meteo y MET Norway -> modelo horario común + cadena de respaldo
│   ├── geocoding.js  # Búsqueda de ciudades (Open-Meteo)
│   ├── search-box.js # Autocompletado accesible
│   ├── location-store.js, source.js, timezone.js
│   ├── forecast.js   # Ahora, próximas horas y resumen diario
│   ├── snow.js       # Detección de nevadas
│   ├── outfit.js     # Reglas de sugerencia de atuendo
│   ├── spots.js      # Spots de Windguru y spot más cercano
│   └── render.js, chart.js, format.js, weather.js, geolocation.js
├── scripts/
│   ├── windguru-spot.js      # Alta de spots de Windguru
│   └── optimize-icons.py     # Optimiza y equilibra iconos de atuendos y clima (uv run)
├── services/
│   ├── windguru.js   # Fetch, parseo, agregación y caché de Windguru
│   └── metno.js      # Proxy y caché de MET Norway
├── test/
│   ├── windguru.test.js
│   ├── frontend-logic.test.js
│   ├── city-search.test.js
│   └── server.test.js
├── index.html        # Estructura de la página
├── server.js         # Rutas (health, API, estáticos) y arranque
├── package.json
└── package-lock.json
```

## Tests

```bash
npm test
```

Cubren el servicio de Windguru (conversión de viento, parseo, agregación por día y por hora, texto sintético y `getForecastText`) la lógica del frontend (spot más cercano, nieve, atuendo, pronóstico diario, normalización de proveedores, geocodificación, ubicaciones guardadas y cadena de respaldo) y el servidor (rutas y proxy de MET Norway).

> El test de `getForecastText` consulta la API real de Windguru (spot La Plata), por lo que requiere conexión a internet.

## Resolución de problemas

| Problema | Solución |
|----------|----------|
| Aparece "Windguru no respondió" | Es el respaldo funcionando: se muestra otra fuente. Revisá que el servidor esté en marcha y probá `http://localhost:3000/api/windguru?spotId=58361`. |
| No carga Windguru | Verificá que el servidor esté en marcha (`npm start`) y probá `http://localhost:3000/api/windguru?spotId=58361`. |
| Puerto en uso | Definí otra `PORT` antes de ejecutar `npm start`, o liberá el puerto con `kill $(lsof -t -i:3000)`. |
| No se ven los cambios | Hacé una recarga forzada en el navegador (Cmd+Shift+R / Ctrl+F5). |


<p align="center"><img src="assets/brand/mascot.png" alt="Nubix" width="320"></p>

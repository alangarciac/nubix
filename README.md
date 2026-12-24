<p align="left"><img src="assets/1.png" alt="Nubix" width="320"></p>

#

Dashboard meteorológico ligero para consultar pronósticos de 7 o 14 días. Pensado para uso local: frontend en HTML, CSS y JavaScript vanilla, y un proxy mínimo en Node/Express que consume los datos de Windguru.

## Características

- **Mobile first:** pensado para el celular, sin scroll horizontal de página.
- **Ubicación automática:** al entrar pide tu ubicación y usa el spot de Windguru más cercano (hasta 50 km). Si no hay ninguno, usa Open-Meteo con tus coordenadas. También podés elegir La Plata, Bariloche o Ingeniero Jacobacci. Si negás el permiso se muestra La Plata.
- **Ahora:** temperatura, sensación térmica, condición, viento, ráfagas, humedad y precipitación.
- **Qué ponerse:** sugerencia de atuendo según sensación térmica, viento, lluvia o nieve y lo que se espera el resto del día. Usa emojis hasta que se agreguen imágenes en `assets/outfits/`.
- **Nieve:** avisa si va a nevar, cuándo (día y franja horaria) y cuánto. Con Windguru es una estimación (lluvia con temperaturas cercanas a 0 °C); con Open-Meteo es el dato directo.
- **Próximas horas:** tira horizontal de las próximas 36 horas.
- **Pronóstico de 7 o 14 días:** mínima/máxima, lluvia o nieve acumulada y viento por día.
- **Gráfico de temperatura** (desplegable) con humedad opcional.
- **Modo oscuro / claro:** respeta la preferencia del sistema y guarda tu elección.
- **Caché:** 10 minutos, en servidor y cliente.

## Stack

- **Frontend:** HTML, CSS y JavaScript vanilla (módulos ES, sin build), con [Chart.js](https://www.chartjs.org/) y la fuente Fredoka cargados desde CDN.
- **Backend local:** Node.js y Express, que actúa como proxy de Windguru para evitar el bloqueo por CORS.
- **Fuentes de datos:** [Windguru](https://www.windguru.cz) (prioritaria) y [Open-Meteo](https://open-meteo.com) como respaldo, llamado directamente desde el navegador.

## Requisitos

- Node.js 18+ (recomendado 20+)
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

## Scripts

| Comando | Descripción |
|---------|-------------|
| `npm start` | Inicia el servidor en `PORT` (3000 si no está definido). |
| `npm test` | Ejecuta los tests con el runner nativo de Node (`node --test`). |

## API del servidor

| Endpoint | Descripción |
|----------|-------------|
| `GET /health` | Healthcheck para monitoreo o balanceadores. Responde `200` con `{ "status": "ok" }`. |
| `GET /api/forecast` | Pronóstico por hora en JSON (`{ source, spotId, tz, hourly: [...] }`). Lo usa el frontend. |
| `GET /api/windguru` | Pronóstico agregado por día en texto plano (ver más abajo). Se mantiene por compatibilidad. |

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

Agregar spots: Windguru no ofrece búsqueda por coordenadas, así que cada spot nuevo se agrega a mano en `js/spots.js` con su ID de windguru.cz.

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
├── assets/           # Logo, imágenes y favicon
│   └── outfits/      # Imágenes de atuendos (<clave>.png), opcionales
├── css/              # Tokens (paleta del logo) y estilos
├── js/               # Frontend (módulos ES)
│   ├── main.js       # Estado y orquestación
│   ├── providers/    # Windguru y Open-Meteo -> modelo horario común
│   ├── forecast.js   # Ahora, próximas horas y resumen diario
│   ├── snow.js       # Detección de nevadas
│   ├── outfit.js     # Reglas de sugerencia de atuendo
│   ├── spots.js      # Spots de Windguru y spot más cercano
│   └── render.js, chart.js, format.js, weather.js, geolocation.js
├── services/
│   └── windguru.js   # Fetch, parseo, agregación y caché de Windguru
├── test/
│   ├── windguru.test.js
│   └── frontend-logic.test.js
├── index.html        # Estructura de la página
├── server.js         # Rutas (health, API, estáticos) y arranque
├── package.json
└── package-lock.json
```

## Tests

```bash
npm test
```

Cubren el servicio de Windguru (conversión de viento, parseo, agregación por día y por hora, texto sintético y `getForecastText`) y la lógica del frontend (spot más cercano, nieve, atuendo, pronóstico diario y normalización de proveedores).

> El test de `getForecastText` consulta la API real de Windguru (spot La Plata), por lo que requiere conexión a internet.

## Resolución de problemas

| Problema | Solución |
|----------|----------|
| No carga Windguru | Verificá que el servidor esté en marcha (`npm start`) y probá `http://localhost:3000/api/windguru?spotId=58361`. |
| Puerto en uso | Definí otra `PORT` antes de ejecutar `npm start`, o liberá el puerto con `kill $(lsof -t -i:3000)`. |
| No se ven los cambios | Hacé una recarga forzada en el navegador (Cmd+Shift+R / Ctrl+F5). |


<p align="center"><img src="assets/2.png" alt="Nubix" width="320"></p>

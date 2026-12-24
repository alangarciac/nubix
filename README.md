<p align="left"><img src="assets/1.png" alt="Nubix" width="320"></p>

#

Dashboard meteorológico ligero para consultar pronósticos de 7 o 14 días. Pensado para uso local: frontend en HTML, CSS y JavaScript vanilla, y un proxy mínimo en Node/Express que consume los datos de Windguru.

## Características

- **Ubicaciones:** La Plata (por defecto), Bariloche e Ingeniero Jacobacci.
- **Rango configurable:** 7 o 14 días (14 por defecto).
- **Pronóstico por día:** icono del tiempo, descripción corta y fecha. El día actual aparece resaltado.
- **Temperatura y humedad**
  - Máxima y mínima con líneas en gradiente de color.
  - Humedad relativa opcional (oculta por defecto).
  - Puntos y etiquetas en negrita para el valor más alto y más bajo del período.
  - Leyenda interactiva para mostrar u ocultar series.
- **Precipitación:** barras por día con los mm y la probabilidad (%). Los colores distinguen lluvia (celeste/azul) de nieve (blanco/gris). Windguru no informa probabilidad, así que se infiere a partir de los mm.
- **Viento:** velocidad (km/h) y dirección por día, con rosa de vientos.
- **Modo oscuro / claro** con interruptor; la preferencia se guarda en el navegador.
- **Caché:** 10 minutos, tanto en el servidor como en el cliente, para no repetir peticiones.

## Stack

- **Frontend:** HTML, CSS y JavaScript vanilla, con [Chart.js](https://www.chartjs.org/) cargado desde CDN. Todo vive en `index.html`.
- **Backend local:** Node.js y Express, que actúa como proxy de Windguru para evitar el bloqueo por CORS.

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
| `GET /api/windguru` | Pronóstico agregado por día en texto plano (ver más abajo). |

Cualquier otra ruta sirve archivos estáticos de la raíz del proyecto o, en su defecto, `index.html`.

### `GET /api/windguru`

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

## Servicio Windguru (`services/windguru.js`)

Su API pública es una sola función:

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
├── services/
│   └── windguru.js   # Fetch, parseo, agregación y caché de Windguru
├── test/
│   └── windguru.test.js
├── index.html        # UI, gráficos y parseo en el cliente
├── server.js         # Rutas (health, API, estáticos) y arranque
├── package.json
└── package-lock.json
```

## Tests

```bash
npm test
```

Cubren la conversión de viento (nudos → km/h), dirección cardinal → grados, nubosidad combinada, proyección de días, parseo del texto de Windguru, agregación por día, generación del texto sintético y `getForecastText`.

> El test de `getForecastText` consulta la API real de Windguru (spot La Plata), por lo que requiere conexión a internet.

## Resolución de problemas

| Problema | Solución |
|----------|----------|
| No carga Windguru | Verificá que el servidor esté en marcha (`npm start`) y probá `http://localhost:3000/api/windguru?spotId=58361`. |
| Puerto en uso | Definí otra `PORT` antes de ejecutar `npm start`, o liberá el puerto con `kill $(lsof -t -i:3000)`. |
| No se ven los cambios | Hacé una recarga forzada en el navegador (Cmd+Shift+R / Ctrl+F5). |


<p align="center"><img src="assets/2.png" alt="Nubix" width="320"></p>

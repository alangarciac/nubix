<p align="left"><img src="assets/1.png" alt="Nubix" width="320"></p>

#

Dashboard meteorológico ligero para consultar pronósticos de 7 o 14 días. Pensado para uso local, sin frameworks en el frontend y con un proxy mínimo en Node/Express para consumir Windguru.

## Características

- **Gráfico de temperaturas**
  - Temperatura máxima y mínima con líneas en gradiente de color 
  - Humedad relativa (opcional, oculta por defecto).
  - Puntos y etiquetas en negrita para el valor más alto y más bajo del período.
- **Rango configurable:** 7 o 14 días.
- **Fila superior:** icono de tiempo, descripción y fecha por día.
- **Precipitación**
  - Barras por día con mm y probabilidad (%) dentro del área de la barra.
  - Colores según tipo: lluvia (celeste/azul), nieve (blanco/gris). Probabilidad inferida para Windguru a partir de los mm.
- **Viento:** velocidad y dirección por día (rosa de vientos).
- **Modo oscuro / claro** con interruptor y persistencia.
- **Leyenda interactiva** para mostrar u ocultar series del gráfico.
- **Proveedores:** Windguru (por defecto) u Open-Meteo.

## Stack

- **Frontend:** HTML, CSS y JavaScript vanilla; [Chart.js](https://www.chartjs.org/) vía CDN.
- **Backend local:** Node.js y Express (proxy para Windguru).

## Requisitos

- Node.js 18+ (recomendado 20+)
- npm

## Instalación

En la raíz del proyecto:

```bash
npm install
```

## Ejecución

```bash
npm start
```

Servidor por defecto: `http://localhost:3000`. Abre esa URL en el navegador para usar la aplicación.

## Healthcheck

Para comprobar que la aplicación está en marcha (load balancers, monitoreo, etc.):

- **`GET /health`** — Responde con `200` y cuerpo `{ "status": "ok" }`. Sin lógica pesada.

## Proxy de Windguru

El frontend llama al endpoint local:

- `GET /api/windguru?spotId=...&model=...&vars=...&tz=...`

El servidor (`server.js`) reenvía la petición a:

- `https://micro.windguru.cz/`

Así se evita el bloqueo por CORS al usar Windguru directamente desde el cliente.

### Parámetros del proxy

| Parámetro | Requerido | Descripción |
|----------|-----------|-------------|
| `spotId` | Sí | ID del spot en Windguru. |
| `model`  | No (default: `gfs`) | Modelo meteorológico. |
| `vars`   | No | Variables solicitadas. |
| `tz`     | No (default: `-3`) | Zona horaria de la respuesta. |

## Mapeo de spots (Windguru)

| Ubicación              | Spot ID  |
|------------------------|----------|
| La Plata               | `58361`  |
| Ingeniero Jacobacci    | `209865` |
| Bariloche              | `64141`  |

## Estructura del proyecto

```
.
├── assets/           # Logo e imágenes
├── services/
│   └── windguru.js   # Lógica Windguru: fetch, parse, agregación, caché
├── test/
│   └── windguru.test.js
├── index.html        # UI, gráfico y parsing de proveedores en el cliente
├── server.js         # Rutas (health, API, static) y arranque del servidor
├── package.json      # Scripts y dependencias
├── package-lock.json
└── .gitignore
```

## Contrato del servicio Windguru (`services/windguru.js`)

La API pública del servicio es una sola función:

### `getForecastText(spotId, tz)` → `Promise<string>`

Obtiene el pronóstico agregado por día en **texto plano**, en un formato compatible con el parser del frontend (estilo Windguru).

| Parámetro | Tipo   | Descripción |
|-----------|--------|-------------|
| `spotId`  | string | ID del spot en Windguru (ej. `58361`). |
| `tz`      | string | Zona horaria usada para la agregación (ej. `-3` para Argentina). |

**Salida:** cadena de texto con:

- **Primera línea (cabecera):**  
  `Date TMP RH LCLD MCLD HCLD APCP1 APCP SNOW WSP GUST WDIR`
- **Resto:** dos líneas por día (`00h` y `12h`) con valores separados por espacios: temperatura min/max, humedad, nubosidad, precipitación, viento (WSP/GUST en km/h, WDIR en grados).  
  Ejemplo: `Sat  7. 00h  20 69 25 25 25 0 0 0 31 0 109`

**Caché:** 10 minutos por clave `(spotId, tz)`. Llamadas repetidas con la misma clave devuelven el mismo texto hasta que expire la caché.

**Errores:** la promesa se rechaza con `Error` si falla la petición al upstream o si la respuesta no se puede interpretar (mensajes en español o texto del servidor).

---

## Tests

Tests unitarios y uno de integración para el servicio Windguru (runner nativo de Node):

```bash
npm test
```

Cubren: conversión de viento (knots → km/h), dirección cardinal → grados, nubosidad combinada, proyección de días, parseo de texto Windguru, agregación por día, generación de texto sintético y `getForecastText` contra el API real (spot La Plata).

## Scripts

- **`npm start`** — Inicia el servidor en el puerto indicado por `PORT` o, si no está definido, en `3000`.
- **`npm test`** — Ejecuta los tests (Node `--test`).

## Configuración de puerto

Puedes cambiar el puerto con la variable de entorno `PORT`:

```bash
PORT=8080 npm start
```

## Proveedores

- **Windguru** (por defecto): se usa a través del proxy local. Probabilidad de precipitación inferida a partir de los mm.
- **Open-Meteo**: se llama directamente desde el frontend; no requiere API key. Incluye probabilidad de precipitación oficial.

## Resolución de problemas

| Problema | Solución |
|----------|----------|
| No carga Windguru | Comprueba que el servidor esté en marcha (`npm start`) y prueba `http://localhost:3000/api/windguru?spotId=58361`. |
| Puerto en uso | Define otra `PORT` antes de ejecutar `npm start`. |
| No se ven los cambios | Haz un recarga forzada en el navegador (Cmd+Shift+R / Ctrl+F5). |


<p align="center"><img src="assets/2.png" alt="Nubix" width="320"></p>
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
| Ingeniero Jacobacci    | `207927` |
| Bariloche              | `64141`  |

## Estructura del proyecto

```
.
├── assets/           # Logo e imágenes
├── index.html        # UI, gráfico, lógica y parsing de proveedores
├── server.js         # Servidor Express y proxy /api/windguru
├── package.json      # Scripts y dependencias
├── package-lock.json
└── .gitignore
```

## Scripts

- **`npm start`** — Inicia el servidor en el puerto indicado por `PORT` o, si no está definido, en `3000`.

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
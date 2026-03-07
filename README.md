# Nubix

Dashboard meteorologico en una sola pagina (`index.html`) con grafico de lineas, iconos por dia y multiples proveedores de datos.

El proyecto esta pensado para uso local rapido, sin framework de frontend, y con un proxy minimo en Node/Express para consumir Windguru sin problemas de CORS.

## Logo

El sitio utiliza el logo de Nubix en la cabecera. Hay variantes para modo oscuro y modo claro:

| Modo oscuro | Modo claro |
|-------------|------------|
| ![Logo Nubix (modo oscuro)](assets/1.png) | ![Logo Nubix (modo claro)](assets/4.png) |

Las imagenes del logo se encuentran en la carpeta `assets/` (logo principal modo oscuro: `1.png`, modo claro: `4.png`).

## Caracteristicas

- Grafico diario con:
  - temperatura maxima
  - temperatura minima
  - humedad relativa
- Rango configurable: 7 o 14 dias.
- Fila superior con icono + descripcion + fecha por dia.
- Etiquetas de valor sobre puntos para temperaturas max/min.
- Modo oscuro / claro con switch.
- Leyenda interactiva para mostrar/ocultar series (por defecto humedad deshabilitada).
- Inicio del eje temporal desde fecha actual.
- Selector de proveedor:
  - Windguru (default)
  - Open-Meteo
- Loading overlay moderno durante recarga de datos.

## Stack

- Frontend:
  - HTML + CSS + JavaScript vanilla
  - [Chart.js](https://www.chartjs.org/) via CDN
- Backend local:
  - Node.js
  - Express

## Requisitos

- Node.js 18+ (recomendado 20+)
- npm

## Instalacion

En la raiz del proyecto:

```bash
npm install
```

## Ejecucion

```bash
npm start
```

Servidor por defecto: `http://localhost:3000`

Abrir esa URL en navegador para usar la app.

## Como funciona el proxy de Windguru

El frontend consulta el endpoint local:

- `GET /api/windguru?spotId=...&model=...&vars=...&tz=...`

El servidor (`server.js`) reenvia esa solicitud a:

- `https://micro.windguru.cz/`

Esto evita el bloqueo de CORS del navegador al consumir Windguru directo desde cliente.

### Parametros del proxy

- `spotId` (requerido): ID del spot de Windguru.
- `model` (opcional, default `gfs`): modelo meteorologico.
- `vars` (opcional): variables solicitadas.
- `tz` (opcional, default `-3`): zona horaria para salida.

## Mapeo de spots Windguru

Actualmente el proyecto usa:

- La Plata: `58361`
- Ingeniero Jacobacci: `207927`
- Bariloche: `64141`

## Estructura del proyecto

```text
.
├── assets/           # Logo e imagenes (1.png modo oscuro, 4.png modo claro)
├── index.html        # UI, grafico, parsing y logica de proveedores
├── server.js         # servidor Express + proxy /api/windguru
├── package.json      # scripts y dependencias
├── package-lock.json
└── .gitignore
```

## Scripts disponibles

- `npm start`: inicia el servidor en `PORT` o `3000`.

## Configuracion de puerto

Se puede cambiar con variable de entorno:

```bash
PORT=8080 npm start
```

## Notas de proveedores

- **Windguru**:
  - es la fuente por defecto.
  - se consume via proxy local.
- **Open-Meteo**:
  - se consume directo desde frontend.
  - no requiere API key en este proyecto.

## Troubleshooting

- **No carga Windguru**
  - Verificar que el servidor local este corriendo (`npm start`).
  - Probar `http://localhost:3000/api/windguru?spotId=58361`.
- **Puerto en uso**
  - Cambiar `PORT` antes de iniciar.
- **No aparecen cambios**
  - Hard reload del navegador (`Cmd+Shift+R` / `Ctrl+F5`).

## Ideas de mejora

- Endpoint de healthcheck (`/health`).
- Cache en memoria para respuestas del proxy.
- Tests unitarios para parser de Windguru.
- Dockerfile para ejecucion estandarizada.

---

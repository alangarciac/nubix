# Assets

```
assets/
├── brand/     Logos, mascota, monogramas y favicons
├── ui/        Iconos de la interfaz, 128 px: location (ubicación), theme-toggle (modo claro/oscuro),
│              drop (lluvia) y wind (viento) de la lista de días, snowflake (nieve), alert (alertas de viento),
│              chevron-down (abrir/cerrar gráficos) y wind-arrow (dirección del viento, apunta hacia arriba)
├── outfits/   Iconos de "Qué ponerse" (<clave>.png, 256 px)
└── weather/   Iconos del clima (<clave>.png, 320 px)
```

## brand/

| Archivo | Uso |
|---------|-----|
| `logo-on-dark.png` | Logo claro: header en modo oscuro y encabezado del README. |
| `logo-on-light.png` | Logo gris: header en modo claro. |
| `mascot.png` | Nube sonriente sola (pie del README). |
| `monogram-on-dark.png`, `monogram-on-light.png` | La "N" suelta para fondos oscuros y claros (todavía sin usar en el sitio). |
| `favicon-32.png`, `favicon-16.png` | Iconos de la pestaña del navegador. |

## ui/ , outfits/ y weather/

Son las versiones livianas que carga el sitio. Los nombres son las claves del código
(`js/outfit-assets.js` y `js/weather.js`); si falta una imagen se muestra un emoji.
Los tests avisan si un archivo sobra o falta.

Los originales de 1024 px no se guardan en el repo. Para agregar o reemplazar iconos,
generá los originales en una carpeta aparte y optimizalos (también equilibra el tamaño
visual de cada icono y lo centra):

```bash
uv run scripts/optimize-icons.py <carpeta-con-originales> assets/outfits
uv run scripts/optimize-icons.py <carpeta-con-originales> assets/weather --size 320
uv run scripts/optimize-icons.py <carpeta-con-originales> assets/ui --size 128
```

Claves de atuendos: `abrigo-pesado`, `campera`, `buzo`, `remera`, `short`, `gorro-guantes`,
`bufanda`, `paraguas`, `impermeable`, `botas`, `lentes-sol`, `gorra`, `cortaviento`.

Claves del clima: `clear`, `clear-night`, `partly`, `partly-night`, `cloudy`, `drizzle`,
`rain`, `heavy-rain`, `snow`, `heavy-snow`, `windy`.

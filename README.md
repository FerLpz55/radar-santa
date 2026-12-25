# Radar Santa

Seguimiento interactivo en tiempo real del recorrido navideño de Santa Claus sobre un globo satelital 3D/2D con fotografías reales de cada parada.

## Tecnologías

- **React 19 + TypeScript + Vite 6**
- **MapLibre GL JS v5** (Globo 3D y mapa 2D sin API keys)
- **Telemetría geodésica CZML en tiempo real** (carga directa en navegador vía JSONP + ruta global de respaldo offline)
- **Wikipedia REST API** (fotografías y resúmenes geográficos vía CORS)

## Desarrollo local

```bash
npm install
npm run dev
```

Pruebas y compilación estática de producción:

```bash
npm test
npm run build
npm run preview
```

## Despliegue en AWS Amplify (Gen 2 / Amazon Linux 2023)

El repositorio está listo para desplegarse como aplicación estática en **AWS Amplify Hosting**:

- **`amplify.yml`** (`version: 1`): ejecuta `npm ci --cache .npm --prefer-offline` y `npm run build`, publicando `dist` con caché en `.npm/**/*`.
- **`.npmrc`** (`include=optional`): garantiza la instalación de binarios nativos Linux (`@rollup/rollup-linux-x64-gnu`) en **Amazon Linux 2023**.
- **`customHttp.yml`**: cabeceras de seguridad y políticas `Cache-Control` óptimas para `/index.html` y `/assets/**/*`.
- **`.nvmrc`**: fija Node.js `20`.

### Pasos en AWS Amplify Console

1. Elige **Create new app** → **GitHub** y selecciona este repositorio (rama `main`).
2. Amplify detectará automáticamente `amplify.yml` y `customHttp.yml`. Haz clic en **Save and deploy**.
3. *(Opcional)* En **Hosting → Rewrites and redirects**, puedes añadir la regla SPA:
   - **Source:** `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json|webp)$)([^.]+$)/>` (o `/<*>`)
   - **Target:** `/index.html`
   - **Type:** `200 (Rewrite)`

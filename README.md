# Radar Santa

Seguimiento interactivo en tiempo real del recorrido navideño de Santa Claus sobre un globo satelital 3D/2D con fotografías reales de cada parada.

## Tecnologías

- **React 19 + TypeScript + Vite 6**
- **MapLibre GL JS v5** (globo 3D y mapa 2D sin API keys)
- **Telemetría CZML en tiempo real** (se carga directo en el navegador vía JSONP, con ruta global de respaldo offline)
- **Wikipedia REST API** (fotos y resúmenes de cada ciudad vía CORS)

La app es 100% estática: no necesita servidor ni backend en producción.

## Desarrollo local

```bash
npm install
npm run dev
```

Pruebas y build de producción:

```bash
npm test
npm run build
npm run preview
```

## Despliegue en AWS Amplify Gen 3

El repositorio incluye un `amplify.jsonc` listo para Amplify Gen 3:

```jsonc
{
  "name": "radar-santa",
  "deploy": {
    "install": "npm ci",
    "build": "npm run build",
    "output_directory": "dist"
  },
  "spa_fallback": "/index.html"
}
```

- **`deploy`**: instala con `npm ci`, compila con `npm run build` y publica la carpeta `dist`.
- **`spa_fallback`**: sirve `index.html` en rutas sin extensión; los assets que no existen siguen devolviendo 404.
- **`.npmrc`** (`include=optional`): asegura que se instalen los binarios Linux de Rollup y esbuild aunque el `package-lock.json` se haya generado en Windows o macOS.
- **`.nvmrc`**: Node.js 20.

### Desde la consola de AWS Amplify

1. **Host a web app** → **GitHub** → selecciona `FerLpz55/radar-santa`, rama `main`.
2. Amplify detecta Vite y lee `amplify.jsonc` (tiene prioridad sobre lo que configures en la consola).
3. **Save and deploy**.

### Desde la AWS CLI v2

```bash
aws amplifygen3 create
```

### Notas

- Gen 3 no permite definir cabeceras de respuesta en `amplify.jsonc`; para un sitio estático no hacen falta.
- No uses una regla `/*` como catch-all: reescribiría también los `.js` y `.css` a `index.html`. `spa_fallback` ya cubre ese caso.

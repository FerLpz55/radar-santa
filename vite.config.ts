import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { telemetryPlugin } from './server/telemetryPlugin';

export default defineConfig({
  plugins: [react(), telemetryPlugin()],
  server: {
    port: 5173,
    open: false,
  },
});

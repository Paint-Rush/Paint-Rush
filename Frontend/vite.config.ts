import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // loadEnv also reads the launcher's process environment, without Node typings.
  const env = loadEnv(mode, '.', 'PAINT_RUSH_');
  const apiTarget = env.PAINT_RUSH_API_TARGET || 'http://127.0.0.1:8000';
  const proxy = Object.fromEntries(['/api', '/users', '/rankings', '/characters', '/cards', '/shop'].map(path => [path, apiTarget]));
  const wsProxy = { target: apiTarget.replace(/^http/, 'ws'), ws: true };

  return {
  plugins: [react()],
  server: {
    open: env.PAINT_RUSH_LAUNCHER ? false : '/dev.html',
    proxy: { ...proxy, '/ws': wsProxy },
  },
  preview: {
    proxy: { ...proxy, '/ws': wsProxy },
  },
  };
});

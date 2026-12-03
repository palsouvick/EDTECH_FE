import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const required = (name) => {
    if (!env[name]) throw new Error(`${name} is required; see .env.example`);
    return env[name];
  };

  return {
    plugins: [react(), tailwindcss()],
    server: command === 'serve' ? {
      port: Number(required('VITE_DEV_PORT')),
      // Same-origin /api in dev, so the backend needs no CORS config.
      proxy: {
        '/api': { target: required('DEV_API_PROXY_TARGET'), changeOrigin: true },
      },
    } : undefined,
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.js'],
      css: false,
    },
  };
});

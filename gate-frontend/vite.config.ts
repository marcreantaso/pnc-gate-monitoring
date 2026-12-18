import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const hmrDisabled = process.env.PORT === '3000' || process.env.DISABLE_HMR === 'true';

function disableClientWebSocketPlugin(): Plugin {
  return {
    name: 'disable-vite-client-websocket',
    apply: 'serve',
    configureServer(server) {
      if (!hmrDisabled) return;
      server.middlewares.use('/@vite/client', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript');
        res.end(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return { data: {}, accept() {}, acceptExports() {}, dispose() {}, prune() {}, invalidate() {}, decline() {}, on() {}, off() {}, send() {} };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay {}
`);
      });
    },
  };
}

export default defineConfig({
  plugins: [vue(), tailwindcss(), disableClientWebSocketPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: true,
    port: Number(process.env.PORT) || 5173,
    strictPort: true,
    allowedHosts: true,
    hmr: hmrDisabled ? false : undefined,
    ws: hmrDisabled ? false : undefined,
  },
});

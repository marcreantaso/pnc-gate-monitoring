import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  INITIAL_ACCOUNTS,
  INITIAL_ALERTS,
  INITIAL_GATES,
  INITIAL_LOGS,
  INITIAL_RULES,
  INITIAL_VISITORS,
  type AccessLogRecord,
} from './src/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.use(express.json());

  let logs: AccessLogRecord[] = [...INITIAL_LOGS];
  const strictThreshold = 0.45;
  const looseThreshold = 0.6;

  // Laravel-compatible API v1 routes
  app.get('/api/v1/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'pinnacle-gate-api',
      framework: 'Vue 3 + Express Mirror (Laravel 11 Contract)',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/v1/dashboard/summary', (_req, res) => {
    res.json({
      gates: INITIAL_GATES,
      accountsCount: INITIAL_ACCOUNTS.length,
      openAlerts: INITIAL_ALERTS.filter((a) => a.status === 'open').length,
      recentLogs: logs.slice(0, 10),
      thresholds: { strict: strictThreshold, loose: looseThreshold },
    });
  });

  app.get('/api/v1/logs', (_req, res) => {
    res.json({ data: logs });
  });

  app.post('/api/v1/logs', (req, res) => {
    const body = req.body as Partial<AccessLogRecord>;
    if (!body.personName || !body.displayId || !body.decision) {
      res.status(422).json({ message: 'Invalid access log payload.' });
      return;
    }
    const created: AccessLogRecord = {
      id: typeof body.id === 'number' ? body.id : (logs[0]?.id ?? 100) + 1,
      personName: String(body.personName).slice(0, 120),
      displayId: String(body.displayId).slice(0, 32),
      department: String(body.department ?? 'N/A').slice(0, 80),
      gateId: Number(body.gateId ?? 1),
      gateName: String(body.gateName ?? 'Main Gate').slice(0, 80),
      direction: body.direction === 'OUT' ? 'OUT' : 'IN',
      credentialType:
        body.credentialType === 'RFID' || body.credentialType === 'QR'
          ? body.credentialType
          : 'BARCODE',
      faceScore: typeof body.faceScore === 'number' ? body.faceScore : null,
      decision:
        body.decision === 'DENIED' || body.decision === 'OVERRIDE'
          ? body.decision
          : 'GRANTED',
      reason: String(body.reason ?? 'FACE_MATCHED').slice(0, 160),
      scannedAt: String(body.scannedAt ?? new Date().toLocaleTimeString()),
    };
    logs = [created, ...logs.slice(0, 99)];
    res.status(201).json({ data: created });
  });

  app.get('/api/v1/visitors', (_req, res) => {
    res.json({ data: INITIAL_VISITORS });
  });

  app.get('/api/v1/alerts', (_req, res) => {
    res.json({ data: INITIAL_ALERTS });
  });

  app.get('/api/v1/rules', (_req, res) => {
    res.json({ data: INITIAL_RULES });
  });

  if (process.env.NODE_ENV !== 'production') {
    // HMR is disabled in the preview container; serve a WebSocket-free /@vite/client shim
    // so Vite 8's bundled client does not emit failed WebSocket connection errors.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll(\`link[rel="stylesheet"][data-vite-dev-id="\${CSS.escape(id)}"]\`).forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return \`\${pathname}?\${queryToInject}\${search ? '&' + search.slice(1) : ''}\${hash || ''}\`;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`PinnaCle Gate Vue 3 + API server listening on port ${port}`);
  });
}

void startServer();

import Echo from 'laravel-echo';
import Pusher from 'pusher-js';

export type RealtimeStatus = 'live' | 'reconnecting' | 'unavailable';
export type RealtimeCallback = (payload: { id?: number }) => void;

interface EchoInstance {
  private(channel: string): { listen(event: string, cb: RealtimeCallback): unknown };
  connector: {
    pusher: {
      connection: {
        bind(event: string, cb: (state: { state: string }) => void): void;
      };
    };
  };
}

let echo: EchoInstance | null = null;
let status: RealtimeStatus = 'unavailable';
const listeners = new Map<string, Map<string, Set<RealtimeCallback>>>();
const statusListeners = new Set<(s: RealtimeStatus) => void>();

export function realtimeAvailable(): boolean {
  return Boolean(import.meta.env.VITE_REVERB_APP_KEY);
}

export function getRealtimeStatus(): RealtimeStatus {
  return status;
}

function setStatus(next: RealtimeStatus) {
  if (status === next) return;
  status = next;
  statusListeners.forEach((cb) => cb(next));
}

export function onRealtimeStatus(cb: (s: RealtimeStatus) => void): () => void {
  statusListeners.add(cb);
  cb(status);
  return () => {
    statusListeners.delete(cb);
  };
}

function ensureEcho(): EchoInstance | null {
  if (!realtimeAvailable()) return null;
  if (echo) return echo;

  (window as unknown as { Pusher: typeof Pusher }).Pusher = Pusher;
  status = 'reconnecting';
  echo = new Echo({
    broadcaster: 'reverb',
    key: import.meta.env.VITE_REVERB_APP_KEY,
    wsHost: import.meta.env.VITE_REVERB_HOST || 'localhost',
    wsPort: Number(import.meta.env.VITE_REVERB_PORT || 8080),
    wssPort: Number(import.meta.env.VITE_REVERB_PORT || 8080),
    forceTLS: import.meta.env.VITE_REVERB_SCHEME === 'https',
    enabledTransports: ['ws', 'wss'],
  }) as unknown as EchoInstance;

  echo.connector.pusher.connection.bind('state_change', ({ state }) => {
    if (state === 'connected') setStatus('live');
    else if (state === 'disconnected' || state === 'failed' || state === 'connecting') setStatus('reconnecting');
  });

  return echo;
}

export function onRealtime(channel: string, event: string, cb: RealtimeCallback): () => void {
  const instance = ensureEcho();
  if (!instance) return () => undefined;

  let byEvent = listeners.get(channel);
  if (!byEvent) {
    byEvent = new Map();
    listeners.set(channel, byEvent);
  }
  let callbacks = byEvent.get(event);
  if (!callbacks) {
    callbacks = new Set();
    byEvent.set(event, callbacks);
    const registered = callbacks;
    instance.private(channel).listen(event, (payload) => {
      registered.forEach((fn) => fn(payload));
    });
  }
  callbacks.add(cb);

  return () => {
    callbacks?.delete(cb);
  };
}

export function subscribeAlerts(cb: RealtimeCallback): void {
  onRealtime('alerts', '.alert.raised', cb);
}

export function subscribeCameraEvents(cb: RealtimeCallback): void {
  onRealtime('cameras', '.camera.event', cb);
}

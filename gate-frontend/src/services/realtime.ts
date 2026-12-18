import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import { API_BASE_URL } from './api';

export type RealtimeStatus = 'live' | 'reconnecting' | 'unavailable';
export type RealtimeCallback = (payload: { id?: number }) => void;

interface EchoInstance {
  private(channel: string): { listen(event: string, cb: RealtimeCallback): unknown };
  connector: {
    pusher: {
      connection: {
        bind(event: string, cb: (state: { current: string; previous: string }) => void): void;
      };
    };
  };
  disconnect(): void;
}

let echo: EchoInstance | null = null;
let recreating = false;
let watchdogStarted = false;
let pusherState = '';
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

function registerListeners(instance: EchoInstance) {
  listeners.forEach((byEvent, channel) => {
    byEvent.forEach((callbacks, event) => {
      const registered = callbacks;
      instance.private(channel).listen(event, (payload) => {
        registered.forEach((fn) => fn(payload));
      });
    });
  });
}

function recreateEcho() {
  if (recreating) return;
  recreating = true;
  window.setTimeout(() => {
    try {
      echo?.disconnect();
    } catch {
      // best effort: the old connection is already dead
    }
    echo = null;
    ensureEcho();
    recreating = false;
  }, 2000);
}

function ensureEcho(): EchoInstance | null {
  if (!realtimeAvailable()) return null;
  if (echo) return echo;

  (window as unknown as { Pusher: typeof Pusher }).Pusher = Pusher;
  setStatus('reconnecting');
  const authEndpoint = `${API_BASE_URL}/broadcasting/auth`;
  echo = new Echo({
    broadcaster: 'reverb',
    key: import.meta.env.VITE_REVERB_APP_KEY,
    authEndpoint,
    channelAuthorization: {
      transport: 'ajax',
      endpoint: authEndpoint,
      customHandler: async (
        params: { socketId: string; channelName: string },
        callback: (error: Error | null, response: { auth: string } | null) => void,
      ) => {
        try {
          const raw = document.cookie.split('; ').find((c) => c.startsWith('XSRF-TOKEN='));
          const token = raw ? decodeURIComponent(raw.slice('XSRF-TOKEN='.length)) : '';
          const response = await fetch(authEndpoint, {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
              Accept: 'application/json',
              'X-XSRF-TOKEN': token,
            },
            body: new URLSearchParams({ socket_id: params.socketId, channel_name: params.channelName }),
          });
          if (!response.ok) throw new Error(`Broadcasting auth failed: ${response.status}`);
          callback(null, (await response.json()) as { auth: string });
        } catch (err) {
          callback(err instanceof Error ? err : new Error('Broadcasting auth failed'), null);
        }
      },
    },
    wsHost: import.meta.env.VITE_REVERB_HOST || window.location.hostname,
    wsPort: Number(import.meta.env.VITE_REVERB_PORT || 8080),
    wssPort: Number(import.meta.env.VITE_REVERB_PORT || 8080),
    forceTLS: import.meta.env.VITE_REVERB_SCHEME === 'https',
    enabledTransports: ['ws', 'wss'],
  }) as unknown as EchoInstance;

  echo.connector.pusher.connection.bind('state_change', ({ current: state }) => {
    pusherState = state;
    if (state === 'connected') {
      setStatus('live');
      return;
    }
    setStatus('reconnecting');
    if (state === 'failed') recreateEcho();
  });

  if (!watchdogStarted) {
    watchdogStarted = true;
    window.setInterval(() => {
      if (status === 'reconnecting' && echo && ['disconnected', 'failed', 'unavailable'].includes(pusherState)) {
        const pusher = echo.connector.pusher as unknown as { connect?: () => void };
        pusher.connect?.();
      }
    }, 5000);
  }

  registerListeners(echo);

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
  const isNewBinding = !callbacks || callbacks.size === 0;
  if (!callbacks) {
    callbacks = new Set();
    byEvent.set(event, callbacks);
  }
  callbacks.add(cb);

  if (isNewBinding) {
    const registered = callbacks;
    instance.private(channel).listen(event, (payload) => {
      registered.forEach((fn) => fn(payload));
    });
  }

  const captured = callbacks;
  return () => {
    captured.delete(cb);
  };
}

export function subscribeAlerts(cb: RealtimeCallback): void {
  onRealtime('alerts', '.alert.raised', cb);
}

export function subscribeCameraEvents(cb: RealtimeCallback): void {
  onRealtime('cameras', '.camera.event', cb);
}

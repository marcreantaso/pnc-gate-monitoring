import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import { API_BASE_URL } from './api';

export type RealtimeStatus = 'live' | 'connecting' | 'reconnecting' | 'offline' | 'unavailable';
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

const OFFLINE_AFTER_MS = 15000;

let echo: EchoInstance | null = null;
let attachedEcho: EchoInstance | null = null;
let recreating = false;
let watchdogStarted = false;
let enabled = false;
let pusherState = '';
let everConnected = false;
let failureReason = '';
let offlineTimer: number | undefined;
let offlineWarned = false;
let status: RealtimeStatus = 'unavailable';
const listeners = new Map<string, Map<string, Set<RealtimeCallback>>>();
const statusListeners = new Set<(s: RealtimeStatus) => void>();

export function realtimeAvailable(): boolean {
  return Boolean(import.meta.env.VITE_REVERB_APP_KEY);
}

export function getRealtimeStatus(): RealtimeStatus {
  return status;
}

export function getRealtimeFailureReason(): string {
  return failureReason;
}

function clearOfflineTimer() {
  if (offlineTimer !== undefined) window.clearTimeout(offlineTimer);
  offlineTimer = undefined;
}

function setStatus(next: RealtimeStatus) {
  if (next === 'live' || next === 'unavailable') {
    clearOfflineTimer();
    if (next === 'live') {
      failureReason = '';
      offlineWarned = false;
    }
  } else if (next === 'connecting' || next === 'reconnecting') {
    if (offlineTimer === undefined) {
      offlineTimer = window.setTimeout(() => {
        offlineTimer = undefined;
        if (status !== 'live' && status !== 'unavailable') {
          setStatus('offline');
        }
      }, OFFLINE_AFTER_MS);
    }
  } else if (next === 'offline' && !offlineWarned) {
    offlineWarned = true;
    console.warn(
      `[realtime] Live updates unavailable (${failureReason || 'connection failed'}). Falling back to polling every 5 seconds.`,
    );
  }

  if (status === next) return;
  status = next;
  statusListeners.forEach((cb) => cb(next));
}

export function enableRealtime(): void {
  enabled = true;
  if (!realtimeAvailable()) {
    failureReason = 'VITE_REVERB_APP_KEY is not configured in gate-frontend/.env';
    setStatus('offline');
    return;
  }
  ensureEcho();
}

export function disableRealtime(): void {
  enabled = false;
  clearOfflineTimer();
  try {
    echo?.disconnect();
  } catch {
    // best effort: the old connection is already dead
  }
  echo = null;
  attachedEcho = null;
  pusherState = '';
  everConnected = false;
  failureReason = '';
  offlineWarned = false;
  setStatus('unavailable');
}

export function onRealtimeStatus(cb: (s: RealtimeStatus) => void): () => void {
  statusListeners.add(cb);
  cb(status);
  return () => {
    statusListeners.delete(cb);
  };
}

function registerListeners(instance: EchoInstance) {
  if (attachedEcho === instance) return;
  attachedEcho = instance;
  listeners.forEach((byEvent, channel) => {
    byEvent.forEach((callbacks, event) => {
      if (callbacks.size === 0) return;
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
    attachedEcho = null;
    ensureEcho();
    recreating = false;
  }, 2000);
}

function ensureEcho(): EchoInstance | null {
  if (!enabled || !realtimeAvailable()) return null;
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
      everConnected = true;
      setStatus('live');
      return;
    }
    failureReason = `pusher state: ${state}`;
    if ((state === 'connecting' || state === 'initialized') && !everConnected) {
      setStatus('connecting');
    } else {
      setStatus('reconnecting');
    }
    if (state === 'failed') recreateEcho();
  });

  if (!watchdogStarted) {
    watchdogStarted = true;
    window.setInterval(() => {
      if (
        enabled &&
        (status === 'reconnecting' || status === 'offline' || status === 'connecting') &&
        echo &&
        ['disconnected', 'failed', 'unavailable'].includes(pusherState)
      ) {
        const pusher = echo.connector.pusher as unknown as { connect?: () => void };
        pusher.connect?.();
      }
    }, 5000);
  }

  registerListeners(echo);

  return echo;
}

export function onRealtime(channel: string, event: string, cb: RealtimeCallback): () => void {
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

  const hadEcho = echo !== null;
  const instance = ensureEcho();
  if (instance && isNewBinding && hadEcho) {
    // Echo already existed (its creation attached existing bindings);
    // attach only this new binding. A freshly created Echo attached
    // everything via registerListeners inside ensureEcho.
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

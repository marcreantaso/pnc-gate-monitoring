import Echo from 'laravel-echo';
import Pusher from 'pusher-js';

type EchoInstance = { private(channel: string): { listen(event: string, cb: () => void): unknown } };

export function subscribeCameraEvents(onEvent: () => void): void {
  const key = import.meta.env.VITE_REVERB_APP_KEY as string | undefined;
  if (!key) return;
  (window as unknown as { Pusher: typeof Pusher }).Pusher = Pusher;
  echo ??= new Echo({
    broadcaster: 'reverb',
    key,
    wsHost: import.meta.env.VITE_REVERB_HOST || 'localhost',
    wsPort: Number(import.meta.env.VITE_REVERB_PORT || 8080),
    wssPort: Number(import.meta.env.VITE_REVERB_PORT || 8080),
    forceTLS: import.meta.env.VITE_REVERB_SCHEME === 'https',
    enabledTransports: ['ws', 'wss'],
  }) as unknown as EchoInstance;
  echo.private('cameras').listen('.camera.event', onEvent);
}

let echo: EchoInstance | null = null;

export function subscribeAlerts(onRaised: () => void): void {
  const key = import.meta.env.VITE_REVERB_APP_KEY as string | undefined;
  if (!key) return;

  (window as unknown as { Pusher: typeof Pusher }).Pusher = Pusher;
  echo ??= new Echo({
    broadcaster: 'reverb',
    key,
    wsHost: import.meta.env.VITE_REVERB_HOST || 'localhost',
    wsPort: Number(import.meta.env.VITE_REVERB_PORT || 8080),
    wssPort: Number(import.meta.env.VITE_REVERB_PORT || 8080),
    forceTLS: import.meta.env.VITE_REVERB_SCHEME === 'https',
    enabledTransports: ['ws', 'wss'],
  }) as unknown as EchoInstance;

  echo.private('alerts').listen('.alert.raised', onRaised);
}

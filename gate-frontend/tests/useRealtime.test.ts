import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const realtimeMock = vi.hoisted(() => {
  const callbacks = new Map<string, (payload: { id?: number }) => void>();
  return {
    callbacks,
    available: false,
    onRealtime: vi.fn((channel: string, event: string, cb: (p: { id?: number }) => void) => {
      callbacks.set(`${channel}:${event}`, cb);
      return () => callbacks.delete(`${channel}:${event}`);
    }),
    onRealtimeStatus: vi.fn((_cb: (s: string) => void) => () => undefined),
    realtimeAvailable: vi.fn(() => realtimeMock.available),
    getRealtimeStatus: vi.fn(() => 'reconnecting' as const),
  };
});

vi.mock('../src/services/realtime', () => realtimeMock);

import { useRealtime } from '../src/composables/useRealtime';

describe('useRealtime fallback polling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    realtimeMock.callbacks.clear();
    realtimeMock.available = false;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('polls every 5 seconds when realtime is unavailable', async () => {
    const onPoll = vi.fn(() => undefined);
    const { stop } = useRealtime({
      events: [{ channel: 'gates', event: '.access.decided' }],
      onPoll,
    });

    await vi.advanceTimersByTimeAsync(15000);
    expect(onPoll).toHaveBeenCalledTimes(3);

    stop();
    await vi.advanceTimersByTimeAsync(10000);
    expect(onPoll).toHaveBeenCalledTimes(3);
  });
});

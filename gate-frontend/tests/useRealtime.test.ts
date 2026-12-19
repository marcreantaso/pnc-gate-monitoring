import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const realtimeMock = vi.hoisted(() => {
  const callbacks = new Map<string, (payload: { id?: number }) => void>();
  const statusCallbacks = new Set<(s: string) => void>();
  const state = { status: 'unavailable' as string };
  return {
    callbacks,
    available: false,
    state,
    onRealtime: vi.fn((channel: string, event: string, cb: (p: { id?: number }) => void) => {
      callbacks.set(`${channel}:${event}`, cb);
      return () => callbacks.delete(`${channel}:${event}`);
    }),
    onRealtimeStatus: vi.fn((cb: (s: string) => void) => {
      statusCallbacks.add(cb);
      cb(state.status);
      return () => statusCallbacks.delete(cb);
    }),
    pushStatus(s: string) {
      state.status = s;
      statusCallbacks.forEach((cb) => cb(s));
    },
    realtimeAvailable: vi.fn(() => realtimeMock.available),
    getRealtimeStatus: vi.fn(() => realtimeMock.state.status as 'live' | 'connecting' | 'reconnecting' | 'offline' | 'unavailable'),
  };
});

vi.mock('../src/services/realtime', () => realtimeMock);

import { useRealtime } from '../src/composables/useRealtime';

describe('useRealtime fallback polling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    realtimeMock.callbacks.clear();
    realtimeMock.available = false;
    realtimeMock.state.status = 'unavailable';
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('is offline (not reconnecting) and polls every 5 seconds when realtime is unavailable', async () => {
    const onPoll = vi.fn(() => undefined);
    const { status, stop } = useRealtime({
      events: [{ channel: 'gates', event: '.access.decided' }],
      onPoll,
    });

    expect(status.value).toBe('offline');

    await vi.advanceTimersByTimeAsync(15000);
    expect(onPoll).toHaveBeenCalledTimes(3);

    stop();
    await vi.advanceTimersByTimeAsync(10000);
    expect(onPoll).toHaveBeenCalledTimes(3);
  });

  it('polls while reconnecting/offline and refetches once live', async () => {
    realtimeMock.available = true;
    realtimeMock.state.status = 'connecting';
    const onPoll = vi.fn(() => undefined);
    const { status, stop } = useRealtime({
      events: [{ channel: 'gates', event: '.access.decided' }],
      onPoll,
    });

    expect(status.value).toBe('connecting');
    await vi.advanceTimersByTimeAsync(5000);
    expect(onPoll).toHaveBeenCalledTimes(1);

    realtimeMock.pushStatus('offline');
    expect(status.value).toBe('offline');
    await vi.advanceTimersByTimeAsync(5000);
    expect(onPoll).toHaveBeenCalledTimes(2);

    realtimeMock.pushStatus('live');
    expect(status.value).toBe('live');
    expect(onPoll).toHaveBeenCalledTimes(3);

    await vi.advanceTimersByTimeAsync(10000);
    expect(onPoll).toHaveBeenCalledTimes(3);

    stop();
  });
});

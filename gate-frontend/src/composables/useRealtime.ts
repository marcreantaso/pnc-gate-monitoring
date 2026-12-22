import { onUnmounted, ref } from 'vue';
import {
  getRealtimeStatus, onRealtime, onRealtimeStatus, realtimeAvailable,
  type RealtimeStatus,
} from '../services/realtime';

export interface RealtimeEventBinding {
  channel: string;
  event: string;
}

export interface UseRealtimeOptions {
  events: RealtimeEventBinding[];
  onPoll: () => void | Promise<void>;
  pollMs?: number;
}

export function useRealtime(options: UseRealtimeOptions) {
  const status = ref<RealtimeStatus>(getRealtimeStatus());
  const lastEventId = ref<number | null>(null);
  const unsubscribes: Array<() => void> = [];
  let timer: number | undefined;

  function stopPolling() {
    if (timer !== undefined) window.clearInterval(timer);
    timer = undefined;
  }

  function startPolling() {
    stopPolling();
    timer = window.setInterval(() => void options.onPoll(), options.pollMs ?? 5000);
  }

  function handleEvent(payload: { id?: number }) {
    if (typeof payload.id === 'number') lastEventId.value = payload.id;
    void options.onPoll();
  }

  function start() {
    if (!realtimeAvailable()) {
      status.value = 'offline';
      startPolling();
      return;
    }

    for (const binding of options.events) {
      unsubscribes.push(onRealtime(binding.channel, binding.event, handleEvent));
    }

    unsubscribes.push(onRealtimeStatus((next) => {
      status.value = next;
      if (next === 'live') {
        stopPolling();
        void options.onPoll();
      } else if (next === 'connecting' || next === 'reconnecting' || next === 'offline') {
        startPolling();
      }
    }));
  }

  function stop() {
    stopPolling();
    unsubscribes.splice(0).forEach((unsubscribe) => unsubscribe());
  }

  onUnmounted(stop);
  start();

  return { status, lastEventId, start, stop };
}

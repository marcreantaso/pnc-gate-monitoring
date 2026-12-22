import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick } from 'vue';
import { useSourceStream } from '../src/composables/useSourceStream';
import { gateApi } from '../src/services/api';

class FakeSocket {
  static instances: FakeSocket[] = [];
  url: string;
  closed = false;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;

  constructor(url: string) {
    this.url = url;
    FakeSocket.instances.push(this);
  }

  close() {
    this.closed = true;
    this.onclose?.();
  }

  emit(payload: unknown) {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }
}

vi.mock('../src/services/api', () => ({
  gateApi: { getRecognitionToken: vi.fn(async () => ({ wsUrl: 'ws://x/stream?source=webcam', token: 'tok' })) },
}));

describe('useSourceStream', () => {
  beforeEach(() => {
    FakeSocket.instances = [];
    vi.stubGlobal('WebSocket', FakeSocket);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('opens the socket with the source url plus token', async () => {
    const scope = effectScope();
    const stream = scope.run(() => useSourceStream())!;
    await stream.open(3);

    expect(gateApi.getRecognitionToken).toHaveBeenCalledWith(3);
    expect(FakeSocket.instances[0].url).toBe('ws://x/stream?source=webcam&faces=1&token=tok');
    scope.stop();
  });

  it('stores frames and marks the stream connected', async () => {
    const scope = effectScope();
    const stream = scope.run(() => useSourceStream())!;
    await stream.open();
    FakeSocket.instances[0].onopen?.();
    FakeSocket.instances[0].emit({ type: 'frame', frame: 'abc', width: 640, height: 480, detections: [] });
    await nextTick();

    expect(stream.frameSrc.value).toBe('data:image/jpeg;base64,abc');
    expect(stream.frameWidth.value).toBe(640);
    expect(stream.connected.value).toBe(true);
    scope.stop();
  });

  it('close() ends the socket and clears the frame', async () => {
    const scope = effectScope();
    const stream = scope.run(() => useSourceStream())!;
    await stream.open();
    FakeSocket.instances[0].emit({ type: 'frame', frame: 'abc' });
    stream.close();

    expect(FakeSocket.instances[0].closed).toBe(true);
    expect(stream.frameSrc.value).toBe('');
    expect(stream.connected.value).toBe(false);
    scope.stop();
  });

  it('opening again closes the previous socket', async () => {
    const scope = effectScope();
    const stream = scope.run(() => useSourceStream())!;
    await stream.open();
    await stream.open(2);

    expect(FakeSocket.instances[0].closed).toBe(true);
    expect(FakeSocket.instances[1].closed).toBe(false);
    scope.stop();
  });
});

describe('useSourceStream frames=0 (detections-only)', () => {
  beforeEach(() => {
    FakeSocket.instances = [];
    vi.stubGlobal('WebSocket', FakeSocket);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('adds frames=0 to the socket url when frames are disabled', async () => {
    const scope = effectScope();
    const stream = scope.run(() => useSourceStream())!;
    await stream.open(3, { faces: true, frames: false });

    expect(FakeSocket.instances[0].url).toBe('ws://x/stream?source=webcam&faces=1&frames=0&token=tok');
    scope.stop();
  });

  it('keeps detections when the message carries no frame bytes', async () => {
    const scope = effectScope();
    const stream = scope.run(() => useSourceStream())!;
    await stream.open(3, { frames: false });
    FakeSocket.instances[0].emit({ type: 'frame', frame: null, width: 960, height: 540, detections: [{ box: [1, 2, 3, 4] }] });
    await nextTick();

    expect(stream.frameSrc.value).toBe('');
    expect(stream.detections.value).toEqual([{ box: [1, 2, 3, 4] }]);
    expect(stream.frameWidth.value).toBe(960);
    scope.stop();
  });
});

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gateApi } from '../src/services/api';
import { useSettingsStore } from '../src/stores/settings';

vi.mock('../src/services/api', () => ({
  gateApi: {
    getSettings: vi.fn(),
    updateSettings: vi.fn(),
  },
  extractApiError: (_err: unknown, fallback: string) => fallback,
}));

const sample = {
  campusName: 'University of Cabuyao',
  faceStrictThreshold: 0.45,
  faceLooseThreshold: 0.6,
  attemptTokenTtl: 60,
  accessLogRetentionDays: 365,
  snapshotRetentionDays: 90,
  alertRepeatThreshold: 5,
  alertRepeatWindowMinutes: 10,
  alertOfflineMinutes: 5,
  alertEmailTo: '',
};

describe('settings store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('loads settings from the API', async () => {
    vi.mocked(gateApi.getSettings).mockResolvedValue(sample);
    const settings = useSettingsStore();
    await settings.load();
    expect(settings.values?.campusName).toBe('University of Cabuyao');
    expect(settings.error).toBe('');
  });

  it('marks saved after a successful update', async () => {
    vi.mocked(gateApi.updateSettings).mockResolvedValue({ ...sample, campusName: 'New Campus' });
    const settings = useSettingsStore();
    await settings.save({ ...sample, campusName: 'New Campus' });
    expect(settings.saved).toBe(true);
    expect(settings.values?.campusName).toBe('New Campus');
  });

  it('surfaces the fallback error when loading fails', async () => {
    vi.mocked(gateApi.getSettings).mockRejectedValue(new Error('boom'));
    const settings = useSettingsStore();
    await settings.load();
    expect(settings.error).toBe('Failed to load settings.');
    expect(settings.values).toBeNull();
  });
});

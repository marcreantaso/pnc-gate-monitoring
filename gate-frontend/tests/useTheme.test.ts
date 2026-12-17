import { afterEach, describe, expect, it, vi } from 'vitest';

function stubSystemDark(dark: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: dark,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  document.documentElement.removeAttribute('data-theme');
});

describe('useTheme', () => {
  it('resolves to dark from the system preference in auto mode', async () => {
    stubSystemDark(true);
    const { useTheme } = await import('../src/composables/useTheme');
    const { resolvedTheme } = useTheme();
    expect(resolvedTheme.value).toBe('dark');
  });

  it('resolves to light from the system preference in auto mode', async () => {
    stubSystemDark(false);
    const { useTheme } = await import('../src/composables/useTheme');
    const { resolvedTheme } = useTheme();
    expect(resolvedTheme.value).toBe('light');
  });
});

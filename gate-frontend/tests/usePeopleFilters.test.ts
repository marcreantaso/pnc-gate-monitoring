import { beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick } from 'vue';
import { EMPTY_FILTERS, usePeopleFilters } from '../src/composables/usePeopleFilters';

describe('usePeopleFilters', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('applies external queries immediately without waiting for the debounce', () => {
    const apply = vi.fn();
    const scope = effectScope();
    const { applyNow } = scope.run(() => usePeopleFilters({ ...EMPTY_FILTERS }, apply))!;

    applyNow({ search: '2302510' });

    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledWith(expect.objectContaining({ search: '2302510' }));
    scope.stop();
  });

  it('debounces typing in the directory search', async () => {
    const apply = vi.fn();
    const scope = effectScope();
    const { filters } = scope.run(() => usePeopleFilters({ ...EMPTY_FILTERS }, apply))!;

    filters.value.search = 'marc';
    await nextTick();
    expect(apply).not.toHaveBeenCalled();

    vi.advanceTimersByTime(350);
    expect(apply).toHaveBeenCalledWith(expect.objectContaining({ search: 'marc' }));
    scope.stop();
  });

  it('a chip resets other filters but keeps the search text', () => {
    const apply = vi.fn();
    const scope = effectScope();
    const { filters, selectChip } = scope.run(() => usePeopleFilters({ ...EMPTY_FILTERS }, apply))!;

    filters.value.search = 'ana';
    filters.value.status = 'active';
    selectChip('ccs');

    expect(filters.value).toEqual({ ...EMPTY_FILTERS, search: 'ana', department: 'CCS' });
    scope.stop();
  });
});

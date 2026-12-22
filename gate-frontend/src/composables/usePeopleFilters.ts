import { computed, onUnmounted, ref, watch } from 'vue';

export interface PeopleFilters {
  search: string;
  department: string;
  program: string;
  yearLevel: string;
  status: string;
}

export const EMPTY_FILTERS: PeopleFilters = { search: '', department: '', program: '', yearLevel: '', status: '' };

const CHIPS: { id: string; label: string; apply: Partial<PeopleFilters> }[] = [
  { id: 'all', label: 'All', apply: {} },
  { id: 'ccs', label: 'CCS', apply: { department: 'CCS' } },
  { id: 'bscs', label: 'BSCS', apply: { program: 'BSCS' } },
  { id: 'fourth', label: '4th Year', apply: { yearLevel: '4th Year' } },
  { id: 'active', label: 'Active', apply: { status: 'active' } },
];

export function usePeopleFilters(initial: PeopleFilters, apply: (filters: PeopleFilters) => void) {
  const filters = ref<PeopleFilters>({ ...initial });
  let timer: number | undefined;

  const chips = computed(() =>
    CHIPS.map((chip) => ({
      id: chip.id,
      label: chip.label,
      active: Object.entries(chip.apply).every(([key, value]) => filters.value[key as keyof PeopleFilters] === value)
        && (chip.id !== 'all' || Object.entries(filters.value).every(([key, value]) => key === 'search' || !value)),
    })),
  );

  function selectChip(id: string) {
    const chip = CHIPS.find((c) => c.id === id);
    if (!chip) return;
    filters.value = { ...EMPTY_FILTERS, search: filters.value.search, ...chip.apply };
  }

  watch(
    filters,
    (value) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => apply({ ...value }), 350);
    },
    { deep: true },
  );

  function applyNow(next?: Partial<PeopleFilters>) {
    if (next) filters.value = { ...filters.value, ...next };
    window.clearTimeout(timer);
    apply({ ...filters.value });
  }

  onUnmounted(() => window.clearTimeout(timer));

  return { filters, chips, selectChip, applyNow };
}

<script setup lang="ts">
import { Filter, Plus, Upload } from 'lucide-vue-next';
import type { PersonRecord } from '../../types';
import type { PeopleFilters } from '../../composables/usePeopleFilters';

const props = defineProps<{
  users: PersonRecord[];
  loading: boolean;
  total: number;
  page: number;
  lastPage: number;
  perPage: number;
  selectedId: number;
  filters: PeopleFilters;
  chips: { id: string; label: string; active: boolean }[];
}>();

const emit = defineEmits<{
  select: [id: number];
  'update:filters': [filters: PeopleFilters];
  'select-chip': [id: string];
  page: [page: number];
  add: [];
  import: [];
}>();

function badge(u: PersonRecord) {
  if (u.status !== 'active') return u.status.toUpperCase();
  return u.isInside ? 'INSIDE' : 'OUTSIDE';
}

function rangeLabel() {
  if (!props.total) return 'Showing 0 of 0 students';
  const start = (props.page - 1) * props.perPage + 1;
  const end = Math.min(props.page * props.perPage, props.total);
  return `Showing ${start}-${end} of ${props.total.toLocaleString()} students`;
}
</script>

<template>
  <section class="flex flex-col gap-3 min-h-0">
    <div class="flex flex-wrap gap-2">
      <button type="button" class="flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--brand-500)] px-3 py-2 text-xs font-bold text-[var(--on-brand)] cursor-pointer" @click="emit('add')">
        <Plus class="h-4 w-4" /> Add Person
      </button>
      <button type="button" class="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs font-semibold text-[var(--text)] cursor-pointer" @click="emit('import')">
        <Upload class="h-4 w-4" /> Import CSV
      </button>
    </div>

    <div class="flex items-center gap-2 w-full min-w-0">
      <input
        :value="filters.search"
        type="search"
        placeholder="Search students by name, ID, or department..."
        class="flex-1 min-w-0 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand-500)] focus:outline-none"
        @input="emit('update:filters', { ...filters, search: ($event.target as HTMLInputElement).value })"
      />
      <button type="button" aria-label="Filters" class="shrink-0 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-2 text-[var(--text-muted)] cursor-pointer">
        <Filter class="h-4 w-4" />
      </button>
    </div>

    <div class="flex items-center gap-2 overflow-x-auto no-scrollbar whitespace-nowrap">
      <button
        v-for="chip in chips"
        :key="chip.id"
        type="button"
        :class="[
          'shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors',
          chip.active
            ? 'border-[var(--brand-500)] bg-[var(--brand-900)] text-[var(--brand-300)]'
            : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)]',
        ]"
        @click="emit('select-chip', chip.id)"
      >
        {{ chip.label }}
      </button>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
      <p v-if="loading" class="px-4 py-3 text-xs text-[var(--text-muted)]">Loading…</p>
      <p v-else-if="!users.length" class="px-4 py-3 text-xs text-[var(--text-muted)]">No people match.</p>
      <button
        v-for="u in users"
        :key="u.id"
        type="button"
        :class="[
          'w-full text-left px-4 py-3 border-b border-[var(--border)] last:border-none cursor-pointer transition-colors',
          selectedId === u.id
            ? 'border-l-2 border-l-[var(--brand-500)] bg-[var(--brand-900)]'
            : 'hover:bg-[var(--surface-2)]',
        ]"
        @click="emit('select', u.id)"
      >
        <div class="flex items-start justify-between gap-2 min-w-0">
          <p class="min-w-0 truncate text-sm font-bold uppercase tracking-[0.02em] text-[var(--text)]">{{ u.fullName }}</p>
          <span style="letter-spacing: 0.05em" :class="['shrink-0 rounded-full border px-2 py-0.5 font-mono-tabular text-[11px] font-semibold uppercase', u.status === 'active' ? 'border-[var(--pill-border)] bg-[var(--pill-bg)] text-[var(--pill-text)]' : 'border-[var(--danger)] text-[var(--danger)]']">
            {{ badge(u) }}
          </span>
        </div>
        <p class="mt-0.5 truncate text-xs font-mono-tabular text-[var(--text-muted)]">
          ID: {{ u.displayId }} · {{ [u.program, u.yearLevel].filter(Boolean).join(' ') || u.department }}
        </p>
        <p class="truncate font-mono-tabular text-[11px] text-[var(--text-muted)]">{{ u.department }}</p>
      </button>
    </div>

    <div class="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
      <span>{{ rangeLabel() }}</span>
      <span class="flex gap-1">
        <button type="button" :disabled="page <= 1 || loading" class="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 font-semibold text-[var(--text)] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer" @click="emit('page', page - 1)">Prev</button>
        <button type="button" :disabled="page >= lastPage || loading" class="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 font-semibold text-[var(--text)] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer" @click="emit('page', page + 1)">Next</button>
      </span>
    </div>
  </section>
</template>

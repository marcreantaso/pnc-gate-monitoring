<script setup lang="ts">
import { VisAxis, VisStackedBar, VisStackedBarSelectors, VisXYContainer } from '@unovis/vue';
import { computed, onMounted, ref } from 'vue';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../components/ui/card';
import {
  ChartContainer,
  ChartCrosshair,
  ChartTooltipContent,
  componentToString,
  type ChartConfig,
} from '../components/ui/chart';
import { useRealtime } from '../composables/useRealtime';
import { useDashboardStore } from '../stores/dashboard';

const dashboard = useDashboardStore();

interface FlowRow {
  idx: number;
  hour: string;
  entries: number;
  exits: number;
}

type SeriesKey = 'entries' | 'exits';

const rows = computed<FlowRow[]>(() =>
  (dashboard.summary?.entriesPerHour ?? []).map((r, idx) => ({ idx, ...r })),
);

const chartConfig = {
  entries: { label: 'Entries', color: 'var(--chart-1)' },
  exits: { label: 'Exits', color: 'var(--chart-2)' },
} satisfies ChartConfig;

const series: { key: SeriesKey; label: string }[] = [
  { key: 'entries', label: 'Entries' },
  { key: 'exits', label: 'Exits' },
];

const visible = ref<Record<SeriesKey, boolean>>({ entries: true, exits: true });

function toggleSeries(key: SeriesKey) {
  const other: SeriesKey = key === 'entries' ? 'exits' : 'entries';
  if (!visible.value[other]) return;
  visible.value = { ...visible.value, [key]: !visible.value[key] };
}

const x = (d: FlowRow) => d.idx;
const yEntries = (d: FlowRow) => d.entries;
const yExits = (d: FlowRow) => d.exits;

const yAccessors = computed(() => [
  ...(visible.value.entries ? [yEntries] : []),
  ...(visible.value.exits ? [yExits] : []),
]);
const seriesColors = computed(() => [
  ...(visible.value.entries ? [chartConfig.entries.color] : []),
  ...(visible.value.exits ? [chartConfig.exits.color] : []),
]);

const xTickFormat = (v: number) => (v % 4 === 0 ? rows.value[v]?.hour ?? '' : '');

const selectedHour = ref<string | null>(null);

const barEvents = {
  [VisStackedBarSelectors.bar]: {
    click: (d: { datum: FlowRow }) => {
      selectedHour.value = selectedHour.value === d.datum.hour ? null : d.datum.hour;
    },
  },
};

const tooltipTemplate = componentToString(chartConfig, ChartTooltipContent, {
  indicator: 'line',
  labelFormatter: (value: number | Date) => rows.value[Number(value)]?.hour ?? String(value),
});

const manilaHourFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Manila',
  hour: '2-digit',
  hour12: false,
});

function manilaHourLabel(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${manilaHourFormatter.format(date)}:00`;
}

const transactions = computed(() => {
  const list = dashboard.summary?.recentTransactions ?? [];
  if (!selectedHour.value) return list;
  return list.filter((t) => manilaHourLabel(t.scannedAt) === selectedHour.value);
});

useRealtime({
  events: [
    { channel: 'gates', event: '.access.decided' },
    { channel: 'gates', event: '.gate.status_changed' },
    { channel: 'cameras', event: '.camera.status_changed' },
  ],
  onPoll: () => dashboard.load(),
});

onMounted(() => dashboard.load());
</script>

<template>
  <div class="space-y-6">
    <h1 class="text-lg font-semibold tracking-wide text-[var(--text)]">Dashboard</h1>
    <p v-if="dashboard.loading" class="text-sm text-[var(--text-muted)]">Loading…</p>
    <p v-else-if="dashboard.error" class="text-sm font-semibold text-[var(--danger)]">{{ dashboard.error }}</p>

    <template v-else-if="dashboard.summary">
      <section class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p class="text-xs text-[var(--text-muted)]">Inside Campus</p>
          <p class="mt-2 text-3xl font-semibold font-mono-tabular text-[var(--success)]">{{ dashboard.summary.insideCount }}</p>
        </div>
        <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p class="text-xs text-[var(--text-muted)]">Entries Today</p>
          <p class="mt-2 text-3xl font-semibold font-mono-tabular text-[var(--text)]">{{ dashboard.summary.entriesToday }}</p>
        </div>
        <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p class="text-xs text-[var(--text-muted)]">Exits Today</p>
          <p class="mt-2 text-3xl font-semibold font-mono-tabular text-[var(--text)]">{{ dashboard.summary.exitsToday }}</p>
        </div>
        <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p class="text-xs text-[var(--text-muted)]">Failed Today</p>
          <p class="mt-2 text-3xl font-semibold font-mono-tabular text-[var(--danger)]">{{ dashboard.summary.failedToday }}</p>
        </div>
        <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p class="text-xs text-[var(--text-muted)]">Active Gates</p>
          <p class="mt-2 text-3xl font-semibold font-mono-tabular text-[var(--text)]">{{ dashboard.summary.activeGates }}/{{ dashboard.summary.totalGates }}</p>
        </div>
        <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p class="text-xs text-[var(--text-muted)]">Camera Availability</p>
          <p class="mt-2 text-3xl font-semibold font-mono-tabular text-[var(--text)]">{{ dashboard.summary.cameraAvailability.percent }}%</p>
          <p class="text-xs text-[var(--text-muted)]">{{ dashboard.summary.cameraAvailability.total === 0 ? 'No cameras configured' : `${dashboard.summary.cameraAvailability.online}/${dashboard.summary.cameraAvailability.total} online` }}</p>
        </div>
        <div class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-2">
          <p class="text-xs text-[var(--text-muted)]">Open Alerts</p>
          <p class="mt-2 text-3xl font-semibold font-mono-tabular text-[var(--warning)]">{{ dashboard.summary.openAlerts }}</p>
        </div>
      </section>

      <Card>
        <CardHeader class="flex flex-row items-start justify-between gap-3">
          <div class="space-y-1">
            <CardTitle class="text-sm font-bold">Entries &amp; Exits Today</CardTitle>
            <CardDescription>Hourly flow across all gates · click a bar to filter transactions</CardDescription>
          </div>
          <div class="flex shrink-0 items-center gap-2">
            <button
              v-for="s in series"
              :key="s.key"
              type="button"
              :aria-pressed="visible[s.key]"
              :class="[
                'flex items-center gap-1.5 rounded-full border border-[var(--border)] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider transition-opacity cursor-pointer',
                visible[s.key] ? 'opacity-100' : 'opacity-40',
              ]"
              @click="toggleSeries(s.key)"
            >
              <span class="h-2 w-2 rounded-xs" :style="{ backgroundColor: chartConfig[s.key].color }" />
              {{ s.label }}
            </button>
          </div>
        </CardHeader>
        <CardContent>
          <ChartContainer :config="chartConfig" class="aspect-auto h-64 w-full" cursor>
            <VisXYContainer :data="rows" :margin="{ left: 4, right: 8, top: 8, bottom: 0 }">
              <VisStackedBar
                :x="x"
                :y="yAccessors"
                :color="seriesColors"
                :rounded-corners="3"
                :bar-padding="0.25"
                cursor="pointer"
                :events="barEvents"
              />
              <VisAxis type="x" :tick-format="xTickFormat" :grid-line="false" />
              <VisAxis type="y" :grid-line="true" />
              <ChartCrosshair :x="x" :template="tooltipTemplate" :color="seriesColors" :y="[yEntries, yExits]" />
            </VisXYContainer>
          </ChartContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader class="flex flex-row items-center justify-between gap-3">
          <CardTitle class="text-sm font-bold">Recent Transactions</CardTitle>
          <button
            v-if="selectedHour"
            type="button"
            class="rounded-full border border-[var(--pill-border)] bg-[var(--pill-bg)] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--pill-text)] cursor-pointer"
            @click="selectedHour = null"
          >
            Filtered: {{ selectedHour }} ✕
          </button>
        </CardHeader>
        <CardContent class="space-y-2">
          <p v-if="!transactions.length" class="text-xs text-[var(--text-muted)]">
            No transactions{{ selectedHour ? ` in ${selectedHour}` : '' }}.
          </p>
          <div
            v-for="t in transactions"
            :key="t.id"
            class="flex items-center justify-between rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs"
          >
            <span><strong class="text-[var(--text)]">{{ t.personName }}</strong> <span class="font-mono-tabular text-[var(--text-muted)]">{{ t.displayId }}</span> · {{ t.gateName }} · {{ t.direction }}</span>
            <span :class="['font-bold uppercase', t.decision === 'GRANTED' ? 'text-[var(--success)]' : 'text-[var(--danger)]']">{{ t.decision }}</span>
          </div>
        </CardContent>
      </Card>
    </template>
  </div>
</template>

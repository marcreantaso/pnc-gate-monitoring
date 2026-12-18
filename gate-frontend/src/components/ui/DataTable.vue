<script setup>
defineProps({
  columns: {
    type: Array,
    required: true,
  },
  rows: {
    type: Array,
    default: () => [],
  },
  emptyText: {
    type: String,
    default: 'No matching records found.',
  },
  rowKey: {
    type: String,
    default: 'id',
  },
})
</script>

<template>
  <div class="card data-table-wrap">
    <div class="data-table-scroll">
      <table class="data-table">
        <thead>
          <tr>
            <th
              v-for="col in columns"
              :key="col.key"
              :class="{ 'text-right': col.align === 'right' }"
            >
              {{ col.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="rows.length === 0">
            <td :colspan="columns.length" class="data-table__empty">
              {{ emptyText }}
            </td>
          </tr>
          <tr v-for="(row, idx) in rows" :key="row[rowKey] ?? idx">
            <td
              v-for="col in columns"
              :key="col.key"
              :class="[col.cellClass, { 'text-right': col.align === 'right' }]"
            >
              <slot :name="`cell-${col.key}`" :row="row" :value="row[col.key]">
                {{ row[col.key] }}
              </slot>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="$slots.footer" class="data-table__footer">
      <slot name="footer" />
    </div>
  </div>
</template>

<style scoped>
.data-table-wrap {
  overflow: hidden;
}

.data-table-scroll {
  overflow-x: auto;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
  font-size: 0.875rem;
}

.data-table thead tr {
  background: var(--surface-2);
  color: var(--text-muted);
  font-size: 0.6875rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.data-table th,
.data-table td {
  padding: 0.8rem 1.125rem;
  border-bottom: 1px solid var(--border);
  white-space: nowrap;
}

.data-table tbody tr:last-child td {
  border-bottom: 0;
}

.data-table tbody tr:hover {
  background: rgba(255, 255, 255, 0.02);
}

.text-right {
  text-align: right;
}

.data-table__empty {
  text-align: center;
  color: var(--text-muted);
  padding: 2rem 1rem !important;
}

.data-table__footer {
  padding: 0.75rem 1.125rem;
  border-top: 1px solid var(--border);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  font-size: 0.75rem;
  color: var(--text-muted);
}
</style>

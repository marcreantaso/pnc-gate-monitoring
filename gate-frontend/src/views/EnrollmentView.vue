<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import AddPersonModal, { type PersonForm } from '../components/people/AddPersonModal.vue';
import EnrollmentDirectory from '../components/people/EnrollmentDirectory.vue';
import EnrollmentProfile from '../components/people/EnrollmentProfile.vue';
import FaceEnrollmentCard from '../components/people/FaceEnrollmentCard.vue';
import ImportCsvModal from '../components/people/ImportCsvModal.vue';
import { usePeopleFilters } from '../composables/usePeopleFilters';
import { useToast } from '../composables/useToast';
import { useEnrollmentStore } from '../stores/enrollment';
import type { CredentialRecord, CredentialType } from '../types';
import { formatDateTime } from '../utils/datetime';

const enrollment = useEnrollmentStore();
const route = useRoute();
const { push: pushToast } = useToast();

const selectedId = ref(0);
const selected = computed(() => enrollment.users.find((u) => u.id === selectedId.value) ?? enrollment.users[0] ?? null);

const addOpen = ref(false);
const editOpen = ref(false);
const importOpen = ref(false);

const { filters, chips, selectChip, applyNow } = usePeopleFilters(
  { ...enrollment.filters, search: String(route.query.q ?? '') },
  async (value) => {
    enrollment.filters = value;
    await enrollment.fetchUsers(1);
  },
);

watch(
  () => route.query.q,
  (q, previous) => {
    const value = String(q ?? '').trim();
    if (previous === undefined) {
      filters.value.search = value;
      enrollment.filters.search = value;
      return;
    }
    applyNow({ search: value });
  },
  { immediate: true },
);

onMounted(async () => {
  await enrollment.fetchUsers();
  if (enrollment.users[0]) selectedId.value = enrollment.users[0].id;
});

watch(selectedId, (id) => {
  if (id) void enrollment.loadHistory(id);
});

async function savePerson(form: PersonForm) {
  if (editOpen.value && selected.value) {
    const updated = await enrollment.updateUser(selected.value.id, form);
    if (updated) editOpen.value = false;
    return;
  }
  const created = await enrollment.createUser({ ...form, program: form.program || null, yearLevel: form.yearLevel || null, section: form.section || null, role: null, status: 'active' });
  if (created) {
    selectedId.value = created.id;
    addOpen.value = false;
  }
}

async function assignCredential(type: CredentialType, value: string) {
  if (selected.value) await enrollment.issueCredential(selected.value.id, type, value);
}

async function replaceCredential(credential: CredentialRecord) {
  if (selected.value) await enrollment.replaceCredential(selected.value.id, credential.id, credential.type === 'QR' ? '' : credential.value);
}

async function archiveCredential(credential: CredentialRecord) {
  if (!selected.value) return;
  const updated = await enrollment.archiveCredential(selected.value.id, credential.id);
  pushToast(
    updated ? (credential.archivedAt ? 'Token restored' : 'Token archived') : enrollment.error,
    updated ? 'success' : 'error',
  );
}

async function deleteCredential(credential: CredentialRecord) {
  if (!selected.value) return;
  const updated = await enrollment.deleteCredential(selected.value.id, credential.id);
  pushToast(updated ? 'Token deleted' : enrollment.error, updated ? 'success' : 'error');
}

async function toggleCredential(credentialId: number) {
  if (selected.value) await enrollment.toggleCredential(selected.value.id, credentialId);
}

async function revokeCredential(credentialId: number) {
  if (selected.value) await enrollment.revokeCredential(selected.value.id, credentialId);
}

async function toggleStatus() {
  if (selected.value) await enrollment.toggleStatus(selected.value.id);
}

function setFilters(value: typeof filters.value) {
  filters.value = value;
}

function selectPerson(id: number) {
  selectedId.value = id;
}

async function changePage(target: number) {
  await enrollment.fetchUsers(target);
}
</script>

<template>
  <div class="grid grid-cols-1 gap-6 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
    <div class="min-w-0 lg:h-[calc(100vh-130px)]">
      <EnrollmentDirectory
        :users="enrollment.users"
        :loading="enrollment.loading"
        :total="enrollment.total"
        :page="enrollment.page"
        :last-page="enrollment.lastPage"
        :per-page="enrollment.perPage"
        :selected-id="selected?.id ?? 0"
        :filters="filters"
        :chips="chips"
        @select="selectPerson"
        @update:filters="setFilters"
        @select-chip="selectChip"
        @page="changePage"
        @add="addOpen = true"
        @import="importOpen = true"
      />
    </div>

    <div class="min-w-0 space-y-4">
      <p v-if="enrollment.error" class="text-xs font-semibold text-[var(--danger)]">{{ enrollment.error }}</p>

      <template v-if="selected">
        <EnrollmentProfile
          :person="selected"
          :credential-busy-id="enrollment.credentialBusyId"
          @assign="assignCredential"
          @toggle="toggleCredential"
          @replace="replaceCredential"
          @revoke="revokeCredential"
          @archive="archiveCredential"
          @delete="deleteCredential"
          @toggle-status="toggleStatus"
          @edit="editOpen = true"
        />

        <FaceEnrollmentCard :person="selected" @enrolled="enrollment.fetchUsers(enrollment.page)" />

        <section class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2">
          <h3 class="text-xs font-bold uppercase text-[var(--text-muted)]">Access History</h3>
          <p v-if="!enrollment.history.length" class="text-xs text-[var(--text-muted)]">No access logs for this person.</p>
          <div v-for="log in enrollment.history" :key="log.id" class="flex items-center justify-between gap-2 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs">
            <span class="truncate font-mono-tabular text-[var(--text-muted)]">{{ formatDateTime(log.scannedAt) }} · {{ log.gateName }} · {{ log.direction }}</span>
            <span :class="['shrink-0 font-bold uppercase', log.decision === 'GRANTED' ? 'text-[var(--success)]' : 'text-[var(--danger)]']">{{ log.decision }}</span>
          </div>
        </section>
      </template>
      <p v-else class="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--text-muted)]">
        Select a person to view their profile.
      </p>
    </div>

    <AddPersonModal :open="addOpen" :busy="enrollment.busy" @close="addOpen = false" @save="savePerson" />
    <AddPersonModal :open="editOpen" :person="selected" :busy="enrollment.busy" @close="editOpen = false" @save="savePerson" />
    <ImportCsvModal :open="importOpen" @close="importOpen = false" @imported="enrollment.fetchUsers(1)" />
  </div>
</template>

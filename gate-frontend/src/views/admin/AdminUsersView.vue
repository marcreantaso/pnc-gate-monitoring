<script setup>
import { reactive, ref } from 'vue'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppModal from '@/components/ui/AppModal.vue'
import DataTable from '@/components/ui/DataTable.vue'
import { useToast } from '@/composables/useToast'
import { ADMIN_ROLES, ROLE_PERMISSIONS } from '@/constants/roles'
import { useAdminStore } from '@/stores/adminStore'
import { statusTone } from '@/utils/formatters'

const adminStore = useAdminStore()
const { showToast } = useToast()

const modalOpen = ref(false)
const editingUserId = ref(null)
const formError = ref('')

const form = reactive({
  name: '',
  email: '',
  role: 'Administrator',
  status: 'Active',
})

const columns = [
  { key: 'name', label: 'Name' },
  { key: 'role', label: 'Role' },
  { key: 'status', label: 'Status' },
  { key: 'lastLogin', label: 'Last login', cellClass: 'font-mono-tabular' },
  { key: 'action', label: 'Action', align: 'right' },
]

function openAddModal() {
  editingUserId.value = null
  form.name = ''
  form.email = ''
  form.role = 'Administrator'
  form.status = 'Active'
  formError.value = ''
  modalOpen.value = true
}

function openEditModal(usr) {
  editingUserId.value = usr.id
  form.name = usr.name
  form.email = usr.email
  form.role = usr.role
  form.status = usr.status
  formError.value = ''
  modalOpen.value = true
}

function saveUser() {
  if (!form.name.trim() || !form.email.trim()) {
    formError.value = 'Name and institutional email are required.'
    return
  }
  if (editingUserId.value) {
    adminStore.updateAdminUser(editingUserId.value, form)
    showToast(`Updated permissions for ${form.name}.`)
  } else {
    adminStore.addAdminUser(form)
    showToast(`Added administrator ${form.name}.`)
  }
  modalOpen.value = false
}
</script>

<template>
  <div class="stack-md">
    <div class="toolbar-right">
      <AppButton variant="primary" @click="openAddModal">Add user</AppButton>
    </div>

    <div class="grid-12">
      <div class="col-span-8">
        <DataTable :columns="columns" :rows="adminStore.users">
          <template #cell-name="{ value }">
            <span class="font-bold">{{ value }}</span>
          </template>
          <template #cell-status="{ value }">
            <AppBadge :tone="statusTone(value)">{{ value }}</AppBadge>
          </template>
          <template #cell-action="{ row }">
            <AppButton variant="secondary" size="sm" @click="openEditModal(row)">Edit</AppButton>
          </template>
        </DataTable>
      </div>

      <div class="col-span-4 card panel-pad stack-sm">
        <h2 class="panel-title">Role permissions</h2>
        <div v-for="perm in ROLE_PERMISSIONS" :key="perm.permission" class="perm-row">
          <span>{{ perm.permission }}</span>
          <AppBadge tone="info" :dot="false">{{ perm.scope }}</AppBadge>
        </div>
      </div>
    </div>

    <AppModal
      :open="modalOpen"
      :title="editingUserId ? 'Edit Administrator' : 'Add Administrator'"
      max-width="460px"
      @close="modalOpen = false"
    >
      <form class="stack-sm" @submit.prevent="saveUser">
        <div>
          <label class="field-label">Full name</label>
          <input v-model="form.name" type="text" class="app-input" placeholder="e.g., Carla Dizon" />
        </div>
        <div>
          <label class="field-label">Institutional email</label>
          <input
            v-model="form.email"
            type="email"
            class="app-input"
            placeholder="carla.dizon@pnc.edu.ph"
          />
        </div>
        <div class="grid-2">
          <div>
            <label class="field-label">Role</label>
            <select v-model="form.role" class="app-select">
              <option v-for="r in ADMIN_ROLES" :key="r">{{ r }}</option>
            </select>
          </div>
          <div>
            <label class="field-label">Status</label>
            <select v-model="form.status" class="app-select">
              <option>Active</option>
              <option>Inactive</option>
            </select>
          </div>
        </div>
        <p v-if="formError" class="form-error">{{ formError }}</p>
      </form>
      <template #footer>
        <AppButton variant="secondary" @click="modalOpen = false">Cancel</AppButton>
        <AppButton variant="primary" @click="saveUser">
          {{ editingUserId ? 'Save Changes' : 'Create User' }}
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
.toolbar-right {
  display: flex;
  justify-content: flex-end;
}

.panel-pad {
  padding: 1.25rem;
}

.panel-title {
  margin: 0 0 0.25rem;
  font-size: 1rem;
  font-weight: 800;
}

.perm-row {
  padding: 0.55rem 0;
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.875rem;
}

.perm-row:last-child {
  border-bottom: 0;
}

.form-error {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--danger);
}
</style>

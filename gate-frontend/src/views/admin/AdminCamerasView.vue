<script setup>
import { reactive, watch } from 'vue'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import { useToast } from '@/composables/useToast'
import { useAdminStore } from '@/stores/adminStore'
import { statusTone } from '@/utils/formatters'
import { validateCameraConfig } from '@/utils/validators'

const adminStore = useAdminStore()
const { showToast } = useToast()

const drafts = reactive({})

function syncDrafts() {
  for (const cam of adminStore.cameras) {
    drafts[cam.id] = {
      name: cam.name,
      rtspUrl: cam.rtspUrl,
      placement: cam.placement,
    }
  }
}

watch(() => adminStore.cameras, syncDrafts, { immediate: true, deep: true })

function handleTest(camId) {
  const latency = adminStore.testCamera(camId)
  showToast(`Camera ${camId} RTSP handshake succeeded (${latency}ms).`)
}

function handleSave(camId) {
  const err = validateCameraConfig(drafts[camId])
  if (err) {
    showToast(err, 'warning')
    return
  }
  adminStore.saveCamera(camId, drafts[camId])
  showToast(`Camera ${camId} configuration saved.`)
}
</script>

<template>
  <div class="stack-md">
    <div class="grid-3">
      <div v-for="cam in adminStore.cameras" :key="cam.id" class="card cam-card stack-sm">
        <div class="cam-preview">Camera {{ cam.id }} Snapshot Preview</div>
        <div class="row-between">
          <h3 class="cam-title">Camera {{ cam.id }}</h3>
          <AppBadge :tone="statusTone(cam.status)">{{ cam.status }}</AppBadge>
        </div>

        <div>
          <label class="field-label">Name</label>
          <input v-model="drafts[cam.id].name" type="text" class="app-input" />
        </div>
        <div>
          <label class="field-label">RTSP URL</label>
          <input v-model="drafts[cam.id].rtspUrl" type="text" class="app-input font-mono-tabular" />
        </div>
        <div>
          <label class="field-label">Placement</label>
          <input v-model="drafts[cam.id].placement" type="text" class="app-input" />
        </div>

        <div class="cam-actions">
          <AppButton variant="secondary" class="flex-1" @click="handleTest(cam.id)">Test</AppButton>
          <AppButton variant="primary" class="flex-1" @click="handleSave(cam.id)">Save</AppButton>
        </div>
      </div>
    </div>

    <div class="alert-banner alert-banner--info">
      <span>
        Note: The system is designed for exactly three cameras. Confirm placement and shared
        coverage area before go-live.
      </span>
    </div>
  </div>
</template>

<style scoped>
.cam-card {
  padding: 1rem;
}

.cam-preview {
  height: 9rem;
  border-radius: var(--radius-input);
  border: 1px solid var(--border);
  background: var(--surface-2);
  color: var(--text-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.75rem;
  font-weight: 700;
}

.cam-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 800;
}

.cam-actions {
  display: flex;
  gap: 0.5rem;
  padding-top: 0.25rem;
}

.flex-1 {
  flex: 1;
}
</style>

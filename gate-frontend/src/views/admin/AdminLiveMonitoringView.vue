<script setup>
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import { useToast } from '@/composables/useToast'
import { useAdminStore } from '@/stores/adminStore'
import { formatScore, statusTone } from '@/utils/formatters'

const adminStore = useAdminStore()
const { showToast } = useToast()

function triggerSampleDetection(confidence, direction = 'Entry') {
  const { result, displayName } = adminStore.simulateGateDetection({
    studentName: 'Juan Dela Cruz',
    studentId: '2022-00123',
    cameraId: 1,
    direction,
    confidence,
  })
  showToast(`Simulated ${result} detection: ${displayName} (${confidence.toFixed(2)})`)
}
</script>

<template>
  <div class="stack-md">
    <div class="toolbar-actions">
      <AppButton variant="secondary" size="sm" @click="triggerSampleDetection(0.93, 'Entry')">
        Simulate Match (0.93)
      </AppButton>
      <AppButton variant="secondary" size="sm" @click="triggerSampleDetection(0.76, 'Entry')">
        Simulate Uncertain (0.76)
      </AppButton>
      <AppButton variant="secondary" size="sm" @click="triggerSampleDetection(0.45, 'Entry')">
        Simulate Unknown (0.45)
      </AppButton>
    </div>

    <div class="grid-3">
      <div v-for="cam in adminStore.cameras" :key="cam.id" class="card feed-card">
        <div class="feed-stage">
          <div class="detection-box" />
          <span class="feed-tag font-mono-tabular">CAM-{{ cam.id }} · LIVE</span>
        </div>
        <div class="feed-meta">
          <span class="font-bold">{{ cam.name }}</span>
          <AppBadge :tone="statusTone(cam.status)">{{ cam.status }}</AppBadge>
        </div>
      </div>
    </div>

    <div class="grid-12">
      <div class="col-span-8 card panel-pad stack-sm">
        <h2 class="panel-title">Detection feed</h2>
        <div v-for="det in adminStore.liveDetections" :key="det.id" class="det-row">
          <div class="det-row__left">
            <div class="det-thumb" aria-hidden="true" />
            <div>
              <div class="det-label">{{ det.label }}</div>
              <div class="det-sub font-mono-tabular">
                {{ det.time }} · Score {{ formatScore(det.confidence) }}
              </div>
            </div>
          </div>
          <AppBadge :tone="statusTone(det.result)">{{ det.result }}</AppBadge>
        </div>
      </div>

      <div class="col-span-4 card panel-pad stack-sm">
        <h2 class="panel-title">Stream health</h2>
        <div v-for="cam in adminStore.cameras" :key="cam.id" class="health-row">
          <span class="font-mono-tabular font-semibold">
            Camera {{ cam.id }} · {{ cam.fps }} fps
          </span>
          <AppBadge :tone="cam.fps >= 24 ? 'success' : 'warning'">
            {{ cam.fps >= 24 ? 'OK' : 'Lagging' }}
          </AppBadge>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.toolbar-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.5rem;
}

.feed-card {
  overflow: hidden;
}

.feed-stage {
  position: relative;
  aspect-ratio: 16 / 9;
  background: #0d1012;
  display: flex;
  align-items: center;
  justify-content: center;
}

.detection-box {
  width: 4rem;
  height: 5rem;
  border: 2px solid var(--brand-300);
  border-radius: 6px;
}

.feed-tag {
  position: absolute;
  top: 0.625rem;
  left: 0.625rem;
  padding: 0.15rem 0.45rem;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.65);
  color: #ffffff;
  font-size: 0.6875rem;
}

.feed-meta {
  padding: 0.65rem 1rem;
  border-top: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.875rem;
}

.panel-pad {
  padding: 1.25rem;
}

.panel-title {
  margin: 0 0 0.25rem;
  font-size: 1rem;
  font-weight: 800;
}

.det-row {
  padding: 0.75rem;
  border-radius: var(--radius-input);
  border: 1px solid var(--border);
  background: var(--surface-2);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.det-row__left {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.det-thumb {
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--bg);
}

.det-label {
  font-size: 0.875rem;
  font-weight: 700;
}

.det-sub {
  font-size: 0.75rem;
  color: var(--text-muted);
}

.health-row {
  padding: 0.65rem 0;
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.875rem;
}

.health-row:last-child {
  border-bottom: 0;
}
</style>

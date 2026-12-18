<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import PrivacyNoticeModal from '@/components/modals/PrivacyNoticeModal.vue'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import { useToast } from '@/composables/useToast'
import { REGISTRATION_ANGLES } from '@/constants/defaults'
import {
  listAvailableCameras,
  renderSimulatedSnapshot,
  startCameraStream,
  stopCameraStream,
} from '@/services/cameraService'
import { useAdminStore } from '@/stores/adminStore'
import { useStudentStore } from '@/stores/studentStore'
import { statusTone } from '@/utils/formatters'

const router = useRouter()
const studentStore = useStudentStore()
const adminStore = useAdminStore()
const { showToast } = useToast()

const showPrivacyModal = ref(false)
const cameras = ref([])
const activeCamIndex = ref(0)
const videoEl = ref(null)
const mediaStream = ref(null)
const usingSimulation = ref(true)

const reg = computed(() => studentStore.registration)

const stepperItems = computed(() => [
  { n: 1, label: 'Verify', done: true, active: false },
  { n: 2, label: 'Privacy', done: reg.value.step > 2, active: reg.value.step === 2 },
  {
    n: 3,
    label: 'Capture',
    done: reg.value.step > 3.5,
    active: reg.value.step === 3 || reg.value.step === 3.5,
  },
  { n: 4, label: 'Review', done: reg.value.step > 4, active: reg.value.step === 4 },
  { n: 5, label: 'Submit', done: reg.value.step === 5, active: reg.value.step === 5 },
])

const stepControls = [
  { step: 2, label: 'Step 2: Privacy' },
  { step: 3, label: 'Step 3: Capture' },
  { step: 3.5, label: 'Step 3b: Recapture Alert' },
  { step: 4, label: 'Step 4: Review' },
  { step: 5, label: 'Step 5: Status' },
]

const qualityRows = computed(() => [
  { label: 'Lighting', value: reg.value.qualityMetrics.lighting },
  { label: 'Sharpness', value: reg.value.qualityMetrics.sharpness },
  { label: 'Face pose', value: reg.value.qualityMetrics.facePose },
  { label: 'No occlusion', value: reg.value.qualityMetrics.occlusion },
])

async function initializeCamera() {
  cameras.value = await listAvailableCameras()
  const chosen = cameras.value[activeCamIndex.value]
  if (chosen) {
    studentStore.setCameraLabel(chosen.label)
  }
  await bindStream(chosen?.id)
}

async function bindStream(deviceId) {
  stopCameraStream(mediaStream.value)
  const { stream, simulated } = await startCameraStream(deviceId)
  mediaStream.value = stream
  usingSimulation.value = simulated
  if (videoEl.value && stream) {
    videoEl.value.srcObject = stream
  }
}

onMounted(() => {
  initializeCamera()
})

onBeforeUnmount(() => {
  stopCameraStream(mediaStream.value)
})

async function handleSwitchCamera() {
  if (cameras.value.length > 0) {
    activeCamIndex.value = (activeCamIndex.value + 1) % cameras.value.length
    const nextCam = cameras.value[activeCamIndex.value]
    studentStore.setCameraLabel(nextCam.label)
    await bindStream(nextCam.id)
    showToast(`Switched to ${nextCam.label}.`)
  }
}

function handleStartRegistration() {
  if (!reg.value.privacyAccepted) {
    showToast('Please accept the RA 10173 privacy notice before continuing.', 'warning')
    return
  }
  studentStore.setRegStep(3)
}

function captureFramePreview(angleLabel) {
  if (videoEl.value && !usingSimulation.value && videoEl.value.videoWidth > 0) {
    const canvas = document.createElement('canvas')
    canvas.width = 480
    canvas.height = 300
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.drawImage(videoEl.value, 0, 0, canvas.width, canvas.height)
      return canvas.toDataURL('image/png')
    }
  }
  return renderSimulatedSnapshot(angleLabel, studentStore.profile.fullName)
}

function handleCaptureAngle(simulateFailure = false) {
  const angleObj = REGISTRATION_ANGLES.find((a) => a.id === reg.value.activeAngle) || REGISTRATION_ANGLES[0]
  const preview = captureFramePreview(angleObj.label)
  const { passed } = studentStore.captureAngle(angleObj.id, preview, simulateFailure)
  if (!passed) {
    showToast(`${angleObj.label} view failed quality check. Recapture required.`, 'warning')
    return
  }
  if (reg.value.step === 4) {
    showToast('All three angles captured! Review your submission.')
  } else {
    showToast(`${angleObj.label} view captured!`)
  }
}

function handleSubmitRegistration() {
  if (!reg.value.confirmationChecked) {
    showToast('Please confirm that these captured images belong to you.', 'warning')
    return
  }
  studentStore.submitRegistration()
  adminStore.upsertStudentRegistrationSubmission(studentStore.profile, reg.value.captures)
  showToast('Registration submitted for MISD review!')
}
</script>

<template>
  <div class="stack-md">
    <div class="page-header">
      <div>
        <h1 class="page-title">Face registration</h1>
        <p class="page-subtitle">Guided facial biometric enrollment for campus gates.</p>
      </div>
      <div class="row-wrap">
        <button
          v-for="ctrl in stepControls"
          :key="ctrl.step"
          type="button"
          class="step-chip"
          :class="{ 'step-chip--active': reg.step === ctrl.step }"
          @click="studentStore.setRegStep(ctrl.step)"
        >
          {{ ctrl.label }}
        </button>
      </div>
    </div>

    <!-- 5-Step Progress Stepper -->
    <div class="card stepper">
      <template v-for="(s, idx) in stepperItems" :key="s.n">
        <div class="stepper__item">
          <div
            class="stepper__circle"
            :class="{
              'stepper__circle--done': s.done,
              'stepper__circle--active': s.active && !s.done,
            }"
          >
            {{ s.done ? '✓' : s.n }}
          </div>
          <span class="stepper__label" :class="{ 'stepper__label--active': s.active || s.done }">
            {{ s.label }}
          </span>
        </div>
        <div
          v-if="idx < stepperItems.length - 1"
          class="stepper__line"
          :class="{ 'stepper__line--done': s.done }"
        />
      </template>
    </div>

    <!-- STEP 2: ELIGIBILITY & PRIVACY -->
    <div v-if="reg.step === 2" class="grid-2">
      <div class="card reg-card stack-md">
        <h2 class="section-heading">Eligibility check</h2>
        <div class="check-list">
          <div
            v-for="item in ['Enrollment record found', 'Identity verified', 'No active submission']"
            :key="item"
            class="check-list__row"
          >
            <span class="font-semibold">{{ item }}</span>
            <AppBadge tone="success">Passed</AppBadge>
          </div>
        </div>
        <div>
          <h3 class="sub-heading">Before you begin</h3>
          <ul class="bullet-list">
            <li>Make sure your face is clearly visible and well lit.</li>
            <li>Remove eyeglasses, masks, or hair covering your cheeks.</li>
            <li>Contact the MISD office if you need assistance.</li>
          </ul>
        </div>
      </div>

      <div class="card reg-card reg-card--between">
        <div class="stack-sm">
          <h2 class="section-heading">Privacy information</h2>
          <p class="muted-copy">
            Your biometric facial templates are used strictly for automated campus entry and exit
            monitoring in accordance with the Data Privacy Act of 2012 (RA 10173).
          </p>
          <button type="button" class="link-btn" @click="showPrivacyModal = true">
            Read full notice (RA 10173) →
          </button>
          <label class="consent-box">
            <input v-model="reg.privacyAccepted" type="checkbox" />
            <span>I have read and understood the privacy notice.</span>
          </label>
        </div>
        <div class="reg-footer">
          <AppButton variant="secondary" @click="router.push('/student/profile')">Cancel</AppButton>
          <AppButton variant="primary" @click="handleStartRegistration">Start registration</AppButton>
        </div>
      </div>
    </div>

    <!-- STEP 3: 3-ANGLE FACE CAPTURE -->
    <div v-if="reg.step === 3" class="grid-12">
      <div class="col-span-8 card reg-card stack-md">
        <div>
          <h2 class="section-heading">Capture your face</h2>
          <p class="page-subtitle">Turn your head slowly: front, then left, then right.</p>
        </div>

        <div class="camera-stage">
          <video v-if="!usingSimulation" ref="videoEl" autoplay playsinline muted class="camera-video" />
          <div class="oval-guide">
            <span class="oval-guide__title">Align face in oval</span>
            <span class="oval-guide__sub">Hold steady · {{ reg.activeAngle.toUpperCase() }} view</span>
          </div>
          <div class="camera-stage__badge">
            <AppBadge tone="success">
              {{ usingSimulation ? `${reg.cameraLabel} · Ready` : 'Webcam HD · 30 fps' }}
            </AppBadge>
          </div>
        </div>

        <div class="grid-3">
          <button
            v-for="angle in REGISTRATION_ANGLES"
            :key="angle.id"
            type="button"
            class="angle-card"
            :class="{ 'angle-card--active': reg.activeAngle === angle.id }"
            @click="studentStore.setActiveAngle(angle.id)"
          >
            <div class="angle-card__preview">
              <img
                v-if="reg.captures[angle.id].previewUrl"
                :src="reg.captures[angle.id].previewUrl"
                :alt="`${angle.label} capture`"
                class="angle-card__img"
              />
              <span v-else>{{ angle.label }}</span>
            </div>
            <div class="row-between">
              <span class="angle-card__title">{{ angle.label }}</span>
              <AppBadge :tone="statusTone(reg.captures[angle.id].status)" :dot="false">
                {{ reg.captures[angle.id].status }}
              </AppBadge>
            </div>
          </button>
        </div>

        <div class="row-wrap">
          <AppButton variant="primary" @click="handleCaptureAngle(false)">
            Capture {{ reg.activeAngle }} view
          </AppButton>
          <AppButton variant="secondary" @click="studentStore.retakeAngle(reg.activeAngle)">
            Retake
          </AppButton>
          <AppButton variant="secondary" @click="handleSwitchCamera">
            Switch camera
          </AppButton>
          <AppButton variant="warning" @click="handleCaptureAngle(true)">
            Test recapture alert
          </AppButton>
        </div>
      </div>

      <div class="col-span-4 stack-md">
        <div class="card reg-card stack-sm">
          <h3 class="eyebrow-heading">Image quality</h3>
          <div v-for="metric in qualityRows" :key="metric.label" class="metric-row">
            <span class="font-semibold">{{ metric.label }}</span>
            <AppBadge :tone="statusTone(metric.value)">{{ metric.value }}</AppBadge>
          </div>
        </div>

        <div class="card reg-card stack-sm">
          <div class="row-between">
            <h3 class="sub-heading">Registration status</h3>
            <AppBadge tone="info">In Progress</AppBadge>
          </div>
          <p class="muted-copy-sm">
            Your data is used only for campus entry and exit monitoring. Make sure your face is
            clearly visible and well lit.
          </p>
        </div>
      </div>
    </div>

    <!-- STEP 3b: RECAPTURE ALERT -->
    <div v-if="reg.step === 3.5" class="stack-md">
      <div class="alert-banner alert-banner--danger" role="alert">
        <strong>!</strong>
        <div>
          <strong class="capitalize">{{ reg.recaptureAngle }} view needs recapture.</strong>
          <span> {{ reg.recaptureReason }}</span>
        </div>
      </div>

      <div class="grid-3">
        <div
          v-for="angle in REGISTRATION_ANGLES"
          :key="angle.id"
          class="card angle-result"
          :class="{ 'angle-result--failed': angle.id === reg.recaptureAngle }"
        >
          <div class="angle-result__box">{{ angle.label }} Capture</div>
          <div class="row-between">
            <span class="font-bold">{{ angle.label }}</span>
            <AppBadge :tone="angle.id === reg.recaptureAngle ? 'danger' : 'success'">
              {{ angle.id === reg.recaptureAngle ? 'Failed' : 'Passed' }}
            </AppBadge>
          </div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card reg-card stack-sm">
          <h3 class="sub-heading">Tips for a better photo</h3>
          <div
            v-for="tip in ['Face a light source', 'Keep face fully visible', 'Hold still, no blur', 'Plain background']"
            :key="tip"
            class="metric-row"
          >
            <span><span class="tip-check">✓</span> {{ tip }}</span>
          </div>
        </div>
        <div class="card reg-card stack-sm">
          <h3 class="sub-heading">Quality results</h3>
          <div class="metric-row"><span>Lighting</span><AppBadge tone="success">Good</AppBadge></div>
          <div class="metric-row"><span>Sharpness</span><AppBadge tone="success">Good</AppBadge></div>
          <div class="metric-row"><span>Occlusion</span><AppBadge tone="danger">Failed</AppBadge></div>
        </div>
      </div>

      <div class="reg-footer">
        <AppButton variant="secondary" @click="studentStore.setRegStep(3)">Back</AppButton>
        <AppButton variant="primary" @click="studentStore.retakeAngle(reg.recaptureAngle)">
          Recapture {{ reg.recaptureAngle }} view
        </AppButton>
      </div>
    </div>

    <!-- STEP 4: REVIEW & CONFIRM -->
    <div v-if="reg.step === 4" class="stack-md">
      <div class="grid-3">
        <div v-for="angle in REGISTRATION_ANGLES" :key="angle.id" class="card angle-result">
          <div class="angle-result__box angle-result__box--lg">
            <img
              v-if="reg.captures[angle.id].previewUrl"
              :src="reg.captures[angle.id].previewUrl"
              :alt="`${angle.label} preview`"
              class="angle-card__img"
            />
            <span v-else>{{ angle.label }} Preview</span>
          </div>
          <div class="row-between">
            <span class="font-bold">{{ angle.label }}</span>
            <AppButton variant="secondary" size="sm" @click="studentStore.retakeAngle(angle.id)">
              Retake
            </AppButton>
          </div>
        </div>
      </div>

      <div class="card reg-card stack-sm">
        <h3 class="section-heading">Summary</h3>
        <div class="grid-3">
          <div class="summary-tile">
            <span class="summary-tile__label">Student</span>
            <strong>{{ studentStore.profile.fullName }}</strong>
          </div>
          <div class="summary-tile">
            <span class="summary-tile__label">Quality check</span>
            <AppBadge tone="success">Passed</AppBadge>
          </div>
          <div class="summary-tile">
            <span class="summary-tile__label">Camera used</span>
            <strong>{{ reg.cameraLabel }}</strong>
          </div>
        </div>
        <label class="confirm-check">
          <input v-model="reg.confirmationChecked" type="checkbox" />
          <span>I confirm these images are of me.</span>
        </label>
      </div>

      <div class="reg-footer">
        <AppButton variant="secondary" @click="studentStore.setRegStep(3)">Back</AppButton>
        <AppButton variant="primary" @click="handleSubmitRegistration">
          Submit registration
        </AppButton>
      </div>
    </div>

    <!-- STEP 5: SUBMISSION STATUS & PROGRESS -->
    <div v-if="reg.step === 5" class="grid-12">
      <div class="col-span-8 card reg-card">
        <h2 class="section-heading timeline-heading">Progress</h2>
        <div class="timeline">
          <div v-for="item in reg.timeline" :key="item.step" class="timeline__item">
            <div
              class="timeline__node"
              :class="{
                'timeline__node--done': item.state === 'done',
                'timeline__node--current': item.state === 'current',
              }"
            >
              {{ item.state === 'done' ? '✓' : item.step }}
            </div>
            <div>
              <div class="timeline__title">{{ item.label }}</div>
              <div class="timeline__date font-mono-tabular">{{ item.date }}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="col-span-4 stack-md">
        <div class="card reg-card stack-sm">
          <div class="row-between">
            <h3 class="sub-heading">Current status</h3>
            <AppBadge :tone="statusTone(studentStore.profile.registrationStatus)">
              {{ studentStore.profile.registrationStatus }}
            </AppBadge>
          </div>
          <p class="muted-copy-sm">
            Your data is used only for campus entry and exit monitoring. MISD administrators review
            submissions within 1–2 working days.
          </p>
        </div>

        <div class="card reg-card stack-sm">
          <h3 class="sub-heading">Administrator remarks</h3>
          <p class="muted-copy-sm">{{ reg.adminRemarks }}</p>
          <AppButton variant="secondary" block @click="studentStore.setRegStep(3)">
            Recapture images
          </AppButton>
        </div>
      </div>
    </div>

    <PrivacyNoticeModal :open="showPrivacyModal" @close="showPrivacyModal = false" />
  </div>
</template>

<style scoped>
.step-chip {
  padding: 0.4rem 0.7rem;
  border-radius: var(--radius-input);
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text-muted);
  font-size: 0.75rem;
  font-weight: 700;
  cursor: pointer;
}

.step-chip--active {
  background: var(--brand-900);
  border-color: var(--brand-500);
  color: var(--brand-300);
}

.stepper {
  padding: 1rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  overflow-x: auto;
}

.stepper__item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-shrink: 0;
}

.stepper__circle {
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 9999px;
  border: 2px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.75rem;
  font-weight: 800;
  color: var(--text-muted);
}

.stepper__circle--done {
  background: var(--brand-500);
  border-color: var(--brand-500);
  color: var(--on-brand);
}

.stepper__circle--active {
  border-color: var(--brand-500);
  color: var(--brand-300);
}

.stepper__label {
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--text-muted);
}

.stepper__label--active {
  color: var(--text);
}

.stepper__line {
  flex: 1;
  min-width: 1.25rem;
  height: 2px;
  background: var(--border);
}

.stepper__line--done {
  background: var(--brand-500);
}

.reg-card {
  padding: 1.25rem;
}

.reg-card--between {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 1.25rem;
}

.section-heading {
  margin: 0;
  font-size: 1.0625rem;
  font-weight: 800;
}

.sub-heading {
  margin: 0 0 0.35rem;
  font-size: 0.875rem;
  font-weight: 700;
}

.eyebrow-heading {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
}

.check-list {
  border: 1px solid var(--border);
  border-radius: var(--radius-input);
  overflow: hidden;
}

.check-list__row {
  padding: 0.75rem 1rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--border);
  font-size: 0.875rem;
}

.check-list__row:last-child {
  border-bottom: 0;
}

.bullet-list {
  margin: 0;
  padding-left: 1.15rem;
  color: var(--text-muted);
  font-size: 0.875rem;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.muted-copy {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.55;
  color: var(--text-muted);
}

.muted-copy-sm {
  margin: 0;
  font-size: 0.75rem;
  line-height: 1.55;
  color: var(--text-muted);
}

.link-btn {
  align-self: flex-start;
  background: transparent;
  border: 0;
  padding: 0;
  color: var(--link);
  font-size: 0.875rem;
  font-weight: 700;
  cursor: pointer;
}

.consent-box {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 0.875rem;
  border-radius: var(--radius-input);
  border: 1px solid var(--border);
  background: var(--surface-2);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
}

.reg-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border);
}

.camera-stage {
  position: relative;
  aspect-ratio: 16 / 10;
  border-radius: var(--radius-input);
  border: 1px solid var(--border);
  background: radial-gradient(circle at center, #2b3530 0%, #101214 75%);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.camera-video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.oval-guide {
  position: relative;
  z-index: 2;
  width: 11rem;
  height: 15rem;
  border-radius: 9999px;
  border: 2px dashed var(--brand-300);
  background: rgba(11, 138, 87, 0.1);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 1rem;
}

.oval-guide__title {
  font-size: 0.75rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--brand-300);
}

.oval-guide__sub {
  font-size: 0.6875rem;
  color: rgba(255, 255, 255, 0.8);
  margin-top: 0.25rem;
}

.camera-stage__badge {
  position: absolute;
  top: 0.75rem;
  left: 0.75rem;
  z-index: 3;
}

.angle-card {
  padding: 0.625rem;
  border-radius: var(--radius-input);
  border: 1px solid var(--border);
  background: var(--surface-2);
  color: var(--text);
  text-align: left;
  cursor: pointer;
}

.angle-card--active {
  border-color: var(--brand-500);
}

.angle-card__preview {
  height: 4.5rem;
  border-radius: 6px;
  background: var(--bg);
  color: var(--text-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.75rem;
  font-weight: 700;
  margin-bottom: 0.5rem;
  overflow: hidden;
}

.angle-card__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.angle-card__title {
  font-size: 0.75rem;
  font-weight: 700;
}

.metric-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.5rem 0;
  border-bottom: 1px solid var(--border);
  font-size: 0.875rem;
}

.metric-row:last-child {
  border-bottom: 0;
}

.angle-result {
  padding: 0.875rem;
}

.angle-result--failed {
  border-color: var(--danger);
}

.angle-result__box {
  height: 9rem;
  border-radius: var(--radius-input);
  background: var(--surface-2);
  color: var(--text-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.875rem;
  font-weight: 700;
  margin-bottom: 0.625rem;
  overflow: hidden;
}

.angle-result__box--lg {
  height: 10.5rem;
}

.tip-check {
  color: var(--brand-300);
  margin-right: 0.35rem;
}

.summary-tile {
  padding: 0.75rem;
  border-radius: var(--radius-input);
  background: var(--surface-2);
  font-size: 0.875rem;
}

.summary-tile__label {
  display: block;
  font-size: 0.75rem;
  color: var(--text-muted);
  margin-bottom: 0.25rem;
}

.confirm-check {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  padding-top: 0.5rem;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
}

.timeline-heading {
  margin-bottom: 1.25rem;
}

.timeline {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.timeline__item {
  display: flex;
  align-items: flex-start;
  gap: 1rem;
}

.timeline__node {
  width: 2rem;
  height: 2rem;
  border-radius: 9999px;
  border: 2px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.75rem;
  font-weight: 800;
  color: var(--text-muted);
  flex-shrink: 0;
}

.timeline__node--done {
  background: var(--brand-500);
  border-color: var(--brand-500);
  color: var(--on-brand);
}

.timeline__node--current {
  border-color: var(--brand-500);
  color: var(--brand-300);
}

.timeline__title {
  font-size: 0.875rem;
  font-weight: 700;
}

.timeline__date {
  font-size: 0.75rem;
  color: var(--text-muted);
}

.capitalize {
  text-transform: capitalize;
}
</style>

<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import TabBar from '@/components/ui/TabBar.vue'
import { useToast } from '@/composables/useToast'
import { useStudentStore } from '@/stores/studentStore'

const router = useRouter()
const studentStore = useStudentStore()
const { showToast } = useToast()

const activeTab = ref('all')

const tabs = computed(() => [
  { id: 'all', label: 'All' },
  { id: 'unread', label: `Unread (${studentStore.unreadCount})` },
  { id: 'decisions', label: 'Decisions' },
])

const filteredNotifications = computed(() => {
  if (activeTab.value === 'unread') {
    return studentStore.notifications.filter((n) => n.unread)
  }
  if (activeTab.value === 'decisions') {
    return studentStore.notifications.filter((n) => n.category === 'decision')
  }
  return studentStore.notifications
})

function openNotification(item) {
  studentStore.markNotificationRead(item.id)
  studentStore.setRegStep(5)
  router.push('/student/registration')
}

function markAllRead() {
  studentStore.markAllNotificationsRead()
  showToast('All notifications marked as read.')
}
</script>

<template>
  <div class="stack-md">
    <div class="page-header">
      <div>
        <h1 class="page-title">Notifications</h1>
        <p class="page-subtitle">Registration status alerts and system notices.</p>
      </div>
      <AppButton
        v-if="studentStore.unreadCount > 0"
        variant="secondary"
        size="sm"
        @click="markAllRead"
      >
        Mark all read
      </AppButton>
    </div>

    <TabBar v-model="activeTab" :tabs="tabs" />

    <div class="card notif-list">
      <div v-if="filteredNotifications.length === 0" class="notif-empty">
        No notifications in this view.
      </div>
      <div v-for="item in filteredNotifications" :key="item.id" class="notif-row">
        <div class="notif-row__left">
          <span
            class="notif-dot"
            :class="{ 'notif-dot--unread': item.unread }"
            aria-hidden="true"
          />
          <div>
            <div class="notif-row__title">{{ item.title }}</div>
            <div class="notif-row__body">{{ item.body }}</div>
          </div>
        </div>
        <div class="notif-row__right">
          <span class="notif-row__time font-mono-tabular">{{ item.time }}</span>
          <AppButton variant="secondary" size="sm" @click="openNotification(item)">
            View
          </AppButton>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.notif-list {
  overflow: hidden;
}

.notif-empty {
  padding: 2rem;
  text-align: center;
  color: var(--text-muted);
  font-size: 0.875rem;
}

.notif-row {
  padding: 1rem 1.25rem;
  border-bottom: 1px solid var(--border);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.notif-row:last-child {
  border-bottom: 0;
}

.notif-row__left {
  display: flex;
  align-items: center;
  gap: 0.875rem;
}

.notif-dot {
  width: 0.625rem;
  height: 0.625rem;
  border-radius: 9999px;
  background: var(--border);
  flex-shrink: 0;
}

.notif-dot--unread {
  background: var(--brand-500);
}

.notif-row__title {
  font-size: 0.875rem;
  font-weight: 700;
}

.notif-row__body {
  font-size: 0.75rem;
  color: var(--text-muted);
  margin-top: 0.15rem;
}

.notif-row__right {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.notif-row__time {
  font-size: 0.75rem;
  color: var(--text-muted);
}
</style>

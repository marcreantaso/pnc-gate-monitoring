import { onUnmounted, ref } from 'vue';
import { gateApi } from '../services/gateApi';
import type {
  AccessLogRecord,
  AppTab,
  CredentialType,
  GateRecord,
  PersonRecord,
  StaffRole,
  UserStatus,
} from '../types';

export function useGateApp() {
  const authUser = ref<PersonRecord | null>(null);
  const activeTab = ref<AppTab>('monitoring');
  const loginError = ref('');
  const loading = ref(false);

  const insideCount = ref(0);
  const entriesToday = ref(0);
  const exitsToday = ref(0);
  const gates = ref<GateRecord[]>([]);
  const logs = ref<AccessLogRecord[]>([]);
  const users = ref<PersonRecord[]>([]);

  let pollTimer: number | undefined;

  const refreshMonitoring = async (filters?: {
    gateId?: string;
    direction?: string;
    decision?: string;
    search?: string;
  }) => {
    const summary = await gateApi.getMonitoring(filters);
    insideCount.value = summary.insideCount;
    entriesToday.value = summary.entriesToday;
    exitsToday.value = summary.exitsToday;
    gates.value = summary.gates;
    logs.value = summary.logs;
  };

  const refreshUsers = async () => {
    const res = await gateApi.getUsers();
    users.value = res.data;
  };

  const startPolling = () => {
    stopPolling();
    pollTimer = window.setInterval(() => {
      void refreshMonitoring();
    }, 4000);
  };

  const stopPolling = () => {
    if (pollTimer !== undefined) {
      window.clearInterval(pollTimer);
      pollTimer = undefined;
    }
  };

  const login = async (displayId: string, password: string) => {
    loginError.value = '';
    loading.value = true;
    try {
      const { user } = await gateApi.login(displayId, password);
      authUser.value = user;
      activeTab.value = user.role === 'guard' ? 'terminal' : 'monitoring';
      await Promise.all([refreshMonitoring(), refreshUsers()]);
      startPolling();
    } catch (err) {
      loginError.value = err instanceof Error ? err.message : 'Login failed.';
    } finally {
      loading.value = false;
    }
  };

  const logout = () => {
    stopPolling();
    authUser.value = null;
    void gateApi.logout();
  };

  const createUser = async (payload: {
    displayId: string;
    fullName: string;
    email: string;
    department: string;
    role: StaffRole | null;
    status: UserStatus;
  }) => {
    const { data } = await gateApi.createUser(payload);
    users.value = [data, ...users.value];
    return data;
  };

  const issueCredential = async (userId: number, type: CredentialType, value: string) => {
    const { data } = await gateApi.issueCredential(userId, type, value);
    users.value = users.value.map((u) => (u.id === userId ? data : u));
  };

  const toggleCredential = async (userId: number, credentialId: number) => {
    const { data } = await gateApi.toggleCredential(userId, credentialId);
    users.value = users.value.map((u) => (u.id === userId ? data : u));
  };

  const enrollFace = async (userId: number, consented: boolean) => {
    const { data } = await gateApi.enrollFace(userId, consented);
    users.value = users.value.map((u) => (u.id === userId ? data : u));
  };

  const exportLogsCsv = (rows: AccessLogRecord[]) => {
    const header = 'Time,ID,Name,Department,Gate,Direction,Credential,FaceScore,Decision,Reason';
    const csvRows = rows.map((l) =>
      [
        l.scannedAt,
        l.displayId,
        `"${l.personName}"`,
        `"${l.department}"`,
        `"${l.gateName}"`,
        l.direction,
        l.credentialType,
        l.faceScore ?? '',
        l.decision,
        l.reason,
      ].join(',')
    );
    const blob = new Blob([[header, ...csvRows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'gate-access-logs.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  onUnmounted(() => {
    stopPolling();
  });

  return {
    authUser,
    activeTab,
    loginError,
    loading,
    insideCount,
    entriesToday,
    exitsToday,
    gates,
    logs,
    users,
    login,
    logout,
    refreshMonitoring,
    refreshUsers,
    createUser,
    issueCredential,
    toggleCredential,
    enrollFace,
    exportLogsCsv,
  };
}

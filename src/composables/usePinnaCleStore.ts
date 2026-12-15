import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  ensureUserRoleDoc,
  fetchUserCredentials,
  persistAccessLog,
  persistAccountConsent,
  persistAccountFaceSample,
  persistAccountPresence,
  persistAlertCreate,
  persistAlertResolve,
  persistIssueCredential,
  persistThresholds,
  persistToggleCredential,
  persistToggleRule,
  persistVisitorCreate,
  persistVisitorStatus,
  seedCampusDatabaseOnce,
} from '../services/gateFirestore';
import {
  AccessLogRecord,
  AccessRuleRecord,
  AlertRecord,
  CredentialType,
  Decision,
  DemoAccount,
  Direction,
  GateInfo,
  INITIAL_ACCOUNTS,
  INITIAL_ALERTS,
  INITIAL_GATES,
  INITIAL_LOGS,
  INITIAL_RULES,
  INITIAL_VISITORS,
  NavSection,
  RoleName,
  VisitorRecord,
} from '../types';

export type ViewMode = 'login' | 'app' | 'terminal';

export function usePinnaCleStore() {
  const isDark = ref(true);
  const viewMode = ref<ViewMode>('app');
  const accounts = ref<DemoAccount[]>([...INITIAL_ACCOUNTS]);
  const currentUserId = ref<number>(INITIAL_ACCOUNTS[0].id);
  const activeNav = ref<NavSection>('dashboard');
  const mobileNavOpen = ref(false);

  const gates = ref<GateInfo[]>([...INITIAL_GATES]);
  const logs = ref<AccessLogRecord[]>([...INITIAL_LOGS]);
  const alerts = ref<AlertRecord[]>([...INITIAL_ALERTS]);
  const visitors = ref<VisitorRecord[]>([...INITIAL_VISITORS]);
  const rules = ref<AccessRuleRecord[]>([...INITIAL_RULES]);

  const strictThreshold = ref(0.45);
  const looseThreshold = ref(0.6);
  const todayEntries = ref(1284);
  const todayDenied = ref(14);
  const now = ref(new Date());

  const authReady = ref(false);
  const firebaseUser = ref<FirebaseUser | null>(null);
  const verifiedRole = ref<RoleName | null>(null);
  const authLoading = ref(false);
  const authError = ref('');

  const credsFetched = new Set<string>();
  let clockTimer: number | undefined;
  let unsubAuth: (() => void) | undefined;
  let unsubSnapshots: Array<() => void> = [];

  const cleanupSnapshots = () => {
    unsubSnapshots.forEach((u) => u());
    unsubSnapshots = [];
  };

  watch(
    isDark,
    (dark) => {
      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
      }
    },
    { immediate: true }
  );

  const attachFirestoreListeners = (user: FirebaseUser, role: RoleName) => {
    cleanupSnapshots();
    const uid = user.uid;
    const isStaffRole = role === 'admin' || role === 'guard' || role === 'registrar';
    const isGuardOrAdmin = role === 'admin' || role === 'guard';

    if (isStaffRole) {
      unsubSnapshots.push(
        onSnapshot(
          query(collection(db, 'gates'), orderBy('gateNumber', 'asc'), limit(20)),
          (snap) => {
            if (snap.empty) return;
            gates.value = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: Number(data.gateNumber) || 1,
                docId: d.id,
                name: String(data.name),
                location: String(data.location),
                directionMode: data.directionMode as GateInfo['directionMode'],
                online: Boolean(data.online),
                lastSeen: String(data.lastSeen),
                tokenPreview: String(data.tokenPreview),
              };
            });
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'gates')
        )
      );

      unsubSnapshots.push(
        onSnapshot(
          query(collection(db, 'accessLogs'), orderBy('logNumber', 'desc'), limit(50)),
          (snap) => {
            if (snap.empty) return;
            logs.value = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: Number(data.logNumber) || 1,
                docId: d.id,
                personName: String(data.personName),
                displayId: String(data.displayId),
                department: String(data.department),
                gateId: Number(data.gateId) || 1,
                gateName: String(data.gateName),
                direction: data.direction as Direction,
                credentialType: data.credentialType as CredentialType,
                faceScore: data.hasFaceScore ? Number(data.faceScore) : null,
                decision: data.decision as Decision,
                reason: String(data.reason),
                scannedAt: String(data.scannedAt),
              };
            });
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'accessLogs')
        )
      );

      unsubSnapshots.push(
        onSnapshot(
          query(collection(db, 'visitors'), orderBy('visitorNumber', 'desc'), limit(40)),
          (snap) => {
            if (snap.empty) return;
            visitors.value = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: Number(data.visitorNumber) || 1,
                docId: d.id,
                fullName: String(data.fullName),
                contactNo: 'Protected',
                idPresented: 'Verified on Check-In',
                purpose: String(data.purpose),
                qrToken: String(data.qrToken),
                validFrom: String(data.validFrom),
                validUntil: String(data.validUntil),
                status: data.status as VisitorRecord['status'],
              };
            });
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'visitors')
        )
      );

      unsubSnapshots.push(
        onSnapshot(
          query(collection(db, 'accessRules'), orderBy('ruleNumber', 'asc'), limit(20)),
          (snap) => {
            if (snap.empty) return;
            rules.value = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: Number(data.ruleNumber) || 1,
                docId: d.id,
                userType: String(data.userType),
                daysLabel: String(data.daysLabel),
                startTime: String(data.startTime),
                endTime: String(data.endTime),
                active: Boolean(data.active),
              };
            });
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'accessRules')
        )
      );

      unsubSnapshots.push(
        onSnapshot(
          query(collection(db, 'campusUsers'), limit(50)),
          (snap) => {
            if (snap.empty) return;
            const mapped: DemoAccount[] = snap.docs.map((d, idx) => {
              const data = d.data();
              const numId = Number(d.id.replace(/\D/g, '')) || idx + 1;
              const fallback = INITIAL_ACCOUNTS.find((a) => a.displayId === data.displayId);
              return {
                id: numId,
                docId: d.id,
                ownerUid: String(data.ownerUid || uid),
                displayId: String(data.displayId),
                fullName: String(data.fullName),
                firstName: String(data.firstName),
                email: fallback?.email ?? `${String(data.displayId).toLowerCase()}@pnc.edu.ph`,
                role: data.role as RoleName,
                userType: data.userType as DemoAccount['userType'],
                department: String(data.department),
                status: data.status as DemoAccount['status'],
                isInside: Boolean(data.isInside),
                consented: Boolean(data.consented),
                faceSamples: Number(data.faceSamples) || 0,
                credentials: fallback?.credentials ?? [],
              };
            });
            accounts.value = mapped;

            mapped.forEach((u) => {
              if (u.docId && !credsFetched.has(u.docId)) {
                credsFetched.add(u.docId);
                void fetchUserCredentials(u.docId).then((creds) => {
                  if (creds.length > 0) {
                    accounts.value = accounts.value.map((acc) =>
                      acc.docId === u.docId ? { ...acc, credentials: creds } : acc
                    );
                  }
                });
              }
            });
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'campusUsers')
        )
      );

      unsubSnapshots.push(
        onSnapshot(
          doc(db, 'systemSettings', 'thresholds'),
          (snap) => {
            if (!snap.exists()) return;
            const data = snap.data();
            if (typeof data.strictThreshold === 'number') strictThreshold.value = data.strictThreshold;
            if (typeof data.looseThreshold === 'number') looseThreshold.value = data.looseThreshold;
          },
          (err) => handleFirestoreError(err, OperationType.GET, 'systemSettings/thresholds')
        )
      );
    } else {
      unsubSnapshots.push(
        onSnapshot(
          query(collection(db, 'campusUsers'), where('ownerUid', '==', uid), limit(5)),
          (snap) => {
            if (snap.empty) return;
            const d = snap.docs[0];
            const data = d.data();
            accounts.value = accounts.value.map((a) =>
              a.displayId === data.displayId
                ? {
                    ...a,
                    docId: d.id,
                    ownerUid: String(data.ownerUid),
                    isInside: Boolean(data.isInside),
                    consented: Boolean(data.consented),
                    faceSamples: Number(data.faceSamples) || 0,
                  }
                : a
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'campusUsers')
        )
      );

      unsubSnapshots.push(
        onSnapshot(
          query(collection(db, 'accessLogs'), where('subjectUid', '==', uid), limit(30)),
          (snap) => {
            if (snap.empty) return;
            logs.value = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: Number(data.logNumber) || 1,
                docId: d.id,
                personName: String(data.personName),
                displayId: String(data.displayId),
                department: String(data.department),
                gateId: Number(data.gateId) || 1,
                gateName: String(data.gateName),
                direction: data.direction as Direction,
                credentialType: data.credentialType as CredentialType,
                faceScore: data.hasFaceScore ? Number(data.faceScore) : null,
                decision: data.decision as Decision,
                reason: String(data.reason),
                scannedAt: String(data.scannedAt),
              };
            });
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'accessLogs')
        )
      );
    }

    if (isGuardOrAdmin) {
      unsubSnapshots.push(
        onSnapshot(
          query(collection(db, 'alerts'), orderBy('alertNumber', 'desc'), limit(40)),
          (snap) => {
            if (snap.empty) return;
            alerts.value = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: Number(data.alertNumber) || 1,
                docId: d.id,
                accessLogId: Number(data.accessLogId) || 1,
                type: String(data.type),
                personName: String(data.personName),
                gateName: String(data.gateName),
                severity: data.severity as AlertRecord['severity'],
                status: data.status as AlertRecord['status'],
                resolutionNote: data.resolutionNote ? String(data.resolutionNote) : null,
                createdAt: String(data.createdAtLabel),
              };
            });
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'alerts')
        )
      );
    }
  };

  onMounted(() => {
    clockTimer = window.setInterval(() => {
      now.value = new Date();
    }, 1000);

    unsubAuth = onAuthStateChanged(auth, async (user) => {
      firebaseUser.value = user;
      if (user) {
        try {
          const role = await ensureUserRoleDoc(user.uid, user.email, user.displayName);
          verifiedRole.value = role;
          authReady.value = true;
          attachFirestoreListeners(user, role);
        } catch {
          verifiedRole.value = 'student';
          authReady.value = true;
        }
      } else {
        verifiedRole.value = null;
        credsFetched.clear();
        cleanupSnapshots();
        authReady.value = true;
      }
    });
  });

  onUnmounted(() => {
    if (clockTimer) window.clearInterval(clockTimer);
    if (unsubAuth) unsubAuth();
    cleanupSnapshots();
  });

  const currentUser = computed(
    () => accounts.value.find((a) => a.id === currentUserId.value) ?? accounts.value[0]
  );

  const insideCount = computed(() => {
    const checkedInVisitors = visitors.value.filter((v) => v.status === 'checked_in').length;
    const insideAccounts = accounts.value.filter((a) => a.isInside).length;
    return 412 + insideAccounts + checkedInVisitors;
  });

  const openAlertsCount = computed(
    () => alerts.value.filter((a) => a.status === 'open').length
  );

  const isCloudStaff = computed(
    () =>
      !!firebaseUser.value &&
      (verifiedRole.value === 'admin' ||
        verifiedRole.value === 'guard' ||
        verifiedRole.value === 'registrar')
  );

  const handleGoogleSignIn = async () => {
    authError.value = '';
    authLoading.value = true;
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const role = await ensureUserRoleDoc(
        cred.user.uid,
        cred.user.email,
        cred.user.displayName
      );
      verifiedRole.value = role;
      if (role === 'admin') {
        await seedCampusDatabaseOnce(cred.user.uid);
      }
      const matchedProfile =
        accounts.value.find((a) => a.role === role) ?? accounts.value[0];
      currentUserId.value = matchedProfile.id;
      activeNav.value = role === 'student' ? 'my-access' : 'dashboard';
      viewMode.value = 'app';
    } catch (error) {
      authError.value =
        error instanceof Error ? error.message : 'Unable to complete Google sign-in.';
    } finally {
      authLoading.value = false;
    }
  };

  const handleLogin = (account: DemoAccount) => {
    currentUserId.value = account.id;
    activeNav.value = account.role === 'student' ? 'my-access' : 'dashboard';
    viewMode.value = 'app';
    mobileNavOpen.value = false;
  };

  const handleSignOut = async () => {
    if (firebaseUser.value) {
      await signOut(auth);
    }
    viewMode.value = 'login';
  };

  const handleCommitDecision = (payload: {
    gate: GateInfo;
    direction: Direction;
    credentialType: CredentialType;
    account: DemoAccount | null;
    visitor: VisitorRecord | null;
    decision: Decision;
    faceScore: number | null;
    reason: string;
  }) => {
    const timeLabel = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const newLogId = Math.max(...logs.value.map((l) => l.id), 100) + 1;

    const personName = payload.account
      ? payload.account.fullName
      : payload.visitor
        ? payload.visitor.fullName
        : 'Unknown Subject';

    const displayId = payload.account
      ? payload.account.displayId
      : payload.visitor
        ? `VIS-${payload.visitor.id}`
        : 'UNKNOWN';

    const department = payload.account
      ? payload.account.department
      : payload.visitor
        ? 'Visitor'
        : 'N/A';

    const newLog: AccessLogRecord = {
      id: newLogId,
      docId: `log_${newLogId}`,
      personName,
      displayId,
      department,
      gateId: payload.gate.id,
      gateName: payload.gate.name,
      direction: payload.direction,
      credentialType: payload.credentialType,
      faceScore: payload.faceScore,
      decision: payload.decision,
      reason: payload.reason,
      scannedAt: timeLabel,
    };

    logs.value = [newLog, ...logs.value];

    // Mirror to Express Laravel-compatible API endpoint
    void fetch('/api/v1/logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newLog),
    }).catch(() => {});

    if (isCloudStaff.value && firebaseUser.value) {
      void persistAccessLog(
        firebaseUser.value.uid,
        newLog,
        payload.account?.ownerUid ?? firebaseUser.value.uid
      );
    }

    if (payload.decision === 'GRANTED' || payload.decision === 'OVERRIDE') {
      if (payload.direction === 'IN') todayEntries.value += 1;
      if (payload.account) {
        const targetAccount = payload.account;
        const nextInside = payload.direction === 'IN';
        accounts.value = accounts.value.map((acc) =>
          acc.id === targetAccount.id ? { ...acc, isInside: nextInside } : acc
        );
        if (isCloudStaff.value) {
          void persistAccountPresence(targetAccount, nextInside);
        }
      }
      if (payload.visitor) {
        const targetVisitor = payload.visitor;
        const nextStatus: VisitorRecord['status'] =
          payload.direction === 'IN' ? 'checked_in' : 'completed';
        visitors.value = visitors.value.map((vis) =>
          vis.id === targetVisitor.id ? { ...vis, status: nextStatus } : vis
        );
        if (isCloudStaff.value) {
          void persistVisitorStatus(targetVisitor, nextStatus);
        }
      }
    } else {
      todayDenied.value += 1;
      const newAlertId = Math.max(...alerts.value.map((a) => a.id), 10) + 1;
      const newAlert: AlertRecord = {
        id: newAlertId,
        docId: `alert_${newAlertId}`,
        accessLogId: newLogId,
        type: payload.reason,
        personName: `${personName} (${displayId})`,
        gateName: payload.gate.name,
        severity:
          payload.reason === 'FACE_MISMATCH' || payload.reason === 'USER_INACTIVE'
            ? 'high'
            : 'medium',
        status: 'open',
        resolutionNote: null,
        createdAt: timeLabel,
      };
      alerts.value = [newAlert, ...alerts.value];
      if (
        firebaseUser.value &&
        (verifiedRole.value === 'admin' || verifiedRole.value === 'guard')
      ) {
        void persistAlertCreate(firebaseUser.value.uid, newAlert);
      }
    }
  };

  const handleSimulateLiveScan = () => {
    const student =
      accounts.value.find((a) => a.displayId === '2302510') ?? accounts.value[0];
    const nextDir: Direction = student.isInside ? 'OUT' : 'IN';
    const gate = gates.value[Math.floor(Math.random() * gates.value.length)] ?? gates.value[0];
    handleCommitDecision({
      gate,
      direction: nextDir,
      credentialType: 'BARCODE',
      account: student,
      visitor: null,
      decision: 'GRANTED',
      faceScore: 0.2764,
      reason: 'FACE_MATCHED',
    });
  };

  const handleToggleCredential = (userId: number, credId: number) => {
    const account = accounts.value.find((a) => a.id === userId);
    const cred = account?.credentials.find((c) => c.id === credId);
    accounts.value = accounts.value.map((acc) =>
      acc.id === userId
        ? {
            ...acc,
            credentials: acc.credentials.map((c) =>
              c.id === credId ? { ...c, active: !c.active } : c
            ),
          }
        : acc
    );
    if (
      firebaseUser.value &&
      (verifiedRole.value === 'admin' || verifiedRole.value === 'registrar') &&
      account?.docId &&
      cred?.docId
    ) {
      void persistToggleCredential(account.docId, cred.docId, !cred.active);
    }
  };

  const handleIssueCredential = (
    userId: number,
    type: CredentialType,
    value: string
  ) => {
    const credId = Date.now();
    const account = accounts.value.find((a) => a.id === userId);
    accounts.value = accounts.value.map((acc) =>
      acc.id === userId
        ? {
            ...acc,
            credentials: [
              ...acc.credentials,
              { id: credId, docId: `cred_${credId}`, type, value, active: true },
            ],
          }
        : acc
    );
    if (
      firebaseUser.value &&
      (verifiedRole.value === 'admin' || verifiedRole.value === 'registrar') &&
      account?.docId
    ) {
      void persistIssueCredential(firebaseUser.value.uid, account.docId, credId, type, value);
    }
  };

  const handleRecordConsent = (userId: number) => {
    const account = accounts.value.find((a) => a.id === userId);
    accounts.value = accounts.value.map((acc) =>
      acc.id === userId ? { ...acc, consented: true } : acc
    );
    if (firebaseUser.value && account?.docId) {
      void persistAccountConsent(account);
    }
  };

  const handleEnrollSample = (userId: number) => {
    const account = accounts.value.find((a) => a.id === userId);
    if (!account || account.faceSamples >= 5) return;
    const nextSamples = account.faceSamples + 1;
    accounts.value = accounts.value.map((acc) =>
      acc.id === userId && acc.faceSamples < 5
        ? { ...acc, faceSamples: nextSamples }
        : acc
    );
    if (
      firebaseUser.value &&
      (verifiedRole.value === 'admin' || verifiedRole.value === 'registrar') &&
      account.docId
    ) {
      void persistAccountFaceSample(account, nextSamples);
    }
  };

  const handleCreateVisitor = (
    payload: Omit<VisitorRecord, 'id' | 'qrToken' | 'status'>
  ) => {
    const randHex = Math.random().toString(16).slice(2, 14).toUpperCase().padEnd(12, '0');
    const sigHex = Math.random().toString(16).slice(2, 18).toUpperCase().padEnd(16, 'A');
    const nextId = Math.max(...visitors.value.map((v) => v.id), 20) + 1;
    const newVisitor: VisitorRecord = {
      id: nextId,
      docId: `visitor_${nextId}`,
      ...payload,
      qrToken: `PNC-V.${randHex}.${sigHex}`,
      status: 'pending',
    };
    visitors.value = [newVisitor, ...visitors.value];
    if (isCloudStaff.value && firebaseUser.value) {
      void persistVisitorCreate(firebaseUser.value.uid, newVisitor);
    }
  };

  const handleResolveAlert = (id: number, note: string) => {
    const target = alerts.value.find((a) => a.id === id);
    alerts.value = alerts.value.map((a) =>
      a.id === id ? { ...a, status: 'resolved', resolutionNote: note } : a
    );
    if (
      firebaseUser.value &&
      (verifiedRole.value === 'admin' || verifiedRole.value === 'guard') &&
      target
    ) {
      void persistAlertResolve(target, note);
    }
  };

  const handleUpdateThresholds = (strict: number, loose: number) => {
    strictThreshold.value = strict;
    looseThreshold.value = loose;
    if (firebaseUser.value && verifiedRole.value === 'admin') {
      void persistThresholds(firebaseUser.value.uid, strict, loose);
    }
  };

  const handleToggleRule = (ruleId: number) => {
    const target = rules.value.find((r) => r.id === ruleId);
    if (!target) return;
    const nextActive = !target.active;
    rules.value = rules.value.map((r) =>
      r.id === ruleId ? { ...r, active: nextActive } : r
    );
    if (firebaseUser.value && verifiedRole.value === 'admin') {
      void persistToggleRule(firebaseUser.value.uid, target, nextActive);
    }
  };

  return {
    isDark,
    viewMode,
    accounts,
    currentUser,
    activeNav,
    mobileNavOpen,
    gates,
    logs,
    alerts,
    visitors,
    rules,
    strictThreshold,
    looseThreshold,
    todayEntries,
    todayDenied,
    now,
    firebaseUser,
    authLoading,
    authError,
    insideCount,
    openAlertsCount,
    handleGoogleSignIn,
    handleLogin,
    handleSignOut,
    handleCommitDecision,
    handleSimulateLiveScan,
    handleToggleCredential,
    handleIssueCredential,
    handleRecordConsent,
    handleEnrollSample,
    handleCreateVisitor,
    handleResolveAlert,
    handleUpdateThresholds,
    handleToggleRule,
  };
}

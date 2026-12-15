import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  ClipboardList,
  DoorOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  MonitorSmartphone,
  QrCode,
  Settings,
  ShieldAlert,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User as FirebaseUser,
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
import { DashboardView } from './components/DashboardView';
import { GateTerminal } from './components/GateTerminal';
import { LoginScreen } from './components/LoginScreen';
import {
  AlertsView,
  EntryLogsView,
  GatesAndSettingsView,
  LiveMonitorView,
  MyAccessView,
  ReportsView,
  UsersView,
  VisitorsView,
} from './components/OperationsViews';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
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
} from './services/gateFirestore';
import {
  AccessLogRecord,
  AccessRuleRecord,
  AlertRecord,
  ASSETS,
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
} from './types';

type ViewMode = 'login' | 'app' | 'terminal';

interface NavItemConfig {
  id: NavSection;
  label: string;
  roles: RoleName[];
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'dashboard', label: 'Dashboard', roles: ['admin', 'guard', 'registrar'], icon: LayoutDashboard },
  { id: 'live-monitor', label: 'Live Monitor', roles: ['admin', 'guard'], icon: Activity },
  { id: 'entry-logs', label: 'Entry & Exit Logs', roles: ['admin', 'guard', 'registrar'], icon: ClipboardList },
  { id: 'users', label: 'Users & Biometrics', roles: ['admin', 'registrar'], icon: Users },
  { id: 'visitors', label: 'Visitors & QR Pass', roles: ['admin', 'guard', 'registrar'], icon: QrCode },
  { id: 'alerts', label: 'Security Alerts', roles: ['admin', 'guard'], icon: ShieldAlert },
  { id: 'reports', label: 'Reports & Export', roles: ['admin', 'registrar'], icon: BarChart3 },
  { id: 'gates', label: 'Gates & Devices', roles: ['admin'], icon: DoorOpen },
  { id: 'settings', label: 'Thresholds & Rules', roles: ['admin'], icon: Settings },
  { id: 'my-access', label: 'My Campus Access', roles: ['student'], icon: UserCheck },
];

export default function App() {
  const [isDark, setIsDark] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('app');
  const [accounts, setAccounts] = useState<DemoAccount[]>(INITIAL_ACCOUNTS);
  const [currentUserId, setCurrentUserId] = useState<number>(INITIAL_ACCOUNTS[0].id);
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [gates, setGates] = useState<GateInfo[]>(INITIAL_GATES);
  const [logs, setLogs] = useState<AccessLogRecord[]>(INITIAL_LOGS);
  const [alerts, setAlerts] = useState<AlertRecord[]>(INITIAL_ALERTS);
  const [visitors, setVisitors] = useState<VisitorRecord[]>(INITIAL_VISITORS);
  const [rules, setRules] = useState<AccessRuleRecord[]>(INITIAL_RULES);

  const [strictThreshold, setStrictThreshold] = useState(0.45);
  const [looseThreshold, setLooseThreshold] = useState(0.6);
  const [todayEntries, setTodayEntries] = useState(1284);
  const [todayDenied, setTodayDenied] = useState(14);
  const [now, setNow] = useState(() => new Date());

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [verifiedRole, setVerifiedRole] = useState<RoleName | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const credsFetchedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const role = await ensureUserRoleDoc(user.uid, user.email, user.displayName);
          setVerifiedRole(role);
        } catch {
          setVerifiedRole('student');
        }
      } else {
        setVerifiedRole(null);
        credsFetchedRef.current.clear();
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Live Firestore subscriptions gated on auth readiness and verified role
  useEffect(() => {
    if (!authReady || !firebaseUser || !verifiedRole) return;

    const uid = firebaseUser.uid;
    const isStaffRole =
      verifiedRole === 'admin' || verifiedRole === 'guard' || verifiedRole === 'registrar';
    const isGuardOrAdmin = verifiedRole === 'admin' || verifiedRole === 'guard';
    const unsubs: Array<() => void> = [];

    if (isStaffRole) {
      const gatesQ = query(collection(db, 'gates'), orderBy('gateNumber', 'asc'), limit(20));
      unsubs.push(
        onSnapshot(
          gatesQ,
          (snap) => {
            if (snap.empty) return;
            setGates(
              snap.docs.map((d) => {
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
              })
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'gates')
        )
      );

      const logsQ = query(collection(db, 'accessLogs'), orderBy('logNumber', 'desc'), limit(50));
      unsubs.push(
        onSnapshot(
          logsQ,
          (snap) => {
            if (snap.empty) return;
            setLogs(
              snap.docs.map((d) => {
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
              })
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'accessLogs')
        )
      );

      const visitorsQ = query(collection(db, 'visitors'), orderBy('visitorNumber', 'desc'), limit(40));
      unsubs.push(
        onSnapshot(
          visitorsQ,
          (snap) => {
            if (snap.empty) return;
            setVisitors(
              snap.docs.map((d) => {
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
              })
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'visitors')
        )
      );

      const rulesQ = query(collection(db, 'accessRules'), orderBy('ruleNumber', 'asc'), limit(20));
      unsubs.push(
        onSnapshot(
          rulesQ,
          (snap) => {
            if (snap.empty) return;
            setRules(
              snap.docs.map((d) => {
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
              })
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'accessRules')
        )
      );

      const usersQ = query(collection(db, 'campusUsers'), limit(50));
      unsubs.push(
        onSnapshot(
          usersQ,
          (snap) => {
            if (snap.empty) return;
            const mapped = snap.docs.map((d, idx) => {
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
            setAccounts(mapped);

            // Hydrate credentials once per doc without per-item listeners
            mapped.forEach((u) => {
              if (u.docId && !credsFetchedRef.current.has(u.docId)) {
                credsFetchedRef.current.add(u.docId);
                void fetchUserCredentials(u.docId).then((creds) => {
                  if (creds.length > 0) {
                    setAccounts((prev) =>
                      prev.map((acc) =>
                        acc.docId === u.docId ? { ...acc, credentials: creds } : acc
                      )
                    );
                  }
                });
              }
            });
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'campusUsers')
        )
      );

      unsubs.push(
        onSnapshot(
          doc(db, 'systemSettings', 'thresholds'),
          (snap) => {
            if (!snap.exists()) return;
            const data = snap.data();
            if (typeof data.strictThreshold === 'number') setStrictThreshold(data.strictThreshold);
            if (typeof data.looseThreshold === 'number') setLooseThreshold(data.looseThreshold);
          },
          (err) => handleFirestoreError(err, OperationType.GET, 'systemSettings/thresholds')
        )
      );
    } else {
      // Student scope: strictly scoped to authenticated ownerUid / subjectUid
      const myUsersQ = query(
        collection(db, 'campusUsers'),
        where('ownerUid', '==', uid),
        limit(5)
      );
      unsubs.push(
        onSnapshot(
          myUsersQ,
          (snap) => {
            if (snap.empty) return;
            const d = snap.docs[0];
            const data = d.data();
            setAccounts((prev) =>
              prev.map((a) =>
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
              )
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'campusUsers')
        )
      );

      const myLogsQ = query(
        collection(db, 'accessLogs'),
        where('subjectUid', '==', uid),
        limit(30)
      );
      unsubs.push(
        onSnapshot(
          myLogsQ,
          (snap) => {
            if (snap.empty) return;
            setLogs(
              snap.docs.map((d) => {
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
              })
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'accessLogs')
        )
      );
    }

    if (isGuardOrAdmin) {
      const alertsQ = query(collection(db, 'alerts'), orderBy('alertNumber', 'desc'), limit(40));
      unsubs.push(
        onSnapshot(
          alertsQ,
          (snap) => {
            if (snap.empty) return;
            setAlerts(
              snap.docs.map((d) => {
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
              })
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'alerts')
        )
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, firebaseUser, verifiedRole]);

  const currentUser = useMemo(
    () => accounts.find((a) => a.id === currentUserId) ?? accounts[0],
    [accounts, currentUserId]
  );

  const visibleNavItems = useMemo(
    () => NAV_ITEMS.filter((item) => item.roles.includes(currentUser.role)),
    [currentUser.role]
  );

  const insideCount = useMemo(() => {
    const checkedInVisitors = visitors.filter((v) => v.status === 'checked_in').length;
    const insideAccounts = accounts.filter((a) => a.isInside).length;
    return 412 + insideAccounts + checkedInVisitors;
  }, [accounts, visitors]);

  const openAlertsCount = useMemo(
    () => alerts.filter((a) => a.status === 'open').length,
    [alerts]
  );

  const isCloudStaff =
    !!firebaseUser &&
    (verifiedRole === 'admin' || verifiedRole === 'guard' || verifiedRole === 'registrar');

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setAuthLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const role = await ensureUserRoleDoc(
        cred.user.uid,
        cred.user.email,
        cred.user.displayName
      );
      setVerifiedRole(role);
      if (role === 'admin') {
        await seedCampusDatabaseOnce(cred.user.uid);
      }
      const matchedProfile =
        accounts.find((a) => a.role === role) ?? accounts[0];
      setCurrentUserId(matchedProfile.id);
      setActiveNav(role === 'student' ? 'my-access' : 'dashboard');
      setViewMode('app');
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : 'Unable to complete Google sign-in.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogin = (account: DemoAccount) => {
    setCurrentUserId(account.id);
    setActiveNav(account.role === 'student' ? 'my-access' : 'dashboard');
    setViewMode('app');
    setMobileNavOpen(false);
  };

  const handleSignOut = async () => {
    if (firebaseUser) {
      await signOut(auth);
    }
    setViewMode('login');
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
    const newLogId = Math.max(...logs.map((l) => l.id), 100) + 1;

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

    setLogs((prev) => [newLog, ...prev]);
    if (isCloudStaff && firebaseUser) {
      void persistAccessLog(
        firebaseUser.uid,
        newLog,
        payload.account?.ownerUid ?? firebaseUser.uid
      );
    }

    if (payload.decision === 'GRANTED' || payload.decision === 'OVERRIDE') {
      if (payload.direction === 'IN') {
        setTodayEntries((c) => c + 1);
      }
      if (payload.account) {
        const targetAccount = payload.account;
        const nextInside = payload.direction === 'IN';
        setAccounts((prev) =>
          prev.map((acc) =>
            acc.id === targetAccount.id ? { ...acc, isInside: nextInside } : acc
          )
        );
        if (isCloudStaff) {
          void persistAccountPresence(targetAccount, nextInside);
        }
      }
      if (payload.visitor) {
        const targetVisitor = payload.visitor;
        const nextStatus: VisitorRecord['status'] =
          payload.direction === 'IN' ? 'checked_in' : 'completed';
        setVisitors((prev) =>
          prev.map((vis) =>
            vis.id === targetVisitor.id ? { ...vis, status: nextStatus } : vis
          )
        );
        if (isCloudStaff) {
          void persistVisitorStatus(targetVisitor, nextStatus);
        }
      }
    } else {
      setTodayDenied((c) => c + 1);
      const newAlertId = Math.max(...alerts.map((a) => a.id), 10) + 1;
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
      setAlerts((prev) => [newAlert, ...prev]);
      if (
        firebaseUser &&
        (verifiedRole === 'admin' || verifiedRole === 'guard')
      ) {
        void persistAlertCreate(firebaseUser.uid, newAlert);
      }
    }
  };

  const handleSimulateLiveScan = () => {
    const student = accounts.find((a) => a.displayId === '2302510') ?? accounts[0];
    const nextDir: Direction = student.isInside ? 'OUT' : 'IN';
    const gate = gates[Math.floor(Math.random() * gates.length)] ?? gates[0];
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
    const account = accounts.find((a) => a.id === userId);
    const cred = account?.credentials.find((c) => c.id === credId);
    setAccounts((prev) =>
      prev.map((acc) =>
        acc.id === userId
          ? {
              ...acc,
              credentials: acc.credentials.map((c) =>
                c.id === credId ? { ...c, active: !c.active } : c
              ),
            }
          : acc
      )
    );
    if (
      firebaseUser &&
      (verifiedRole === 'admin' || verifiedRole === 'registrar') &&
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
    const account = accounts.find((a) => a.id === userId);
    setAccounts((prev) =>
      prev.map((acc) =>
        acc.id === userId
          ? {
              ...acc,
              credentials: [
                ...acc.credentials,
                { id: credId, docId: `cred_${credId}`, type, value, active: true },
              ],
            }
          : acc
      )
    );
    if (
      firebaseUser &&
      (verifiedRole === 'admin' || verifiedRole === 'registrar') &&
      account?.docId
    ) {
      void persistIssueCredential(firebaseUser.uid, account.docId, credId, type, value);
    }
  };

  const handleRecordConsent = (userId: number) => {
    const account = accounts.find((a) => a.id === userId);
    setAccounts((prev) =>
      prev.map((acc) => (acc.id === userId ? { ...acc, consented: true } : acc))
    );
    if (firebaseUser && account?.docId) {
      void persistAccountConsent(account);
    }
  };

  const handleEnrollSample = (userId: number) => {
    const account = accounts.find((a) => a.id === userId);
    if (!account || account.faceSamples >= 5) return;
    const nextSamples = account.faceSamples + 1;
    setAccounts((prev) =>
      prev.map((acc) =>
        acc.id === userId && acc.faceSamples < 5
          ? { ...acc, faceSamples: nextSamples }
          : acc
      )
    );
    if (
      firebaseUser &&
      (verifiedRole === 'admin' || verifiedRole === 'registrar') &&
      account.docId
    ) {
      void persistAccountFaceSample(account, nextSamples);
    }
  };

  const handleCreateVisitor = (
    payload: Omit<VisitorRecord, 'id' | 'qrToken' | 'status'>
  ) => {
    const randHex = Math.random()
      .toString(16)
      .slice(2, 14)
      .toUpperCase()
      .padEnd(12, '0');
    const sigHex = Math.random()
      .toString(16)
      .slice(2, 18)
      .toUpperCase()
      .padEnd(16, 'A');
    const nextId = Math.max(...visitors.map((v) => v.id), 20) + 1;
    const newVisitor: VisitorRecord = {
      id: nextId,
      docId: `visitor_${nextId}`,
      ...payload,
      qrToken: `PNC-V.${randHex}.${sigHex}`,
      status: 'pending',
    };
    setVisitors((prev) => [newVisitor, ...prev]);
    if (isCloudStaff && firebaseUser) {
      void persistVisitorCreate(firebaseUser.uid, newVisitor);
    }
  };

  const handleResolveAlert = (id: number, note: string) => {
    const target = alerts.find((a) => a.id === id);
    setAlerts((prev) =>
      prev.map((a) =>
        a.id === id ? { ...a, status: 'resolved', resolutionNote: note } : a
      )
    );
    if (
      firebaseUser &&
      (verifiedRole === 'admin' || verifiedRole === 'guard') &&
      target
    ) {
      void persistAlertResolve(target, note);
    }
  };

  const handleUpdateThresholds = (strict: number, loose: number) => {
    setStrictThreshold(strict);
    setLooseThreshold(loose);
    if (firebaseUser && verifiedRole === 'admin') {
      void persistThresholds(firebaseUser.uid, strict, loose);
    }
  };

  const handleToggleRule = (ruleId: number) => {
    const target = rules.find((r) => r.id === ruleId);
    if (!target) return;
    const nextActive = !target.active;
    setRules((prev) =>
      prev.map((r) => (r.id === ruleId ? { ...r, active: nextActive } : r))
    );
    if (firebaseUser && verifiedRole === 'admin') {
      void persistToggleRule(firebaseUser.uid, target, nextActive);
    }
  };

  if (viewMode === 'login') {
    return (
      <LoginScreen
        accounts={accounts}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        onLogin={handleLogin}
        onOpenTerminal={() => setViewMode('terminal')}
        onGoogleSignIn={handleGoogleSignIn}
        authLoading={authLoading}
        authError={authError}
      />
    );
  }

  if (viewMode === 'terminal') {
    return (
      <GateTerminal
        gates={gates}
        accounts={accounts}
        visitors={visitors}
        strictThreshold={strictThreshold}
        looseThreshold={looseThreshold}
        onExitTerminal={() => setViewMode('app')}
        onCommitDecision={handleCommitDecision}
      />
    );
  }

  const currentNavLabel =
    NAV_ITEMS.find((n) => n.id === activeNav)?.label ?? 'Dashboard';

  const dateDayName = now.toLocaleDateString(undefined, { weekday: 'long' });
  const dateFull = now.toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const liveClock = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const renderMainContent = () => {
    switch (activeNav) {
      case 'dashboard':
        return (
          <DashboardView
            currentUser={currentUser}
            insideCount={insideCount}
            todayEntries={todayEntries}
            todayDenied={todayDenied}
            openAlertsCount={openAlertsCount}
            logs={logs}
            onNavigate={setActiveNav}
            onOpenTerminal={() => setViewMode('terminal')}
            onSimulateLiveScan={handleSimulateLiveScan}
          />
        );
      case 'live-monitor':
        return <LiveMonitorView logs={logs} gates={gates} />;
      case 'entry-logs':
        return <EntryLogsView logs={logs} />;
      case 'users':
        return (
          <UsersView
            accounts={accounts}
            onToggleCredential={handleToggleCredential}
            onIssueCredential={handleIssueCredential}
            onRecordConsent={handleRecordConsent}
            onEnrollSample={handleEnrollSample}
          />
        );
      case 'visitors':
        return <VisitorsView visitors={visitors} onCreateVisitor={handleCreateVisitor} />;
      case 'alerts':
        return <AlertsView alerts={alerts} onResolveAlert={handleResolveAlert} />;
      case 'reports':
        return <ReportsView logs={logs} />;
      case 'gates':
      case 'settings':
        return (
          <GatesAndSettingsView
            gates={gates}
            rules={rules}
            strictThreshold={strictThreshold}
            looseThreshold={looseThreshold}
            onUpdateThresholds={handleUpdateThresholds}
            onToggleRule={handleToggleRule}
            onOpenTerminal={() => setViewMode('terminal')}
          />
        );
      case 'my-access':
        return (
          <MyAccessView
            account={currentUser}
            logs={logs}
            onRecordConsent={handleRecordConsent}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen flex bg-[var(--bg)] text-[var(--text)]">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left PinnaCle Emerald Sidebar (~250px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[250px] shrink-0 bg-[var(--sidebar)] text-white flex flex-col border-r border-white/10 transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-[62px] px-4 flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-full overflow-hidden border border-white/25 bg-white p-0.5 shrink-0">
              <img
                src={ASSETS.universityCrest}
                alt="University of Cabuyao official seal"
                referrerPolicy="no-referrer"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold tracking-tight truncate">
                <span className="text-[var(--brand-300)]">P</span>innaCle Gate
              </p>
              <p className="text-[10px] uppercase tracking-widest text-white/65 truncate">
                Univ. of Cabuyao
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden p-1.5 rounded-md text-white/75 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Campus Status Summary Block */}
        <div className="mx-3 mt-4 rounded-[var(--radius-input)] border border-white/10 bg-black/25 p-3.5 space-y-2">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-white/65">
            <span>Campus Status</span>
            <span className="font-bold text-[var(--brand-300)]">
              {firebaseUser ? 'CLOUD' : 'PREVIEW'}
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-white/80">Inside Campus</span>
            <span className="text-lg font-extrabold tabular-nums text-white">
              {insideCount.toLocaleString()}
            </span>
          </div>
          <div className="flex items-baseline justify-between text-xs text-white/70">
            <span>Active Gates</span>
            <span className="font-mono-tabular font-semibold text-[var(--brand-300)]">
              {gates.filter((g) => g.online).length} / {gates.length} Online
            </span>
          </div>
        </div>

        {/* Role-Filtered Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveNav(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2.5 rounded-[var(--radius-input)] px-3 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[var(--brand-600)] text-white'
                    : 'text-white/75 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'alerts' && openAlertsCount > 0 && (
                  <span className="font-mono-tabular text-xs font-bold text-[var(--warning)]">
                    {openAlertsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Gate Nodes + Kiosk Launcher */}
        <div className="p-3 border-t border-white/10 space-y-3 shrink-0">
          <div className="space-y-1.5 px-1">
            <p className="text-[10px] font-bold uppercase tracking-widest text-white/55">
              Campus Gate Nodes
            </p>
            {gates.map((g) => (
              <div key={g.id} className="flex items-center justify-between text-xs">
                <span className="text-white/85 truncate">{g.name}</span>
                <span className="font-mono-tabular text-[11px] font-semibold text-[var(--brand-300)]">
                  {g.online ? 'ONLINE' : 'OFFLINE'}
                </span>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setViewMode('terminal')}
            className="w-full flex items-center justify-center gap-2 rounded-full bg-[var(--brand-500)] hover:bg-[var(--brand-600)] py-2 px-4 text-xs font-bold uppercase tracking-wider text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <MonitorSmartphone className="h-3.5 w-3.5 shrink-0" />
            <span>Gate Terminal</span>
          </button>
        </div>
      </aside>

      {/* Main Column: TopBar + Workspace Content + RightRail */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* TopBar (~62px) */}
        <header className="h-[62px] border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--text-muted)] truncate">
                PinnaCle Gate / <span className="text-[var(--text)]">{currentNavLabel}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {!firebaseUser && (
              <button
                type="button"
                disabled={authLoading}
                onClick={handleGoogleSignIn}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-500)] hover:bg-[var(--brand-600)] px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <span>{authLoading ? 'Signing In...' : 'Sign in (Cloud Sync)'}</span>
              </button>
            )}

            {currentUser.role !== 'student' && (
              <button
                type="button"
                onClick={() => setViewMode('terminal')}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[var(--brand-500)] bg-[var(--brand-900)] px-3.5 py-1.5 text-xs font-bold text-[var(--brand-300)] hover:opacity-90 cursor-pointer whitespace-nowrap"
              >
                <MonitorSmartphone className="h-3.5 w-3.5" />
                <span>Kiosk</span>
              </button>
            )}

            {visibleNavItems.some((i) => i.id === 'alerts') && (
              <button
                type="button"
                onClick={() => setActiveNav('alerts')}
                aria-label="Security Alerts"
                className="relative p-2 rounded-full hover:bg-[var(--surface-2)] text-[var(--text)] transition-colors cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {openAlertsCount > 0 && (
                  <span className="absolute top-1 right-1 text-[10px] font-extrabold leading-none text-[var(--danger)] tabular-nums">
                    {openAlertsCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-full hover:bg-[var(--surface-2)] text-[var(--text)] transition-colors cursor-pointer"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 2a10 10 0 1 0 0 20V2zm0-2a12 12 0 1 1 0 24A12 12 0 0 1 12 0z" />
              </svg>
            </button>

            <div className="hidden md:flex items-center gap-2 border-l border-[var(--border)] pl-3 text-xs">
              <span className="font-mono-tabular font-bold text-[var(--brand-300)]">
                {currentUser.displayId}
              </span>
              <span className="text-[var(--text-muted)]">|</span>
              <span className="font-semibold text-[var(--text)] whitespace-nowrap">
                {currentUser.fullName}
              </span>
              <span className="text-[var(--text-muted)] capitalize">({currentUser.role})</span>
            </div>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{firebaseUser ? 'Sign Out' : 'Switch / Login'}</span>
            </button>
          </div>
        </header>

        {/* Scrollable Workspace + Optional RightRail */}
        <div className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto flex flex-col xl:flex-row gap-6 items-start">
          <main className="flex-1 min-w-0 w-full">{renderMainContent()}</main>

          {activeNav === 'dashboard' && (
            <aside className="w-full xl:w-[320px] shrink-0 space-y-5">
              {/* Green-Gradient Date & Live Clock Card */}
              <section className="rounded-[var(--radius-card)] bg-brand-gradient p-5 text-white shadow-sm space-y-3">
                <div className="flex items-center justify-between text-xs uppercase tracking-widest text-white/80">
                  <span>{dateDayName}</span>
                  <span>PNC Gate</span>
                </div>
                <p className="text-3xl font-extrabold font-mono-tabular tracking-tight">
                  {liveClock}
                </p>
                <p className="text-xs font-medium text-white/85">{dateFull}</p>
                <div className="pt-2 border-t border-white/15 flex items-center justify-between text-[11px] text-white/80">
                  <span>Katapatan Main Campus</span>
                  <span className="font-semibold text-[var(--brand-300)]">
                    {firebaseUser ? 'Cloud Synced' : 'Local Preview'}
                  </span>
                </div>
              </section>

              {/* Gate Status Card */}
              <section className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[var(--brand-300)]">Gate Status</h2>
                  <span className="text-xs font-mono-tabular text-[var(--text-muted)]">
                    {gates.length} Terminals
                  </span>
                </div>
                <div className="space-y-3">
                  {gates.map((gate) => (
                    <div
                      key={gate.id}
                      className="rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-2)] p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-[var(--text)]">{gate.name}</span>
                        <span className="text-xs font-bold text-[var(--success)]">
                          {gate.online ? 'ONLINE' : 'OFFLINE'}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-muted)]">{gate.location}</p>
                      <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[var(--text-muted)] pt-1">
                        <span>Lane: {gate.directionMode}</span>
                        <span>Heartbeat: {gate.lastSeen}</span>
                      </div>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setViewMode('terminal')}
                  className="w-full rounded-full bg-[var(--brand-500)] hover:bg-[var(--brand-600)] py-2.5 text-xs font-bold uppercase tracking-wider text-white transition-colors cursor-pointer"
                >
                  Open Gate Terminal
                </button>
              </section>

              {/* Face Verification & Privacy Summary */}
              <section className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
                <h2 className="text-sm font-bold text-[var(--brand-300)]">
                  Biometric Engine Policy
                </h2>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Strict Threshold (1:1)</span>
                    <span className="font-mono-tabular font-bold text-[var(--text)]">
                      &le; {strictThreshold.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Retry Zone Max</span>
                    <span className="font-mono-tabular font-bold text-[var(--text)]">
                      &le; {looseThreshold.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">RA 10173 Consented</span>
                    <span className="font-mono-tabular font-bold text-[var(--success)]">
                      {accounts.filter((a) => a.consented).length} / {accounts.length} Users
                    </span>
                  </div>
                </div>
              </section>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}

import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AccessLogRecord,
  AccessRuleRecord,
  AlertRecord,
  CredentialType,
  DemoAccount,
  GateInfo,
  INITIAL_ACCOUNTS,
  INITIAL_ALERTS,
  INITIAL_GATES,
  INITIAL_LOGS,
  INITIAL_RULES,
  INITIAL_VISITORS,
  VisitorRecord,
} from '../types';

const sanitizeId = (raw: string, fallback: string) => {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return cleaned || fallback;
};

const inFlightRolePromises = new Map<string, Promise<'admin' | 'guard' | 'registrar' | 'student'>>();
const inFlightSeedPromises = new Map<string, Promise<boolean>>();

export function ensureUserRoleDoc(
  uid: string,
  email: string | null,
  displayName: string | null
): Promise<'admin' | 'guard' | 'registrar' | 'student'> {
  const existingPromise = inFlightRolePromises.get(uid);
  if (existingPromise) return existingPromise;

  const task = (async (): Promise<'admin' | 'guard' | 'registrar' | 'student'> => {
    const roleRef = doc(db, 'staffRoles', uid);
    try {
      const snap = await getDoc(roleRef);
      if (snap.exists()) {
        const role = snap.data().role;
        if (role === 'admin' || role === 'guard' || role === 'registrar' || role === 'student') {
          return role;
        }
      }
      const isBootstrapAdmin = email?.toLowerCase() === 'reantasomarcgian@gmail.com';
      const assignedRole = isBootstrapAdmin ? 'admin' : 'student';
      await setDoc(roleRef, {
        uid,
        role: assignedRole,
        displayId: isBootstrapAdmin ? 'ADMIN001' : sanitizeId(uid.slice(0, 10).toUpperCase(), 'USR001'),
        fullName: (displayName || (isBootstrapAdmin ? 'System Administrator' : 'Campus Member')).slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return assignedRole;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `staffRoles/${uid}`);
    } finally {
      inFlightRolePromises.delete(uid);
    }
  })();

  inFlightRolePromises.set(uid, task);
  return task;
}

export function seedCampusDatabaseOnce(uid: string): Promise<boolean> {
  const existingPromise = inFlightSeedPromises.get(uid);
  if (existingPromise) return existingPromise;

  const task = (async (): Promise<boolean> => {
    const settingsRef = doc(db, 'systemSettings', 'thresholds');
    try {
      const existing = await getDoc(settingsRef);
      if (existing.exists() && existing.data().seeded === true) {
        return false;
      }

    // Batch 1: Parent collections (<= 10 docs per batch)
    const batch1 = writeBatch(db);
    batch1.set(settingsRef, {
      strictThreshold: 0.45,
      looseThreshold: 0.6,
      seeded: true,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });

    INITIAL_GATES.forEach((g) => {
      batch1.set(doc(db, 'gates', `gate_${g.id}`), {
        gateNumber: g.id,
        name: g.name,
        location: g.location,
        directionMode: g.directionMode,
        online: g.online,
        lastSeen: g.lastSeen,
        tokenPreview: g.tokenPreview,
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    INITIAL_ACCOUNTS.forEach((acc) => {
      batch1.set(doc(db, 'campusUsers', `user_${acc.id}`), {
        displayId: acc.displayId,
        fullName: acc.fullName,
        firstName: acc.firstName,
        role: acc.role,
        userType: acc.userType,
        department: acc.department,
        status: acc.status,
        isInside: acc.isInside,
        consented: acc.consented,
        faceSamples: acc.faceSamples,
        ownerUid: uid,
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch1.commit();

    // Batch 2: Rules, initial logs, alerts, visitors
    const batch2 = writeBatch(db);
    INITIAL_RULES.forEach((r) => {
      batch2.set(doc(db, 'accessRules', `rule_${r.id}`), {
        ruleNumber: r.id,
        userType: r.userType,
        daysLabel: r.daysLabel,
        startTime: r.startTime,
        endTime: r.endTime,
        active: r.active,
        updatedByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    INITIAL_LOGS.forEach((l) => {
      batch2.set(doc(db, 'accessLogs', `log_${l.id}`), {
        logNumber: l.id,
        personName: l.personName,
        displayId: l.displayId,
        department: l.department,
        gateId: l.gateId,
        gateName: l.gateName,
        direction: l.direction,
        credentialType: l.credentialType,
        faceScore: l.faceScore ?? 0,
        hasFaceScore: l.faceScore !== null,
        decision: l.decision,
        reason: l.reason,
        scannedAt: l.scannedAt,
        subjectUid: uid,
        recordedByUid: uid,
        createdAt: serverTimestamp(),
      });
    });

    INITIAL_ALERTS.slice(0, 1).forEach((a) => {
      batch2.set(doc(db, 'alerts', `alert_${a.id}`), {
        alertNumber: a.id,
        accessLogId: a.accessLogId,
        type: a.type,
        personName: a.personName,
        gateName: a.gateName,
        severity: a.severity,
        status: 'open',
        resolutionNote: '',
        createdAtLabel: a.createdAt,
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    INITIAL_VISITORS.slice(0, 2).forEach((v) => {
      batch2.set(doc(db, 'visitors', `visitor_${v.id}`), {
        visitorNumber: v.id,
        fullName: v.fullName,
        purpose: v.purpose,
        qrToken: v.qrToken,
        validFrom: v.validFrom,
        validUntil: v.validUntil,
        status: v.status,
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch2.commit();

    // Batch 3: Subcollections (parents already exist)
    const batch3 = writeBatch(db);
    INITIAL_ACCOUNTS.forEach((acc) => {
      acc.credentials.forEach((cred) => {
        batch3.set(doc(db, 'campusUsers', `user_${acc.id}`, 'credentials', `cred_${cred.id}`), {
          type: cred.type,
          value: cred.value,
          active: cred.active,
          createdByUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    });
    await batch3.commit();

      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'systemSettings/thresholds');
    } finally {
      inFlightSeedPromises.delete(uid);
    }
  })();

  inFlightSeedPromises.set(uid, task);
  return task;
}

export async function fetchUserCredentials(campusUserDocId: string) {
  const path = `campusUsers/${campusUserDocId}/credentials`;
  try {
    const q = query(collection(db, path), limit(10));
    const snap = await getDocs(q);
    return snap.docs.map((d, idx) => {
      const data = d.data() as { type: CredentialType; value: string; active: boolean };
      return {
        id: Number(d.id.replace(/\D/g, '')) || idx + 1,
        docId: d.id,
        type: data.type,
        value: data.value,
        active: data.active,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function persistAccessLog(
  uid: string,
  log: AccessLogRecord,
  subjectUid: string
): Promise<void> {
  const docId = log.docId ?? `log_${log.id}`;
  const path = `accessLogs/${docId}`;
  try {
    await setDoc(doc(db, 'accessLogs', docId), {
      logNumber: log.id,
      personName: log.personName.slice(0, 120),
      displayId: log.displayId.slice(0, 32),
      department: log.department.slice(0, 80),
      gateId: log.gateId,
      gateName: log.gateName.slice(0, 80),
      direction: log.direction,
      credentialType: log.credentialType,
      faceScore: log.faceScore ?? 0,
      hasFaceScore: log.faceScore !== null,
      decision: log.decision,
      reason: log.reason.slice(0, 160),
      scannedAt: log.scannedAt.slice(0, 40),
      subjectUid: sanitizeId(subjectUid, uid),
      recordedByUid: uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function persistAlertCreate(uid: string, alert: AlertRecord): Promise<void> {
  const docId = alert.docId ?? `alert_${alert.id}`;
  const path = `alerts/${docId}`;
  try {
    await setDoc(doc(db, 'alerts', docId), {
      alertNumber: alert.id,
      accessLogId: alert.accessLogId,
      type: alert.type.slice(0, 64),
      personName: alert.personName.slice(0, 140),
      gateName: alert.gateName.slice(0, 80),
      severity: alert.severity,
      status: 'open',
      resolutionNote: '',
      createdAtLabel: alert.createdAt.slice(0, 40),
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function persistAlertResolve(alert: AlertRecord, note: string): Promise<void> {
  const docId = alert.docId ?? `alert_${alert.id}`;
  const path = `alerts/${docId}`;
  try {
    await updateDoc(doc(db, 'alerts', docId), {
      status: 'resolved',
      resolutionNote: note.slice(0, 240),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistAccountPresence(
  account: DemoAccount,
  isInside: boolean
): Promise<void> {
  const docId = account.docId ?? `user_${account.id}`;
  const path = `campusUsers/${docId}`;
  try {
    await updateDoc(doc(db, 'campusUsers', docId), {
      isInside,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistAccountConsent(account: DemoAccount): Promise<void> {
  const docId = account.docId ?? `user_${account.id}`;
  const path = `campusUsers/${docId}`;
  try {
    await updateDoc(doc(db, 'campusUsers', docId), {
      consented: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistAccountFaceSample(
  account: DemoAccount,
  nextCount: number
): Promise<void> {
  const docId = account.docId ?? `user_${account.id}`;
  const path = `campusUsers/${docId}`;
  try {
    await updateDoc(doc(db, 'campusUsers', docId), {
      faceSamples: nextCount,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistToggleCredential(
  accountDocId: string,
  credDocId: string,
  active: boolean
): Promise<void> {
  const path = `campusUsers/${accountDocId}/credentials/${credDocId}`;
  try {
    await updateDoc(doc(db, 'campusUsers', accountDocId, 'credentials', credDocId), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistIssueCredential(
  uid: string,
  accountDocId: string,
  credId: number,
  type: CredentialType,
  value: string
): Promise<void> {
  const credDocId = `cred_${credId}`;
  const path = `campusUsers/${accountDocId}/credentials/${credDocId}`;
  try {
    await setDoc(doc(db, 'campusUsers', accountDocId, 'credentials', credDocId), {
      type,
      value: value.slice(0, 120),
      active: true,
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function persistVisitorCreate(
  uid: string,
  visitor: VisitorRecord
): Promise<void> {
  const docId = visitor.docId ?? `visitor_${visitor.id}`;
  const path = `visitors/${docId}`;
  try {
    await setDoc(doc(db, 'visitors', docId), {
      visitorNumber: visitor.id,
      fullName: visitor.fullName.slice(0, 120),
      purpose: visitor.purpose.slice(0, 180),
      qrToken: visitor.qrToken.slice(0, 96),
      validFrom: visitor.validFrom.slice(0, 40),
      validUntil: visitor.validUntil.slice(0, 40),
      status: 'pending',
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'visitors', docId, 'private', 'identity'), {
      contactNo: (visitor.contactNo || 'N/A').slice(0, 40),
      idPresented: (visitor.idPresented || 'ID').slice(0, 80),
      createdByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function persistVisitorStatus(
  visitor: VisitorRecord,
  status: VisitorRecord['status']
): Promise<void> {
  const docId = visitor.docId ?? `visitor_${visitor.id}`;
  const path = `visitors/${docId}`;
  try {
    await updateDoc(doc(db, 'visitors', docId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistThresholds(
  uid: string,
  strictThreshold: number,
  looseThreshold: number
): Promise<void> {
  const path = 'systemSettings/thresholds';
  try {
    await setDoc(doc(db, 'systemSettings', 'thresholds'), {
      strictThreshold,
      looseThreshold,
      seeded: true,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function persistToggleRule(
  uid: string,
  rule: AccessRuleRecord,
  active: boolean
): Promise<void> {
  const docId = rule.docId ?? `rule_${rule.id}`;
  const path = `accessRules/${docId}`;
  try {
    await updateDoc(doc(db, 'accessRules', docId), {
      active,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

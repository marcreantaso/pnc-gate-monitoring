import { defineStore } from 'pinia';
import { ref } from 'vue';
import { extractApiError, gateApi } from '../services/api';
import type { CredentialType, Direction, PersonRecord, VerifyResponse } from '../types';

export type TerminalPhase = 'SCAN' | 'FACE' | 'RESULT';

export const useTerminalStore = defineStore('terminal', () => {
  const phase = ref<TerminalPhase>('SCAN');
  const gateId = ref(1);
  const direction = ref<Direction>('IN');
  const credentialType = ref<CredentialType>('BARCODE');
  const credentialValue = ref('');
  const attemptToken = ref('');
  const livenessRequired = ref(false);
  const scanKey = ref('');
  const verifyKey = ref('');

  function newKey(): string {
    return typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `key-${Date.now()}-${Math.floor(performance.now())}`;
  }
  const scannedPerson = ref<PersonRecord | null>(null);
  const result = ref<VerifyResponse | null>(null);
  const errorMessage = ref('');
  const busy = ref(false);

  function reset() {
    phase.value = 'SCAN';
    livenessRequired.value = false;
    scanKey.value = '';
    verifyKey.value = '';
    attemptToken.value = '';
    scannedPerson.value = null;
    result.value = null;
    errorMessage.value = '';
  }

  async function scan(overrideType?: CredentialType, overrideValue?: string) {
    if (overrideType) credentialType.value = overrideType;
    if (overrideValue !== undefined) credentialValue.value = overrideValue;
    const value = credentialValue.value.trim();
    if (!value) return;

    busy.value = true;
    errorMessage.value = '';
    try {
      if (!scanKey.value) scanKey.value = newKey();
      const res = await gateApi.scanGate({
        gateId: gateId.value,
        direction: direction.value,
        credentialType: credentialType.value,
        credentialValue: value,
        idempotencyKey: scanKey.value,
      });
      attemptToken.value = res.attemptToken;
      livenessRequired.value = res.livenessRequired;
      scannedPerson.value = res.person;
      phase.value = 'FACE';
    } catch (err) {
      result.value = {
        decision: 'DENIED',
        reason: extractApiError(err, 'CREDENTIAL_NOT_FOUND'),
        faceScore: null,
        log: null,
      };
      phase.value = 'RESULT';
    } finally {
      busy.value = false;
    }
  }

  async function verifyFace(frameBase64: string, livenessPassed = false): Promise<boolean> {
    if (!attemptToken.value) return false;
    busy.value = true;
    errorMessage.value = '';
    try {
      if (!verifyKey.value) verifyKey.value = newKey();
      const res = await gateApi.verifyGate({
        attemptToken: attemptToken.value,
        gateId: gateId.value,
        direction: direction.value,
        frameBase64,
        livenessPassed,
        idempotencyKey: verifyKey.value,
      });
      result.value = res;
      if (res.decision === 'RETRY') {
        errorMessage.value = `${res.reason} (${res.faceScore?.toFixed(4) ?? ''})`;
        return false;
      }
      phase.value = 'RESULT';
      return true;
    } catch (err) {
      errorMessage.value = extractApiError(err, 'Verification failed.');
      return false;
    } finally {
      busy.value = false;
    }
  }

  return {
    phase,
    gateId,
    direction,
    credentialType,
    credentialValue,
    livenessRequired,
    scannedPerson,
    result,
    errorMessage,
    busy,
    reset,
    scan,
    verifyFace,
  };
});

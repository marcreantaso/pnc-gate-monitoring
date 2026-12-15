import { ref } from 'vue';
import { gateApi } from '../services/gateApi';
import type { CredentialType, Direction, PersonRecord, VerifyResponse } from '../types';

export type TerminalPhase = 'SCAN' | 'FACE' | 'RESULT';

export function useGateTerminal(onCommitted: () => Promise<void>) {
  const phase = ref<TerminalPhase>('SCAN');
  const gateId = ref(1);
  const direction = ref<Direction>('IN');
  const credentialType = ref<CredentialType>('BARCODE');
  const credentialValue = ref('2302510');
  const attemptToken = ref('');
  const scannedPerson = ref<PersonRecord | null>(null);
  const result = ref<VerifyResponse | null>(null);
  const errorMessage = ref('');
  const busy = ref(false);

  const reset = () => {
    phase.value = 'SCAN';
    attemptToken.value = '';
    scannedPerson.value = null;
    result.value = null;
    errorMessage.value = '';
  };

  const scan = async (overrideType?: CredentialType, overrideValue?: string) => {
    if (overrideType) credentialType.value = overrideType;
    if (overrideValue !== undefined) credentialValue.value = overrideValue;
    const value = credentialValue.value.trim();
    if (!value) return;

    busy.value = true;
    errorMessage.value = '';
    try {
      const res = await gateApi.scanGate({
        gateId: gateId.value,
        direction: direction.value,
        credentialType: credentialType.value,
        credentialValue: value,
      });
      attemptToken.value = res.attemptToken;
      scannedPerson.value = res.person;
      phase.value = 'FACE';
    } catch (err) {
      result.value = {
        decision: 'DENIED',
        reason: err instanceof Error ? err.message : 'CREDENTIAL_NOT_FOUND',
        faceScore: null,
        log: null,
      };
      phase.value = 'RESULT';
      await onCommitted();
    } finally {
      busy.value = false;
    }
  };

  const verifyFace = async (distance: number) => {
    if (!attemptToken.value) return;
    busy.value = true;
    errorMessage.value = '';
    try {
      const res = await gateApi.verifyGate({
        attemptToken: attemptToken.value,
        gateId: gateId.value,
        direction: direction.value,
        distance,
      });
      result.value = res;
      if (res.decision === 'RETRY') {
        errorMessage.value = `${res.reason} (${res.faceScore?.toFixed(4)})`;
        return;
      }
      phase.value = 'RESULT';
      await onCommitted();
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : 'Verification failed.';
    } finally {
      busy.value = false;
    }
  };

  return {
    phase,
    gateId,
    direction,
    credentialType,
    credentialValue,
    scannedPerson,
    result,
    errorMessage,
    busy,
    reset,
    scan,
    verifyFace,
  };
}

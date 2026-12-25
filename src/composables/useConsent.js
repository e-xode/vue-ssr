import { ref, computed } from 'vue';
import { disableAnalytics, enableAnalytics } from '@/shared/analytics';
import { readStoredConsent, writeStoredConsent } from '@/shared/consentStorage';
import { CONSENT_DENIED, CONSENT_GRANTED, CONSENT_KEY } from '@/shared/clientConstants';

const state = ref(null);

function syncFromStorage(event) {
  if (event.key !== CONSENT_KEY && event.key !== null) return;
  state.value = readStoredConsent();
  if (state.value === CONSENT_GRANTED) {
    enableAnalytics();
  } else {
    disableAnalytics();
  }
}

export function useConsent() {
  const hasChosen = computed(() => state.value !== null);

  function init() {
    state.value = readStoredConsent();
  }

  function accept() {
    writeStoredConsent(CONSENT_GRANTED);
    state.value = CONSENT_GRANTED;
    enableAnalytics();
  }

  function reject() {
    writeStoredConsent(CONSENT_DENIED);
    state.value = CONSENT_DENIED;
    disableAnalytics();
  }

  function reopen() {
    state.value = null;
  }

  return { state, hasChosen, init, accept, reject, reopen, syncFromStorage };
}

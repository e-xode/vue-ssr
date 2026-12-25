import { CONSENT_CHOICES, CONSENT_KEY } from '@/shared/clientConstants';

export function readStoredConsent() {
  if (typeof window === 'undefined') return null;
  try {
    const value = window.localStorage.getItem(CONSENT_KEY);
    return CONSENT_CHOICES.includes(value) ? value : null;
  } catch (err) {
    console.error(err);
    return null;
  }
}

export function writeStoredConsent(value) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CONSENT_KEY, value);
  } catch (err) {
    console.error(err);
  }
}

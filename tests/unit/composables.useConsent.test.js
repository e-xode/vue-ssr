import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useConsent } from '@/composables/useConsent';
import { disableAnalytics, enableAnalytics } from '@/shared/analytics';

vi.mock('@/shared/analytics', () => ({
  enableAnalytics: vi.fn(),
  disableAnalytics: vi.fn(),
}));

describe('composables/useConsent.js', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useConsent().init();
  });

  it('has no choice when nothing valid is stored', () => {
    window.localStorage.setItem('cookie-consent', 'garbage');
    const { state, hasChosen, init } = useConsent();

    init();

    expect(state.value).toBe(null);
    expect(hasChosen.value).toBe(false);
  });

  it('persists an acceptance and enables analytics', () => {
    const { hasChosen, accept } = useConsent();

    accept();

    expect(window.localStorage.getItem('cookie-consent')).toBe('granted');
    expect(hasChosen.value).toBe(true);
    expect(enableAnalytics).toHaveBeenCalledTimes(1);
    expect(disableAnalytics).not.toHaveBeenCalled();
  });

  it('persists a refusal and disables analytics', () => {
    const { hasChosen, reject } = useConsent();

    reject();

    expect(window.localStorage.getItem('cookie-consent')).toBe('denied');
    expect(hasChosen.value).toBe(true);
    expect(disableAnalytics).toHaveBeenCalledTimes(1);
    expect(enableAnalytics).not.toHaveBeenCalled();
  });

  it('reopens the choice for every consumer without erasing the stored value', () => {
    const banner = useConsent();
    const footer = useConsent();
    banner.accept();

    footer.reopen();

    expect(banner.hasChosen.value).toBe(false);
    expect(window.localStorage.getItem('cookie-consent')).toBe('granted');
  });

  it('follows a choice made in another tab', () => {
    const { state, syncFromStorage } = useConsent();

    window.localStorage.setItem('cookie-consent', 'granted');
    syncFromStorage({ key: 'cookie-consent' });
    expect(state.value).toBe('granted');
    expect(enableAnalytics).toHaveBeenCalledTimes(1);

    window.localStorage.clear();
    syncFromStorage({ key: null });
    expect(state.value).toBe(null);
    expect(disableAnalytics).toHaveBeenCalledTimes(1);
  });

  it('ignores storage events for other keys', () => {
    const { syncFromStorage } = useConsent();

    syncFromStorage({ key: 'locale' });

    expect(enableAnalytics).not.toHaveBeenCalled();
    expect(disableAnalytics).not.toHaveBeenCalled();
  });
});

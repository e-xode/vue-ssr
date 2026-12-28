import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createI18n } from 'vue-i18n';
import { createPinia, setActivePinia } from 'pinia';
import VerifyCodeView from '@/views/Auth/VerifyCodeView.vue';
import { useAuthStore } from '@/stores/auth';

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
  useRouter: () => ({ push: () => {} }),
}));

vi.mock('@/composables/useLocalePath', () => ({
  useLocalePath: () => ({ locale: { value: 'fr' }, localePath: (path) => `/fr${path}` }),
}));

const i18n = createI18n({
  legacy: false,
  locale: 'en',
  messages: {
    en: {
      error: { server: 'Server error', auth: { signInAgain: 'Please sign in again' } },
      verify: {
        title: 'Verify',
        subtitle: 'Code sent to',
        timerExpiring: '{minutes}:{seconds}',
        submit: 'Verify code',
        noCode: 'No code?',
        resend: 'Resend code',
        resendIn: 'Resend in {seconds}',
        backToLogin: 'Back to sign in',
      },
    },
  },
});

const passthrough = { template: '<div><slot /></div>' };
const buttonStub = { template: '<button type="button"><slot /></button>' };
const alertStub = {
  props: ['type'],
  template: '<div class="alert" :data-type="type"><slot /></div>',
};

const components = {
  VBtn: buttonStub,
  VAlert: alertStub,
  VCardTitle: passthrough,
  VProgressLinear: passthrough,
  VDivider: passthrough,
};

function apiResponse(status, body) {
  return {
    ok: status < 400,
    status,
    headers: { get: () => 'application/json' },
    json: () => Promise.resolve(body),
  };
}

function findButton(wrapper, text) {
  return wrapper.findAll('button').find((button) => button.text() === text);
}

describe('views/Auth/VerifyCodeView.vue resend', () => {
  let fetchMock;
  let wrapper;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const pinia = createPinia();
    setActivePinia(pinia);
    useAuthStore().setPendingVerification('jane@example.com', 'signin');
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    wrapper = mount(VerifyCodeView, {
      global: { plugins: [pinia, i18n], components, stubs: { AuthShell: passthrough } },
    });
  });

  afterEach(() => {
    wrapper.unmount();
    vi.useRealTimers();
  });

  it('sends the login purpose with the resend request', async () => {
    fetchMock.mockResolvedValueOnce(apiResponse(200, { status: 'code_sent' }));

    await findButton(wrapper, 'Resend code').trigger('click');
    await flushPromises();

    expect(fetchMock.mock.calls[0][0]).toBe('/api/auth/resend-code');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      email: 'jane@example.com',
      locale: 'fr',
      purpose: 'login',
    });
    expect(findButton(wrapper, 'Resend in 30')).toBeDefined();
  });

  it('shows the sign in again error and keeps the way back to sign in', async () => {
    fetchMock.mockResolvedValueOnce(apiResponse(401, { error: 'error.auth.signInAgain' }));

    await findButton(wrapper, 'Resend code').trigger('click');
    await flushPromises();

    expect(wrapper.find('.alert[data-type="error"]').text()).toBe('Please sign in again');
    expect(findButton(wrapper, 'Resend code')).toBeDefined();
    expect(findButton(wrapper, 'Back to sign in').attributes('to')).toBe('/fr/signin');
  });
});

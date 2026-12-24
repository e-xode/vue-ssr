import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createI18n } from 'vue-i18n';
import { createPinia, setActivePinia } from 'pinia';
import AccountView from '@/views/Account/AccountView.vue';
import { useAuthStore } from '@/stores/auth';

vi.mock('@/composables/useLocalePath', () => ({
  useLocalePath: () => ({ locale: { value: 'fr' }, localePath: (path) => `/fr${path}` }),
}));

const i18n = createI18n({
  legacy: false,
  locale: 'en',
  messages: {
    en: {
      form: {
        name: 'Name',
        code: 'Code',
        currentPassword: 'Current password',
        newPassword: 'New password',
        confirmPassword: 'Confirm password',
        showPassword: 'Show password',
        save: 'Save',
        submit: 'Submit',
        cancel: 'Cancel',
      },
      error: { server: 'Server error', auth: { wrongPassword: 'Wrong current password' } },
      account: {
        title: 'Account',
        tabs: { profile: 'Profile', email: 'Email', password: 'Password' },
        avatar: { upload: 'Upload' },
        profile: { title: 'Profile', saveSuccess: 'Saved' },
        email: {
          title: 'Email',
          current: 'Current email',
          new: 'New email',
          sendCode: 'Send code',
          codeSent: 'Code sent to {email}',
          changeSuccess: 'Email changed',
        },
        password: { title: 'Password', submit: 'Change password', changeSuccess: 'Changed' },
      },
    },
  },
});

const passthrough = { template: '<div><slot /></div>' };
const formStub = { template: '<form><slot /></form>' };
const buttonStub = { template: '<button type="button"><slot /></button>' };
const alertStub = {
  props: ['type'],
  template: '<div class="alert" :data-type="type"><slot /></div>',
};
const textFieldStub = {
  props: ['modelValue', 'label', 'type'],
  emits: ['update:modelValue'],
  template:
    '<input :data-label="label" :type="type || \'text\'" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
};
const stubNames = [
  'VContainer',
  'VRow',
  'VCol',
  'VTabs',
  'VTab',
  'VWindow',
  'VWindowItem',
  'VCard',
  'VCardTitle',
  'VCardText',
  'VAvatar',
  'VImg',
];
const checkboxStub = {
  props: ['modelValue', 'label'],
  emits: ['update:modelValue'],
  template:
    '<input type="checkbox" :data-label="label" :checked="modelValue" @change="$emit(\'update:modelValue\', $event.target.checked)" />',
};

const components = {
  VCheckbox: checkboxStub,
  VForm: formStub,
  VBtn: buttonStub,
  VAlert: alertStub,
  VTextField: textFieldStub,
  ...Object.fromEntries(stubNames.map((name) => [name, passthrough])),
};

function jsonResponse(ok, body) {
  return { ok, json: () => Promise.resolve(body) };
}

function mountView() {
  const pinia = createPinia();
  setActivePinia(pinia);
  useAuthStore().setUser({ name: 'Jane', email: 'jane@example.com', type: 'user' });
  return mount(AccountView, {
    global: { plugins: [pinia, i18n], components },
  });
}

function field(wrapper, label) {
  return wrapper.find(`input[data-label="${label}"]`);
}

function formWithField(wrapper, label) {
  return wrapper.findAll('form').find((form) => field(form, label).exists());
}

function sentBody(fetchMock, callIndex) {
  return JSON.parse(fetchMock.mock.calls[callIndex][1].body);
}

async function requestCode(wrapper) {
  await field(wrapper, 'New email').setValue('new@example.com');
  const emailForm = formWithField(wrapper, 'New email');
  await field(emailForm, 'Current password').setValue('s3cret-value');
  await emailForm.trigger('submit');
  await flushPromises();
}

async function cancelCodeStep(wrapper) {
  await wrapper
    .findAll('button')
    .find((button) => button.text() === 'Cancel')
    .trigger('click');
}

describe('views/Account/AccountView.vue email change', () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('sends the current password and the locale with the change request', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(true, {}));
    const wrapper = mountView();

    await requestCode(wrapper);

    expect(fetchMock.mock.calls[0][0]).toBe('/api/auth/change-email');
    expect(sentBody(fetchMock, 0)).toEqual({
      newEmail: 'new@example.com',
      currentPassword: 's3cret-value',
      locale: 'fr',
    });
  });

  it('clears the current password once the code is sent', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(true, {}));
    const wrapper = mountView();

    await requestCode(wrapper);
    await cancelCodeStep(wrapper);

    const emailForm = formWithField(wrapper, 'New email');
    expect(field(emailForm, 'Current password').element.value).toBe('');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('hides the password again once the code is sent', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(true, {}));
    const wrapper = mountView();
    const emailForm = () => formWithField(wrapper, 'New email');

    await field(emailForm(), 'Show password').setValue(true);
    expect(field(emailForm(), 'Current password').attributes('type')).toBe('text');

    await requestCode(wrapper);
    await cancelCodeStep(wrapper);

    expect(field(emailForm(), 'Show password').element.checked).toBe(false);
    expect(field(emailForm(), 'Current password').attributes('type')).toBe('password');
  });

  it('shows the wrong password error and stays on the first step', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(false, { error: 'error.auth.wrongPassword' }));
    const wrapper = mountView();

    await requestCode(wrapper);

    expect(wrapper.find('.alert[data-type="error"]').text()).toBe('Wrong current password');
    expect(field(wrapper, 'New email').exists()).toBe(true);
    expect(field(wrapper, 'Code').exists()).toBe(false);
  });

  it('sends the locale with the code and resets the form after verification', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(true, {}))
      .mockResolvedValueOnce(jsonResponse(true, { email: 'new@example.com' }));
    const wrapper = mountView();

    await requestCode(wrapper);
    await field(wrapper, 'Code').setValue('123456');
    await formWithField(wrapper, 'Code').trigger('submit');
    await flushPromises();

    expect(fetchMock.mock.calls[1][0]).toBe('/api/auth/verify-email-change');
    expect(sentBody(fetchMock, 1)).toEqual({ code: '123456', locale: 'fr' });
    const emailForm = formWithField(wrapper, 'New email');
    expect(field(emailForm, 'New email').element.value).toBe('');
    expect(field(emailForm, 'Current password').element.value).toBe('');
  });
});

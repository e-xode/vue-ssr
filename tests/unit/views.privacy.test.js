import { describe, it, expect, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createI18n } from 'vue-i18n';
import PrivacyView from '@/views/Legal/PrivacyView.vue';
import { PRIVACY_SECTIONS } from '@/views/Legal/constants';
import { useConsent } from '@/composables/useConsent';

vi.mock('@/composables/useLocalePath', () => ({
  useLocalePath: () => ({ localePath: (path) => `/en${path}` }),
}));

function mountView() {
  const i18n = createI18n({
    legacy: false,
    locale: 'en',
    missingWarn: false,
    fallbackWarn: false,
    messages: { en: {} },
  });
  return mount(PrivacyView, {
    global: {
      plugins: [i18n],
      components: {
        VContainer: { template: '<div><slot /></div>' },
        VBtn: {
          props: ['to'],
          template: '<button type="button" :data-to="to"><slot /></button>',
        },
      },
    },
  });
}

describe('views/Legal/PrivacyView.vue', () => {
  it('renders every declared section with a matching table of contents entry', () => {
    const wrapper = mountView();

    const sections = wrapper.findAll('section');
    const links = wrapper.findAll('nav a');
    expect(sections).toHaveLength(PRIVACY_SECTIONS.length);
    expect(links.map((link) => link.attributes('href'))).toEqual(
      sections.map((section) => `#${section.attributes('id')}`)
    );
    expect(wrapper.find('time').attributes('datetime')).toBe('2026-12-25');
  });

  it('places the second cookies paragraph after the list', () => {
    const wrapper = mountView();

    const texts = Array.from(wrapper.find('#privacy-cookies').element.querySelectorAll('*'))
      .filter((element) => ['P', 'LI'].includes(element.tagName))
      .map((element) => element.textContent.trim());

    expect(texts).toEqual([
      'legal.privacy.sections.cookies.p1',
      'legal.privacy.sections.cookies.i1',
      'legal.privacy.sections.cookies.i2',
      'legal.privacy.sections.cookies.i3',
      'legal.privacy.sections.cookies.i4',
      'legal.privacy.sections.cookies.p2',
    ]);
  });

  it('reopens the consent choice and links to the contact page', async () => {
    const consent = useConsent();
    consent.accept();
    const wrapper = mountView();

    await wrapper.find('#privacy-cookies button').trigger('click');

    expect(consent.hasChosen.value).toBe(false);
    expect(wrapper.find('[data-to]').attributes('data-to')).toBe('/en/contact');
  });
});

<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useLocalePath } from '@/composables/useLocalePath';
import { useConsent } from '@/composables/useConsent';
import { LAST_UPDATED, PRIVACY_SECTIONS } from './constants';

const { t, locale } = useI18n();
const { localePath } = useLocalePath();
const { reopen } = useConsent();

function numberedKeys(base, prefix, count = 0) {
  return Array.from({ length: count }, (_, index) => `${base}.${prefix}${index + 1}`);
}

function toBlock(section) {
  const base = `legal.privacy.sections.${section.id}`;
  const paragraphs = numberedKeys(base, 'p', section.paragraphs);
  const split = paragraphs.length - (section.after ?? 0);
  return {
    id: section.id,
    anchor: `privacy-${section.id}`,
    title: `${base}.title`,
    paragraphs: paragraphs.slice(0, split),
    trailing: paragraphs.slice(split),
    items: numberedKeys(base, 'i', section.items),
    cookieSettings: section.cookieSettings ?? false,
  };
}

const blocks = PRIVACY_SECTIONS.map(toBlock);

function splitUrls(text) {
  return text.split(/(\S*:\/\/\S*)/);
}

const updatedLabel = computed(() =>
  new Intl.DateTimeFormat(locale.value, { dateStyle: 'long', timeZone: 'UTC' }).format(
    new Date(LAST_UPDATED)
  )
);
</script>

<template>
  <v-container class="legal-page">
    <header class="legal-page__header">
      <h1 class="legal-page__title">
        {{ t('legal.privacy.title') }}
      </h1>
      <p class="legal-page__lead">
        {{ t('legal.privacy.intro') }}
      </p>
    </header>

    <div class="legal-page__layout">
      <nav class="legal-page__toc" :aria-label="t('legal.toc')">
        <p class="legal-page__toc-title">
          {{ t('legal.toc') }}
        </p>
        <ol class="legal-page__toc-list">
          <li v-for="block in blocks" :key="block.id">
            <a class="legal-page__toc-link" :href="`#${block.anchor}`">
              {{ t(block.title) }}
            </a>
          </li>
        </ol>
      </nav>

      <article class="legal-page__article">
        <p class="legal-page__updated">
          {{ t('legal.updated') }}
          <time :datetime="LAST_UPDATED">{{ updatedLabel }}</time>
        </p>

        <section
          v-for="block in blocks"
          :id="block.anchor"
          :key="block.id"
          class="legal-page__section"
        >
          <h2 class="legal-page__heading">
            {{ t(block.title) }}
          </h2>
          <p v-for="key in block.paragraphs" :key="key" class="legal-page__text">
            <template v-for="(part, index) in splitUrls(t(key))" :key="index">
              <span v-if="index % 2" class="legal-page__url">{{ part }}</span>
              <template v-else>{{ part }}</template>
            </template>
          </p>
          <ul v-if="block.items.length" class="legal-page__list">
            <li v-for="key in block.items" :key="key">
              {{ t(key) }}
            </li>
          </ul>
          <p v-for="key in block.trailing" :key="key" class="legal-page__text">
            {{ t(key) }}
          </p>
          <v-btn
            v-if="block.cookieSettings"
            variant="outlined"
            color="secondary"
            class="legal-page__cookie-settings"
            @click="reopen"
          >
            {{ t('footer.manageCookies') }}
          </v-btn>
        </section>

        <v-btn variant="flat" color="primary" class="legal-page__cta" :to="localePath('/contact')">
          {{ t('legal.contactCta') }}
        </v-btn>
      </article>
    </div>
  </v-container>
</template>

<style lang="scss" scoped src="./PrivacyView.scss"></style>

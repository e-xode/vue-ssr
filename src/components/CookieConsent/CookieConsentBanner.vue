<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useConsent } from '@/composables/useConsent';
import { useLocalePath } from '@/composables/useLocalePath';

const { t } = useI18n();
const { localePath } = useLocalePath();
const { hasChosen, init, accept, reject, syncFromStorage } = useConsent();

const mounted = ref(false);
const isVisible = computed(() => mounted.value && !hasChosen.value);
const banner = ref(null);
const bannerHeight = ref(0);
let bannerObserver = null;

function stopObservingBanner() {
  bannerObserver?.disconnect();
  bannerObserver = null;
}

function observeBanner(element) {
  stopObservingBanner();
  if (!element) return;
  bannerObserver = new ResizeObserver(() => {
    bannerHeight.value = element.offsetHeight;
  });
  bannerObserver.observe(element, { box: 'border-box' });
}

watch(banner, observeBanner, { flush: 'post' });

onMounted(() => {
  mounted.value = true;
  init();
  window.addEventListener('storage', syncFromStorage);
});

onUnmounted(() => {
  stopObservingBanner();
  window.removeEventListener('storage', syncFromStorage);
});
</script>

<template>
  <Transition name="cookie-consent">
    <div
      v-if="isVisible"
      ref="banner"
      class="cookie-consent"
      role="dialog"
      aria-modal="false"
      :aria-label="t('component.cookieConsent.title')"
    >
      <div class="cookie-consent__content">
        <h2 class="cookie-consent__title">
          {{ t('component.cookieConsent.title') }}
        </h2>
        <p class="cookie-consent__description">
          {{ t('component.cookieConsent.description') }}
        </p>
        <router-link class="cookie-consent__link" :to="localePath('/privacy')">
          {{ t('footer.privacy') }}
        </router-link>
      </div>

      <div class="cookie-consent__actions">
        <v-btn
          variant="outlined"
          size="large"
          rounded="lg"
          class="cookie-consent__btn"
          @click="reject"
        >
          {{ t('component.cookieConsent.refuse') }}
        </v-btn>
        <v-btn
          variant="flat"
          color="primary"
          size="large"
          rounded="lg"
          class="cookie-consent__btn"
          @click="accept"
        >
          {{ t('component.cookieConsent.accept') }}
        </v-btn>
      </div>
    </div>
  </Transition>
  <div
    v-if="isVisible"
    class="cookie-consent-spacer"
    :style="{ '--cookie-consent-height': `${bannerHeight}px` }"
    aria-hidden="true"
  />
</template>

<style lang="scss" scoped src="./CookieConsentBanner.scss"></style>

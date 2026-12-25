export const GA_ID_META_NAME = 'ga-id';

export const GA_ID_PATTERN = /^G-[A-Z0-9]+$/;

export const GTAG_SCRIPT_URL = 'https://www.googletagmanager.com/gtag/js';

export const CONSENT_WAIT_FOR_UPDATE_MS = 500;

export const CONSENT_KEY = 'cookie-consent';

export const CONSENT_GRANTED = 'granted';

export const CONSENT_DENIED = 'denied';

export const CONSENT_CHOICES = [CONSENT_GRANTED, CONSENT_DENIED];

export const GA_CONSENT_DEFAULTS = {
  ad_storage: CONSENT_DENIED,
  ad_user_data: CONSENT_DENIED,
  ad_personalization: CONSENT_DENIED,
  analytics_storage: CONSENT_DENIED,
  wait_for_update: CONSENT_WAIT_FOR_UPDATE_MS,
};

export const GA_TAG_OPTIONS = { send_page_view: false };
export const GA_DISABLE_PREFIX = 'ga-disable-';

export const GA_COOKIE_PATTERN = /^_ga(_|$)/;

export const QUERY_OR_HASH_PATTERN = /[?#]/;

export const ANCHOR_SCROLL_OFFSET_PX = 80;

export const RECAPTCHA_SITE_KEY_META_NAME = 'recaptcha-site-key';

export const RECAPTCHA_SCRIPT_URL = 'https://www.google.com/recaptcha/api.js';

export const SSR_STATE_ELEMENT_ID = '__SSR_STATE__';

export const MIN_HTTP_STATUS = 100;

export const MAX_HTTP_STATUS = 599;

export const REVEAL_CLASS = 'reveal';

export const REVEAL_VISIBLE_CLASS = 'reveal--visible';

export const REVEAL_OBSERVER_OPTIONS = { threshold: 0.12, rootMargin: '0px 0px -8% 0px' };

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export const APP_NAME_META_SELECTOR = 'meta[property="og:site_name"]';

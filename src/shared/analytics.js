import { readMetaContent } from '@/composables/useMetaContent';
import { readStoredConsent } from '@/shared/consentStorage';
import {
  CONSENT_DENIED,
  CONSENT_GRANTED,
  GA_CONSENT_DEFAULTS,
  GA_COOKIE_PATTERN,
  GA_DISABLE_PREFIX,
  GA_ID_META_NAME,
  GA_ID_PATTERN,
  GA_TAG_OPTIONS,
  GTAG_SCRIPT_URL,
  QUERY_OR_HASH_PATTERN,
} from '@/shared/clientConstants';

let loaded = false;
let active = false;
let excluded = false;
let pendingPageView = null;

function readGaId() {
  const gaId = readMetaContent(GA_ID_META_NAME);
  return GA_ID_PATTERN.test(gaId) ? gaId : '';
}

function pushToDataLayer() {
  window.dataLayer.push(arguments);
}

function stripQueryAndHash(url) {
  return url.split(QUERY_OR_HASH_PATTERN)[0];
}

function toPageLocation(path) {
  return `${window.location.origin}${path}`;
}

function canSend() {
  return active && !excluded;
}

function applyDisableFlag() {
  const gaId = readGaId();
  if (gaId) window[`${GA_DISABLE_PREFIX}${gaId}`] = !canSend();
}

function initialPageFields() {
  const fields = { page_location: toPageLocation(window.location.pathname) };
  if (document.referrer) fields.page_referrer = stripQueryAndHash(document.referrer);
  return fields;
}

function appendGtagScript(gaId) {
  const script = document.createElement('script');
  script.async = true;
  script.src = `${GTAG_SCRIPT_URL}?id=${encodeURIComponent(gaId)}`;
  document.head.appendChild(script);
}

function loadTag(gaId) {
  loaded = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = pushToDataLayer;
  window.gtag('consent', 'default', { ...GA_CONSENT_DEFAULTS });
  window.gtag('consent', 'update', { analytics_storage: CONSENT_GRANTED });
  window.gtag('set', { ...GA_TAG_OPTIONS });
  window.gtag('js', new Date());
  window.gtag('set', initialPageFields());
  window.gtag('config', gaId, { ...GA_TAG_OPTIONS });
  appendGtagScript(gaId);
}

function flushPendingPageView() {
  if (!pendingPageView || !canSend()) return;
  const { path, title } = pendingPageView;
  const location = toPageLocation(path);
  window.gtag('set', { page_location: location });
  window.gtag('event', 'page_view', {
    page_path: path,
    page_title: title,
    page_location: location,
  });
  pendingPageView = null;
}

function parentDomainScopes(hostname) {
  const labels = hostname.split('.');
  return labels.slice(0, -1).map((_, index) => `; domain=.${labels.slice(index).join('.')}`);
}

function removeAnalyticsCookies() {
  const names = document.cookie
    .split(';')
    .map((entry) => entry.split('=')[0].trim())
    .filter((name) => GA_COOKIE_PATTERN.test(name));
  const scopes = ['', ...parentDomainScopes(window.location.hostname)];
  names.forEach((name) => {
    scopes.forEach((scope) => {
      document.cookie = `${name}=; Max-Age=0; path=/${scope}`;
    });
  });
}

export function enableAnalytics() {
  if (typeof window === 'undefined' || active) return;
  const gaId = readGaId();
  if (!gaId) return;
  active = true;
  applyDisableFlag();
  if (loaded) {
    window.gtag('consent', 'update', { analytics_storage: CONSENT_GRANTED });
  } else {
    loadTag(gaId);
  }
  flushPendingPageView();
}

export function initAnalytics() {
  if (readStoredConsent() === CONSENT_GRANTED) enableAnalytics();
}

export function disableAnalytics() {
  if (typeof window === 'undefined') return;
  active = false;
  applyDisableFlag();
  if (loaded) window.gtag('consent', 'update', { analytics_storage: CONSENT_DENIED });
  removeAnalyticsCookies();
}

export function excludeBeforeEntering(to) {
  if (typeof window === 'undefined' || !to.meta?.requiresAdmin) return;
  excluded = true;
  if (loaded) applyDisableFlag();
}

export function trackNavigation(to, from, title) {
  if (typeof window === 'undefined') return;
  excluded = Boolean(to.meta?.requiresAdmin);
  if (loaded) applyDisableFlag();
  if (from.matched.length && from.path === to.path) return;
  pendingPageView = excluded ? null : { path: stripQueryAndHash(to.path), title };
  flushPendingPageView();
}

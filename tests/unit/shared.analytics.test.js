import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const GA_ID = 'G-TEST123';
const DISABLE_FLAG = `ga-disable-${GA_ID}`;
const START = { path: '/', matched: [], meta: {} };

let analytics;
let appendSpy;
let cookieWrites;

function setGaMeta(content) {
  document.head.innerHTML = `<meta name="ga-id" content="${content}">`;
}

function stubCookies(jar) {
  cookieWrites = [];
  Object.defineProperty(document, 'cookie', {
    configurable: true,
    get: () => jar,
    set: (value) => {
      cookieWrites.push(value);
    },
  });
}

function route(path, meta = {}) {
  return { path, meta, matched: [{}] };
}

function commands() {
  return (window.dataLayer || []).map((entry) => Array.from(entry));
}

function pageViews() {
  return commands()
    .filter((command) => command[0] === 'event' && command[1] === 'page_view')
    .map((command) => command[2]);
}

describe('shared/analytics.js', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    setGaMeta(GA_ID);
    stubCookies('');
    appendSpy = vi.spyOn(document.head, 'appendChild').mockImplementation((node) => node);
    vi.resetModules();
    analytics = await import('@/shared/analytics');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete document.cookie;
    delete window.gtag;
    delete window.dataLayer;
    delete window[DISABLE_FLAG];
  });

  it('requests nothing before a choice is made', () => {
    analytics.initAnalytics();
    analytics.trackNavigation(route('/en'), START, 'Home');

    expect(appendSpy).not.toHaveBeenCalled();
    expect(window.gtag).toBeUndefined();
    expect(window.dataLayer).toBeUndefined();
  });

  it('requests nothing when the stored choice is a refusal', () => {
    window.localStorage.setItem('cookie-consent', 'denied');

    analytics.initAnalytics();

    expect(appendSpy).not.toHaveBeenCalled();
    expect(window.dataLayer).toBeUndefined();
  });

  it.each(['', 'UA-123'])('requests nothing with the measurement id "%s"', (gaId) => {
    setGaMeta(gaId);

    analytics.enableAnalytics();

    expect(appendSpy).not.toHaveBeenCalled();
    expect(window.dataLayer).toBeUndefined();
  });

  it('loads the tag with every signal denied, then grants analytics storage only', () => {
    window.localStorage.setItem('cookie-consent', 'granted');

    analytics.initAnalytics();

    const sent = commands();
    expect(sent.map((command) => command[0])).toEqual([
      'consent',
      'consent',
      'set',
      'js',
      'set',
      'config',
    ]);
    expect(sent[0][1]).toBe('default');
    expect(sent[0][2]).toMatchObject({
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'denied',
    });
    expect(sent[1].slice(1)).toEqual(['update', { analytics_storage: 'granted' }]);
    expect(sent[2].slice(1)).toEqual([{ send_page_view: false }]);
    expect(sent[5].slice(1)).toEqual([GA_ID, { send_page_view: false }]);
    expect(window[DISABLE_FLAG]).toBe(false);
  });

  it('loads the script once across repeated choices', () => {
    analytics.enableAnalytics();
    analytics.enableAnalytics();
    analytics.disableAnalytics();
    analytics.enableAnalytics();

    expect(appendSpy).toHaveBeenCalledTimes(1);
    const script = appendSpy.mock.calls[0][0];
    expect(script.src).toBe(`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`);
    expect(script.async).toBe(true);
  });

  it('never grants an advertising signal', () => {
    analytics.enableAnalytics();
    analytics.disableAnalytics();
    analytics.enableAnalytics();

    const updates = commands().filter(
      (command) => command[0] === 'consent' && command[1] === 'update'
    );
    for (const update of updates) {
      expect(Object.keys(update[2])).toEqual(['analytics_storage']);
    }
  });

  it('sends the page seen before the acceptance exactly once', () => {
    analytics.trackNavigation(route('/en/contact'), START, 'Contact');

    analytics.enableAnalytics();
    analytics.disableAnalytics();
    analytics.enableAnalytics();

    expect(pageViews()).toEqual([
      {
        page_path: '/en/contact',
        page_title: 'Contact',
        page_location: `${window.location.origin}/en/contact`,
      },
    ]);
  });

  it('sends one page view per navigation and ignores query or hash changes', () => {
    analytics.enableAnalytics();

    analytics.trackNavigation(route('/en'), START, 'Home');
    analytics.trackNavigation(route('/en/contact'), route('/en'), 'Contact');
    analytics.trackNavigation(
      { ...route('/en/contact'), fullPath: '/en/contact?token=secret#form' },
      route('/en/contact'),
      'Contact'
    );

    expect(pageViews().map((view) => view.page_path)).toEqual(['/en', '/en/contact']);
    expect(JSON.stringify(commands())).not.toContain('secret');
  });

  it('never tracks an admin route', () => {
    analytics.enableAnalytics();
    const admin = route('/en/admin/users', { requiresAdmin: true });

    analytics.excludeBeforeEntering(admin);
    expect(window[DISABLE_FLAG]).toBe(true);

    analytics.trackNavigation(admin, route('/en'), 'Users');
    analytics.trackNavigation(admin, admin, 'Users');

    expect(pageViews()).toEqual([]);
    expect(window[DISABLE_FLAG]).toBe(true);

    analytics.trackNavigation(route('/en'), admin, 'Home');

    expect(window[DISABLE_FLAG]).toBe(false);
    expect(pageViews().map((view) => view.page_path)).toEqual(['/en']);
  });

  it('does not replay an admin page on acceptance', () => {
    analytics.trackNavigation(route('/en/admin/logs', { requiresAdmin: true }), START, 'Logs');

    analytics.enableAnalytics();

    expect(pageViews()).toEqual([]);
    expect(window[DISABLE_FLAG]).toBe(true);
  });

  it('disables measurement and removes the analytics cookies on refusal', () => {
    analytics.enableAnalytics();
    stubCookies('_ga=1; _ga_ABC123=2; theme=dark; _gallery=3');

    analytics.disableAnalytics();
    analytics.trackNavigation(route('/en/contact'), route('/en'), 'Contact');

    expect(window[DISABLE_FLAG]).toBe(true);
    expect(commands().at(-1)).toEqual(['consent', 'update', { analytics_storage: 'denied' }]);
    expect(pageViews()).toEqual([]);
    expect(cookieWrites).toContain('_ga=; Max-Age=0; path=/');
    expect(cookieWrites).toContain('_ga_ABC123=; Max-Age=0; path=/');
    expect(cookieWrites.some((value) => value.startsWith('theme'))).toBe(false);
    expect(cookieWrites.some((value) => value.startsWith('_gallery'))).toBe(false);
  });

  it('sets the disable flag on refusal without loading anything', () => {
    analytics.disableAnalytics();

    expect(window[DISABLE_FLAG]).toBe(true);
    expect(appendSpy).not.toHaveBeenCalled();
    expect(window.dataLayer).toBeUndefined();
  });
});

import { createRouter, createMemoryHistory, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { LOCALE_CODES, LOCALE_ROUTE_REGEX, DEFAULT_LOCALE } from '@/shared/const';
import { pageSlugs } from '@/shared/localizedRoutes';
import { ANCHOR_SCROLL_OFFSET_PX } from '@/shared/clientConstants';

function pageRoute(name) {
  const [path, ...alias] = pageSlugs(name);
  return alias.length ? { name, path, alias } : { name, path };
}

const localeRoutes = [
  {
    ...pageRoute('Index'),
    component: () => import('@/views/Index/IndexView.vue'),
    meta: {
      layout: 'public',
      title: 'meta.index.title',
      description: 'meta.index.description',
      keywords: 'meta.index.keywords',
    },
  },
  {
    path: 'signup',
    name: 'Signup',
    component: () => import('@/views/Auth/SignupView.vue'),
    meta: {
      layout: 'minimal',
      guest: true,
      title: 'meta.signup.title',
      description: 'meta.signup.description',
      keywords: 'meta.signup.keywords',
      robots: 'noindex, follow',
    },
  },
  {
    path: 'signin',
    name: 'Signin',
    component: () => import('@/views/Auth/SigninView.vue'),
    meta: {
      layout: 'minimal',
      guest: true,
      title: 'meta.signin.title',
      description: 'meta.signin.description',
      keywords: 'meta.signin.keywords',
      robots: 'noindex, follow',
    },
  },
  {
    path: 'auth/verify-code',
    name: 'VerifyCode',
    component: () => import('@/views/Auth/VerifyCodeView.vue'),
    meta: {
      layout: 'minimal',
      title: 'meta.verifyCode.title',
      description: 'meta.verifyCode.description',
      robots: 'noindex, nofollow',
    },
  },
  {
    path: 'dashboard',
    name: 'Dashboard',
    component: () => import('@/views/Dashboard/DashboardView.vue'),
    meta: {
      layout: 'app',
      requiresAuth: true,
      title: 'meta.dashboard.title',
      description: 'meta.dashboard.description',
      keywords: 'meta.dashboard.keywords',
      robots: 'noindex, nofollow',
    },
  },
  {
    path: 'admin',
    name: 'Admin',
    redirect: (to) => `/${to.params.locale}/admin/users`,
  },
  {
    path: 'admin/users',
    name: 'AdminUsers',
    component: () => import('@/views/Admin/AdminUsersView.vue'),
    meta: {
      layout: 'app',
      requiresAuth: true,
      requiresAdmin: true,
      title: 'meta.admin.users.title',
      robots: 'noindex, nofollow',
    },
  },
  {
    path: 'admin/users/:userId',
    name: 'AdminUserDetail',
    component: () => import('@/views/Admin/AdminUserDetailView.vue'),
    meta: {
      layout: 'app',
      requiresAuth: true,
      requiresAdmin: true,
      title: 'meta.admin.userDetail.title',
      robots: 'noindex, nofollow',
    },
  },
  {
    path: 'admin/logs',
    name: 'AdminLogs',
    component: () => import('@/views/Admin/AdminLogsView.vue'),
    meta: {
      layout: 'app',
      requiresAuth: true,
      requiresAdmin: true,
      title: 'meta.admin.logs.title',
      robots: 'noindex, nofollow',
    },
  },
  {
    path: 'forgot-password',
    name: 'ForgotPassword',
    component: () => import('@/views/Auth/ForgotPasswordView.vue'),
    meta: {
      layout: 'minimal',
      guest: true,
      title: 'meta.forgotPassword.title',
      robots: 'noindex, nofollow',
    },
  },
  {
    path: 'reset-password',
    name: 'ResetPassword',
    component: () => import('@/views/Auth/ResetPasswordView.vue'),
    meta: {
      layout: 'minimal',
      guest: true,
      title: 'meta.resetPassword.title',
      robots: 'noindex, nofollow',
    },
  },
  {
    path: 'account',
    name: 'Account',
    component: () => import('@/views/Account/AccountView.vue'),
    meta: {
      layout: 'app',
      requiresAuth: true,
      title: 'meta.account.title',
      robots: 'noindex, nofollow',
    },
  },
  {
    ...pageRoute('Contact'),
    component: () => import('@/views/Contact/ContactView.vue'),
    meta: {
      layout: 'public',
      title: 'meta.contact.title',
      description: 'meta.contact.description',
      keywords: 'meta.contact.keywords',
    },
  },
  {
    ...pageRoute('Privacy'),
    component: () => import('@/views/Legal/PrivacyView.vue'),
    meta: {
      layout: 'public',
      title: 'meta.privacy.title',
      description: 'meta.privacy.description',
      keywords: 'meta.privacy.keywords',
    },
  },
];

const routes = [
  {
    path: `/:locale(${LOCALE_ROUTE_REGEX})`,
    children: localeRoutes,
  },
  {
    path: '/',
    redirect: () => {
      if (typeof window !== 'undefined') {
        const saved = localStorage.getItem('locale');
        if (saved && LOCALE_CODES.includes(saved)) return `/${saved}`;
        const browserLang = navigator.language?.slice(0, 2);
        if (LOCALE_CODES.includes(browserLang)) return `/${browserLang}`;
      }
      return `/${DEFAULT_LOCALE}`;
    },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('@/views/NotFound/NotFoundView.vue'),
    meta: {
      layout: 'minimal',
      title: 'meta.notFound.title',
      robots: 'noindex, follow',
      statusCode: 404,
    },
  },
];

async function runRoutePrefetch(to, pinia) {
  if (typeof to.meta?.prefetch !== 'function') return;
  try {
    await to.meta.prefetch({ route: to, pinia });
  } catch (err) {
    console.error(err);
  }
}

export const createAppRouter = ({ pinia, hydrated = false } = {}) => {
  let hydratedNavigationPending = hydrated;
  const router = createRouter({
    history: typeof window === 'undefined' ? createMemoryHistory() : createWebHistory(),
    routes,
    scrollBehavior(to, from, savedPosition) {
      if (savedPosition) return savedPosition;
      if (to.hash) return { el: to.hash, top: ANCHOR_SCROLL_OFFSET_PX };
      return { top: 0 };
    },
  });

  router.beforeEach(async (to) => {
    if (typeof window === 'undefined') return true;

    const locale = to.params.locale;
    if (locale) {
      localStorage.setItem('locale', locale);
    }

    const authStore = useAuthStore();

    if (!authStore.user && !authStore.loading) {
      try {
        await authStore.fetchUser();
      } catch (e) {
        console.error('Auth check failed:', e);
      }
    }

    if (to.meta.guest && authStore.isAuthenticated) {
      return { name: 'Dashboard', params: { locale: locale || DEFAULT_LOCALE } };
    }

    if (to.meta.requiresAuth && !authStore.isAuthenticated) {
      return {
        name: 'Signin',
        params: { locale: locale || DEFAULT_LOCALE },
        query: { redirect: to.fullPath },
      };
    }

    if (to.meta.requiresAdmin && !authStore.isAdmin) {
      return { name: 'Dashboard', params: { locale: locale || DEFAULT_LOCALE } };
    }

    return true;
  });

  router.beforeResolve(async (to) => {
    if (typeof window === 'undefined') return true;

    if (hydratedNavigationPending) {
      hydratedNavigationPending = false;
      return true;
    }

    await runRoutePrefetch(to, pinia);
    return true;
  });

  return router;
};

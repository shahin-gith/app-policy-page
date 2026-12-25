import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { DEFAULT_SITE_PAGES } from './defaults';
import { auth, PRIMARY_ADMIN_EMAIL, testConnection } from './firebase';
import { fetchPublishedApps, fetchSitePages } from './lib/firestoreData';
import { AppRecord, Language, PageRoute, SitePageData, SitePageId } from './types';
import { AboutPage } from './components/AboutPage';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { ContactPage } from './components/ContactPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HomePage } from './components/HomePage';
import { PolicyPage } from './components/PolicyPage';
import { TermsPage } from './components/TermsPage';

function parseInitialState(): { route: PageRoute; appSlug: string; lang: Language } {
  const params = new URLSearchParams(window.location.search);
  const rawPage = (params.get('page') || 'home').toLowerCase();
  const validRoutes: PageRoute[] = ['home', 'policy', 'about', 'terms', 'contact', 'admin'];
  const route: PageRoute = validRoutes.includes(rawPage as PageRoute)
    ? (rawPage as PageRoute)
    : 'home';
  const appSlug = params.get('app') || '';
  const urlLang = params.get('lang');
  const savedLang = typeof window !== 'undefined' ? window.localStorage.getItem('apppolicy_lang') : null;
  const lang: Language = urlLang === 'bn' || urlLang === 'en'
    ? urlLang
    : savedLang === 'bn'
      ? 'bn'
      : 'en';
  return { route, appSlug, lang };
}

export default function App() {
  const initial = parseInitialState();
  const [route, setRoute] = useState<PageRoute>(initial.route);
  const [appSlug, setAppSlug] = useState<string>(initial.appSlug);
  const [lang, setLang] = useState<Language>(initial.lang);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const [sitePages, setSitePages] = useState<Record<SitePageId, SitePageData>>(DEFAULT_SITE_PAGES);
  const [apps, setApps] = useState<AppRecord[]>([]);
  const [loadingApps, setLoadingApps] = useState(true);

  const syncUrl = useCallback((nextRoute: PageRoute, nextAppSlug = '', nextLang = lang) => {
    const url = new URL(window.location.href);
    if (nextRoute === 'home') {
      url.searchParams.delete('page');
    } else {
      url.searchParams.set('page', nextRoute);
    }
    if (nextAppSlug) {
      url.searchParams.set('app', nextAppSlug);
    } else {
      url.searchParams.delete('app');
    }
    if (nextLang === 'bn') {
      url.searchParams.set('lang', 'bn');
    } else {
      url.searchParams.delete('lang');
    }
    window.history.pushState({}, '', url.toString());
  }, [lang]);

  const handleNavigate = useCallback(
    (nextRoute: PageRoute, nextAppSlug = '') => {
      setRoute(nextRoute);
      setAppSlug(nextAppSlug);
      syncUrl(nextRoute, nextAppSlug, lang);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [lang, syncUrl],
  );

  const handleToggleLang = useCallback(() => {
    const nextLang: Language = lang === 'en' ? 'bn' : 'en';
    setLang(nextLang);
    try {
      window.localStorage.setItem('apppolicy_lang', nextLang);
    } catch {
      // ignore storage errors
    }
    syncUrl(route, appSlug, nextLang);
  }, [appSlug, lang, route, syncUrl]);

  const loadPublicData = useCallback(async () => {
    setLoadingApps(true);
    try {
      const [pagesData, publishedApps] = await Promise.all([
        fetchSitePages().catch(() => DEFAULT_SITE_PAGES),
        fetchPublishedApps().catch(() => [] as AppRecord[]),
      ]);
      setSitePages(pagesData);
      setApps(publishedApps);
    } finally {
      setLoadingApps(false);
    }
  }, []);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (current) => {
      setUser(current);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    loadPublicData();
  }, [loadPublicData]);

  useEffect(() => {
    const onPopState = () => {
      const state = parseInitialState();
      setRoute(state.route);
      setAppSlug(state.appSlug);
      setLang(state.lang);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const brandName = sitePages.brand.meta.brandName || sitePages.brand.title;
    const pageLabels: Record<PageRoute, string> = {
      home: brandName,
      policy: `${sitePages.privacy.title} — ${brandName}`,
      about: `${sitePages.about.title} — ${brandName}`,
      terms: `${sitePages.terms.title} — ${brandName}`,
      contact: `${sitePages.contact.title} — ${brandName}`,
      admin: `Admin — ${brandName}`,
    };
    document.title = pageLabels[route] || brandName;
  }, [route, sitePages]);

  const isAdminSignedIn =
    Boolean(user?.emailVerified) &&
    user?.email?.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase();

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#fafafa] text-neutral-900">
        <Header
          brand={sitePages.brand}
          activeRoute={route}
          lang={lang}
          isAdminSignedIn={isAdminSignedIn}
          onNavigate={(r) => handleNavigate(r)}
        />

        <main className="flex-1">
          {route === 'home' && (
            <HomePage
              brand={sitePages.brand}
              home={sitePages.home}
              apps={apps}
              loading={loadingApps}
              lang={lang}
              onNavigate={handleNavigate}
            />
          )}

          {route === 'policy' && (
            <PolicyPage
              brand={sitePages.brand}
              privacy={sitePages.privacy}
              apps={apps}
              selectedAppSlug={appSlug}
              lang={lang}
              onSelectApp={(slug) => {
                setAppSlug(slug);
                syncUrl('policy', slug, lang);
              }}
              onNavigate={handleNavigate}
            />
          )}

          {route === 'about' && (
            <AboutPage
              brand={sitePages.brand}
              about={sitePages.about}
              apps={apps}
              lang={lang}
              onNavigate={(r) => handleNavigate(r)}
            />
          )}

          {route === 'terms' && (
            <TermsPage
              brand={sitePages.brand}
              terms={sitePages.terms}
              lang={lang}
            />
          )}

          {route === 'contact' && (
            <ContactPage
              brand={sitePages.brand}
              contact={sitePages.contact}
              apps={apps}
              prefillPackage={appSlug}
              lang={lang}
            />
          )}

          {route === 'admin' && (
            <AdminDashboard
              user={user}
              authReady={authReady}
              sitePages={sitePages}
              lang={lang}
              onSitePagesChange={setSitePages}
              onPublishedAppsChanged={loadPublicData}
              onNavigate={handleNavigate}
            />
          )}
        </main>

        <Footer
          brand={sitePages.brand}
          lang={lang}
          onToggleLang={handleToggleLang}
          onNavigate={(r) => handleNavigate(r)}
        />
      </div>
    </ErrorBoundary>
  );
}

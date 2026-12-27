import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { DEFAULT_SITE_PAGES } from './defaults';
import { auth, PRIMARY_ADMIN_EMAIL, testConnection } from './firebase';
import { fetchPublicMediaItems, fetchPublishedApps, fetchSitePages } from './lib/firestoreData';
import { AppRecord, Language, MediaItem, PageRoute, SitePageData, SitePageId } from './types';
import { AboutPage } from './components/AboutPage';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { ContactPage } from './components/ContactPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HomePage } from './components/HomePage';
import { MediaLibraryPage } from './components/MediaLibraryPage';
import { PolicyPage } from './components/PolicyPage';
import { TermsPage } from './components/TermsPage';

function parseInitialState(): {
  route: PageRoute;
  appSlug: string;
  mediaSlug: string;
  shareSlug: string;
  lang: Language;
} {
  const params = new URLSearchParams(window.location.search);
  const rawPage = (params.get('page') || 'home').toLowerCase();
  const validRoutes: PageRoute[] = ['home', 'policy', 'media', 'about', 'terms', 'contact', 'admin'];
  const route: PageRoute = validRoutes.includes(rawPage as PageRoute)
    ? (rawPage as PageRoute)
    : 'home';
  const appSlug = params.get('app') || '';
  const mediaSlug = params.get('item') || '';
  const shareSlug = params.get('share') || '';
  const urlLang = params.get('lang');
  const savedLang = typeof window !== 'undefined' ? window.localStorage.getItem('apppolicy_lang') : null;
  const lang: Language = urlLang === 'bn' || urlLang === 'en'
    ? urlLang
    : savedLang === 'bn'
      ? 'bn'
      : 'en';
  return { route, appSlug, mediaSlug, shareSlug, lang };
}

export default function App() {
  const initial = parseInitialState();
  const [route, setRoute] = useState<PageRoute>(initial.route);
  const [appSlug, setAppSlug] = useState<string>(initial.appSlug);
  const [mediaSlug, setMediaSlug] = useState<string>(initial.mediaSlug);
  const [shareSlug, setShareSlug] = useState<string>(initial.shareSlug);
  const [lang, setLang] = useState<Language>(initial.lang);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const [sitePages, setSitePages] = useState<Record<SitePageId, SitePageData>>(DEFAULT_SITE_PAGES);
  const [apps, setApps] = useState<AppRecord[]>([]);
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [loadingApps, setLoadingApps] = useState(true);

  const syncUrl = useCallback(
    (nextRoute: PageRoute, nextSlug = '', nextLang = lang, nextShare = '') => {
      const url = new URL(window.location.href);
      if (nextRoute === 'home') {
        url.searchParams.delete('page');
      } else {
        url.searchParams.set('page', nextRoute);
      }

      if (nextRoute === 'media') {
        url.searchParams.delete('app');
        url.searchParams.delete('share');
        if (nextSlug) {
          url.searchParams.set('item', nextSlug);
        } else {
          url.searchParams.delete('item');
        }
      } else if (nextRoute === 'policy' && nextShare) {
        url.searchParams.delete('item');
        url.searchParams.delete('app');
        url.searchParams.set('share', nextShare);
      } else {
        url.searchParams.delete('item');
        url.searchParams.delete('share');
        if (nextSlug) {
          url.searchParams.set('app', nextSlug);
        } else {
          url.searchParams.delete('app');
        }
      }

      if (nextLang === 'bn') {
        url.searchParams.set('lang', 'bn');
      } else {
        url.searchParams.delete('lang');
      }
      window.history.pushState({}, '', url.toString());
    },
    [lang],
  );

  const handleNavigate = useCallback(
    (nextRoute: PageRoute, nextSlug = '') => {
      setRoute(nextRoute);
      setShareSlug('');
      if (nextRoute === 'media') {
        setMediaSlug(nextSlug);
        setAppSlug('');
      } else {
        setAppSlug(nextSlug);
        setMediaSlug('');
      }
      syncUrl(nextRoute, nextSlug, lang, '');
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
    syncUrl(route, route === 'media' ? mediaSlug : appSlug, nextLang, route === 'policy' ? shareSlug : '');
  }, [appSlug, lang, mediaSlug, route, shareSlug, syncUrl]);

  const loadPublicData = useCallback(async () => {
    setLoadingApps(true);
    try {
      const [pagesData, publishedApps, publicMedia] = await Promise.all([
        fetchSitePages().catch(() => DEFAULT_SITE_PAGES),
        fetchPublishedApps().catch(() => [] as AppRecord[]),
        fetchPublicMediaItems().catch(() => [] as MediaItem[]),
      ]);
      setSitePages(pagesData);
      setApps(publishedApps);
      setMediaItems(publicMedia);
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
      setMediaSlug(state.mediaSlug);
      setShareSlug(state.shareSlug);
      setLang(state.lang);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const brandName = sitePages.brand.meta.brandName || sitePages.brand.title;
    const matchedApp =
      route === 'policy' && appSlug
        ? apps.find((a) => a.id === appSlug || a.packageName === appSlug)
        : undefined;
    const pageLabels: Record<PageRoute, string> = {
      home: brandName,
      policy: matchedApp
        ? `${matchedApp.name} — ${sitePages.privacy.title} — ${brandName}`
        : `${sitePages.privacy.title} — ${brandName}`,
      media: `Media — ${brandName}`,
      about: `${sitePages.about.title} — ${brandName}`,
      terms: `${sitePages.terms.title} — ${brandName}`,
      contact: `${sitePages.contact.title} — ${brandName}`,
      admin: `Admin — ${brandName}`,
    };
    document.title = pageLabels[route] || brandName;
  }, [route, appSlug, apps, sitePages]);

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
              mediaItems={mediaItems}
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
              shareSlug={shareSlug}
              lang={lang}
              isAdminSignedIn={isAdminSignedIn}
              onSelectApp={(slug) => {
                setShareSlug('');
                setAppSlug(slug);
                syncUrl('policy', slug, lang, '');
              }}
              onSelectShare={(nextShareId) => {
                setAppSlug('');
                setShareSlug(nextShareId);
                syncUrl('policy', '', lang, nextShareId);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onNavigate={handleNavigate}
              onOfficialAppSaved={async (savedSlug) => {
                await loadPublicData();
                setShareSlug('');
                setAppSlug(savedSlug);
                syncUrl('policy', savedSlug, lang, '');
              }}
            />
          )}

          {route === 'media' && (
            <MediaLibraryPage
              brand={sitePages.brand}
              mediaItems={mediaItems}
              selectedSlug={mediaSlug}
              loading={loadingApps}
              lang={lang}
              onSelectSlug={(slug) => {
                setMediaSlug(slug);
                syncUrl('media', slug, lang);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onNavigate={(r) => handleNavigate(r)}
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

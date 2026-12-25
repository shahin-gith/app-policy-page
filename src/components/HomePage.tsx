import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  FileText,
  Film,
  Image as ImageIcon,
  Music,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { UI_TEXT } from '../i18n';
import { computePortfolioSummary, parseInstallsCount } from '../lib/appStats';
import { formatFileSize } from '../lib/mediaHelpers';
import {
  APP_CATEGORIES,
  AppRecord,
  DATA_CATEGORIES,
  Language,
  MediaItem,
  PageRoute,
  SitePageData,
} from '../types';
import { AppIcon } from './AppIcon';

type SortMode = 'name' | 'rating' | 'installs';
type PrivacyFilter = 'all' | 'no_data' | 'ads_free';

interface HomePageProps {
  brand: SitePageData;
  home: SitePageData;
  apps: AppRecord[];
  mediaItems?: MediaItem[];
  loading: boolean;
  lang: Language;
  onNavigate: (route: PageRoute, slug?: string) => void;
}

export function HomePage({ brand, home, apps, mediaItems = [], loading, lang, onNavigate }: HomePageProps) {
  const t = UI_TEXT[lang];
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [privacyFilter, setPrivacyFilter] = useState<PrivacyFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('name');
  const [selectedApp, setSelectedApp] = useState<AppRecord | null>(null);

  useEffect(() => {
    if (!selectedApp) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedApp(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedApp]);

  const summary = useMemo(() => computePortfolioSummary(apps), [apps]);

  const availableCategories = useMemo(() => {
    const present = new Set(apps.map((a) => a.category).filter(Boolean));
    const ordered = APP_CATEGORIES.filter((c) => c === 'All' || present.has(c));
    present.forEach((c) => {
      if (!ordered.includes(c)) ordered.push(c);
    });
    return ordered;
  }, [apps]);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = apps.filter((app) => {
      const matchesCat = selectedCategory === 'All' || app.category === selectedCategory;
      const matchesPrivacy =
        privacyFilter === 'all' ||
        (privacyFilter === 'no_data' && app.collectsNoData) ||
        (privacyFilter === 'ads_free' && !app.hasAds);
      const matchesQuery =
        !q ||
        app.name.toLowerCase().includes(q) ||
        app.packageName.toLowerCase().includes(q) ||
        app.shortDescription.toLowerCase().includes(q);
      return matchesCat && matchesPrivacy && matchesQuery;
    });

    if (sortMode === 'rating') {
      return [...list].sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
    }
    if (sortMode === 'installs') {
      return [...list].sort((a, b) => parseInstallsCount(b.installs) - parseInstallsCount(a.installs));
    }
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [apps, searchQuery, selectedCategory, privacyFilter, sortMode]);

  const showHeroImage = home.meta.showHeroImage !== 'false';
  const showAppSummary = home.meta.showAppSummary !== 'false' && apps.length > 0;
  const showMediaPreview = home.meta.showMediaOnHome !== 'false' && mediaItems.length > 0;
  const showHighlights = home.meta.showHighlights !== 'false';
  const showBottomCta = home.meta.showBottomCta !== 'false';
  const visibleHighlights = home.sections.filter((s) => s.visible);
  const heroImageUrl =
    brand.meta.heroImageUrl || '/src/assets/images/hero_privacy_studio_1798159847969.jpg';

  const scrollToCatalog = () => {
    document.getElementById('apps-catalog')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6">
      {/* Editorial Hero */}
      <section className="py-12 md:py-20">
        <div
          className={`grid grid-cols-1 ${
            showHeroImage ? 'lg:grid-cols-12 items-stretch gap-10 lg:gap-14' : 'max-w-3xl'
          }`}
        >
          <div className={`${showHeroImage ? 'lg:col-span-6' : ''} flex flex-col justify-center`}>
            <p className="text-sm font-medium text-teal-700 mb-3">
              {home.meta.eyebrow || brand.meta.developerName || brand.meta.brandName || brand.title}
            </p>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] text-neutral-950 leading-[1.08] text-balance">
              {home.title}
            </h1>
            <p className="mt-5 text-base sm:text-[17px] text-neutral-600 leading-relaxed max-w-xl">
              {home.subtitle}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('policy')}
                className="inline-flex items-center gap-2 px-5 py-3 bg-neutral-950 text-white text-sm font-medium rounded-md hover:bg-neutral-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                {home.meta.primaryCtaLabel || t.viewPrivacyPolicy}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={scrollToCatalog}
                className="inline-flex items-center justify-center px-5 py-3 bg-white border border-neutral-300 text-neutral-800 text-sm font-medium rounded-md hover:bg-neutral-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                {home.meta.secondaryCtaLabel || t.browseApps}
              </button>
            </div>
            {home.lastUpdated && (
              <p className="mt-6 text-xs text-neutral-500 tabular-nums">
                {t.lastUpdated} {home.lastUpdated}
                {apps.length > 0 ? ` · ${apps.length} ${apps.length === 1 ? 'app listed' : 'apps listed'}` : ''}
              </p>
            )}
          </div>

          {showHeroImage && (
            <div className="lg:col-span-6">
              <div className="w-full h-64 sm:h-80 lg:h-full min-h-[300px] rounded-xl overflow-hidden border border-neutral-200 bg-neutral-100">
                <img
                  src={heroImageUrl}
                  alt="Studio workspace"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Dynamic App Portfolio Summary (Only rendered once at least 1 app is added) */}
      {showAppSummary && (
        <section
          aria-label="App portfolio summary"
          className="py-9 border-t border-neutral-200"
        >
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-6">
            <h2 className="text-sm font-semibold text-neutral-900">
              {home.meta.summaryHeading || (lang === 'bn' ? 'অ্যাপ পোর্টফোলিও সারসংক্ষেপ' : 'Portfolio Summary')}
            </h2>
            <p className="text-xs text-neutral-500">
              {summary.encryptedCount}/{summary.totalApps}{' '}
              {lang === 'bn' ? 'টি অ্যাপে এনক্রিপশন' : 'encrypted in transit'}
              {' · '}
              {summary.adsFreeCount}{' '}
              {lang === 'bn' ? 'টি বিজ্ঞাপনমুক্ত' : 'ad-free'}
              {summary.noDataCount > 0
                ? ` · ${summary.noDataCount} ${lang === 'bn' ? 'টি কোনো ডাটা সংগ্রহ করে না' : 'no-data'}`
                : ''}
            </p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-6 tabular-nums border-b border-neutral-200 pb-8">
            <div>
              <span className="text-xs text-neutral-500 block">
                {lang === 'bn' ? 'পাবলিশড অ্যাপ' : 'Published Apps'}
              </span>
              <span className="text-3xl font-bold tracking-tight text-neutral-950 mt-1 block">
                {summary.totalApps}
              </span>
            </div>

            <div>
              <span className="text-xs text-neutral-500 block">
                {lang === 'bn' ? 'ক্যাটাগরি' : 'Categories'}
              </span>
              <span className="text-3xl font-bold tracking-tight text-neutral-950 mt-1 block">
                {summary.categories.length}
              </span>
            </div>

            <div>
              <span className="text-xs text-neutral-500 block">
                {summary.totalInstalls > 0
                  ? lang === 'bn' ? 'মোট ইনস্টল' : 'Combined Installs'
                  : lang === 'bn' ? 'সর্বশেষ প্রকাশ' : 'Latest Policy Date'}
              </span>
              <span className="text-3xl font-bold tracking-tight text-neutral-950 mt-1 block">
                {summary.totalInstalls > 0
                  ? summary.totalInstallsLabel
                  : summary.latestDate || home.lastUpdated}
              </span>
            </div>

            <div>
              <span className="text-xs text-neutral-500 block">
                {summary.ratedCount > 0
                  ? lang === 'bn' ? 'গড় রেটিং' : 'Average Rating'
                  : lang === 'bn' ? 'ডাটা এনক্রিপ্টেড' : 'Encrypted Apps'}
              </span>
              <span className="text-3xl font-bold tracking-tight text-neutral-950 mt-1 block">
                {summary.ratedCount > 0
                  ? `${summary.averageRating} / 5`
                  : `${summary.encryptedCount} / ${summary.totalApps}`}
              </span>
            </div>
          </div>

          {/* Interactive category & privacy quick filters */}
          {summary.categories.length > 0 && (
            <div className="pt-5 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-neutral-600">
                <span className="text-neutral-400">
                  {lang === 'bn' ? 'ক্যাটাগরি অনুযায়ী:' : 'Breakdown:'}
                </span>
                {summary.categories.map((cat) => (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat.name);
                      setPrivacyFilter('all');
                      scrollToCatalog();
                    }}
                    className={`cursor-pointer hover:text-teal-700 transition-colors tabular-nums ${
                      selectedCategory === cat.name ? 'font-semibold text-teal-700 underline underline-offset-4' : ''
                    }`}
                  >
                    {cat.name} ({cat.count})
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                {summary.noDataCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPrivacyFilter((p) => (p === 'no_data' ? 'all' : 'no_data'));
                      scrollToCatalog();
                    }}
                    className={`px-2.5 py-1 rounded border transition-colors cursor-pointer whitespace-nowrap ${
                      privacyFilter === 'no_data'
                        ? 'bg-teal-700 border-teal-700 text-white'
                        : 'bg-white border-neutral-200 text-neutral-700 hover:border-neutral-400'
                    }`}
                  >
                    {lang === 'bn' ? 'ডাটা সংগ্রহ নেই' : 'No Data Collected'}
                  </button>
                )}
                {summary.adsFreeCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPrivacyFilter((p) => (p === 'ads_free' ? 'all' : 'ads_free'));
                      scrollToCatalog();
                    }}
                    className={`px-2.5 py-1 rounded border transition-colors cursor-pointer whitespace-nowrap ${
                      privacyFilter === 'ads_free'
                        ? 'bg-neutral-900 border-neutral-900 text-white'
                        : 'bg-white border-neutral-200 text-neutral-700 hover:border-neutral-400'
                    }`}
                  >
                    {lang === 'bn' ? 'বিজ্ঞাপনমুক্ত' : 'Ad-Free'}
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Published Apps Catalog */}
      <section id="apps-catalog" className="py-12 border-t border-neutral-200">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-neutral-950">
              {home.meta.appsSectionTitle || t.coveredApps}
            </h2>
            <p className="mt-2 text-sm sm:text-base text-neutral-600 max-w-2xl">
              {home.meta.appsSectionSubtitle}
            </p>
          </div>

          {apps.length > 0 && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={home.meta.searchPlaceholder || t.searchApps}
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-neutral-300 rounded-md text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-teal-700"
                />
              </div>
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                aria-label="Sort apps"
                className="px-3 py-2 text-sm bg-white border border-neutral-300 rounded-md text-neutral-700 focus:outline-none focus:border-teal-700 cursor-pointer"
              >
                <option value="name">{lang === 'bn' ? 'নাম অনুযায়ী' : 'Sort: Name'}</option>
                <option value="rating">{lang === 'bn' ? 'সর্বোচ্চ রেটিং' : 'Sort: Rating'}</option>
                <option value="installs">{lang === 'bn' ? 'বেশি ইনস্টল' : 'Sort: Installs'}</option>
              </select>
            </div>
          )}
        </div>

        {/* Category Filter Tabs */}
        {availableCategories.length > 2 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-6">
            {availableCategories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-neutral-900 text-white'
                      : 'bg-transparent text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
            {privacyFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setPrivacyFilter('all')}
                className="ml-2 text-xs text-teal-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Clear filter
              </button>
            )}
          </div>
        )}

        {loading ? (
          <div className="divide-y divide-neutral-200 border-t border-b border-neutral-200">
            {[1, 2].map((n) => (
              <div key={n} className="py-7 flex items-center gap-5 animate-pulse">
                <div className="w-14 h-14 rounded-xl bg-neutral-200 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-neutral-200 rounded w-1/3" />
                  <div className="h-3 bg-neutral-100 rounded w-2/3" />
                </div>
              </div>
            ))}
          </div>
        ) : apps.length === 0 ? (
          <div className="bg-white border border-neutral-200 rounded-xl p-12 text-center">
            <h3 className="text-lg font-semibold text-neutral-900">
              {home.meta.emptyTitle || t.emptyCatalogTitle}
            </h3>
            <p className="text-sm text-neutral-600 mt-2 max-w-md mx-auto">
              {home.meta.emptyBody || t.emptyCatalogBody}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-900 text-white text-sm font-medium rounded-md hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              {t.openAdmin}
            </button>
          </div>
        ) : filteredApps.length === 0 ? (
          <div className="bg-white border border-neutral-200 rounded-xl p-10 text-center text-sm text-neutral-600">
            {t.noAppsFound}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredApps.map((app) => (
              <article
                key={app.id}
                className="group bg-white border border-neutral-200 rounded-xl p-6 flex flex-col justify-between hover:border-neutral-400 transition-colors"
              >
                <div>
                  <div className="flex items-start gap-4">
                    <AppIcon name={app.name} iconUrl={app.iconUrl} size="lg" />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-lg font-semibold text-neutral-950 truncate group-hover:text-teal-800 transition-colors">
                        {app.name}
                      </h3>
                      <p className="text-xs text-neutral-500 mt-1 tabular-nums">
                        {app.category}
                        {app.rating ? ` · ${app.rating} ★` : ''}
                        {app.installs ? ` · ${app.installs}` : ''}
                        {app.version ? ` · v${app.version}` : ''}
                      </p>
                      <p className="text-[11px] font-mono text-neutral-400 mt-1 truncate">
                        {app.packageName}
                      </p>
                    </div>
                  </div>

                  <p className="mt-4 text-sm text-neutral-600 leading-relaxed line-clamp-2">
                    {app.shortDescription || app.fullDescription}
                  </p>

                  {app.features.length > 0 && (
                    <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-neutral-600">
                      {app.features.slice(0, 4).map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <Check className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                          <span className="line-clamp-1">{feat}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="mt-6 pt-4 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-3 text-xs font-medium">
                  <span className="text-neutral-500">
                    {app.collectsNoData ? t.collectsNoData : `${app.dataCategories.length} data type${app.dataCategories.length === 1 ? '' : 's'}`}
                    {' · '}
                    {app.hasAds ? 'Contains ads' : 'Ad-free'}
                  </span>
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => setSelectedApp(app)}
                      className="text-neutral-900 hover:text-teal-700 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {t.viewDetails}
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('policy', app.id)}
                      className="text-teal-700 hover:text-teal-800 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {t.viewAppPolicy}
                    </button>
                    {app.playStoreUrl && (
                      <a
                        href={app.playStoreUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-neutral-600 hover:text-neutral-950 transition-colors whitespace-nowrap"
                      >
                        {t.openPlayStore}
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Optional Public Media & Downloads Strip */}
      {showMediaPreview && (
        <section className="py-12 border-t border-neutral-200">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="text-2xl font-bold tracking-[-0.02em] text-neutral-950">
                {lang === 'bn' ? 'মিডিয়া ও ডাউনলোড' : 'Media & Downloads'}
              </h2>
              <p className="mt-1.5 text-sm text-neutral-600">
                {lang === 'bn'
                  ? 'ছবি, অডিও, ভিডিও এবং শেয়ারেবল ফাইলসমূহ।'
                  : 'Featured audio, video, images, and downloadable resources.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('media')}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 hover:text-teal-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              {lang === 'bn' ? 'সব দেখুন' : 'View all media'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {mediaItems.slice(0, 4).map((item) => {
              const Icon =
                item.mediaType === 'image'
                  ? ImageIcon
                  : item.mediaType === 'video'
                    ? Film
                    : item.mediaType === 'audio'
                      ? Music
                      : FileText;
              const previewImg = item.mediaType === 'image' ? item.fileUrl : item.thumbnailUrl;
              const sizeLabel = formatFileSize(item.fileSize);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate('media', item.id)}
                  className="group text-left bg-white border border-neutral-200 rounded-xl overflow-hidden hover:border-neutral-400 transition-colors cursor-pointer flex flex-col"
                >
                  <div className="aspect-video w-full bg-neutral-100 border-b border-neutral-100 flex items-center justify-center overflow-hidden">
                    {previewImg ? (
                      <img
                        src={previewImg}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                    ) : (
                      <Icon className="w-7 h-7 text-neutral-400" />
                    )}
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-1.5">
                    <span className="text-[11px] font-medium text-neutral-500 capitalize tabular-nums">
                      {item.mediaType}
                      {sizeLabel ? ` · ${sizeLabel}` : ''}
                    </span>
                    <span className="text-sm font-semibold text-neutral-950 line-clamp-1 group-hover:text-teal-800">
                      {item.title}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Editorial Standards / Highlights */}
      {showHighlights && visibleHighlights.length > 0 && (
        <section className="py-14 border-t border-neutral-200">
          <h2 className="text-2xl font-bold tracking-[-0.02em] text-neutral-950 mb-10">
            {home.meta.highlightsHeading || 'How we handle privacy'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
            {visibleHighlights.map((item, idx) => (
              <div key={item.id} className="border-t border-neutral-300 pt-5">
                <p className="text-xs font-mono text-neutral-400 tabular-nums mb-2">
                  0{idx + 1}
                </p>
                <h3 className="text-base font-semibold text-neutral-950 mb-2">
                  {item.heading}
                </h3>
                <p className="text-sm text-neutral-600 leading-relaxed whitespace-pre-line">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Bottom Feedback CTA */}
      {showBottomCta && (
        <section className="py-10 border-t border-neutral-200">
          <div className="bg-neutral-950 text-white rounded-xl p-8 sm:p-12 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-xl">
              <h2 className="text-2xl font-bold tracking-[-0.02em] text-balance">
                {home.meta.ctaHeading || 'Questions, feedback, or data removal?'}
              </h2>
              <p className="mt-2 text-sm sm:text-base text-neutral-300 leading-relaxed">
                {home.meta.ctaSubtext}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('contact')}
              className="inline-flex items-center justify-center px-6 py-3 bg-white text-neutral-950 text-sm font-semibold rounded-md hover:bg-neutral-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {home.meta.ctaButtonLabel || t.navContact}
            </button>
          </div>
        </section>
      )}

      {/* App Detail Modal */}
      {selectedApp && (
        <div
          className="fixed inset-0 z-50 bg-neutral-950/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="app-modal-title"
          onClick={() => setSelectedApp(null)}
        >
          <div
            className="bg-white border border-neutral-200 rounded-xl max-w-2xl w-full max-h-[88vh] overflow-y-auto p-6 sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-6 border-b border-neutral-100">
              <div className="flex items-center gap-4 min-w-0">
                <AppIcon name={selectedApp.name} iconUrl={selectedApp.iconUrl} size="lg" />
                <div className="min-w-0">
                  <h2 id="app-modal-title" className="text-xl font-bold text-neutral-950 truncate">
                    {selectedApp.name}
                  </h2>
                  <p className="text-xs text-neutral-500 mt-1">
                    {selectedApp.developerName || brand.meta.developerName} · {selectedApp.category}
                    {selectedApp.version ? ` · v${selectedApp.version}` : ''}
                  </p>
                  <p className="text-xs font-mono text-neutral-400 mt-0.5 truncate">
                    {selectedApp.packageName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedApp(null)}
                aria-label={t.close}
                className="w-9 h-9 rounded-md flex items-center justify-center text-neutral-500 hover:bg-neutral-100 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-6 space-y-6">
              <div className="grid grid-cols-3 gap-4 text-sm pb-5 border-b border-neutral-100 tabular-nums">
                <div>
                  <span className="text-xs text-neutral-500 block">{t.rating}</span>
                  <span className="font-semibold text-neutral-950">{selectedApp.rating ? `${selectedApp.rating} / 5` : '—'}</span>
                </div>
                <div>
                  <span className="text-xs text-neutral-500 block">{t.downloads}</span>
                  <span className="font-semibold text-neutral-950">{selectedApp.installs || '—'}</span>
                </div>
                <div>
                  <span className="text-xs text-neutral-500 block">{t.effectiveDate}</span>
                  <span className="font-semibold text-neutral-950">{selectedApp.effectiveDate || '—'}</span>
                </div>
              </div>

              <p className="text-sm text-neutral-700 leading-relaxed whitespace-pre-line">
                {selectedApp.fullDescription || selectedApp.shortDescription}
              </p>

              {selectedApp.features.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-neutral-950 mb-3">{t.features}</h3>
                  <ul className="space-y-2 text-sm text-neutral-600">
                    {selectedApp.features.map((feat, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedApp.screenshots.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-neutral-950 mb-3">{t.screenshots}</h3>
                  <div className="flex gap-3 overflow-x-auto pb-2">
                    {selectedApp.screenshots.map((src, idx) => (
                      <img
                        key={idx}
                        src={src}
                        alt={`${selectedApp.name} screenshot ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="h-44 w-auto rounded-md border border-neutral-200 object-cover shrink-0 bg-neutral-50"
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-neutral-950">
                  <ShieldCheck className="w-4 h-4 text-teal-700" />
                  {t.dataSafetySummary}
                </div>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  {selectedApp.collectsNoData
                    ? t.collectsNoData
                    : selectedApp.dataCategories
                        .map((id) => {
                          const cat = DATA_CATEGORIES.find((c) => c.id === id);
                          return lang === 'bn' ? cat?.labelBn || id : cat?.label || id;
                        })
                        .join(', ') || t.collectsNoData}
                </p>
                <p className="text-xs text-neutral-500">
                  {selectedApp.dataEncryptedInTransit ? t.encryptedInTransit : ''}
                  {selectedApp.dataEncryptedInTransit && selectedApp.userCanRequestDeletion ? ' · ' : ''}
                  {selectedApp.userCanRequestDeletion ? t.deletionAvailable : ''}
                  {selectedApp.hasAds ? ` · ${t.containsAds}` : ''}
                </p>
              </div>
            </div>

            <div className="pt-5 border-t border-neutral-100 flex flex-wrap items-center justify-end gap-3">
              {selectedApp.playStoreUrl && (
                <a
                  href={selectedApp.playStoreUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-neutral-300 text-neutral-800 text-sm font-medium rounded-md hover:bg-neutral-50 transition-colors"
                >
                  {t.openPlayStore}
                  <ArrowUpRight className="w-4 h-4" />
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  const slug = selectedApp.id;
                  setSelectedApp(null);
                  onNavigate('policy', slug);
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-950 text-white text-sm font-medium rounded-md hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                {t.viewAppPolicy}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

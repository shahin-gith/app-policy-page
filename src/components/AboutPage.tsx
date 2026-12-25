import { UI_TEXT } from '../i18n';
import { computePortfolioSummary } from '../lib/appStats';
import { AppRecord, Language, PageRoute, SitePageData } from '../types';

interface AboutPageProps {
  brand: SitePageData;
  about: SitePageData;
  apps: AppRecord[];
  lang: Language;
  onNavigate: (route: PageRoute) => void;
}

export function AboutPage({ brand, about, apps, lang, onNavigate }: AboutPageProps) {
  const t = UI_TEXT[lang];
  const summary = computePortfolioSummary(apps);
  const showWorkspaceImage = about.meta.showWorkspaceImage !== 'false';
  const showAppCount = about.meta.showAppCount !== 'false';
  const workspaceImage =
    brand.meta.aboutImageUrl || '/src/assets/images/about_studio_workspace_1798159848518.jpg';
  const visibleSections = about.sections.filter((s) => s.visible);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 md:py-16 space-y-16">
      <section
        className={`grid grid-cols-1 ${
          showWorkspaceImage ? 'lg:grid-cols-12 gap-10 lg:gap-14 items-stretch' : 'max-w-3xl'
        }`}
      >
        <div className={`${showWorkspaceImage ? 'lg:col-span-6' : ''} flex flex-col justify-center`}>
          <p className="text-sm font-medium text-teal-700 mb-2">
            {brand.meta.developerName || brand.meta.brandName || brand.title}
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-neutral-950">
            {about.title}
          </h1>
          <p className="mt-4 text-base sm:text-lg text-neutral-600 leading-relaxed">
            {about.subtitle}
          </p>
          <p className="mt-4 text-sm sm:text-base text-neutral-700 leading-relaxed whitespace-pre-line">
            {about.intro}
          </p>

          {showAppCount && (
            <div className="mt-8 pt-6 border-t border-neutral-200 flex flex-wrap gap-10 tabular-nums">
              <div>
                <span className="text-2xl font-bold text-neutral-950 block">{summary.totalApps}</span>
                <span className="text-xs text-neutral-500">
                  {lang === 'bn' ? 'পাবলিশড অ্যাপ' : 'Published Apps'}
                </span>
              </div>
              <div>
                <span className="text-2xl font-bold text-neutral-950 block">
                  {summary.totalInstalls > 0 ? summary.totalInstallsLabel : summary.categories.length}
                </span>
                <span className="text-xs text-neutral-500">
                  {summary.totalInstalls > 0
                    ? lang === 'bn' ? 'মোট ইনস্টল' : 'Combined Installs'
                    : lang === 'bn' ? 'ক্যাটাগরি' : 'Categories'}
                </span>
              </div>
              <div>
                <span className="text-2xl font-bold text-neutral-950 block">{about.lastUpdated}</span>
                <span className="text-xs text-neutral-500">{t.lastUpdated}</span>
              </div>
            </div>
          )}
        </div>

        {showWorkspaceImage && (
          <div className="lg:col-span-6">
            <div className="w-full h-64 sm:h-80 lg:h-full min-h-[280px] rounded-xl overflow-hidden border border-neutral-200 bg-neutral-100">
              <img
                src={workspaceImage}
                alt="Developer studio workspace"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        )}
      </section>

      {about.meta.missionBody && (
        <section className="border-t border-neutral-200 pt-12 max-w-3xl">
          <h2 className="text-2xl font-bold tracking-[-0.02em] text-neutral-950 mb-3">
            {about.meta.missionTitle || 'What guides every release'}
          </h2>
          <p className="text-base text-neutral-700 leading-relaxed whitespace-pre-line">
            {about.meta.missionBody}
          </p>
        </section>
      )}

      {visibleSections.length > 0 && (
        <section className="border-t border-neutral-200 pt-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
            {visibleSections.map((sec, idx) => (
              <div key={sec.id} className="border-t border-neutral-300 pt-5">
                <p className="text-xs font-mono text-neutral-400 tabular-nums mb-2">
                  0{idx + 1}
                </p>
                <h3 className="text-base font-semibold text-neutral-950 mb-2">{sec.heading}</h3>
                <p className="text-sm text-neutral-600 leading-relaxed whitespace-pre-line">{sec.body}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="border-t border-neutral-200 pt-10 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => onNavigate('policy')}
          className="px-5 py-2.5 bg-neutral-950 text-white text-sm font-medium rounded-md hover:bg-neutral-800 transition-colors cursor-pointer"
        >
          {about.meta.primaryCtaLabel || t.viewPrivacyPolicy}
        </button>
        <button
          type="button"
          onClick={() => onNavigate('contact')}
          className="px-5 py-2.5 bg-white border border-neutral-300 text-neutral-800 text-sm font-medium rounded-md hover:bg-neutral-50 transition-colors cursor-pointer"
        >
          {about.meta.secondaryCtaLabel || (lang === 'bn' ? 'ফিডব্যাক দিন' : 'Send Feedback')}
        </button>
      </section>
    </div>
  );
}

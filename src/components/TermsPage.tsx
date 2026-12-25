import { Printer } from 'lucide-react';
import { UI_TEXT } from '../i18n';
import { Language, SitePageData } from '../types';

interface TermsPageProps {
  brand: SitePageData;
  terms: SitePageData;
  lang: Language;
}

export function TermsPage({ brand, terms, lang }: TermsPageProps) {
  const t = UI_TEXT[lang];
  const visibleSections = terms.sections.filter((s) => s.visible);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 md:py-14">
      <div className="pb-8 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-teal-700 mb-2">
            {brand.meta.developerName || brand.meta.brandName || brand.title}
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-neutral-950">
            {terms.title}
          </h1>
          <p className="mt-3 text-base text-neutral-600 leading-relaxed">{terms.subtitle}</p>
          <p className="mt-3 text-xs text-neutral-500 tabular-nums">
            {t.lastUpdated}: {terms.lastUpdated}
            {terms.meta.governingLaw ? ` · ${terms.meta.governingLaw}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex items-center gap-2 px-4 py-2 bg-white border border-neutral-300 rounded-md text-xs font-medium text-neutral-800 hover:bg-neutral-50 transition-colors cursor-pointer shrink-0 w-fit"
        >
          <Printer className="w-3.5 h-3.5" />
          {terms.meta.printButtonLabel || t.printPolicy}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 mt-10">
        <aside className="no-print lg:col-span-3">
          <div className="lg:sticky lg:top-24 space-y-1.5 text-sm">
            <p className="text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-3">
              {t.tableOfContents}
            </p>
            {visibleSections.map((sec) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                className="block py-1 text-neutral-600 hover:text-neutral-950 transition-colors truncate"
              >
                {sec.heading}
              </a>
            ))}
          </div>
        </aside>

        <article className="lg:col-span-9 max-w-3xl space-y-8">
          <p className="text-base text-neutral-700 leading-relaxed whitespace-pre-line">
            {terms.intro}
          </p>
          {visibleSections.map((sec) => (
            <section key={sec.id} id={sec.id} className="scroll-mt-24">
              <h2 className="text-xl font-bold text-neutral-950 mb-2.5">{sec.heading}</h2>
              <p className="text-neutral-700 leading-relaxed whitespace-pre-line">{sec.body}</p>
            </section>
          ))}
        </article>
      </div>
    </div>
  );
}

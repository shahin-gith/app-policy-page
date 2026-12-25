import { Globe } from 'lucide-react';
import { UI_TEXT } from '../i18n';
import { Language, PageRoute, SitePageData } from '../types';

interface FooterProps {
  brand: SitePageData;
  lang: Language;
  onToggleLang: () => void;
  onNavigate: (route: PageRoute) => void;
}

export function Footer({ brand, lang, onToggleLang, onNavigate }: FooterProps) {
  const t = UI_TEXT[lang];
  const showEmail = brand.meta.showEmailPublicly === 'true' && Boolean(brand.meta.contactEmail);
  const email = showEmail ? brand.meta.contactEmail : '';
  const copyright =
    brand.meta.copyright ||
    `© ${new Date().getFullYear()} ${brand.meta.brandName || brand.title}`;

  const pickLabel = (metaKey: string, fallback: string) =>
    lang === 'bn' ? fallback : brand.meta[metaKey] || fallback;

  return (
    <footer className="border-t border-neutral-200 bg-white mt-20">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5">
            <p className="text-base font-bold text-neutral-900 tracking-[-0.02em] font-[var(--font-display)]">
              {brand.meta.brandName || brand.title}
            </p>
            <p className="text-sm text-neutral-500 mt-2.5 leading-relaxed max-w-sm">
              {brand.subtitle}
            </p>
            {email ? (
              <a
                href={`mailto:${email}`}
                className="inline-block text-sm text-teal-700 hover:underline mt-3"
              >
                {email}
              </a>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="inline-block text-sm font-medium text-teal-700 hover:underline mt-3 cursor-pointer"
              >
                {lang === 'bn' ? 'ফিডব্যাক বা অনুরোধ পাঠান →' : 'Send feedback or a request →'}
              </button>
            )}
          </div>

          <div className="md:col-span-4 flex flex-wrap gap-x-8 gap-y-2.5 items-start content-start text-sm">
            <span className="w-full text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-1">
              {lang === 'bn' ? 'পেজসমূহ' : brand.meta.footerPagesHeading || 'Directory'}
            </span>
            <button type="button" onClick={() => onNavigate('home')} className="text-neutral-600 hover:text-neutral-950 cursor-pointer">
              {pickLabel('navHome', t.navHome)}
            </button>
            <button type="button" onClick={() => onNavigate('policy')} className="text-neutral-600 hover:text-neutral-950 cursor-pointer">
              {pickLabel('navPolicy', t.navPolicy)}
            </button>
            <button type="button" onClick={() => onNavigate('media')} className="text-neutral-600 hover:text-neutral-950 cursor-pointer">
              {pickLabel('navMedia', t.navMedia)}
            </button>
            <button type="button" onClick={() => onNavigate('about')} className="text-neutral-600 hover:text-neutral-950 cursor-pointer">
              {pickLabel('navAbout', t.navAbout)}
            </button>
            <button type="button" onClick={() => onNavigate('terms')} className="text-neutral-600 hover:text-neutral-950 cursor-pointer">
              {pickLabel('navTerms', t.navTerms)}
            </button>
            <button type="button" onClick={() => onNavigate('contact')} className="text-neutral-600 hover:text-neutral-950 cursor-pointer">
              {pickLabel('navContact', lang === 'bn' ? 'ফিডব্যাক' : 'Feedback')}
            </button>
          </div>

          <div className="md:col-span-3 flex flex-col items-start md:items-end justify-between gap-4">
            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex items-center gap-2 px-3.5 py-2 border border-neutral-200 rounded-md text-xs font-medium text-neutral-700 hover:bg-neutral-50 transition-colors cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-teal-700" />
              {t.langSwitch}
            </button>
            <p className="text-xs text-neutral-500 md:text-right">
              {brand.meta.country ? `${brand.meta.country} · ` : ''}
              {copyright}
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}

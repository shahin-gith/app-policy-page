import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { UI_TEXT } from '../i18n';
import { Language, PageRoute, SitePageData } from '../types';

interface HeaderProps {
  brand: SitePageData;
  activeRoute: PageRoute;
  lang: Language;
  isAdminSignedIn: boolean;
  onNavigate: (route: PageRoute) => void;
}

export function Header({ brand, activeRoute, lang, isAdminSignedIn, onNavigate }: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const t = UI_TEXT[lang];
  const brandName = brand.meta.brandName || brand.title || 'AppPolicy Hub';

  const pickLabel = (metaKey: string, fallback: string) =>
    lang === 'bn' ? fallback : brand.meta[metaKey] || fallback;

  const links: { route: PageRoute; label: string }[] = [
    { route: 'home', label: pickLabel('navHome', t.navHome) },
    { route: 'policy', label: pickLabel('navPolicy', t.navPolicy) },
    { route: 'media', label: pickLabel('navMedia', t.navMedia) },
    { route: 'about', label: pickLabel('navAbout', t.navAbout) },
    { route: 'terms', label: pickLabel('navTerms', t.navTerms) },
    { route: 'contact', label: pickLabel('navContact', lang === 'bn' ? 'ফিডব্যাক' : 'Feedback') },
  ];

  const adminLabel = pickLabel('navAdmin', t.navAdmin);

  const go = (route: PageRoute) => {
    setMenuOpen(false);
    onNavigate(route);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-neutral-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => go('home')}
          className="text-[17px] font-bold tracking-[-0.02em] text-neutral-900 whitespace-nowrap shrink-0 cursor-pointer hover:text-teal-700 transition-colors"
        >
          {brandName}
        </button>

        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
          {links.map((link) => {
            const active = activeRoute === link.route;
            return (
              <button
                key={link.route}
                type="button"
                onClick={() => go(link.route)}
                className={`relative text-sm font-medium whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer ${
                  active ? 'text-neutral-950' : 'text-neutral-500 hover:text-neutral-900'
                }`}
              >
                {link.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[21px] h-[2px] bg-teal-700"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => go('admin')}
            className={`hidden md:inline-flex items-center justify-center px-4 py-2 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              isAdminSignedIn
                ? 'bg-teal-700 text-white hover:bg-teal-800'
                : 'bg-neutral-900 text-white hover:bg-neutral-800'
            }`}
          >
            {adminLabel}
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-md text-neutral-700 hover:bg-neutral-100 transition-colors cursor-pointer"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="md:hidden border-t border-neutral-200 bg-white px-4 py-3 space-y-1">
          {links.map((link) => {
            const active = activeRoute === link.route;
            return (
              <button
                key={link.route}
                type="button"
                onClick={() => go(link.route)}
                className={`w-full text-left px-3 py-2.5 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                  active ? 'bg-neutral-100 text-neutral-950' : 'text-neutral-600 hover:bg-neutral-50'
                }`}
              >
                {link.label}
              </button>
            );
          })}
          <div className="pt-2 mt-2 border-t border-neutral-100">
            <button
              type="button"
              onClick={() => go('admin')}
              className="w-full py-2.5 px-4 bg-neutral-900 text-white text-sm font-medium rounded-md hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              {adminLabel}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

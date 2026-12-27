import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { DEFAULT_SITE_PAGES } from '../../defaults';
import { saveSitePage } from '../../lib/firestoreData';
import { Language, PageRoute, PageSection, SitePageData, SitePageId } from '../../types';

interface PageCustomizerProps {
  sitePages: Record<SitePageId, SitePageData>;
  lang: Language;
  onUpdated: (next: Record<SitePageId, SitePageData>) => void;
  onPreviewRoute: (route: PageRoute) => void;
}

const PAGE_LABELS: { id: SitePageId; en: string; bn: string; route: PageRoute }[] = [
  { id: 'brand', en: 'Brand, Nav & Footer', bn: 'ব্র্যান্ড, মেনু ও ফুটার', route: 'home' },
  { id: 'home', en: 'Home Page', bn: 'হোম পেইজ', route: 'home' },
  { id: 'privacy', en: 'Privacy Policy', bn: 'প্রাইভেসি পলিসি', route: 'policy' },
  { id: 'about', en: 'About Page', bn: 'অ্যাবাউট পেইজ', route: 'about' },
  { id: 'terms', en: 'Terms & Conditions', bn: 'টার্মস পেইজ', route: 'terms' },
  { id: 'contact', en: 'Feedback & Requests', bn: 'ফিডব্যাক ও কন্টাক্ট', route: 'contact' },
];

type MetaFieldDef = {
  key: string;
  label: string;
  kind?: 'text' | 'textarea' | 'bool';
  placeholder?: string;
};

const META_FIELDS: Record<SitePageId, MetaFieldDef[]> = {
  brand: [
    { key: 'brandName', label: 'Brand Name (Header Wordmark)' },
    { key: 'developerName', label: 'Developer / Publisher Name' },
    { key: 'showEmailPublicly', label: 'Show email publicly (keep unchecked to hide)', kind: 'bool' },
    { key: 'contactEmail', label: 'Private / Optional Contact Email' },
    { key: 'navHome', label: 'Nav Label: Home / Apps' },
    { key: 'navPolicy', label: 'Nav Label: Privacy' },
    { key: 'navMedia', label: 'Nav Label: Media' },
    { key: 'navAbout', label: 'Nav Label: About' },
    { key: 'navTerms', label: 'Nav Label: Terms' },
    { key: 'navContact', label: 'Nav Label: Feedback' },
    { key: 'navAdmin', label: 'Nav Label: Admin Button' },
    { key: 'footerPagesHeading', label: 'Footer Links Heading' },
    { key: 'country', label: 'Country / Region' },
    { key: 'copyright', label: 'Footer Copyright Line' },
    { key: 'heroImageUrl', label: 'Home Hero Image URL', placeholder: '/src/assets/images/...' },
    { key: 'aboutImageUrl', label: 'About Workspace Image URL', placeholder: '/src/assets/images/...' },
  ],
  home: [
    { key: 'eyebrow', label: 'Hero Small Label Above Title' },
    { key: 'primaryCtaLabel', label: 'Hero Primary Button Label' },
    { key: 'secondaryCtaLabel', label: 'Hero Secondary Button Label' },
    { key: 'showHeroImage', label: 'Show Hero Image', kind: 'bool' },
    { key: 'showAppSummary', label: 'Show App Summary Stats (when apps exist)', kind: 'bool' },
    { key: 'showMediaOnHome', label: 'Show Media Preview Section (when media exists)', kind: 'bool' },
    { key: 'summaryHeading', label: 'App Summary Section Heading' },
    { key: 'appsSectionTitle', label: 'Apps Section Heading' },
    { key: 'appsSectionSubtitle', label: 'Apps Section Subtitle' },
    { key: 'searchPlaceholder', label: 'Search Input Placeholder' },
    { key: 'emptyTitle', label: 'Empty State Heading' },
    { key: 'emptyBody', label: 'Empty State Description' },
    { key: 'showHighlights', label: 'Show Privacy Standards Section', kind: 'bool' },
    { key: 'highlightsHeading', label: 'Standards Section Heading' },
    { key: 'showBottomCta', label: 'Show Bottom Feedback Banner', kind: 'bool' },
    { key: 'ctaHeading', label: 'Bottom Banner Heading' },
    { key: 'ctaSubtext', label: 'Bottom Banner Subtext' },
    { key: 'ctaButtonLabel', label: 'Bottom Banner Button Label' },
  ],
  privacy: [
    { key: 'jurisdiction', label: 'Jurisdiction Line' },
    { key: 'autoIncludeApps', label: 'Auto-include Published Apps List', kind: 'bool' },
    { key: 'showDataMatrix', label: 'Show Data Handling Matrix', kind: 'bool' },
    { key: 'showPermissionsTable', label: 'Show Android Permissions Table', kind: 'bool' },
    { key: 'showSdkDirectory', label: 'Show Third-Party SDK Directory', kind: 'bool' },
    { key: 'showExportBar', label: 'Show Copy / Print / HTML Toolbar', kind: 'bool' },
    { key: 'showDeletionBox', label: 'Show Data Deletion Request Box', kind: 'bool' },
    { key: 'coveredAppsHeading', label: 'Covered Apps Heading' },
    { key: 'dataMatrixHeading', label: 'Data Matrix Heading' },
    { key: 'permissionsHeading', label: 'Permissions Table Heading' },
    { key: 'sdkHeading', label: 'Third-Party SDK Heading' },
    { key: 'deletionHeading', label: 'Deletion Box Heading' },
    { key: 'deletionButtonLabel', label: 'Deletion Box Button Label' },
    { key: 'deletionSummary', label: 'Deletion Box Text', kind: 'textarea' },
    { key: 'enablePublicGenerator', label: 'Allow Public Policy Generator (from App Name & Description)', kind: 'bool' },
    { key: 'publicGenButtonLabel', label: 'Public Generator Button Label' },
    { key: 'publicGenHeading', label: 'Public Generator Panel Heading' },
    { key: 'publicGenSubtitle', label: 'Public Generator Panel Subtitle', kind: 'textarea' },
  ],
  about: [
    { key: 'missionTitle', label: 'Mission Heading' },
    { key: 'missionBody', label: 'Mission Statement', kind: 'textarea' },
    { key: 'showAppCount', label: 'Show Live App Count Stats', kind: 'bool' },
    { key: 'showWorkspaceImage', label: 'Show Workspace Image', kind: 'bool' },
    { key: 'primaryCtaLabel', label: 'Primary Button Label' },
    { key: 'secondaryCtaLabel', label: 'Secondary Button Label' },
  ],
  terms: [
    { key: 'governingLaw', label: 'Governing Law Note' },
    { key: 'printButtonLabel', label: 'Print Button Label' },
  ],
  contact: [
    { key: 'enableForm', label: 'Show Feedback Form', kind: 'bool' },
    { key: 'showInfoPanel', label: 'Show Hours & Location Panel', kind: 'bool' },
    { key: 'showDeletionGuide', label: 'Show Deletion Guide Box', kind: 'bool' },
    { key: 'formHeading', label: 'Feedback Form Heading' },
    { key: 'nameLabel', label: 'Name Field Label' },
    { key: 'emailLabel', label: 'Reply Email Field Label' },
    { key: 'subjectLabel', label: 'Subject Field Label' },
    { key: 'messageLabel', label: 'Message Field Label' },
    { key: 'submitLabel', label: 'Submit Button Label' },
    { key: 'successTitle', label: 'Success Heading' },
    { key: 'successBody', label: 'Success Description', kind: 'textarea' },
    { key: 'supportHours', label: 'Review / Support Hours' },
    { key: 'responseTime', label: 'Expected Response Time' },
    { key: 'officeLocation', label: 'Location / City' },
    { key: 'deletionGuideHeading', label: 'Deletion Guide Heading' },
    { key: 'deletionNote', label: 'Deletion Guide Text', kind: 'textarea' },
  ],
};

export function PageCustomizer({ sitePages, lang, onUpdated, onPreviewRoute }: PageCustomizerProps) {
  const [activeId, setActiveId] = useState<SitePageId>('home');
  const [drafts, setDrafts] = useState<Record<SitePageId, SitePageData>>(() => ({
    brand: { ...sitePages.brand, meta: { ...sitePages.brand.meta }, sections: [...sitePages.brand.sections] },
    home: { ...sitePages.home, meta: { ...sitePages.home.meta }, sections: [...sitePages.home.sections] },
    privacy: { ...sitePages.privacy, meta: { ...sitePages.privacy.meta }, sections: [...sitePages.privacy.sections] },
    about: { ...sitePages.about, meta: { ...sitePages.about.meta }, sections: [...sitePages.about.sections] },
    terms: { ...sitePages.terms, meta: { ...sitePages.terms.meta }, sections: [...sitePages.terms.sections] },
    contact: { ...sitePages.contact, meta: { ...sitePages.contact.meta }, sections: [...sitePages.contact.sections] },
  }));

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const activeDraft = drafts[activeId];
  const activeMeta = PAGE_LABELS.find((p) => p.id === activeId)!;

  const patchDraft = (patch: Partial<SitePageData>) => {
    setSavedNotice('');
    setDrafts((prev) => ({
      ...prev,
      [activeId]: { ...prev[activeId], ...patch },
    }));
  };

  const patchMeta = (key: string, value: string) => {
    setSavedNotice('');
    setDrafts((prev) => ({
      ...prev,
      [activeId]: {
        ...prev[activeId],
        meta: { ...prev[activeId].meta, [key]: value },
      },
    }));
  };

  const updateSection = (idx: number, patch: Partial<PageSection>) => {
    const next = [...activeDraft.sections];
    next[idx] = { ...next[idx], ...patch };
    patchDraft({ sections: next });
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= activeDraft.sections.length) return;
    const next = [...activeDraft.sections];
    const tmp = next[idx];
    next[idx] = next[target];
    next[target] = tmp;
    patchDraft({ sections: next });
  };

  const addSection = () => {
    if (activeDraft.sections.length >= 20) return;
    patchDraft({
      sections: [
        ...activeDraft.sections,
        {
          id: `section-${Date.now().toString(36)}`,
          heading: 'New Section Heading',
          body: 'Write your custom content here...',
          visible: true,
        },
      ],
    });
  };

  const removeSection = (idx: number) => {
    patchDraft({
      sections: activeDraft.sections.filter((_, i) => i !== idx),
    });
  };

  const handleResetDefault = () => {
    const def = DEFAULT_SITE_PAGES[activeId];
    setSavedNotice('');
    setDrafts((prev) => ({
      ...prev,
      [activeId]: {
        ...def,
        meta: { ...def.meta },
        sections: def.sections.map((s) => ({ ...s })),
      },
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg('');
    setSavedNotice('');
    try {
      await saveSitePage(activeDraft);
      onUpdated({ ...drafts });
      setSavedNotice(
        lang === 'bn'
          ? 'পরিবর্তনগুলো সফলভাবে সেভ ও লাইভ হয়েছে!'
          : 'Saved and updated live!',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save page.');
    } finally {
      setSaving(false);
    }
  };

  const supportsSections = activeId !== 'brand';

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {PAGE_LABELS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setActiveId(item.id);
              setSavedNotice('');
              setErrorMsg('');
            }}
            className={`px-3.5 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeId === item.id
                ? 'bg-neutral-900 text-white'
                : 'bg-white border border-neutral-200 text-neutral-600 hover:bg-neutral-50 hover:text-neutral-950'
            }`}
          >
            {lang === 'bn' ? item.bn : item.en}
          </button>
        ))}
      </div>

      <div className="bg-white border border-neutral-200 rounded-xl p-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-neutral-100">
          <div>
            <h2 className="text-lg font-bold text-neutral-950">
              {lang === 'bn' ? activeMeta.bn : activeMeta.en}
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              {lang === 'bn'
                ? 'এই পেইজের প্রতিটি লেখা, বাটন লেবেল, টগল ও সেকশন পরিবর্তন করে সেভ করুন।'
                : 'Edit every heading, button label, visibility toggle, and ordered section on this page.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResetDefault}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-600 bg-white border border-neutral-200 rounded-md hover:bg-neutral-50 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {lang === 'bn' ? 'ডিফল্ট' : 'Reset'}
            </button>
            <button
              type="button"
              onClick={() => onPreviewRoute(activeMeta.route)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-800 bg-white border border-neutral-300 rounded-md hover:bg-neutral-50 cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {lang === 'bn' ? 'প্রিভিউ' : 'Preview'}
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 px-5 py-2 bg-teal-700 text-white text-sm font-medium rounded-md hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              {savedNotice ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              {saving ? 'Saving...' : lang === 'bn' ? 'সেভ করুন' : 'Save Page'}
            </button>
          </div>
        </div>

        {errorMsg && (
          <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-4 py-2.5">
            {errorMsg}
          </p>
        )}
        {savedNotice && (
          <p className="text-sm text-teal-800 bg-teal-50 border border-teal-200 rounded-md px-4 py-2.5">
            {savedNotice}
          </p>
        )}

        {/* Base Content */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1.5">
              Page Title / Main Heading
            </label>
            <input
              type="text"
              maxLength={200}
              value={activeDraft.title}
              onChange={(e) => patchDraft({ title: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1.5">
              Last Updated Date
            </label>
            <input
              type="date"
              value={activeDraft.lastUpdated}
              onChange={(e) => patchDraft({ lastUpdated: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-neutral-700 mb-1.5">
              Subtitle / Tagline
            </label>
            <input
              type="text"
              maxLength={600}
              value={activeDraft.subtitle}
              onChange={(e) => patchDraft({ subtitle: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-neutral-700 mb-1.5">
              Intro Paragraph
            </label>
            <textarea
              rows={3}
              maxLength={4000}
              value={activeDraft.intro}
              onChange={(e) => patchDraft({ intro: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 resize-y"
            />
          </div>
        </div>

        {/* All Page Meta Controls & Toggles */}
        <div className="pt-5 border-t border-neutral-100">
          <h3 className="text-sm font-semibold text-neutral-950 mb-4">
            {lang === 'bn' ? 'লেবেল, বাটন ও ভিজিবিলিটি সেটিংস' : 'Labels, Buttons & Display Toggles'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {META_FIELDS[activeId].map((field) => {
              const val = activeDraft.meta[field.key] ?? '';
              if (field.kind === 'bool') {
                const defaultFalse = field.key === 'showEmailPublicly';
                const checked = defaultFalse ? val === 'true' : val !== 'false';
                return (
                  <label
                    key={field.key}
                    className="flex items-center gap-2.5 p-3 border border-neutral-200 rounded-md text-sm text-neutral-800 cursor-pointer hover:bg-neutral-50"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => patchMeta(field.key, e.target.checked ? 'true' : 'false')}
                      className="w-4 h-4 accent-teal-700"
                    />
                    <span>{field.label}</span>
                  </label>
                );
              }
              if (field.kind === 'textarea') {
                return (
                  <div key={field.key} className="sm:col-span-2">
                    <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                      {field.label}
                    </label>
                    <textarea
                      rows={3}
                      maxLength={1000}
                      value={val}
                      onChange={(e) => patchMeta(field.key, e.target.value)}
                      placeholder={field.placeholder}
                      className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                    />
                  </div>
                );
              }
              return (
                <div key={field.key}>
                  <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                    {field.label}
                  </label>
                  <input
                    type="text"
                    maxLength={500}
                    value={val}
                    onChange={(e) => patchMeta(field.key, e.target.value)}
                    placeholder={field.placeholder}
                    className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Ordered Editable Sections for EVERY content page */}
        {supportsSections && (
          <div className="pt-5 border-t border-neutral-100 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-sm font-semibold text-neutral-950">
                {lang === 'bn' ? 'কাস্টম সেকশনসমূহ' : 'Page Sections'} ({activeDraft.sections.length}/20)
              </h3>
              <button
                type="button"
                onClick={addSection}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-neutral-900 text-white text-xs font-medium rounded-md hover:bg-neutral-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {lang === 'bn' ? 'নতুন সেকশন' : 'Add Section'}
              </button>
            </div>

            {activeDraft.sections.length === 0 ? (
              <p className="text-xs text-neutral-500 border border-dashed border-neutral-300 rounded-lg p-6 text-center">
                {lang === 'bn'
                  ? 'এই পেইজে কোনো অতিরিক্ত সেকশন নেই। উপরে "নতুন সেকশন" ক্লিক করে যোগ করুন।'
                  : 'No extra sections on this page yet. Click "Add Section" to append FAQs, notes, or custom blocks.'}
              </p>
            ) : (
              <div className="space-y-4">
                {activeDraft.sections.map((sec, idx) => (
                  <div
                    key={sec.id}
                    className={`border rounded-lg p-4 space-y-3 ${
                      sec.visible ? 'border-neutral-200 bg-neutral-50/70' : 'border-dashed border-neutral-300 bg-neutral-100/60 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono text-neutral-500 tabular-nums">
                        #{idx + 1} {!sec.visible ? '· Hidden' : ''}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveSection(idx, -1)}
                          disabled={idx === 0}
                          className="p-1.5 rounded hover:bg-white text-neutral-600 disabled:opacity-30 cursor-pointer"
                          aria-label="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSection(idx, 1)}
                          disabled={idx === activeDraft.sections.length - 1}
                          className="p-1.5 rounded hover:bg-white text-neutral-600 disabled:opacity-30 cursor-pointer"
                          aria-label="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSection(idx, { visible: !sec.visible })}
                          className="p-1.5 rounded hover:bg-white text-neutral-600 cursor-pointer"
                          aria-label="Toggle visibility"
                        >
                          {sec.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeSection(idx)}
                          className="p-1.5 rounded hover:bg-red-50 text-neutral-500 hover:text-red-600 cursor-pointer"
                          aria-label="Delete section"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      maxLength={200}
                      value={sec.heading}
                      onChange={(e) => updateSection(idx, { heading: e.target.value })}
                      placeholder="Section heading"
                      className="w-full px-3 py-2 text-sm font-medium bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                    />
                    <textarea
                      rows={3}
                      maxLength={3000}
                      value={sec.body}
                      onChange={(e) => updateSection(idx, { body: e.target.value })}
                      placeholder="Section text..."
                      className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 resize-y"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

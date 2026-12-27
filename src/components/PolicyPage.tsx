import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FilePlus2,
  Loader2,
  Pencil,
  Plus,
  Printer,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { DEFAULT_SITE_PAGES, TODAY_ISO } from '../defaults';
import { UI_TEXT } from '../i18n';
import {
  fetchAppPolicy,
  generatePublicAppPolicy,
  saveAppPolicy,
  saveAppRecord,
  slugifyId,
} from '../lib/firestoreData';
import { generateStandalonePolicyHtml } from '../lib/policyExport';
import {
  ANDROID_PERMISSIONS,
  APP_CATEGORIES,
  AppPolicyData,
  AppRecord,
  DATA_CATEGORIES,
  DATA_PURPOSES,
  Language,
  PageRoute,
  PageSection,
  SitePageData,
  THIRD_PARTY_SDKS,
} from '../types';
import { AppIcon } from './AppIcon';

interface PolicyPageProps {
  brand: SitePageData;
  privacy: SitePageData;
  apps: AppRecord[];
  selectedAppSlug: string;
  lang: Language;
  isAdminSignedIn?: boolean;
  onSelectApp: (slug: string) => void;
  onNavigate: (route: PageRoute, appSlug?: string) => void;
  onOfficialAppSaved?: (appSlug: string) => void | Promise<void>;
}

interface GeneratedDraft {
  app: AppRecord;
  policy: AppPolicyData;
}

const CATEGORY_OPTIONS = APP_CATEGORIES.filter((c) => c !== 'All');

function buildPlainTextPolicy(
  devName: string,
  title: string,
  subtitle: string,
  lastUpdated: string,
  intro: string,
  app: AppRecord | null,
  sections: PageSection[],
  deletionHeading: string,
  deletionSummary: string,
  showDeletionBox: boolean,
): string {
  const parts: string[] = [title];
  if (subtitle) parts.push(subtitle);
  parts.push(`${devName} · Last updated: ${lastUpdated}`);
  parts.push('', intro);

  if (app) {
    const dataCats = app.collectsNoData
      ? 'No personal data collected'
      : app.dataCategories
          .map((id) => DATA_CATEGORIES.find((c) => c.id === id)?.label || id)
          .join(', ') || 'None specified';
    const purposes = app.dataUsagePurposes
      .map((id) => DATA_PURPOSES.find((p) => p.id === id)?.label || id)
      .join(', ') || 'Core functionality';
    const perms = app.permissions
      .map((id) => ANDROID_PERMISSIONS.find((p) => p.id === id)?.label || id)
      .join(', ') || 'None declared';
    const sdks = app.thirdPartySdks
      .map((id) => THIRD_PARTY_SDKS.find((s) => s.id === id)?.label || id)
      .join(', ') || 'None';

    parts.push(
      '',
      `App: ${app.name}${app.packageName ? ` (${app.packageName})` : ''}`,
      `Data Collected: ${dataCats}`,
      `Purpose: ${purposes}`,
      `Permissions: ${perms}`,
      `Third-Party SDKs: ${sdks}`,
      `Security: ${app.dataEncryptedInTransit ? 'Encrypted in transit (HTTPS/TLS)' : 'Local / standard'} · ${app.hasAds ? 'Contains ads' : 'No ads'}${app.hasInAppPurchases ? ' · In-app purchases' : ''}`,
    );
    if (app.dataRetentionPeriod) parts.push(`Retention: ${app.dataRetentionPeriod}`);
    if (app.dataDeletionInfo) parts.push(`Deletion: ${app.dataDeletionInfo}`);
  }

  for (const sec of sections) {
    if (!sec.visible) continue;
    parts.push('', sec.heading, sec.body);
  }

  if (showDeletionBox && deletionSummary) {
    parts.push('', deletionHeading, deletionSummary);
  }

  return parts.join('\n').trim();
}

export function PolicyPage({
  brand,
  privacy,
  apps,
  selectedAppSlug,
  lang,
  isAdminSignedIn = false,
  onSelectApp,
  onNavigate,
  onOfficialAppSaved,
}: PolicyPageProps) {
  const t = UI_TEXT[lang];
  const [copied, setCopied] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [appPolicy, setAppPolicy] = useState<AppPolicyData | null>(null);
  const [loadingPolicy, setLoadingPolicy] = useState(false);

  // Public generator state (controlled by Admin via privacy.meta.enablePublicGenerator)
  const publicGenEnabled = privacy.meta.enablePublicGenerator !== 'false';
  const [genOpen, setGenOpen] = useState(false);
  const [genAppName, setGenAppName] = useState('');
  const [genDescription, setGenDescription] = useState('');
  const [genPackageName, setGenPackageName] = useState('');
  const [genDeveloperName, setGenDeveloperName] = useState('');
  const [genCategory, setGenCategory] = useState('Utilities');
  const [genLang, setGenLang] = useState<'en' | 'bn'>(lang === 'bn' ? 'bn' : 'en');
  const [genHasAds, setGenHasAds] = useState(false);
  const [genHasIap, setGenHasIap] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');

  // Local generated preview (never written to Firestore unless Admin clicks Save as Official)
  const [draft, setDraft] = useState<GeneratedDraft | null>(null);
  const [editingDraft, setEditingDraft] = useState(false);
  const [savingOfficial, setSavingOfficial] = useState(false);
  const [saveOfficialError, setSaveOfficialError] = useState('');

  // Sync generator default language when UI language switches before user opens/types
  useEffect(() => {
    if (!genAppName && !genDescription) {
      setGenLang(lang === 'bn' ? 'bn' : 'en');
    }
  }, [lang, genAppName, genDescription]);

  // Hide draft/generator immediately if Admin disables the toggle
  useEffect(() => {
    if (!publicGenEnabled) {
      setGenOpen(false);
      setDraft(null);
      setEditingDraft(false);
    }
  }, [publicGenEnabled]);

  const selectedOfficialApp = useMemo(() => {
    if (!selectedAppSlug) return null;
    return (
      apps.find(
        (a) => a.id === selectedAppSlug || a.packageName === selectedAppSlug,
      ) || null
    );
  }, [apps, selectedAppSlug]);

  useEffect(() => {
    if (!selectedOfficialApp) {
      setAppPolicy(null);
      setLoadingPolicy(false);
      return;
    }
    let cancelled = false;
    setLoadingPolicy(true);
    fetchAppPolicy(selectedOfficialApp.id)
      .then((found) => {
        if (!cancelled) setAppPolicy(found);
      })
      .finally(() => {
        if (!cancelled) setLoadingPolicy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedOfficialApp]);

  const isPreviewMode = Boolean(draft && publicGenEnabled);
  const selectedApp = isPreviewMode ? draft!.app : selectedOfficialApp;
  const activePolicy = isPreviewMode ? draft!.policy : selectedOfficialApp ? appPolicy : null;

  const coveredApps = selectedApp ? [selectedApp] : apps;
  const showAppsSection = isPreviewMode ? false : privacy.meta.autoIncludeApps !== 'false';
  const showMatrix = activePolicy
    ? activePolicy.showDataMatrix
    : privacy.meta.showDataMatrix !== 'false';
  const showPermissions = activePolicy
    ? activePolicy.showPermissionsTable
    : privacy.meta.showPermissionsTable !== 'false';
  const showSdks = activePolicy
    ? activePolicy.showSdkDirectory
    : privacy.meta.showSdkDirectory !== 'false';
  const showExportBar = privacy.meta.showExportBar !== 'false';
  const showDeletionBox = activePolicy
    ? activePolicy.showDeletionBox
    : privacy.meta.showDeletionBox !== 'false';
  const visibleSections = (activePolicy ? activePolicy.sections : privacy.sections).filter(
    (s) => s.visible,
  );

  const displayTitle = selectedApp
    ? activePolicy?.title || `${selectedApp.name} — ${privacy.title}`
    : privacy.title;
  const displaySubtitle = selectedApp
    ? activePolicy?.subtitle ||
      (selectedApp.packageName
        ? `App-specific privacy disclosure for ${selectedApp.packageName}`
        : `App-specific privacy disclosure for ${selectedApp.name}`)
    : privacy.subtitle;
  const displayIntro = activePolicy ? activePolicy.intro : privacy.intro;
  const displayUpdated = selectedApp
    ? activePolicy?.lastUpdated || selectedApp.effectiveDate || privacy.lastUpdated
    : privacy.lastUpdated;
  const displayJurisdiction = activePolicy
    ? activePolicy.jurisdiction
    : privacy.meta.jurisdiction;
  const displayDeletionHeading =
    activePolicy?.deletionHeading || privacy.meta.deletionHeading || t.retentionTitle;
  const displayDeletionSummary =
    activePolicy?.deletionSummary || privacy.meta.deletionSummary;

  const showEmail = brand.meta.showEmailPublicly === 'true';
  const contactEmail =
    !isPreviewMode && showEmail
      ? selectedOfficialApp?.supportEmail || brand.meta.contactEmail || ''
      : '';

  const activeSdkIds = useMemo(() => {
    const s = new Set<string>();
    coveredApps.forEach((a) => a.thirdPartySdks.forEach((id) => s.add(id)));
    return Array.from(s);
  }, [coveredApps]);

  const activePermissionIds = useMemo(() => {
    const s = new Set<string>();
    coveredApps.forEach((a) => a.permissions.forEach((id) => s.add(id)));
    return Array.from(s);
  }, [coveredApps]);

  const handleCopyUrl = async () => {
    const url = new URL(window.location.href);
    url.searchParams.set('page', 'policy');
    if (!isPreviewMode && selectedOfficialApp) {
      url.searchParams.set('app', selectedOfficialApp.id);
    } else {
      url.searchParams.delete('app');
    }
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleCopyPlainText = async () => {
    const devName = selectedApp?.developerName || brand.meta.developerName || brand.title;
    const text = buildPlainTextPolicy(
      devName,
      displayTitle,
      displaySubtitle,
      displayUpdated,
      displayIntro,
      selectedApp,
      visibleSections,
      displayDeletionHeading,
      displayDeletionSummary,
      showDeletionBox,
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2200);
    } catch {
      // ignore
    }
  };

  const handleDownloadHtml = () => {
    const html = generateStandalonePolicyHtml({
      brand,
      privacy,
      apps: isPreviewMode && draft ? [draft.app] : apps,
      selectedApp,
      appPolicy: activePolicy,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const dlUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = dlUrl;
    a.download = selectedApp
      ? `privacy-policy-${slugifyId(selectedApp.id || selectedApp.name, 'app')}.html`
      : 'privacy-policy-unified.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(dlUrl);
  };

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = genAppName.trim();
    const cleanDesc = genDescription.trim();
    if (!cleanName) {
      setGenError(
        lang === 'bn' ? 'দয়া করে অ্যাপের নাম লিখুন।' : 'Please enter the app name.',
      );
      return;
    }
    if (cleanDesc.length < 15) {
      setGenError(
        lang === 'bn'
          ? 'অ্যাপটি কী কাজ করে তার অন্তত একটি সংক্ষিপ্ত বর্ণনা লিখুন (কমপক্ষে ১৫ অক্ষর)।'
          : 'Please describe what the app does (at least 15 characters).',
      );
      return;
    }

    setGenerating(true);
    setGenError('');
    setSaveOfficialError('');
    try {
      const result = await generatePublicAppPolicy({
        appName: cleanName,
        description: cleanDesc,
        packageName: genPackageName.trim(),
        developerName: genDeveloperName.trim() || brand.meta.developerName || '',
        category: genCategory,
        hasAds: genHasAds,
        hasInAppPurchases: genHasIap,
        language: genLang,
      });

      const appId = slugifyId(genPackageName.trim() || cleanName, 'draft-app');
      const virtualApp: AppRecord = {
        id: appId,
        name: cleanName,
        packageName: genPackageName.trim(),
        playStoreUrl: '',
        developerName: genDeveloperName.trim() || brand.meta.developerName || brand.title,
        category: genCategory,
        shortDescription: cleanDesc.slice(0, 350),
        fullDescription: cleanDesc,
        iconUrl: '',
        bannerUrl: '',
        screenshots: [],
        features: [],
        rating: '',
        installs: '',
        version: '1.0',
        status: 'published',
        supportEmail: '',
        effectiveDate: TODAY_ISO,
        collectsNoData: result.analysis.collectsNoData,
        dataCategories: result.analysis.dataCategories,
        dataUsagePurposes: result.analysis.dataUsagePurposes,
        permissions: result.analysis.permissions,
        thirdPartySdks: result.analysis.thirdPartySdks,
        dataEncryptedInTransit: result.analysis.dataEncryptedInTransit,
        userCanRequestDeletion: result.analysis.userCanRequestDeletion,
        dataDeletionInfo: result.analysis.dataDeletionInfo,
        dataRetentionPeriod: result.analysis.dataRetentionPeriod,
        childrenPrivacyNote: result.analysis.childrenPrivacyNote,
        targetAudience: result.analysis.targetAudience,
        hasAds: genHasAds,
        hasInAppPurchases: genHasIap,
        customPolicyAddendum: result.analysis.customPolicyAddendum,
      };

      const virtualPolicy: AppPolicyData = {
        appId,
        title: result.policy.title,
        subtitle: result.policy.subtitle,
        intro: result.policy.intro,
        lastUpdated: TODAY_ISO,
        jurisdiction: result.policy.jurisdiction,
        showDataMatrix: true,
        showPermissionsTable: true,
        showSdkDirectory: true,
        showDeletionBox: true,
        deletionHeading: result.policy.deletionHeading,
        deletionSummary: result.policy.deletionSummary,
        sections: result.policy.sections,
        isPublished: true,
        isGenerated: true,
      };

      setDraft({ app: virtualApp, policy: virtualPolicy });
      setEditingDraft(false);
      setGenOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setGenError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'এই মুহূর্তে পলিসি তৈরি করা যায়নি।'
            : 'Could not generate policy right now.',
      );
    } finally {
      setGenerating(false);
    }
  };

  const patchDraftPolicy = (patch: Partial<AppPolicyData>) => {
    setDraft((prev) =>
      prev ? { ...prev, policy: { ...prev.policy, ...patch } } : prev,
    );
  };

  const updateDraftSection = (idx: number, patch: Partial<PageSection>) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = [...prev.policy.sections];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, policy: { ...prev.policy, sections: next } };
    });
  };

  const addDraftSection = () => {
    setDraft((prev) => {
      if (!prev || prev.policy.sections.length >= 20) return prev;
      return {
        ...prev,
        policy: {
          ...prev.policy,
          sections: [
            ...prev.policy.sections,
            {
              id: `sec-${Date.now().toString(36)}`,
              heading: lang === 'bn' ? 'নতুন সেকশন' : 'New Section',
              body: '',
              visible: true,
            },
          ],
        },
      };
    });
  };

  const removeDraftSection = (idx: number) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        policy: {
          ...prev.policy,
          sections: prev.policy.sections.filter((_, i) => i !== idx),
        },
      };
    });
  };

  const handleSaveAsOfficial = async () => {
    if (!draft || !isAdminSignedIn) return;
    setSavingOfficial(true);
    setSaveOfficialError('');
    try {
      const baseSlug = slugifyId(draft.app.packageName || draft.app.name, 'app');
      const existing = apps.find((a) => a.id === baseSlug);
      const fallbackPkg = `com.app.${baseSlug.replace(/[^a-z0-9]/g, '') || 'pending'}`;
      const pkg = draft.app.packageName.trim() || fallbackPkg;

      const savedApp = await saveAppRecord(
        {
          ...draft.app,
          id: baseSlug,
          packageName: pkg,
          status: 'published',
        },
        Boolean(existing),
      );

      await saveAppPolicy({
        ...draft.policy,
        appId: savedApp.id,
        isPublished: true,
      });

      setDraft(null);
      setEditingDraft(false);
      if (onOfficialAppSaved) {
        await onOfficialAppSaved(savedApp.id);
      } else {
        onSelectApp(savedApp.id);
      }
    } catch (err) {
      setSaveOfficialError(
        err instanceof Error ? err.message : 'Failed to save official app and policy.',
      );
    } finally {
      setSavingOfficial(false);
    }
  };

  const coveredHeading = privacy.meta.coveredAppsHeading || t.coveredApps;
  const matrixHeading = privacy.meta.dataMatrixHeading || t.dataHandlingMatrix;
  const permHeading = privacy.meta.permissionsHeading || t.permissionsTitle;
  const sdkHeading = privacy.meta.sdkHeading || t.thirdPartyTitle;
  const deletionHeading = displayDeletionHeading;

  const isDefaultGenHeading =
    !privacy.meta.publicGenHeading ||
    privacy.meta.publicGenHeading === DEFAULT_SITE_PAGES.privacy.meta.publicGenHeading;
  const isDefaultGenSubtitle =
    !privacy.meta.publicGenSubtitle ||
    privacy.meta.publicGenSubtitle === DEFAULT_SITE_PAGES.privacy.meta.publicGenSubtitle;
  const isDefaultGenBtn =
    !privacy.meta.publicGenButtonLabel ||
    privacy.meta.publicGenButtonLabel === DEFAULT_SITE_PAGES.privacy.meta.publicGenButtonLabel;

  const genButtonText =
    lang === 'bn' && isDefaultGenBtn
      ? 'নাম ও বর্ণনা দিয়ে পলিসি বানান'
      : privacy.meta.publicGenButtonLabel || 'Generate Policy';
  const genHeadingText =
    lang === 'bn' && isDefaultGenHeading
      ? 'অ্যাপের নাম ও বর্ণনা থেকে অটো পলিসি পেইজ তৈরি করুন'
      : privacy.meta.publicGenHeading || 'Create Policy from App Description';
  const genSubtitleText =
    lang === 'bn' && isDefaultGenSubtitle
      ? 'অ্যাপ প্লে স্টোরে পাবলিশ করার আগেই নাম ও ফিচারের বর্ণনা দিয়ে সম্পূর্ণ প্রাইভেসি পলিসি রেডি করুন। সাথে সাথেই এডিট, কপি বা HTML ডাউনলোড করতে পারবেন।'
      : privacy.meta.publicGenSubtitle ||
        'Preparing an app before publishing? Enter the app name and what it does to generate a complete privacy policy page right away.';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 md:py-14">
      <div className="pb-8 border-b border-neutral-200 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-teal-700 mb-2">
            {selectedApp?.developerName || brand.meta.developerName || brand.title}
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-neutral-950">
            {displayTitle}
          </h1>
          <p className="mt-3 text-base text-neutral-600 leading-relaxed">
            {displaySubtitle}
          </p>
          <p className="mt-3 text-xs text-neutral-500 tabular-nums">
            {t.lastUpdated}: {displayUpdated}
            {displayJurisdiction ? ` · ${displayJurisdiction}` : ''}
            {loadingPolicy && !isPreviewMode ? ' · Loading...' : ''}
          </p>
        </div>

        {showExportBar && (
          <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
            {!isPreviewMode && (
              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-neutral-300 rounded-md text-xs font-medium text-neutral-800 hover:bg-neutral-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-teal-700" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? t.copied : t.copyLink}
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyPlainText}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-neutral-300 rounded-md text-xs font-medium text-neutral-800 hover:bg-neutral-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedText ? <Check className="w-3.5 h-3.5 text-teal-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedText
                ? lang === 'bn'
                  ? 'কপি হয়েছে'
                  : 'Copied Text'
                : lang === 'bn'
                  ? 'লেখা কপি'
                  : 'Copy Text'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-neutral-300 rounded-md text-xs font-medium text-neutral-800 hover:bg-neutral-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              {t.printPolicy}
            </button>
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-neutral-950 text-white rounded-md text-xs font-medium hover:bg-neutral-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              {t.downloadHtml}
            </button>
          </div>
        )}
      </div>

      {/* Scope Bar: App selector + Public Generator toggle button */}
      {(apps.length > 0 || publicGenEnabled) && (
        <div className="no-print py-4 border-b border-neutral-200 flex flex-col md:flex-row md:items-center gap-3 justify-between">
          {apps.length > 0 ? (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 min-w-0">
              <label
                htmlFor="policy-app-select"
                className="text-sm font-medium text-neutral-700 whitespace-nowrap"
              >
                {t.selectAppPolicy}
              </label>
              <select
                id="policy-app-select"
                value={isPreviewMode ? '' : selectedOfficialApp ? selectedOfficialApp.id : ''}
                onChange={(e) => {
                  setDraft(null);
                  setEditingDraft(false);
                  onSelectApp(e.target.value);
                }}
                className="w-full sm:w-80 px-3 py-2 text-sm bg-white border border-neutral-300 rounded-md text-neutral-900 focus:outline-none focus:border-teal-700 cursor-pointer"
              >
                <option value="">
                  {t.allApps} ({apps.length})
                </option>
                {apps.map((app) => (
                  <option key={app.id} value={app.id}>
                    {app.name} ({app.packageName})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <p className="text-sm text-neutral-600">
              {lang === 'bn'
                ? 'পাবলিশ করার আগেই যেকোনো অ্যাপের নাম ও বর্ণনা দিয়ে পলিসি রেডি করুন।'
                : 'Ready a privacy policy from any app name & description before publishing.'}
            </p>
          )}

          {publicGenEnabled && (
            <button
              type="button"
              onClick={() => {
                setGenOpen((prev) => !prev);
                setGenError('');
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-teal-700 text-white text-sm font-medium rounded-md hover:bg-teal-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>{genButtonText}</span>
              {genOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          )}
        </div>
      )}

      {/* Public App Name + Description Policy Generator Panel */}
      {publicGenEnabled && genOpen && (
        <section className="no-print mt-6 bg-white border border-neutral-200 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="max-w-2xl">
              <h2 className="text-lg font-bold text-neutral-950">{genHeadingText}</h2>
              <p className="text-sm text-neutral-600 mt-1 leading-relaxed">
                {genSubtitleText}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setGenOpen(false)}
              className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded cursor-pointer"
              aria-label="Close generator"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleGenerate} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="pub-gen-name"
                  className="block text-xs font-medium text-neutral-700 mb-1.5"
                >
                  {lang === 'bn' ? 'অ্যাপের নাম *' : 'App Name *'}
                </label>
                <input
                  id="pub-gen-name"
                  type="text"
                  required
                  maxLength={120}
                  value={genAppName}
                  onChange={(e) => setGenAppName(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: Smart Budget Tracker' : 'e.g. Smart Budget Tracker'}
                  className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label
                  htmlFor="pub-gen-lang"
                  className="block text-xs font-medium text-neutral-700 mb-1.5"
                >
                  {lang === 'bn' ? 'পলিসির ভাষা' : 'Policy Language'}
                </label>
                <select
                  id="pub-gen-lang"
                  value={genLang}
                  onChange={(e) => setGenLang(e.target.value === 'bn' ? 'bn' : 'en')}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 cursor-pointer"
                >
                  <option value="en">English</option>
                  <option value="bn">বাংলা (Bengali)</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="pub-gen-desc"
                className="block text-xs font-medium text-neutral-700 mb-1.5"
              >
                {lang === 'bn'
                  ? 'অ্যাপের বর্ণনা ও ফিচারসমূহ *'
                  : 'App Description & Features *'}
              </label>
              <textarea
                id="pub-gen-desc"
                rows={4}
                required
                maxLength={4500}
                value={genDescription}
                onChange={(e) => setGenDescription(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? 'অ্যাপটি কী কাজ করে, কী কী পারমিশন লাগতে পারে, লগইন/ইন্টারনেট/বিজ্ঞাপন/লোকেশন বা ক্যামেরা ব্যবহার করে কি না—সংক্ষেপে লিখুন।'
                    : 'Briefly describe what your app does, whether users sign in, what permissions it uses (camera, location, notifications, files), and if it stores data locally or in the cloud...'
                }
                className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 resize-y"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="pub-gen-pkg"
                  className="block text-xs font-medium text-neutral-700 mb-1.5"
                >
                  {lang === 'bn' ? 'প্যাকেজ আইডি (ঐচ্ছিক)' : 'Package ID (optional)'}
                </label>
                <input
                  id="pub-gen-pkg"
                  type="text"
                  maxLength={150}
                  value={genPackageName}
                  onChange={(e) => setGenPackageName(e.target.value)}
                  placeholder="com.example.myapp"
                  className="w-full px-3.5 py-2 text-sm font-mono border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label
                  htmlFor="pub-gen-dev"
                  className="block text-xs font-medium text-neutral-700 mb-1.5"
                >
                  {lang === 'bn' ? 'ডেভেলপারের নাম (ঐচ্ছিক)' : 'Developer Name (optional)'}
                </label>
                <input
                  id="pub-gen-dev"
                  type="text"
                  maxLength={120}
                  value={genDeveloperName}
                  onChange={(e) => setGenDeveloperName(e.target.value)}
                  placeholder={brand.meta.developerName || 'Your studio or name'}
                  className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label
                  htmlFor="pub-gen-cat"
                  className="block text-xs font-medium text-neutral-700 mb-1.5"
                >
                  {lang === 'bn' ? 'ক্যাটাগরি' : 'Category'}
                </label>
                <select
                  id="pub-gen-cat"
                  value={genCategory}
                  onChange={(e) => setGenCategory(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 cursor-pointer"
                >
                  {CATEGORY_OPTIONS.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
              <div className="flex flex-wrap items-center gap-5">
                <label className="inline-flex items-center gap-2 text-sm text-neutral-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={genHasAds}
                    onChange={(e) => setGenHasAds(e.target.checked)}
                    className="w-4 h-4 accent-teal-700"
                  />
                  <span>{lang === 'bn' ? 'বিজ্ঞাপন থাকবে (Ads)' : 'Contains Ads'}</span>
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-neutral-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={genHasIap}
                    onChange={(e) => setGenHasIap(e.target.checked)}
                    className="w-4 h-4 accent-teal-700"
                  />
                  <span>{lang === 'bn' ? 'ইন-অ্যাপ পারচেস থাকবে' : 'In-App Purchases'}</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={generating}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-neutral-950 text-white text-sm font-medium rounded-md hover:bg-neutral-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {lang === 'bn' ? 'পলিসি তৈরি হচ্ছে...' : 'Generating policy...'}
                  </>
                ) : (
                  <>
                    <FilePlus2 className="w-4 h-4" />
                    {lang === 'bn' ? 'সম্পূর্ণ পলিসি তৈরি করুন' : 'Generate Complete Policy'}
                  </>
                )}
              </button>
            </div>

            {genError && (
              <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-4 py-2.5">
                {genError}
              </p>
            )}
          </form>
        </section>
      )}

      {/* Helpful empty-apps callout when generator is enabled & closed */}
      {publicGenEnabled && !genOpen && !isPreviewMode && apps.length === 0 && (
        <div className="no-print mt-6 bg-white border border-neutral-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-neutral-950">{genHeadingText}</p>
            <p className="text-xs text-neutral-600 mt-0.5">{genSubtitleText}</p>
          </div>
          <button
            type="button"
            onClick={() => setGenOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            {genButtonText}
          </button>
        </div>
      )}

      {/* Active Draft Preview Banner */}
      {isPreviewMode && draft && (
        <div className="no-print mt-6 bg-teal-50/70 border border-teal-200 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-teal-950">
                {lang === 'bn'
                  ? `“${draft.app.name}” অ্যাপের জন্য তৈরি করা প্রিভিউ`
                  : `Generated preview for “${draft.app.name}”`}
              </p>
              <p className="text-xs text-teal-900/80 mt-0.5">
                {lang === 'bn'
                  ? 'এটি এখন শুধু আপনার ব্রাউজারে দেখাচ্ছে। নিচের যেকোনো লেখা এডিট, কপি, প্রিন্ট বা HTML ডাউনলোড করতে পারবেন।'
                  : 'This draft is displayed privately in your browser. Edit any text, copy, print, or download standalone HTML for Google Play Console.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setEditingDraft((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-teal-300 text-teal-900 rounded-md text-xs font-medium hover:bg-teal-100/60 cursor-pointer whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" />
                {editingDraft
                  ? lang === 'bn'
                    ? 'এডিট শেষ করুন'
                    : 'Done Editing'
                  : lang === 'bn'
                    ? 'লেখা এডিট করুন'
                    : 'Edit Text'}
              </button>
              {isAdminSignedIn && (
                <button
                  type="button"
                  onClick={handleSaveAsOfficial}
                  disabled={savingOfficial}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-teal-700 text-white rounded-md text-xs font-medium hover:bg-teal-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {savingOfficial ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  {lang === 'bn'
                    ? 'অফিসিয়াল অ্যাপ হিসেবে সেভ করুন'
                    : 'Save as Official App & Policy'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setDraft(null);
                  setEditingDraft(false);
                  setSaveOfficialError('');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-neutral-300 text-neutral-700 rounded-md text-xs font-medium hover:bg-neutral-50 cursor-pointer whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" />
                {lang === 'bn' ? 'বাতিল' : 'Clear'}
              </button>
            </div>
          </div>
          {saveOfficialError && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
              {saveOfficialError}
            </p>
          )}
        </div>
      )}

      {/* Inline Draft Editor */}
      {isPreviewMode && draft && editingDraft && (
        <section className="no-print mt-5 bg-white border border-neutral-200 rounded-xl p-5 sm:p-6 space-y-5">
          <h2 className="text-base font-bold text-neutral-950">
            {lang === 'bn' ? 'জেনারেট হওয়া পলিসি কাস্টমাইজ করুন' : 'Customize Generated Policy Text'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                {lang === 'bn' ? 'পেইজ শিরোনাম' : 'Title'}
              </label>
              <input
                type="text"
                maxLength={200}
                value={draft.policy.title}
                onChange={(e) => patchDraftPolicy({ title: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                {lang === 'bn' ? 'সাবটাইটেল' : 'Subtitle'}
              </label>
              <input
                type="text"
                maxLength={600}
                value={draft.policy.subtitle}
                onChange={(e) => patchDraftPolicy({ subtitle: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                {lang === 'bn' ? 'ভূমিকা (Intro)' : 'Intro Paragraph'}
              </label>
              <textarea
                rows={3}
                maxLength={4000}
                value={draft.policy.intro}
                onChange={(e) => patchDraftPolicy({ intro: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 resize-y"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                {lang === 'bn' ? 'ডাটা ডিলিট বক্সের শিরোনাম' : 'Deletion Box Heading'}
              </label>
              <input
                type="text"
                maxLength={200}
                value={draft.policy.deletionHeading}
                onChange={(e) => patchDraftPolicy({ deletionHeading: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                {lang === 'bn' ? 'Jurisdiction' : 'Jurisdiction'}
              </label>
              <input
                type="text"
                maxLength={160}
                value={draft.policy.jurisdiction}
                onChange={(e) => patchDraftPolicy({ jurisdiction: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                {lang === 'bn' ? 'ডাটা ডিলিট বিবরণ' : 'Deletion Summary'}
              </label>
              <textarea
                rows={2}
                maxLength={2000}
                value={draft.policy.deletionSummary}
                onChange={(e) => patchDraftPolicy({ deletionSummary: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 resize-y"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-neutral-100 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-neutral-900">
                {lang === 'bn' ? 'সেকশনসমূহ' : 'Sections'} ({draft.policy.sections.length})
              </h3>
              <button
                type="button"
                onClick={addDraftSection}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-neutral-900 text-white text-xs font-medium rounded-md hover:bg-neutral-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {lang === 'bn' ? 'সেকশন যোগ করুন' : 'Add Section'}
              </button>
            </div>
            {draft.policy.sections.map((sec, idx) => (
              <div
                key={sec.id}
                className="border border-neutral-200 bg-neutral-50/70 rounded-lg p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-neutral-500">#{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() => removeDraftSection(idx)}
                    className="p-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                    aria-label="Delete section"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  maxLength={200}
                  value={sec.heading}
                  onChange={(e) => updateDraftSection(idx, { heading: e.target.value })}
                  className="w-full px-3 py-1.5 text-sm font-medium bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
                <textarea
                  rows={3}
                  maxLength={3000}
                  value={sec.body}
                  onChange={(e) => updateDraftSection(idx, { body: e.target.value })}
                  className="w-full px-3 py-1.5 text-sm bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 resize-y"
                />
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 mt-10">
        <aside className="no-print lg:col-span-3">
          <div className="lg:sticky lg:top-24 space-y-1.5 text-sm">
            <p className="text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-3">
              {t.tableOfContents}
            </p>
            {showAppsSection && coveredApps.length > 0 && (
              <a href="#covered-apps" className="block py-1 text-neutral-600 hover:text-neutral-950 transition-colors">
                {coveredHeading}
              </a>
            )}
            {showMatrix && coveredApps.length > 0 && (
              <a href="#data-matrix" className="block py-1 text-neutral-600 hover:text-neutral-950 transition-colors">
                {matrixHeading}
              </a>
            )}
            {showPermissions && activePermissionIds.length > 0 && (
              <a href="#permissions" className="block py-1 text-neutral-600 hover:text-neutral-950 transition-colors">
                {permHeading}
              </a>
            )}
            {showSdks && activeSdkIds.length > 0 && (
              <a href="#third-party" className="block py-1 text-neutral-600 hover:text-neutral-950 transition-colors">
                {sdkHeading}
              </a>
            )}
            {visibleSections.map((sec) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                className="block py-1 text-neutral-600 hover:text-neutral-950 transition-colors truncate"
              >
                {sec.heading}
              </a>
            ))}
            {showDeletionBox && (
              <a href="#data-deletion" className="block py-1 text-neutral-600 hover:text-neutral-950 transition-colors">
                {deletionHeading}
              </a>
            )}
          </div>
        </aside>

        <article className="lg:col-span-9 space-y-12 max-w-3xl">
          <p className="text-base text-neutral-700 leading-relaxed whitespace-pre-line">
            {displayIntro}
          </p>

          {showAppsSection && coveredApps.length > 0 && (
            <section id="covered-apps" className="scroll-mt-24">
              <h2 className="text-xl font-bold text-neutral-950 mb-4">{coveredHeading}</h2>
              <div className="divide-y divide-neutral-200 border-t border-b border-neutral-200">
                {coveredApps.map((app) => (
                  <div key={app.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <AppIcon name={app.name} iconUrl={app.iconUrl} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-neutral-950 truncate">{app.name}</p>
                        <p className="text-xs font-mono text-neutral-500 truncate">{app.packageName}</p>
                        <p className="text-xs text-neutral-500 mt-0.5">
                          {app.category} · {app.targetAudience}
                          {app.hasAds ? ` · ${t.containsAds}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0 no-print">
                      {!selectedApp && (
                        <button
                          type="button"
                          onClick={() => onSelectApp(app.id)}
                          className="text-xs font-medium text-teal-700 hover:underline cursor-pointer whitespace-nowrap"
                        >
                          {t.viewAppPolicy}
                        </button>
                      )}
                      {app.playStoreUrl && (
                        <a
                          href={app.playStoreUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-xs font-medium text-neutral-600 hover:text-neutral-950 whitespace-nowrap"
                        >
                          {t.openPlayStore}
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {showMatrix && coveredApps.length > 0 && (
            <section id="data-matrix" className="scroll-mt-24">
              <h2 className="text-xl font-bold text-neutral-950 mb-4">{matrixHeading}</h2>
              <div className="space-y-4">
                {coveredApps.map((app) => {
                  const dataLabels = app.collectsNoData
                    ? [t.collectsNoData]
                    : app.dataCategories.map((id) => {
                        const item = DATA_CATEGORIES.find((c) => c.id === id);
                        return lang === 'bn' ? item?.labelBn || id : item?.label || id;
                      });
                  const purposeLabels = app.dataUsagePurposes.map((id) => {
                    const item = DATA_PURPOSES.find((p) => p.id === id);
                    return lang === 'bn' ? item?.labelBn || id : item?.label || id;
                  });

                  return (
                    <div key={app.id} className="bg-white border border-neutral-200 rounded-lg p-5 sm:p-6">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-neutral-100">
                        <h3 className="text-base font-semibold text-neutral-950">{app.name}</h3>
                        {app.packageName && (
                          <span className="text-xs font-mono text-neutral-500">{app.packageName}</span>
                        )}
                      </div>

                      <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 text-sm">
                        <div>
                          <dt className="text-xs font-medium text-neutral-500 mb-1">
                            {lang === 'bn' ? 'সংগৃহীত ডাটা' : 'Data Collected'}
                          </dt>
                          <dd className="text-neutral-800 leading-relaxed">
                            {dataLabels.length > 0 ? dataLabels.join(', ') : t.collectsNoData}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs font-medium text-neutral-500 mb-1">
                            {lang === 'bn' ? 'ব্যবহারের উদ্দেশ্য' : 'Purpose of Processing'}
                          </dt>
                          <dd className="text-neutral-800 leading-relaxed">
                            {purposeLabels.length > 0 ? purposeLabels.join(', ') : '—'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs font-medium text-neutral-500 mb-1">
                            {lang === 'bn' ? 'নিরাপত্তা ব্যবস্থা' : 'Security & Flags'}
                          </dt>
                          <dd className="text-neutral-800">
                            {app.dataEncryptedInTransit ? 'Encrypted in transit (HTTPS/TLS)' : 'Local / standard'}
                            {' · '}
                            {app.hasAds ? 'Contains ads' : 'No ads'}
                            {app.hasInAppPurchases ? ' · In-app purchases' : ''}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs font-medium text-neutral-500 mb-1">
                            {lang === 'bn' ? 'ডাটা সংরক্ষণের সময়কাল' : 'Retention Period'}
                          </dt>
                          <dd className="text-neutral-800">
                            {app.dataRetentionPeriod || 'Retained only while needed for core functionality.'}
                          </dd>
                        </div>
                      </dl>

                      {app.dataDeletionInfo && (
                        <div className="mt-4 pt-3 border-t border-neutral-100 text-sm text-neutral-700 leading-relaxed">
                          <span className="font-medium text-neutral-950">
                            {lang === 'bn' ? 'ডাটা মুছে ফেলার নিয়ম: ' : 'Deletion Instructions: '}
                          </span>
                          {app.dataDeletionInfo}
                        </div>
                      )}

                      {app.customPolicyAddendum && (
                        <div className="mt-3 text-sm text-neutral-700 leading-relaxed">
                          <span className="font-medium text-neutral-950">
                            {lang === 'bn' ? 'অতিরিক্ত নোট: ' : 'App-Specific Clause: '}
                          </span>
                          {app.customPolicyAddendum}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {showPermissions && activePermissionIds.length > 0 && (
            <section id="permissions" className="scroll-mt-24">
              <h2 className="text-xl font-bold text-neutral-950 mb-4">{permHeading}</h2>
              <div className="overflow-x-auto border border-neutral-200 rounded-lg bg-white">
                <table className="w-full text-sm text-left border-collapse">
                  <thead className="bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                    <tr>
                      <th className="py-3 px-4">Permission</th>
                      <th className="py-3 px-4">Purpose</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {activePermissionIds.map((permId) => {
                      const info = ANDROID_PERMISSIONS.find((p) => p.id === permId);
                      return (
                        <tr key={permId}>
                          <td className="py-3 px-4 font-mono text-xs text-neutral-900 whitespace-nowrap">
                            {info?.label || permId}
                          </td>
                          <td className="py-3 px-4 text-neutral-600">
                            {info?.description || 'Used strictly for stated app functionality.'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {showSdks && activeSdkIds.length > 0 && (
            <section id="third-party" className="scroll-mt-24">
              <h2 className="text-xl font-bold text-neutral-950 mb-4">{sdkHeading}</h2>
              <div className="divide-y divide-neutral-200 border-t border-b border-neutral-200">
                {activeSdkIds.map((sdkId) => {
                  const sdk = THIRD_PARTY_SDKS.find((s) => s.id === sdkId);
                  return (
                    <div key={sdkId} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-neutral-950">{sdk?.label || sdkId}</p>
                        <p className="text-xs text-neutral-600 mt-0.5">{sdk?.description || 'External service integration.'}</p>
                      </div>
                      {sdk?.policyUrl && (
                        <a
                          href={sdk.policyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-xs font-medium text-teal-700 hover:underline whitespace-nowrap shrink-0"
                        >
                          Provider Policy
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <div className="space-y-8 pt-2">
            {visibleSections.map((sec) => (
              <section key={sec.id} id={sec.id} className="scroll-mt-24">
                <h2 className="text-xl font-bold text-neutral-950 mb-2.5">{sec.heading}</h2>
                <p className="text-neutral-700 leading-relaxed whitespace-pre-line">{sec.body}</p>
              </section>
            ))}
          </div>

          {showDeletionBox && (
            <section id="data-deletion" className="scroll-mt-24 bg-white border border-neutral-200 rounded-lg p-6 sm:p-8">
              <div className="flex items-center gap-2.5 mb-3">
                <ShieldCheck className="w-5 h-5 text-teal-700" />
                <h2 className="text-lg font-bold text-neutral-950">{deletionHeading}</h2>
              </div>
              <p className="text-sm text-neutral-700 leading-relaxed whitespace-pre-line">
                {displayDeletionSummary}
              </p>
              {contactEmail && (
                <p className="text-sm text-neutral-700 mt-3">
                  {t.supportEmail}:{' '}
                  <a href={`mailto:${contactEmail}`} className="text-teal-700 font-medium hover:underline">
                    {contactEmail}
                  </a>
                </p>
              )}
              <div className="no-print mt-5">
                <button
                  type="button"
                  onClick={() => onNavigate('contact', selectedApp?.packageName)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-950 text-white text-sm font-medium rounded-md hover:bg-neutral-800 transition-colors cursor-pointer"
                >
                  {privacy.meta.deletionButtonLabel || t.requestDeletionBtn}
                </button>
              </div>
            </section>
          )}
        </article>
      </div>
    </div>
  );
}

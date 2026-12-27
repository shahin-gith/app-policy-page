import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FilePlus2,
  Link2,
  Loader2,
  Pencil,
  PenLine,
  Plus,
  Printer,
  Save,
  Share2,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { DEFAULT_SITE_PAGES, TODAY_ISO } from '../defaults';
import { UI_TEXT } from '../i18n';
import {
  createSharedPolicy,
  fetchAppPolicy,
  fetchReferenceAppPreview,
  fetchSharedPolicyById,
  generatePublicAppPolicy,
  ReferenceAppPreview,
  saveAppPolicy,
  saveAppRecord,
  slugifyId,
  splitTextIntoPolicyContent,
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
  SharedPolicyRecord,
  SitePageData,
  THIRD_PARTY_SDKS,
} from '../types';
import { AppIcon } from './AppIcon';

interface PolicyPageProps {
  brand: SitePageData;
  privacy: SitePageData;
  apps: AppRecord[];
  selectedAppSlug: string;
  shareSlug?: string;
  lang: Language;
  isAdminSignedIn?: boolean;
  onSelectApp: (slug: string) => void;
  onSelectShare?: (shareId: string) => void;
  onNavigate: (route: PageRoute, appSlug?: string) => void;
  onOfficialAppSaved?: (appSlug: string) => void | Promise<void>;
}

interface GeneratedDraft {
  app: AppRecord;
  policy: AppPolicyData;
  referenceUrl: string;
  customSlug?: string;
}

type BuilderMode = 'none' | 'manual' | 'auto';

const CATEGORY_OPTIONS = APP_CATEGORIES.filter((c) => c !== 'All');

function sharedRecordToVirtual(rec: SharedPolicyRecord): { app: AppRecord; policy: AppPolicyData } {
  return {
    app: {
      id: rec.id,
      name: rec.appName,
      packageName: rec.packageName,
      playStoreUrl: '',
      developerName: rec.developerName,
      category: rec.category,
      shortDescription: rec.shortDescription,
      fullDescription: rec.shortDescription,
      iconUrl: '',
      bannerUrl: '',
      screenshots: [],
      features: [],
      rating: '',
      installs: '',
      version: '1.0',
      status: 'published',
      supportEmail: '',
      effectiveDate: rec.lastUpdated,
      collectsNoData: rec.collectsNoData,
      dataCategories: rec.dataCategories,
      dataUsagePurposes: rec.dataUsagePurposes,
      permissions: rec.permissions,
      thirdPartySdks: rec.thirdPartySdks,
      dataEncryptedInTransit: rec.dataEncryptedInTransit,
      userCanRequestDeletion: rec.userCanRequestDeletion,
      dataDeletionInfo: rec.dataDeletionInfo,
      dataRetentionPeriod: rec.dataRetentionPeriod,
      childrenPrivacyNote: rec.childrenPrivacyNote,
      targetAudience: rec.targetAudience,
      hasAds: rec.hasAds,
      hasInAppPurchases: rec.hasInAppPurchases,
      customPolicyAddendum: rec.customPolicyAddendum,
    },
    policy: {
      appId: rec.id,
      title: rec.title,
      subtitle: rec.subtitle,
      intro: rec.intro,
      lastUpdated: rec.lastUpdated,
      jurisdiction: rec.jurisdiction,
      showDataMatrix: true,
      showPermissionsTable: true,
      showSdkDirectory: true,
      showDeletionBox: true,
      deletionHeading: rec.deletionHeading,
      deletionSummary: rec.deletionSummary,
      sections: rec.sections,
      isPublished: true,
      isGenerated: true,
    },
  };
}

function buildShareUrl(shareId: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set('page', 'policy');
  url.searchParams.set('share', shareId);
  url.searchParams.delete('app');
  url.searchParams.delete('item');
  return url.toString();
}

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
  shareSlug = '',
  lang,
  isAdminSignedIn = false,
  onSelectApp,
  onSelectShare,
  onNavigate,
  onOfficialAppSaved,
}: PolicyPageProps) {
  const t = UI_TEXT[lang];
  const [copied, setCopied] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [appPolicy, setAppPolicy] = useState<AppPolicyData | null>(null);
  const [loadingPolicy, setLoadingPolicy] = useState(false);

  // Shared policy loaded via ?page=policy&share=<id>
  const [sharedRecord, setSharedRecord] = useState<SharedPolicyRecord | null>(null);
  const [loadingShare, setLoadingShare] = useState(Boolean(shareSlug));
  const [shareNotFound, setShareNotFound] = useState(false);

  // Public generator & direct custom policy builder state
  const publicGenEnabled = privacy.meta.enablePublicGenerator !== 'false';
  const canCreatePolicies = publicGenEnabled || isAdminSignedIn;
  const [builderMode, setBuilderMode] = useState<BuilderMode>('none');
  const [showTopicInputs, setShowTopicInputs] = useState(true);

  // Direct Write-Your-Own Policy state (100% Firestore, zero /api/* dependency)
  const [manualAppName, setManualAppName] = useState('');
  const [manualSlug, setManualSlug] = useState('');
  const [manualPackageName, setManualPackageName] = useState('');
  const [manualDeveloperName, setManualDeveloperName] = useState('');
  const [manualCategory, setManualCategory] = useState('Utilities');
  const [manualTitle, setManualTitle] = useState('');
  const [manualSubtitle, setManualSubtitle] = useState('');
  const [manualLastUpdated, setManualLastUpdated] = useState(TODAY_ISO);
  const [manualPasteMode, setManualPasteMode] = useState(true);
  const [manualFullText, setManualFullText] = useState('');
  const [manualIntro, setManualIntro] = useState('');
  const [manualSections, setManualSections] = useState<PageSection[]>([]);
  const [manualDeletionHeading, setManualDeletionHeading] = useState(
    'Data Retention & Deletion Requests',
  );
  const [manualDeletionSummary, setManualDeletionSummary] = useState('');
  const [manualCreating, setManualCreating] = useState(false);
  const [manualError, setManualError] = useState('');

  // Own app identity (Auto Generator)
  const [genAppName, setGenAppName] = useState('');
  const [genPackageName, setGenPackageName] = useState('');
  const [genDeveloperName, setGenDeveloperName] = useState('');
  const [genCategory, setGenCategory] = useState('Utilities');
  const [genLang, setGenLang] = useState<'en' | 'bn'>(lang === 'bn' ? 'bn' : 'en');
  const [genDescription, setGenDescription] = useState('');

  // Reference Play Store app URL (for inspiration ONLY)
  const [genRefUrl, setGenRefUrl] = useState('');
  const [refPreview, setRefPreview] = useState<ReferenceAppPreview | null>(null);
  const [fetchingRef, setFetchingRef] = useState(false);
  const [refError, setRefError] = useState('');

  // Per-policy-topic user disclosures
  const [genCollectsNoData, setGenCollectsNoData] = useState(false);
  const [genDataCategories, setGenDataCategories] = useState<string[]>([]);
  const [genDataPurposes, setGenDataPurposes] = useState<string[]>(['app_functionality']);
  const [genPermissions, setGenPermissions] = useState<string[]>([]);
  const [genSdks, setGenSdks] = useState<string[]>([]);
  const [genHasAds, setGenHasAds] = useState(false);
  const [genHasIap, setGenHasIap] = useState(false);
  const [genEncrypted, setGenEncrypted] = useState(true);
  const [genCanDelete, setGenCanDelete] = useState(true);
  const [genRetention, setGenRetention] = useState('');
  const [genDeletionInfo, setGenDeletionInfo] = useState('');
  const [genAudience, setGenAudience] = useState('13+ General Audience');
  const [genChildrenNote, setGenChildrenNote] = useState('');
  const [genCustomNote, setGenCustomNote] = useState('');

  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');

  // Demo preview state -> Create Shareable Page
  const [draft, setDraft] = useState<GeneratedDraft | null>(null);
  const [editingDraft, setEditingDraft] = useState(false);
  const [creatingShare, setCreatingShare] = useState(false);
  const [createdShareUrl, setCreatedShareUrl] = useState('');
  const [createdShareId, setCreatedShareId] = useState('');
  const [shareError, setShareError] = useState('');
  const [savingOfficial, setSavingOfficial] = useState(false);
  const [saveOfficialError, setSaveOfficialError] = useState('');

  useEffect(() => {
    if (!genAppName && !genDescription && !genRefUrl) {
      setGenLang(lang === 'bn' ? 'bn' : 'en');
    }
  }, [lang, genAppName, genDescription, genRefUrl]);

  useEffect(() => {
    if (!canCreatePolicies) {
      setBuilderMode('none');
      setDraft(null);
      setEditingDraft(false);
    }
  }, [canCreatePolicies]);

  // Load shared policy by ?share=<id>
  useEffect(() => {
    if (!shareSlug) {
      setSharedRecord(null);
      setShareNotFound(false);
      setLoadingShare(false);
      return;
    }
    let cancelled = false;
    setLoadingShare(true);
    setShareNotFound(false);
    fetchSharedPolicyById(shareSlug)
      .then((found) => {
        if (cancelled) return;
        if (found) {
          setSharedRecord(found);
          setShareNotFound(false);
        } else {
          setSharedRecord(null);
          setShareNotFound(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingShare(false);
      });
    return () => {
      cancelled = true;
    };
  }, [shareSlug]);

  const selectedOfficialApp = useMemo(() => {
    if (!selectedAppSlug || shareSlug) return null;
    return (
      apps.find(
        (a) => a.id === selectedAppSlug || a.packageName === selectedAppSlug,
      ) || null
    );
  }, [apps, selectedAppSlug, shareSlug]);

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

  const isPreviewMode = Boolean(draft && canCreatePolicies);
  const isSharedView = !isPreviewMode && Boolean(sharedRecord);
  const sharedVirtual = useMemo(
    () => (sharedRecord ? sharedRecordToVirtual(sharedRecord) : null),
    [sharedRecord],
  );

  const selectedApp = isPreviewMode
    ? draft!.app
    : isSharedView && sharedVirtual
      ? sharedVirtual.app
      : selectedOfficialApp;

  const activePolicy = isPreviewMode
    ? draft!.policy
    : isSharedView && sharedVirtual
      ? sharedVirtual.policy
      : selectedOfficialApp
        ? appPolicy
        : null;

  const hasAppDisclosures = Boolean(
    selectedApp &&
      (selectedApp.collectsNoData ||
        selectedApp.dataCategories.length > 0 ||
        selectedApp.dataUsagePurposes.length > 0 ||
        selectedApp.dataRetentionPeriod ||
        selectedApp.dataDeletionInfo ||
        selectedApp.customPolicyAddendum),
  );

  const coveredApps = selectedApp ? [selectedApp] : apps;
  const showAppsSection = isPreviewMode || isSharedView ? false : privacy.meta.autoIncludeApps !== 'false';
  const showMatrix =
    (isPreviewMode || isSharedView ? hasAppDisclosures : true) &&
    (activePolicy ? activePolicy.showDataMatrix : privacy.meta.showDataMatrix !== 'false');
  const showPermissions = activePolicy
    ? activePolicy.showPermissionsTable
    : privacy.meta.showPermissionsTable !== 'false';
  const showSdks = activePolicy
    ? activePolicy.showSdkDirectory
    : privacy.meta.showSdkDirectory !== 'false';
  const showExportBar = privacy.meta.showExportBar !== 'false';
  const rawShowDeletionBox = activePolicy
    ? activePolicy.showDeletionBox
    : privacy.meta.showDeletionBox !== 'false';
  const showDeletionBox =
    rawShowDeletionBox &&
    (isPreviewMode || isSharedView
      ? Boolean((activePolicy?.deletionSummary || '').trim())
      : true);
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
    !isPreviewMode && !isSharedView && showEmail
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

  const toggleId = (
    list: string[],
    setter: (next: string[]) => void,
    id: string,
  ) => {
    setter(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  };

  const handleCopyUrl = async () => {
    const url = new URL(window.location.href);
    url.searchParams.set('page', 'policy');
    if (isSharedView && sharedRecord) {
      url.searchParams.set('share', sharedRecord.id);
      url.searchParams.delete('app');
    } else if (!isPreviewMode && selectedOfficialApp) {
      url.searchParams.set('app', selectedOfficialApp.id);
      url.searchParams.delete('share');
    } else {
      url.searchParams.delete('app');
      url.searchParams.delete('share');
    }
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleCopyShareLink = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      setCopiedShareLink(true);
      setTimeout(() => setCopiedShareLink(false), 2200);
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
      apps: isPreviewMode && draft ? [draft.app] : isSharedView && sharedVirtual ? [sharedVirtual.app] : apps,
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

  const handleFetchReference = async () => {
    const url = genRefUrl.trim();
    if (!url) {
      setRefError(
        lang === 'bn'
          ? 'রেফারেন্স গুগল প্লে স্টোর লিংক বা প্যাকেজ আইডি দিন।'
          : 'Paste a Google Play Store link or package ID first.',
      );
      return;
    }
    setFetchingRef(true);
    setRefError('');
    try {
      const info = await fetchReferenceAppPreview(url);
      setRefPreview(info);
      setGenRefUrl(info.canonicalUrl || url);
      if (info.category && CATEGORY_OPTIONS.includes(info.category)) {
        setGenCategory(info.category);
      }
      if (info.hasAds) setGenHasAds(true);
      if (info.hasInAppPurchases) setGenHasIap(true);
    } catch (err) {
      setRefPreview(null);
      setRefError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'রেফারেন্স লিংকটি পড়া যায়নি।'
            : 'Could not read that reference Play Store link.',
      );
    } finally {
      setFetchingRef(false);
    }
  };

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = genAppName.trim();
    const cleanDesc = genDescription.trim();
    const cleanRef = genRefUrl.trim();

    if (!cleanName) {
      setGenError(
        lang === 'bn' ? 'দয়া করে আপনার অ্যাপের নাম লিখুন।' : 'Please enter your app name.',
      );
      return;
    }
    if (cleanDesc.length < 10 && !cleanRef) {
      setGenError(
        lang === 'bn'
          ? 'অ্যাপের সংক্ষিপ্ত বর্ণনা লিখুন অথবা একটি রেফারেন্স প্লে স্টোর লিংক দিন।'
          : 'Please describe your app or paste a reference Play Store link.',
      );
      return;
    }

    setGenerating(true);
    setGenError('');
    setShareError('');
    setSaveOfficialError('');
    setCreatedShareUrl('');
    setCreatedShareId('');

    try {
      const result = await generatePublicAppPolicy({
        appName: cleanName,
        description: cleanDesc,
        packageName: genPackageName.trim(),
        developerName: genDeveloperName.trim() || brand.meta.developerName || '',
        category: genCategory,
        referenceUrl: cleanRef,
        collectsNoData: genCollectsNoData,
        dataCategories: genCollectsNoData ? [] : genDataCategories,
        dataUsagePurposes: genDataPurposes,
        permissions: genPermissions,
        thirdPartySdks: genSdks,
        dataEncryptedInTransit: genEncrypted,
        userCanRequestDeletion: genCanDelete,
        dataRetentionPeriod: genRetention.trim(),
        dataDeletionInfo: genDeletionInfo.trim(),
        targetAudience: genAudience.trim(),
        childrenPrivacyNote: genChildrenNote.trim(),
        customPolicyAddendum: genCustomNote.trim(),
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

      setDraft({
        app: virtualApp,
        policy: virtualPolicy,
        referenceUrl: result.referenceInfo?.canonicalUrl || '',
      });
      setEditingDraft(false);
      setBuilderMode('none');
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

  const handleCreateShareablePage = async () => {
    if (!draft) return;
    setCreatingShare(true);
    setShareError('');
    try {
      const saved = await createSharedPolicy(
        {
          appName: draft.app.name,
          packageName: draft.app.packageName,
          developerName: draft.app.developerName,
          category: draft.app.category,
          referenceUrl: draft.referenceUrl,
          shortDescription: draft.app.shortDescription,
          collectsNoData: draft.app.collectsNoData,
          dataCategories: draft.app.dataCategories,
          dataUsagePurposes: draft.app.dataUsagePurposes,
          permissions: draft.app.permissions,
          thirdPartySdks: draft.app.thirdPartySdks,
          dataEncryptedInTransit: draft.app.dataEncryptedInTransit,
          userCanRequestDeletion: draft.app.userCanRequestDeletion,
          dataRetentionPeriod: draft.app.dataRetentionPeriod,
          dataDeletionInfo: draft.app.dataDeletionInfo,
          childrenPrivacyNote: draft.app.childrenPrivacyNote,
          targetAudience: draft.app.targetAudience,
          hasAds: draft.app.hasAds,
          hasInAppPurchases: draft.app.hasInAppPurchases,
          customPolicyAddendum: draft.app.customPolicyAddendum,
          title: draft.policy.title,
          subtitle: draft.policy.subtitle,
          intro: draft.policy.intro,
          lastUpdated: draft.policy.lastUpdated,
          jurisdiction: draft.policy.jurisdiction,
          deletionHeading: draft.policy.deletionHeading,
          deletionSummary: draft.policy.deletionSummary,
          sections: draft.policy.sections,
        },
        isAdminSignedIn,
        draft.customSlug,
      );
      const url = buildShareUrl(saved.id);
      setCreatedShareId(saved.id);
      setCreatedShareUrl(url);
      setEditingDraft(false);
    } catch (err) {
      setShareError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'শেয়ারযোগ্য পেইজ তৈরি করা যায়নি।'
            : 'Could not create shareable page right now.',
      );
    } finally {
      setCreatingShare(false);
    }
  };

  const patchDraftPolicy = (patch: Partial<AppPolicyData>) => {
    setCreatedShareUrl('');
    setCreatedShareId('');
    setDraft((prev) =>
      prev ? { ...prev, policy: { ...prev.policy, ...patch } } : prev,
    );
  };

  const updateDraftSection = (idx: number, patch: Partial<PageSection>) => {
    setCreatedShareUrl('');
    setCreatedShareId('');
    setDraft((prev) => {
      if (!prev) return prev;
      const next = [...prev.policy.sections];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, policy: { ...prev.policy, sections: next } };
    });
  };

  const addDraftSection = () => {
    setCreatedShareUrl('');
    setCreatedShareId('');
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
    setCreatedShareUrl('');
    setCreatedShareId('');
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

  const manualSlugPreview = manualSlug
    ? slugifyId(manualSlug, 'policy')
    : manualAppName || manualPackageName
      ? slugifyId(manualPackageName || manualAppName, 'policy')
      : 'your-app-name';

  const addManualSection = () => {
    if (manualSections.length >= 20) return;
    setManualSections((prev) => [
      ...prev,
      {
        id: `sec-${Date.now().toString(36)}`,
        heading: '',
        body: '',
        visible: true,
      },
    ]);
  };

  const buildManualDraft = (): GeneratedDraft | null => {
    const cleanName = manualAppName.trim();
    if (!cleanName) {
      setManualError(
        lang === 'bn' ? 'দয়া করে আপনার অ্যাপের নাম লিখুন।' : 'Please enter your app name.',
      );
      return null;
    }

    let finalIntro = manualIntro.trim();
    let finalSections = manualSections.filter((s) => s.heading.trim() || s.body.trim());

    if (manualPasteMode) {
      const cleanedText = manualFullText.trim();
      if (!cleanedText) {
        setManualError(
          lang === 'bn'
            ? 'দয়া করে পলিসির লেখা লিখুন বা পেস্ট করুন।'
            : 'Please write or paste your privacy policy text.',
        );
        return null;
      }
      const parsed = splitTextIntoPolicyContent(cleanedText);
      finalIntro = parsed.intro;
      finalSections = parsed.sections;
    } else if (!finalIntro && finalSections.length === 0) {
      setManualError(
        lang === 'bn'
          ? 'ভূমিকা অথবা অন্তত একটি সেকশন লিখুন।'
          : 'Please enter an intro paragraph or at least one section.',
      );
      return null;
    }

    const chosenSlug = slugifyId(
      manualSlug.trim() || manualPackageName.trim() || cleanName,
      'policy',
    );
    const devName =
      manualDeveloperName.trim() || brand.meta.developerName || brand.title;
    const effectiveDate = manualLastUpdated || TODAY_ISO;
    const title = manualTitle.trim() || `Privacy Policy for ${cleanName}`;
    const subtitle =
      manualSubtitle.trim() ||
      (manualPackageName.trim()
        ? `Privacy policy for ${manualPackageName.trim()}`
        : `Dedicated privacy policy for ${cleanName}`);

    const virtualApp: AppRecord = {
      id: chosenSlug,
      name: cleanName,
      packageName: manualPackageName.trim(),
      playStoreUrl: '',
      developerName: devName,
      category: manualCategory,
      shortDescription: finalIntro.slice(0, 350),
      fullDescription: finalIntro,
      iconUrl: '',
      bannerUrl: '',
      screenshots: [],
      features: [],
      rating: '',
      installs: '',
      version: '1.0',
      status: 'published',
      supportEmail: '',
      effectiveDate,
      collectsNoData: false,
      dataCategories: [],
      dataUsagePurposes: [],
      permissions: [],
      thirdPartySdks: [],
      dataEncryptedInTransit: true,
      userCanRequestDeletion: Boolean(manualDeletionSummary.trim()),
      dataDeletionInfo: '',
      dataRetentionPeriod: '',
      childrenPrivacyNote: '',
      targetAudience: '13+ General Audience',
      hasAds: false,
      hasInAppPurchases: false,
      customPolicyAddendum: '',
    };

    const virtualPolicy: AppPolicyData = {
      appId: chosenSlug,
      title,
      subtitle,
      intro: finalIntro,
      lastUpdated: effectiveDate,
      jurisdiction: '',
      showDataMatrix: false,
      showPermissionsTable: false,
      showSdkDirectory: false,
      showDeletionBox: Boolean(manualDeletionSummary.trim()),
      deletionHeading: manualDeletionHeading.trim(),
      deletionSummary: manualDeletionSummary.trim(),
      sections: finalSections,
      isPublished: true,
      isGenerated: false,
    };

    return {
      app: virtualApp,
      policy: virtualPolicy,
      referenceUrl: '',
      customSlug: chosenSlug,
    };
  };

  const handleManualPreview = () => {
    setManualError('');
    setShareError('');
    setCreatedShareUrl('');
    setCreatedShareId('');
    const next = buildManualDraft();
    if (!next) return;
    setDraft(next);
    setEditingDraft(false);
    setBuilderMode('none');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleManualCreateDirect = async (e: FormEvent) => {
    e.preventDefault();
    setManualError('');
    setShareError('');
    const next = buildManualDraft();
    if (!next) return;

    setManualCreating(true);
    try {
      const saved = await createSharedPolicy(
        {
          appName: next.app.name,
          packageName: next.app.packageName,
          developerName: next.app.developerName,
          category: next.app.category,
          referenceUrl: '',
          shortDescription: next.app.shortDescription,
          collectsNoData: next.app.collectsNoData,
          dataCategories: next.app.dataCategories,
          dataUsagePurposes: next.app.dataUsagePurposes,
          permissions: next.app.permissions,
          thirdPartySdks: next.app.thirdPartySdks,
          dataEncryptedInTransit: next.app.dataEncryptedInTransit,
          userCanRequestDeletion: next.app.userCanRequestDeletion,
          dataRetentionPeriod: next.app.dataRetentionPeriod,
          dataDeletionInfo: next.app.dataDeletionInfo,
          childrenPrivacyNote: next.app.childrenPrivacyNote,
          targetAudience: next.app.targetAudience,
          hasAds: next.app.hasAds,
          hasInAppPurchases: next.app.hasInAppPurchases,
          customPolicyAddendum: next.app.customPolicyAddendum,
          title: next.policy.title,
          subtitle: next.policy.subtitle,
          intro: next.policy.intro,
          lastUpdated: next.policy.lastUpdated,
          jurisdiction: next.policy.jurisdiction,
          deletionHeading: next.policy.deletionHeading,
          deletionSummary: next.policy.deletionSummary,
          sections: next.policy.sections,
        },
        isAdminSignedIn,
        next.customSlug,
      );
      setDraft({ ...next, customSlug: saved.id });
      setCreatedShareId(saved.id);
      setCreatedShareUrl(buildShareUrl(saved.id));
      setEditingDraft(false);
      setBuilderMode('none');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setManualError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'পলিসি পেইজ তৈরি করা যায়নি।'
            : 'Could not create policy page right now.',
      );
    } finally {
      setManualCreating(false);
    }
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
      setCreatedShareUrl('');
      setCreatedShareId('');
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
      ? 'পলিসি তৈরি করুন'
      : privacy.meta.publicGenButtonLabel || 'Generate Policy';
  const genHeadingText =
    lang === 'bn' && isDefaultGenHeading
      ? 'নিজের অ্যাপের তথ্য বা রেফারেন্স লিংক দিয়ে পলিসি বানান'
      : privacy.meta.publicGenHeading || 'Create Policy from App Info or Reference Link';
  const genSubtitleText =
    lang === 'bn' && isDefaultGenSubtitle
      ? 'সরাসরি অ্যাপের নাম, প্যাকেজ ও বর্ণনা দিন—অথবা ধারণা নেওয়ার জন্য যেকোনো রেফারেন্স প্লে স্টোর লিংক যোগ করুন। আগে ডেমো দেখে তারপর শেয়ারযোগ্য লিংক তৈরি করতে পারবেন।'
      : privacy.meta.publicGenSubtitle ||
        'Enter your own app details and policy preferences—optionally include a reference Play Store link for structure. Preview the demo first, then create a shareable link.';

  if (shareSlug && loadingShare) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center text-neutral-600 text-sm">
        <Loader2 className="w-5 h-5 animate-spin mx-auto mb-3 text-teal-700" />
        {lang === 'bn' ? 'শেয়ার করা পলিসি পেইজ লোড হচ্ছে...' : 'Loading shared privacy policy...'}
      </div>
    );
  }

  if (shareSlug && shareNotFound) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold text-neutral-950">
          {lang === 'bn' ? 'পলিসি পেইজটি পাওয়া যায়নি' : 'Policy page not found'}
        </h1>
        <p className="text-sm text-neutral-600">
          {lang === 'bn'
            ? 'এই শেয়ার লিংকটি ভুল হতে পারে অথবা এডমিন এটি মুছে ফেলেছেন।'
            : 'This shareable link may be invalid or has been removed by the administrator.'}
        </p>
        <button
          type="button"
          onClick={() => {
            if (onSelectShare) onSelectShare('');
            onSelectApp('');
          }}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-950 text-white text-sm font-medium rounded-md hover:bg-neutral-800 cursor-pointer"
        >
          {lang === 'bn' ? 'মূল পলিসি পেইজে ফিরে যান' : 'Back to Policy Portal'}
        </button>
      </div>
    );
  }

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
            {loadingPolicy && !isPreviewMode && !isSharedView ? ' · Loading...' : ''}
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

      {/* Shared Policy view notice bar */}
      {isSharedView && sharedRecord && (
        <div className="no-print mt-5 bg-neutral-50 border border-neutral-200 rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-neutral-700">
            {lang === 'bn'
              ? `শেয়ারযোগ্য পলিসি পেইজ: ${sharedRecord.appName}${sharedRecord.packageName ? ` (${sharedRecord.packageName})` : ''}`
              : `Shared privacy policy page for ${sharedRecord.appName}${sharedRecord.packageName ? ` (${sharedRecord.packageName})` : ''}`}
          </p>
          <div className="flex items-center gap-3 shrink-0">
            {canCreatePolicies && (
              <button
                type="button"
                onClick={() => {
                  if (onSelectShare) onSelectShare('');
                  onSelectApp('');
                  setBuilderMode('manual');
                }}
                className="text-xs font-medium text-teal-700 hover:underline cursor-pointer whitespace-nowrap"
              >
                {lang === 'bn' ? 'নিজের পলিসি তৈরি করুন' : 'Create Your Own Policy'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (onSelectShare) onSelectShare('');
                onSelectApp('');
              }}
              className="text-xs font-medium text-neutral-600 hover:text-neutral-950 cursor-pointer whitespace-nowrap"
            >
              {lang === 'bn' ? 'সব অ্যাপের পলিসি' : 'All Apps'}
            </button>
          </div>
        </div>
      )}

      {/* Scope Bar: App selector + Write Policy Page & Auto Generate buttons */}
      {!isSharedView && (apps.length > 0 || canCreatePolicies) && (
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
                  setCreatedShareUrl('');
                  setCreatedShareId('');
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
                ? 'নিজের লেখা পলিসি পেস্ট করে আলাদা লিংক তৈরি করুন অথবা তথ্য দিয়ে অটো জেনারেট করুন।'
                : 'Write your own policy for an instant shareable link, or auto-generate from app details.'}
            </p>
          )}

          {canCreatePolicies && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setBuilderMode((prev) => (prev === 'manual' ? 'none' : 'manual'));
                  setManualError('');
                  setGenError('');
                }}
                className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  builderMode === 'manual'
                    ? 'bg-teal-800 text-white'
                    : 'bg-teal-700 text-white hover:bg-teal-800'
                }`}
              >
                <PenLine className="w-4 h-4" />
                <span>{lang === 'bn' ? 'নিজের লেখা পলিসি বানান' : 'Write Policy Page'}</span>
                {builderMode === 'manual' ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setBuilderMode((prev) => (prev === 'auto' ? 'none' : 'auto'));
                  setGenError('');
                  setManualError('');
                }}
                className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                  builderMode === 'auto'
                    ? 'bg-neutral-900 text-white border-neutral-900'
                    : 'bg-white text-neutral-800 border-neutral-300 hover:bg-neutral-50'
                }`}
              >
                <FilePlus2 className="w-4 h-4" />
                <span>{lang === 'bn' ? 'অটো জেনারেট' : genButtonText}</span>
                {builderMode === 'auto' ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Direct Write-Your-Own Policy Page Panel (100% Firestore — works everywhere, zero /api/* needed) */}
      {canCreatePolicies && builderMode === 'manual' && !isSharedView && (
        <section className="no-print mt-6 bg-white border border-neutral-200 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-neutral-100">
            <div className="max-w-2xl">
              <h2 className="text-lg font-bold text-neutral-950">
                {lang === 'bn'
                  ? 'নিজের লেখা পলিসি দিয়ে আলাদা পেইজ ও লিংক তৈরি করুন'
                  : 'Write Your Own Privacy Policy Page'}
              </h2>
              <p className="text-sm text-neutral-600 mt-1 leading-relaxed">
                {lang === 'bn'
                  ? 'সরাসরি আপনার লেখা পলিসি পেস্ট করুন বা সেকশন হিসেবে লিখুন। কোনো সার্ভার জেনারেশন ছাড়াই প্রতিটি অ্যাপের জন্য আলাদা শেয়ারযোগ্য লিংক তৈরি হবে।'
                  : 'Paste or write your policy text directly to create a dedicated shareable link per app. Saves instantly with no external API required.'}
              </p>
              <p className="text-xs font-mono text-teal-800 mt-2 break-all">
                /?page=policy&amp;share={manualSlugPreview}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBuilderMode('none')}
              className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded cursor-pointer"
              aria-label="Close policy writer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleManualCreateDirect} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="manual-app-name"
                  className="block text-xs font-medium text-neutral-700 mb-1.5"
                >
                  {lang === 'bn' ? 'অ্যাপের নাম *' : 'App Name *'}
                </label>
                <input
                  id="manual-app-name"
                  type="text"
                  required
                  maxLength={120}
                  value={manualAppName}
                  onChange={(e) => setManualAppName(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: My Notes App' : 'e.g. My Notes App'}
                  className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label
                  htmlFor="manual-slug"
                  className="block text-xs font-medium text-neutral-700 mb-1.5"
                >
                  {lang === 'bn' ? 'কাস্টম লিংক নাম (ঐচ্ছিক)' : 'Custom Link Slug (Optional)'}
                </label>
                <input
                  id="manual-slug"
                  type="text"
                  maxLength={80}
                  value={manualSlug}
                  onChange={(e) => setManualSlug(e.target.value)}
                  placeholder="my-notes-app"
                  className="w-full px-3.5 py-2 text-sm font-mono border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label
                  htmlFor="manual-pkg"
                  className="block text-xs font-medium text-neutral-700 mb-1.5"
                >
                  {lang === 'bn' ? 'প্যাকেজ আইডি (ঐচ্ছিক)' : 'Package ID (Optional)'}
                </label>
                <input
                  id="manual-pkg"
                  type="text"
                  maxLength={150}
                  value={manualPackageName}
                  onChange={(e) => setManualPackageName(e.target.value)}
                  placeholder="com.yourstudio.myapp"
                  className="w-full px-3.5 py-2 text-sm font-mono border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label
                  htmlFor="manual-dev"
                  className="block text-xs font-medium text-neutral-700 mb-1.5"
                >
                  {lang === 'bn' ? 'ডেভেলপার / স্টুডিওর নাম' : 'Developer Name'}
                </label>
                <input
                  id="manual-dev"
                  type="text"
                  maxLength={120}
                  value={manualDeveloperName}
                  onChange={(e) => setManualDeveloperName(e.target.value)}
                  placeholder={brand.meta.developerName || brand.title}
                  className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label
                  htmlFor="manual-cat"
                  className="block text-xs font-medium text-neutral-700 mb-1.5"
                >
                  {lang === 'bn' ? 'ক্যাটাগরি' : 'Category'}
                </label>
                <select
                  id="manual-cat"
                  value={manualCategory}
                  onChange={(e) => setManualCategory(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 cursor-pointer"
                >
                  {CATEGORY_OPTIONS.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="manual-date"
                  className="block text-xs font-medium text-neutral-700 mb-1.5"
                >
                  {lang === 'bn' ? 'সর্বশেষ আপডেটের তারিখ' : 'Last Updated Date'}
                </label>
                <input
                  id="manual-date"
                  type="date"
                  value={manualLastUpdated}
                  onChange={(e) => setManualLastUpdated(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="manual-title"
                    className="block text-xs font-medium text-neutral-700 mb-1.5"
                  >
                    {lang === 'bn' ? 'পেইজ শিরোনাম (ঐচ্ছিক)' : 'Policy Title (Optional)'}
                  </label>
                  <input
                    id="manual-title"
                    type="text"
                    maxLength={200}
                    value={manualTitle}
                    onChange={(e) => setManualTitle(e.target.value)}
                    placeholder={
                      manualAppName
                        ? `Privacy Policy for ${manualAppName}`
                        : 'Privacy Policy for Your App'
                    }
                    className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label
                    htmlFor="manual-subtitle"
                    className="block text-xs font-medium text-neutral-700 mb-1.5"
                  >
                    {lang === 'bn' ? 'সাবটাইটেল (ঐচ্ছিক)' : 'Subtitle (Optional)'}
                  </label>
                  <input
                    id="manual-subtitle"
                    type="text"
                    maxLength={600}
                    value={manualSubtitle}
                    onChange={(e) => setManualSubtitle(e.target.value)}
                    placeholder={
                      lang === 'bn'
                        ? 'যেমন: অ্যাপের ডাটা ও গোপনীয়তা নীতিমালা'
                        : 'Brief summary shown under the title'
                    }
                    className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-neutral-100 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-neutral-600 uppercase tracking-wider">
                  {lang === 'bn' ? 'পলিসির লেখা *' : 'Policy Content *'}
                </span>
                <div className="inline-flex border border-neutral-200 rounded-md overflow-hidden text-xs">
                  <button
                    type="button"
                    onClick={() => setManualPasteMode(true)}
                    className={`px-3 py-1.5 font-medium cursor-pointer ${
                      manualPasteMode
                        ? 'bg-neutral-900 text-white'
                        : 'bg-white text-neutral-600 hover:bg-neutral-50'
                    }`}
                  >
                    {lang === 'bn' ? 'সম্পূর্ণ লেখা পেস্ট করুন' : 'Paste Full Text'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        manualPasteMode &&
                        manualFullText.trim() &&
                        !manualIntro &&
                        manualSections.length === 0
                      ) {
                        const parsed = splitTextIntoPolicyContent(manualFullText);
                        setManualIntro(parsed.intro);
                        setManualSections(parsed.sections);
                      }
                      setManualPasteMode(false);
                    }}
                    className={`px-3 py-1.5 font-medium cursor-pointer ${
                      !manualPasteMode
                        ? 'bg-neutral-900 text-white'
                        : 'bg-white text-neutral-600 hover:bg-neutral-50'
                    }`}
                  >
                    {lang === 'bn' ? 'সেকশন হিসেবে লিখুন' : 'Add Sections'}
                  </button>
                </div>
              </div>

              {manualPasteMode ? (
                <textarea
                  rows={10}
                  value={manualFullText}
                  onChange={(e) => setManualFullText(e.target.value)}
                  placeholder={
                    lang === 'bn'
                      ? 'এখানে আপনার সম্পূর্ণ প্রাইভেসি পলিসি লিখুন বা পেস্ট করুন।\n\nপ্রতিটি শিরোনাম ও অনুচ্ছেদের মাঝে খালি লাইন রাখলে সুন্দর সেকশন আকারে দেখাবে।'
                      : 'Write or paste your full Privacy Policy here.\n\nUse blank lines between headings and paragraphs to format them cleanly into sections.'
                  }
                  className="w-full px-3.5 py-2.5 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 resize-y leading-relaxed"
                />
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      {lang === 'bn' ? 'ভূমিকা (Intro)' : 'Intro Paragraph'}
                    </label>
                    <textarea
                      rows={3}
                      maxLength={4000}
                      value={manualIntro}
                      onChange={(e) => setManualIntro(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 resize-y"
                    />
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-neutral-700">
                        {lang === 'bn' ? 'সেকশনসমূহ' : 'Sections'} ({manualSections.length}/20)
                      </span>
                      <button
                        type="button"
                        onClick={addManualSection}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-neutral-900 text-white text-xs font-medium rounded hover:bg-neutral-800 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        {lang === 'bn' ? 'সেকশন যোগ' : 'Add Section'}
                      </button>
                    </div>
                    {manualSections.map((sec, idx) => (
                      <div
                        key={sec.id}
                        className="border border-neutral-200 bg-neutral-50 rounded-md p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-mono text-neutral-500">#{idx + 1}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setManualSections((p) => p.filter((_, i) => i !== idx))
                            }
                            className="p-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                            aria-label="Remove section"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <input
                          type="text"
                          maxLength={200}
                          value={sec.heading}
                          onChange={(e) =>
                            setManualSections((p) =>
                              p.map((item, i) =>
                                i === idx ? { ...item, heading: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder={lang === 'bn' ? 'সেকশনের শিরোনাম' : 'Heading'}
                          className="w-full px-3 py-1.5 text-sm font-medium bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                        />
                        <textarea
                          rows={3}
                          maxLength={3000}
                          value={sec.body}
                          onChange={(e) =>
                            setManualSections((p) =>
                              p.map((item, i) =>
                                i === idx ? { ...item, body: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder={lang === 'bn' ? 'বিস্তারিত লেখা...' : 'Section body...'}
                          className="w-full px-3 py-1.5 text-sm bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 resize-y"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-neutral-100">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  {lang === 'bn'
                    ? 'ডাটা ডিলিট বক্সের শিরোনাম (ঐচ্ছিক)'
                    : 'Deletion Box Heading (Optional)'}
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={manualDeletionHeading}
                  onChange={(e) => setManualDeletionHeading(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  {lang === 'bn'
                    ? 'ডাটা ডিলিট বিবরণ (ঐচ্ছিক)'
                    : 'Deletion Box Summary (Optional)'}
                </label>
                <input
                  type="text"
                  maxLength={2000}
                  value={manualDeletionSummary}
                  onChange={(e) => setManualDeletionSummary(e.target.value)}
                  placeholder={
                    lang === 'bn'
                      ? 'যেমন: ফিডব্যাক পেইজ থেকে ডাটা মুছে ফেলার অনুরোধ করা যাবে।'
                      : 'Users can request deletion via the Feedback page.'
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>

            {manualError && (
              <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-4 py-2.5">
                {manualError}
              </p>
            )}

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-neutral-500">
                {lang === 'bn'
                  ? 'আগে ডেমো দেখতে পারেন অথবা সরাসরি ক্লিক করে আলাদা লিংক তৈরি করতে পারেন।'
                  : 'Preview your formatted policy first, or create the shareable link immediately.'}
              </p>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleManualPreview}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-white border border-neutral-300 text-neutral-800 text-sm font-medium rounded-md hover:bg-neutral-50 cursor-pointer whitespace-nowrap"
                >
                  {lang === 'bn' ? 'ডেমো দেখুন' : 'Preview Demo'}
                </button>
                <button
                  type="submit"
                  disabled={manualCreating}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-teal-700 text-white text-sm font-medium rounded-md hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {manualCreating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {lang === 'bn' ? 'তৈরি হচ্ছে...' : 'Creating...'}
                    </>
                  ) : (
                    <>
                      <Share2 className="w-4 h-4" />
                      {lang === 'bn' ? 'পেইজ তৈরি ও লিংক নিন' : 'Create Page & Get Link'}
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Auto Policy Builder Panel (Own App Details + Reference Play Store Link + All Policy Topics) */}
      {canCreatePolicies && builderMode === 'auto' && !isSharedView && (
        <section className="no-print mt-6 bg-white border border-neutral-200 rounded-xl p-5 sm:p-6 space-y-6">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-neutral-100">
            <div className="max-w-2xl">
              <h2 className="text-lg font-bold text-neutral-950">{genHeadingText}</h2>
              <p className="text-sm text-neutral-600 mt-1 leading-relaxed">
                {genSubtitleText}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBuilderMode('none')}
              className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded cursor-pointer"
              aria-label="Close generator"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleGenerate} className="space-y-6">
            {/* Step A: Your Own App Identity */}
            <div className="space-y-4">
              <h3 className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">
                {lang === 'bn' ? '১. আপনার অ্যাপের মূল তথ্য' : '1. Your App Identity'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
                    htmlFor="pub-gen-pkg"
                    className="block text-xs font-medium text-neutral-700 mb-1.5"
                  >
                    {lang === 'bn' ? 'প্যাকেজ আইডি (Package ID)' : 'Package ID'}
                  </label>
                  <input
                    id="pub-gen-pkg"
                    type="text"
                    maxLength={150}
                    value={genPackageName}
                    onChange={(e) => setGenPackageName(e.target.value)}
                    placeholder="com.yourstudio.myapp"
                    className="w-full px-3.5 py-2 text-sm font-mono border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pub-gen-dev"
                    className="block text-xs font-medium text-neutral-700 mb-1.5"
                  >
                    {lang === 'bn' ? 'ডেভেলপার / স্টুডিওর নাম' : 'Developer / Publisher Name'}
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
                <div>
                  <label
                    htmlFor="pub-gen-audience"
                    className="block text-xs font-medium text-neutral-700 mb-1.5"
                  >
                    {lang === 'bn' ? 'টার্গেট অডিয়েন্স / বয়স' : 'Target Audience'}
                  </label>
                  <input
                    id="pub-gen-audience"
                    type="text"
                    maxLength={80}
                    value={genAudience}
                    onChange={(e) => setGenAudience(e.target.value)}
                    placeholder="13+ General Audience"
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
            </div>

            {/* Step B: Reference Play Store Link (optional, idea only) */}
            <div className="pt-4 border-t border-neutral-100 space-y-3">
              <div>
                <h3 className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">
                  {lang === 'bn'
                    ? '২. রেফারেন্স অ্যাপের লিংক (ঐচ্ছিক — শুধু ধারণার জন্য)'
                    : '2. Reference App Link (Optional — For Structure & Idea Only)'}
                </h3>
                <p className="text-xs text-neutral-500 mt-1">
                  {lang === 'bn'
                    ? 'অনুরূপ কোনো প্লে স্টোর অ্যাপের লিংক দিলে তার ফিচার ও গঠন দেখে ধারণা নেওয়া হবে, কিন্তু আপনার অ্যাপের নাম, প্যাকেজ ও ডেভেলপার নামই পলিসিতে ব্যবহৃত হবে।'
                    : 'Paste a similar Google Play app URL to borrow typical feature/privacy structure. The generated policy will strictly use your own app name, package ID, and developer.'}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Link2 className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    maxLength={500}
                    value={genRefUrl}
                    onChange={(e) => {
                      setGenRefUrl(e.target.value);
                      setRefError('');
                    }}
                    placeholder="https://play.google.com/store/apps/details?id=com.example.similar"
                    className="w-full pl-9 pr-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleFetchReference}
                  disabled={fetchingRef}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-white border border-neutral-300 text-neutral-800 text-xs font-medium rounded-md hover:bg-neutral-50 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {fetchingRef && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {lang === 'bn' ? 'রেফারেন্স তথ্য আনুন' : 'Load Reference Idea'}
                </button>
              </div>
              {refError && <p className="text-xs text-red-700">{refError}</p>}
              {refPreview && (
                <div className="bg-neutral-50 border border-neutral-200 rounded-md px-3.5 py-2.5 text-xs text-neutral-700 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong className="text-neutral-900">
                      {lang === 'bn' ? 'রেফারেন্স লোড হয়েছে:' : 'Reference loaded:'}
                    </strong>{' '}
                    {refPreview.name} · {refPreview.category}
                    {refPreview.hasAds ? ' · Ads' : ''}
                    {refPreview.hasInAppPurchases ? ' · IAP' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setRefPreview(null);
                      setGenRefUrl('');
                    }}
                    className="text-neutral-500 hover:text-neutral-900 cursor-pointer"
                  >
                    {lang === 'bn' ? 'সরান' : 'Remove'}
                  </button>
                </div>
              )}
            </div>

            {/* Step C: Description */}
            <div className="space-y-2">
              <label
                htmlFor="pub-gen-desc"
                className="block text-xs font-medium text-neutral-700"
              >
                {lang === 'bn'
                  ? '৩. আপনার অ্যাপের বিবরণ ও ফিচারসমূহ'
                  : '3. Your App Description & Features'}
                {!genRefUrl.trim() ? ' *' : ''}
              </label>
              <textarea
                id="pub-gen-desc"
                rows={3}
                maxLength={4500}
                value={genDescription}
                onChange={(e) => setGenDescription(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? 'আপনার অ্যাপটি কী কাজ করে, লগইন লাগে কি না, লোকাল নাকি ক্লাউডে ডাটা রাখে—সংক্ষেপে লিখুন।'
                    : 'Briefly explain what your app does, whether users sign in, and how data is stored or used...'
                }
                className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 resize-y"
              />
            </div>

            {/* Step D: Brief Info for Every Policy Section */}
            <div className="pt-4 border-t border-neutral-100 space-y-4">
              <button
                type="button"
                onClick={() => setShowTopicInputs((v) => !v)}
                className="w-full flex items-center justify-between text-left cursor-pointer"
              >
                <div>
                  <h3 className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">
                    {lang === 'bn'
                      ? '৪. পলিসির প্রতিটি বিষয়ের তথ্য (সংক্ষেপে সিলেক্ট বা লিখুন)'
                      : '4. Policy Topics & Disclosures (Quick Details for Every Section)'}
                  </h3>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    {lang === 'bn'
                      ? 'ডাটা, পারমিশন, SDK, বিজ্ঞাপন, সংরক্ষণকাল ও ডাটা মুছে ফেলার তথ্য দিলে পুরো পলিসি পেইজ আরও নির্ভুল হবে।'
                      : 'Check or add brief details for each section so the generated demo matches your real app accurately.'}
                  </p>
                </div>
                {showTopicInputs ? (
                  <ChevronUp className="w-4 h-4 text-neutral-500 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-neutral-500 shrink-0" />
                )}
              </button>

              {showTopicInputs && (
                <div className="space-y-5 pt-2">
                  {/* Core Flags */}
                  <div className="flex flex-wrap gap-x-6 gap-y-2.5 text-sm text-neutral-800">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={genCollectsNoData}
                        onChange={(e) => setGenCollectsNoData(e.target.checked)}
                        className="w-4 h-4 accent-teal-700"
                      />
                      <span>{lang === 'bn' ? 'কোনো ব্যক্তিগত ডাটা সংগ্রহ করে না' : 'Collects no personal data'}</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={genHasAds}
                        onChange={(e) => setGenHasAds(e.target.checked)}
                        className="w-4 h-4 accent-teal-700"
                      />
                      <span>{lang === 'bn' ? 'বিজ্ঞাপন আছে (Ads)' : 'Contains Ads'}</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={genHasIap}
                        onChange={(e) => setGenHasIap(e.target.checked)}
                        className="w-4 h-4 accent-teal-700"
                      />
                      <span>{lang === 'bn' ? 'ইন-অ্যাপ পারচেস আছে' : 'In-App Purchases'}</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={genEncrypted}
                        onChange={(e) => setGenEncrypted(e.target.checked)}
                        className="w-4 h-4 accent-teal-700"
                      />
                      <span>{lang === 'bn' ? 'এনক্রিপ্টেড ট্রান্সফার (HTTPS)' : 'Encrypted in transit'}</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={genCanDelete}
                        onChange={(e) => setGenCanDelete(e.target.checked)}
                        className="w-4 h-4 accent-teal-700"
                      />
                      <span>{lang === 'bn' ? 'ডাটা ডিলিট অনুরোধ সুবিধা' : 'Deletion request available'}</span>
                    </label>
                  </div>

                  {/* Data Categories */}
                  {!genCollectsNoData && (
                    <div>
                      <p className="text-xs font-medium text-neutral-700 mb-2">
                        {lang === 'bn' ? 'সংগৃহীত ডাটার ধরন (Data Collected)' : 'Data Categories Collected'}
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                        {DATA_CATEGORIES.map((item) => (
                          <label
                            key={item.id}
                            className="flex items-center gap-2 text-xs text-neutral-700 px-2.5 py-1.5 border border-neutral-200 rounded hover:bg-neutral-50 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={genDataCategories.includes(item.id)}
                              onChange={() =>
                                toggleId(genDataCategories, setGenDataCategories, item.id)
                              }
                              className="w-3.5 h-3.5 accent-teal-700 shrink-0"
                            />
                            <span className="truncate">{lang === 'bn' ? item.labelBn : item.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Data Usage Purposes */}
                  <div>
                    <p className="text-xs font-medium text-neutral-700 mb-2">
                      {lang === 'bn' ? 'ডাটা ব্যবহারের উদ্দেশ্য (Purpose)' : 'Data Usage Purposes'}
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                      {DATA_PURPOSES.map((item) => (
                        <label
                          key={item.id}
                          className="flex items-center gap-2 text-xs text-neutral-700 px-2.5 py-1.5 border border-neutral-200 rounded hover:bg-neutral-50 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={genDataPurposes.includes(item.id)}
                            onChange={() =>
                              toggleId(genDataPurposes, setGenDataPurposes, item.id)
                            }
                            className="w-3.5 h-3.5 accent-teal-700 shrink-0"
                          />
                          <span className="truncate">{lang === 'bn' ? item.labelBn : item.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Permissions */}
                  <div>
                    <p className="text-xs font-medium text-neutral-700 mb-2">
                      {lang === 'bn' ? 'অ্যান্ড্রয়েড পারমিশন (Permissions)' : 'Android Permissions Used'}
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                      {ANDROID_PERMISSIONS.map((item) => (
                        <label
                          key={item.id}
                          className="flex items-center gap-2 text-xs text-neutral-700 px-2.5 py-1.5 border border-neutral-200 rounded hover:bg-neutral-50 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={genPermissions.includes(item.id)}
                            onChange={() =>
                              toggleId(genPermissions, setGenPermissions, item.id)
                            }
                            className="w-3.5 h-3.5 accent-teal-700 shrink-0"
                          />
                          <span className="truncate">{lang === 'bn' ? item.labelBn : item.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Third-Party SDKs */}
                  <div>
                    <p className="text-xs font-medium text-neutral-700 mb-2">
                      {lang === 'bn' ? 'থার্ড-পার্টি SDK ও সার্ভিস' : 'Third-Party Services & SDKs'}
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                      {THIRD_PARTY_SDKS.map((item) => (
                        <label
                          key={item.id}
                          className="flex items-center gap-2 text-xs text-neutral-700 px-2.5 py-1.5 border border-neutral-200 rounded hover:bg-neutral-50 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={genSdks.includes(item.id)}
                            onChange={() => toggleId(genSdks, setGenSdks, item.id)}
                            className="w-3.5 h-3.5 accent-teal-700 shrink-0"
                          />
                          <span className="truncate">{lang === 'bn' ? item.labelBn : item.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Brief text notes for Retention, Deletion, Children, Addendum */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                        {lang === 'bn' ? 'ডাটা সংরক্ষণের সময়কাল (Retention)' : 'Data Retention Period'}
                      </label>
                      <input
                        type="text"
                        maxLength={200}
                        value={genRetention}
                        onChange={(e) => setGenRetention(e.target.value)}
                        placeholder={
                          lang === 'bn'
                            ? 'যেমন: অ্যাপ আনইনস্টল করা পর্যন্ত ডিভাইসে থাকে; ক্র্যাশ লগ ৯০ দিন'
                            : 'e.g. Stored on device until uninstall; logs expire in 90 days'
                        }
                        className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                        {lang === 'bn' ? 'শিশুদের গোপনীয়তা নোট (Children Policy)' : "Children's Privacy Note"}
                      </label>
                      <input
                        type="text"
                        maxLength={800}
                        value={genChildrenNote}
                        onChange={(e) => setGenChildrenNote(e.target.value)}
                        placeholder={
                          lang === 'bn'
                            ? 'যেমন: ১৩ বছরের নিচে শিশুদের জন্য নয়'
                            : 'e.g. Not directed to children under 13'
                        }
                        className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                        {lang === 'bn' ? 'ডাটা মুছে ফেলার নিয়ম (Deletion Instructions)' : 'Data Deletion Instructions'}
                      </label>
                      <textarea
                        rows={2}
                        maxLength={1500}
                        value={genDeletionInfo}
                        onChange={(e) => setGenDeletionInfo(e.target.value)}
                        placeholder={
                          lang === 'bn'
                            ? 'ব্যবহারকারী কীভাবে তার ডাটা বা অ্যাকাউন্ট মুছতে পারবে সংক্ষেপে লিখুন।'
                            : 'Explain briefly how users can clear local data or request deletion.'
                        }
                        className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 resize-y"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                        {lang === 'bn' ? 'অতিরিক্ত কোনো বিশেষ শর্ত বা নোট (ঐচ্ছিক)' : 'Extra App-Specific Note (Optional)'}
                      </label>
                      <textarea
                        rows={2}
                        maxLength={4000}
                        value={genCustomNote}
                        onChange={(e) => setGenCustomNote(e.target.value)}
                        placeholder={
                          lang === 'bn'
                            ? 'যেমন: ক্যামেরা ফ্রেম শুধু ডিভাইসেই প্রসেস হয়, কোনো সার্ভারে আপলোড হয় না।'
                            : 'e.g. Camera frames are processed on-device only and never uploaded.'
                        }
                        className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 resize-y"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-neutral-500">
                {lang === 'bn'
                  ? 'প্রথমে পলিসির ডেমো দেখাবে। দেখে পছন্দ হলে “শেয়ারযোগ্য পেইজ তৈরি করুন” বাটনে ক্লিক করে লিংক পাবেন।'
                  : 'You will see a live demo first. Click “Create Shareable Page” when ready to get a public share link.'}
              </p>
              <button
                type="submit"
                disabled={generating}
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-neutral-950 text-white text-sm font-medium rounded-md hover:bg-neutral-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {lang === 'bn' ? 'ডেমো তৈরি হচ্ছে...' : 'Generating demo...'}
                  </>
                ) : (
                  <>
                    <FilePlus2 className="w-4 h-4" />
                    {lang === 'bn' ? 'পলিসি ডেমো দেখুন' : 'Generate Policy Demo'}
                  </>
                )}
              </button>
            </div>

            {genError && (
              <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span>{genError}</span>
                {genError.includes('404') && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!manualAppName && genAppName) setManualAppName(genAppName);
                      if (!manualPackageName && genPackageName)
                        setManualPackageName(genPackageName);
                      if (!manualDeveloperName && genDeveloperName)
                        setManualDeveloperName(genDeveloperName);
                      setBuilderMode('manual');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-700 text-white text-xs font-medium rounded hover:bg-teal-800 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <PenLine className="w-3.5 h-3.5" />
                    {lang === 'bn' ? 'নিজের লেখা পলিসি বানান' : 'Write Policy Page'}
                  </button>
                )}
              </div>
            )}
          </form>
        </section>
      )}

      {/* Helpful empty-apps callout when no apps are published & builder is closed */}
      {canCreatePolicies && builderMode === 'none' && !isPreviewMode && !isSharedView && apps.length === 0 && (
        <div className="no-print mt-6 bg-white border border-neutral-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-neutral-950">
              {lang === 'bn'
                ? 'প্রতিটি অ্যাপের জন্য আলাদা পলিসি পেইজ ও লিংক বানান'
                : 'Create a Separate Policy Page for Any App'}
            </p>
            <p className="text-xs text-neutral-600 mt-0.5">
              {lang === 'bn'
                ? 'নিজের লেখা পলিসি সরাসরি পেস্ট করে লিংক নিন, অথবা অ্যাপের তথ্য দিয়ে অটো জেনারেট করুন।'
                : 'Write or paste your own policy text for an instant link, or use Auto Generate.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setBuilderMode('manual')}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 cursor-pointer whitespace-nowrap"
            >
              <PenLine className="w-3.5 h-3.5" />
              {lang === 'bn' ? 'নিজের লেখা পলিসি' : 'Write Policy Page'}
            </button>
            <button
              type="button"
              onClick={() => setBuilderMode('auto')}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-white border border-neutral-300 text-neutral-800 text-xs font-medium rounded-md hover:bg-neutral-50 cursor-pointer whitespace-nowrap"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              {lang === 'bn' ? 'অটো জেনারেট' : genButtonText}
            </button>
          </div>
        </div>
      )}

      {/* Active Demo Preview Banner -> Create Shareable Page */}
      {isPreviewMode && draft && (
        <div className="no-print mt-6 bg-teal-50/70 border border-teal-200 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-teal-950">
                {lang === 'bn'
                  ? `ডেমো প্রিভিউ: “${draft.app.name}”`
                  : `Demo Preview: “${draft.app.name}”`}
              </p>
              <p className="text-xs text-teal-900/80 mt-0.5">
                {lang === 'bn'
                  ? 'নিচের লেখা যাচাই বা এডিট করুন। প্রস্তুত হলে “শেয়ারযোগ্য পেইজ তৈরি করুন” বাটনে ক্লিক করে সরাসরি লিংক তৈরি করুন।'
                  : 'Review or edit the demo below. When ready, click “Create Shareable Page” to publish a shareable link.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCreateShareablePage}
                disabled={creatingShare}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 text-white rounded-md text-xs font-semibold hover:bg-teal-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {creatingShare ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Share2 className="w-3.5 h-3.5" />
                )}
                {lang === 'bn' ? 'শেয়ারযোগ্য পেইজ তৈরি করুন' : 'Create Shareable Page'}
              </button>
              <button
                type="button"
                onClick={() => setEditingDraft((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-teal-300 text-teal-900 rounded-md text-xs font-medium hover:bg-teal-100/60 cursor-pointer whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" />
                {editingDraft
                  ? lang === 'bn'
                    ? 'এডিট শেষ'
                    : 'Done Editing'
                  : lang === 'bn'
                    ? 'লেখা এডিট'
                    : 'Edit Text'}
              </button>
              {isAdminSignedIn && (
                <button
                  type="button"
                  onClick={handleSaveAsOfficial}
                  disabled={savingOfficial}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-neutral-900 text-white rounded-md text-xs font-medium hover:bg-neutral-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {savingOfficial ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  {lang === 'bn' ? 'অফিসিয়াল অ্যাপ হিসেবে সেভ' : 'Save Official App'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setDraft(null);
                  setEditingDraft(false);
                  setCreatedShareUrl('');
                  setCreatedShareId('');
                  setSaveOfficialError('');
                  setShareError('');
                }}
                className="inline-flex items-center gap-1 px-3 py-2 bg-white border border-neutral-300 text-neutral-700 rounded-md text-xs font-medium hover:bg-neutral-50 cursor-pointer whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" />
                {lang === 'bn' ? 'বাতিল' : 'Clear'}
              </button>
            </div>
          </div>

          {createdShareUrl && (
            <div className="bg-white border border-teal-300 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-teal-800">
                  {lang === 'bn'
                    ? 'আপনার শেয়ারযোগ্য পলিসি লিংক তৈরি হয়েছে!'
                    : 'Your shareable policy page link is ready!'}
                </p>
                <p className="text-xs font-mono text-neutral-700 truncate mt-0.5">
                  {createdShareUrl}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopyShareLink(createdShareUrl)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 cursor-pointer whitespace-nowrap"
                >
                  {copiedShareLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedShareLink
                    ? lang === 'bn'
                      ? 'কপি হয়েছে'
                      : 'Copied!'
                    : lang === 'bn'
                      ? 'লিংক কপি'
                      : 'Copy Link'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (createdShareId && onSelectShare) {
                      setDraft(null);
                      setEditingDraft(false);
                      onSelectShare(createdShareId);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-neutral-300 text-neutral-800 text-xs font-medium rounded-md hover:bg-neutral-50 cursor-pointer whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  {lang === 'bn' ? 'পেইজ খুলুন' : 'Open Page'}
                </button>
              </div>
            </div>
          )}

          {shareError && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
              {shareError}
            </p>
          )}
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
            {lang === 'bn' ? 'ডেমো পলিসি কাস্টমাইজ করুন' : 'Customize Demo Policy Text'}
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

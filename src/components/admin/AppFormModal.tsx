import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  DownloadCloud,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { TODAY_ISO } from '../../defaults';
import {
  analyzeAppAndGeneratePolicy,
  createDefaultAppPolicy,
  fetchAppPolicy,
  saveAppPolicy,
  saveAppRecord,
  slugifyId,
} from '../../lib/firestoreData';
import {
  ANDROID_PERMISSIONS,
  APP_CATEGORIES,
  AppPolicyData,
  AppRecord,
  AppStatus,
  DATA_CATEGORIES,
  DATA_PURPOSES,
  Language,
  PageSection,
  SitePageData,
  THIRD_PARTY_SDKS,
} from '../../types';
import { AppIcon } from '../AppIcon';

export type AppFormTab = 'basic' | 'media' | 'privacy' | 'policy';

interface AppFormModalProps {
  initialApp: AppRecord | null;
  initialTab?: AppFormTab;
  defaultEmail: string;
  defaultDeveloper: string;
  globalPrivacy?: SitePageData;
  lang: Language;
  onClose: () => void;
  onSaved: (saved: AppRecord) => void;
}

function makeEmptyForm(
  defaultEmail: string,
  defaultDeveloper: string,
): Omit<AppRecord, 'ownerId' | 'createdAt' | 'updatedAt'> {
  return {
    id: '',
    name: '',
    packageName: '',
    playStoreUrl: '',
    developerName: defaultDeveloper,
    category: 'Productivity',
    shortDescription: '',
    fullDescription: '',
    iconUrl: '',
    bannerUrl: '',
    screenshots: [],
    features: [],
    rating: '',
    installs: '',
    version: '',
    status: 'published',
    supportEmail: defaultEmail,
    effectiveDate: TODAY_ISO,
    collectsNoData: false,
    dataCategories: ['device_id', 'crash_logs'],
    dataUsagePurposes: ['app_functionality', 'crash_fix'],
    permissions: ['INTERNET', 'ACCESS_NETWORK_STATE'],
    thirdPartySdks: ['google_play_services'],
    dataEncryptedInTransit: true,
    userCanRequestDeletion: true,
    dataDeletionInfo:
      'Users can request data deletion through the Feedback & Data Deletion form on this portal. Local app data is removed when uninstalling the app.',
    dataRetentionPeriod:
      'Retained only as long as needed to provide requested features or up to 90 days for diagnostic logs.',
    childrenPrivacyNote: 'Not directed toward children under the age of 13.',
    targetAudience: '13+ General Audience',
    hasAds: false,
    hasInAppPurchases: false,
    customPolicyAddendum: '',
  };
}

export function AppFormModal({
  initialApp,
  initialTab = 'basic',
  defaultEmail,
  defaultDeveloper,
  globalPrivacy,
  lang,
  onClose,
  onSaved,
}: AppFormModalProps) {
  const isEditing = Boolean(initialApp);
  const [tab, setTab] = useState<AppFormTab>(initialTab);
  const [form, setForm] = useState<Omit<AppRecord, 'ownerId' | 'createdAt' | 'updatedAt'>>(() =>
    initialApp
      ? {
          id: initialApp.id,
          name: initialApp.name,
          packageName: initialApp.packageName,
          playStoreUrl: initialApp.playStoreUrl,
          developerName: initialApp.developerName,
          category: initialApp.category,
          shortDescription: initialApp.shortDescription,
          fullDescription: initialApp.fullDescription,
          iconUrl: initialApp.iconUrl,
          bannerUrl: initialApp.bannerUrl,
          screenshots: [...initialApp.screenshots],
          features: [...initialApp.features],
          rating: initialApp.rating,
          installs: initialApp.installs,
          version: initialApp.version,
          status: initialApp.status,
          supportEmail: initialApp.supportEmail,
          effectiveDate: initialApp.effectiveDate,
          collectsNoData: initialApp.collectsNoData,
          dataCategories: [...initialApp.dataCategories],
          dataUsagePurposes: [...initialApp.dataUsagePurposes],
          permissions: [...initialApp.permissions],
          thirdPartySdks: [...initialApp.thirdPartySdks],
          dataEncryptedInTransit: initialApp.dataEncryptedInTransit,
          userCanRequestDeletion: initialApp.userCanRequestDeletion,
          dataDeletionInfo: initialApp.dataDeletionInfo,
          dataRetentionPeriod: initialApp.dataRetentionPeriod,
          childrenPrivacyNote: initialApp.childrenPrivacyNote,
          targetAudience: initialApp.targetAudience,
          hasAds: initialApp.hasAds,
          hasInAppPurchases: initialApp.hasInAppPurchases,
          customPolicyAddendum: initialApp.customPolicyAddendum,
        }
      : makeEmptyForm(defaultEmail, defaultDeveloper),
  );

  // Per-app customizable policy state
  const [policyDraft, setPolicyDraft] = useState<AppPolicyData>(() =>
    createDefaultAppPolicy(
      {
        id: initialApp?.id || '',
        name: initialApp?.name || '',
        packageName: initialApp?.packageName || '',
        effectiveDate: initialApp?.effectiveDate || TODAY_ISO,
        status: initialApp?.status || 'published',
        developerName: initialApp?.developerName || defaultDeveloper,
      },
      globalPrivacy,
    ),
  );
  const [policyDirty, setPolicyDirty] = useState(false);
  const [hasExistingPolicy, setHasExistingPolicy] = useState(false);
  const [loadingPolicy, setLoadingPolicy] = useState(Boolean(initialApp));
  const [policyLang, setPolicyLang] = useState<'en' | 'bn'>('en');

  const [fetchInput, setFetchInput] = useState(initialApp?.playStoreUrl || '');
  const [fetching, setFetching] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [fetchStatus, setFetchStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [newFeature, setNewFeature] = useState('');
  const [newScreenshot, setNewScreenshot] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Load this app's existing custom policy page if editing
  useEffect(() => {
    if (!initialApp) {
      setLoadingPolicy(false);
      return;
    }
    let cancelled = false;
    setLoadingPolicy(true);
    fetchAppPolicy(initialApp.id)
      .then((found) => {
        if (cancelled) return;
        if (found) {
          setPolicyDraft(found);
          setHasExistingPolicy(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingPolicy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialApp]);

  const updateField = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const patchPolicy = (patch: Partial<AppPolicyData>) => {
    setPolicyDirty(true);
    setPolicyDraft((prev) => ({ ...prev, ...patch }));
  };

  const toggleInList = (
    key: 'dataCategories' | 'dataUsagePurposes' | 'permissions' | 'thirdPartySdks',
    itemId: string,
  ) => {
    setForm((prev) => {
      const exists = prev[key].includes(itemId);
      const next = exists ? prev[key].filter((id) => id !== itemId) : [...prev[key], itemId];
      return { ...prev, [key]: next };
    });
  };

  const applyFetchedMetadata = (data: Partial<AppRecord>) => {
    setForm((prev) => ({
      ...prev,
      id: prev.id || slugifyId(data.packageName || data.name || 'app'),
      name: data.name || prev.name,
      packageName: data.packageName || prev.packageName,
      playStoreUrl: data.playStoreUrl || prev.playStoreUrl,
      developerName: data.developerName || prev.developerName,
      category: data.category || prev.category,
      shortDescription: data.shortDescription || prev.shortDescription,
      fullDescription: data.fullDescription || prev.fullDescription,
      iconUrl: data.iconUrl || prev.iconUrl,
      bannerUrl: data.bannerUrl || prev.bannerUrl,
      screenshots:
        Array.isArray(data.screenshots) && data.screenshots.length > 0
          ? data.screenshots
          : prev.screenshots,
      features:
        Array.isArray(data.features) && data.features.length > 0
          ? data.features
          : prev.features,
      rating: data.rating || prev.rating,
      installs: data.installs || prev.installs,
      version: data.version || prev.version,
      supportEmail: data.supportEmail || prev.supportEmail,
      hasAds: typeof data.hasAds === 'boolean' ? data.hasAds : prev.hasAds,
      hasInAppPurchases:
        typeof data.hasInAppPurchases === 'boolean'
          ? data.hasInAppPurchases
          : prev.hasInAppPurchases,
    }));
  };

  const handleAutoFetch = async () => {
    const query = fetchInput.trim();
    if (!query) {
      setFetchStatus({
        kind: 'err',
        text: lang === 'bn'
          ? 'প্লে স্টোর লিংক বা প্যাকেজ আইডি লিখুন।'
          : 'Paste a Google Play Store link or package ID first.',
      });
      return;
    }

    setFetching(true);
    setFetchStatus(null);
    try {
      const resp = await fetch(`/api/playstore-fetch?url=${encodeURIComponent(query)}`);
      const data = await resp.json();
      if (!resp.ok) {
        setFetchStatus({
          kind: 'err',
          text: data.error || 'Could not fetch app details from Google Play.',
        });
        return;
      }

      applyFetchedMetadata(data);
      setFetchStatus({
        kind: 'ok',
        text: lang === 'bn'
          ? `"${data.name}" এর তথ্য আনা হয়েছে। পলিসি অটো-তৈরি করতে "Analyze & Build Policy" চাপুন।`
          : `Imported details for "${data.name}". Click "Analyze & Build Policy" to auto-generate its tailored policy page.`,
      });
    } catch {
      setFetchStatus({
        kind: 'err',
        text: lang === 'bn'
          ? 'প্লে স্টোরের সাথে যোগাযোগ করা যায়নি। হাতে তথ্য লিখুন।'
          : 'Network error while fetching Play Store metadata. You can enter details manually.',
      });
    } finally {
      setFetching(false);
    }
  };

  const handleAnalyzeAndGeneratePolicy = async (jumpToPolicyTab = true) => {
    const query = (fetchInput || form.playStoreUrl || form.packageName).trim();
    if (!query && !form.name.trim()) {
      setFetchStatus({
        kind: 'err',
        text: lang === 'bn'
          ? 'প্রথমে প্লে স্টোর লিংক/প্যাকেজ আইডি অথবা অ্যাপের নাম দিন।'
          : 'Paste a Play Store link/package ID or enter the app name first.',
      });
      return;
    }

    setAnalyzing(true);
    setFetchStatus(null);
    setErrorMsg('');
    try {
      const result = await analyzeAppAndGeneratePolicy({
        url: query || undefined,
        language: policyLang,
        app: form,
      });

      if (result.metadata) {
        applyFetchedMetadata(result.metadata);
      }

      const resolvedName = result.metadata?.name || form.name;
      const resolvedId =
        form.id ||
        slugifyId(
          result.metadata?.packageName ||
            form.packageName ||
            resolvedName ||
            'app',
        );

      setForm((prev) => ({
        ...prev,
        id: prev.id || resolvedId,
        collectsNoData: result.analysis.collectsNoData,
        dataCategories: result.analysis.dataCategories,
        dataUsagePurposes: result.analysis.dataUsagePurposes,
        permissions: result.analysis.permissions,
        thirdPartySdks: result.analysis.thirdPartySdks,
        dataEncryptedInTransit: result.analysis.dataEncryptedInTransit,
        userCanRequestDeletion: result.analysis.userCanRequestDeletion,
        dataRetentionPeriod: result.analysis.dataRetentionPeriod || prev.dataRetentionPeriod,
        dataDeletionInfo: result.analysis.dataDeletionInfo || prev.dataDeletionInfo,
        childrenPrivacyNote: result.analysis.childrenPrivacyNote || prev.childrenPrivacyNote,
        targetAudience: result.analysis.targetAudience || prev.targetAudience,
        customPolicyAddendum: result.analysis.customPolicyAddendum,
      }));

      setPolicyDraft((prev) => ({
        ...prev,
        appId: resolvedId,
        title: result.policy.title,
        subtitle: result.policy.subtitle,
        intro: result.policy.intro,
        lastUpdated: TODAY_ISO,
        jurisdiction: result.policy.jurisdiction || prev.jurisdiction,
        deletionHeading: result.policy.deletionHeading || prev.deletionHeading,
        deletionSummary: result.policy.deletionSummary || prev.deletionSummary,
        sections: result.policy.sections,
        isPublished: form.status === 'published',
        isGenerated: true,
      }));
      setPolicyDirty(true);

      setFetchStatus({
        kind: 'ok',
        text:
          lang === 'bn'
            ? `"${resolvedName || 'App'}" বিশ্লেষণ করে আলাদা পলিসি পেইজ ও ডাটা সেফটি তথ্য তৈরি হয়েছে। "4. Custom Policy Page" ট্যাবে দেখে পরিবর্তন ও সেভ করুন।`
            : `Analyzed "${resolvedName || 'App'}" and generated a dedicated policy page with ${result.policy.sections.length} custom sections. Review, edit, and save below.`,
      });

      if (jumpToPolicyTab) {
        setTab('policy');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to analyze app and generate policy.';
      setFetchStatus({ kind: 'err', text: msg });
      setErrorMsg(msg);
    } finally {
      setAnalyzing(false);
    }
  };

  const updatePolicySection = (idx: number, patch: Partial<PageSection>) => {
    const next = [...policyDraft.sections];
    next[idx] = { ...next[idx], ...patch };
    patchPolicy({ sections: next });
  };

  const movePolicySection = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= policyDraft.sections.length) return;
    const next = [...policyDraft.sections];
    const tmp = next[idx];
    next[idx] = next[target];
    next[target] = tmp;
    patchPolicy({ sections: next });
  };

  const addPolicySection = () => {
    if (policyDraft.sections.length >= 20) return;
    patchPolicy({
      sections: [
        ...policyDraft.sections,
        {
          id: `section-${Date.now().toString(36)}`,
          heading: policyLang === 'bn' ? 'নতুন সেকশন' : 'New Policy Section',
          body: '',
          visible: true,
        },
      ],
    });
  };

  const removePolicySection = (idx: number) => {
    patchPolicy({
      sections: policyDraft.sections.filter((_, i) => i !== idx),
    });
  };

  const resetPolicyToDefault = () => {
    const def = createDefaultAppPolicy(
      {
        id: form.id || slugifyId(form.packageName || form.name, 'app'),
        name: form.name,
        packageName: form.packageName,
        effectiveDate: form.effectiveDate,
        status: form.status,
        developerName: form.developerName,
      },
      globalPrivacy,
    );
    setPolicyDraft(def);
    setPolicyDirty(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!form.name.trim() || !form.packageName.trim()) {
      setTab('basic');
      setErrorMsg(
        lang === 'bn'
          ? 'অ্যাপের নাম এবং প্যাকেজ আইডি আবশ্যক।'
          : 'App name and package name are required.',
      );
      return;
    }

    setSaving(true);
    try {
      const appId = isEditing
        ? form.id
        : slugifyId(form.id || form.packageName || form.name, 'app');
      const payload = {
        ...form,
        id: appId,
      };
      const saved = await saveAppRecord(payload, isEditing);

      // Save this app's dedicated policy page when generated, edited, or already present
      if (policyDirty || hasExistingPolicy) {
        await saveAppPolicy({
          ...policyDraft,
          appId: saved.id,
          isPublished: saved.status === 'published',
        });
      }

      onSaved(saved);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save app.');
    } finally {
      setSaving(false);
    }
  };

  const addFeature = () => {
    const f = newFeature.trim();
    if (!f || form.features.length >= 16) return;
    updateField('features', [...form.features, f.slice(0, 200)]);
    setNewFeature('');
  };

  const addScreenshot = () => {
    const u = newScreenshot.trim();
    if (!u || form.screenshots.length >= 8) return;
    if (!u.startsWith('https://')) {
      setErrorMsg('Screenshot URLs must begin with https://');
      return;
    }
    updateField('screenshots', [...form.screenshots, u]);
    setNewScreenshot('');
  };

  const policyPreviewSlug = isEditing
    ? form.id
    : slugifyId(form.id || form.packageName || form.name || 'my-app', 'app');

  return (
    <div
      className="fixed inset-0 z-50 bg-neutral-950/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-neutral-200 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <AppIcon name={form.name || 'New App'} iconUrl={form.iconUrl} size="sm" />
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-neutral-950 truncate">
                {isEditing
                  ? lang === 'bn' ? `${form.name || 'অ্যাপ'} সম্পাদনা` : `Edit ${form.name || 'App'}`
                  : lang === 'bn' ? 'নতুন অ্যাপ যোগ ও পলিসি তৈরি' : 'Add App & Generate Policy'}
              </h2>
              <p className="text-xs text-neutral-500 truncate font-mono">
                {form.packageName
                  ? `?page=policy&app=${policyPreviewSlug}`
                  : lang === 'bn'
                    ? 'প্লে স্টোর লিংক দিয়ে অটো বিশ্লেষণ ও পলিসি তৈরি করুন'
                    : 'Paste a Play Store link to analyze & build its own policy page'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-neutral-500 hover:bg-neutral-100 cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Play Store Auto-Fetch & Auto-Policy Bar */}
        <div className="px-6 py-4 bg-neutral-50 border-b border-neutral-200 shrink-0 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="ps-autofetch" className="text-xs font-semibold text-neutral-800">
              {lang === 'bn'
                ? 'Google Play লিংক বা প্যাকেজ আইডি দিন (অটো বিশ্লেষণ ও পলিসি পেইজ তৈরি)'
                : 'Google Play Store URL or Package ID (Auto-Analyze & Build Policy)'}
            </label>
            <div className="inline-flex items-center gap-1.5 text-xs">
              <span className="text-neutral-500">
                {lang === 'bn' ? 'পলিসির ভাষা:' : 'Policy language:'}
              </span>
              <select
                value={policyLang}
                onChange={(e) => setPolicyLang(e.target.value as 'en' | 'bn')}
                aria-label="Generated policy language"
                className="px-2 py-1 bg-white border border-neutral-300 rounded text-xs text-neutral-800 cursor-pointer"
              >
                <option value="en">English (Google Play)</option>
                <option value="bn">বাংলা</option>
              </select>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="ps-autofetch"
              type="text"
              value={fetchInput}
              onChange={(e) => setFetchInput(e.target.value)}
              placeholder="https://play.google.com/store/apps/details?id=com.example.app"
              className="flex-1 px-3.5 py-2 text-sm bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
            />
            <button
              type="button"
              onClick={handleAutoFetch}
              disabled={fetching || analyzing}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white border border-neutral-300 text-neutral-800 text-xs font-medium rounded-md hover:bg-neutral-100 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {fetching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <DownloadCloud className="w-3.5 h-3.5" />}
              {fetching
                ? lang === 'bn' ? 'আনা হচ্ছে...' : 'Fetching...'
                : lang === 'bn' ? 'শুধু তথ্য আনুন' : 'Fetch Info'}
            </button>
            <button
              type="button"
              onClick={() => handleAnalyzeAndGeneratePolicy(true)}
              disabled={analyzing || fetching}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-teal-700 text-white text-xs font-semibold rounded-md hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {analyzing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
              {analyzing
                ? lang === 'bn' ? 'বিশ্লেষণ ও তৈরি হচ্ছে...' : 'Analyzing & Building...'
                : lang === 'bn' ? 'বিশ্লেষণ ও পলিসি তৈরি' : 'Analyze & Build Policy'}
            </button>
          </div>
          {fetchStatus && (
            <p
              className={`text-xs leading-relaxed ${
                fetchStatus.kind === 'ok' ? 'text-teal-800' : 'text-red-700'
              }`}
            >
              {fetchStatus.text}
            </p>
          )}
        </div>

        {/* Form Tabs */}
        <div className="px-6 pt-2 border-b border-neutral-200 flex items-center gap-1 overflow-x-auto shrink-0">
          {(
            [
              { id: 'basic', label: lang === 'bn' ? '১. মৌলিক তথ্য' : '1. Basic Info' },
              { id: 'media', label: lang === 'bn' ? '২. বিবরণ, ফিচার ও ছবি' : '2. Description & Media' },
              { id: 'privacy', label: lang === 'bn' ? '৩. ডাটা হ্যান্ডলিং' : '3. Data Handling' },
              {
                id: 'policy',
                label: `${lang === 'bn' ? '৪. নিজস্ব পলিসি পেইজ' : '4. Custom Policy Page'}${
                  hasExistingPolicy || policyDirty ? ' *' : ''
                }`,
              },
            ] as { id: AppFormTab; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                tab === item.id
                  ? 'border-teal-700 text-teal-800'
                  : 'border-transparent text-neutral-600 hover:text-neutral-950'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Scrollable Form Body */}
        <form id="app-record-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
          {errorMsg && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-4 py-2.5">
              {errorMsg}
            </p>
          )}

          {tab === 'basic' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  App Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Package Name (ID) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={150}
                  value={form.packageName}
                  onChange={(e) => updateField('packageName', e.target.value)}
                  placeholder="com.example.myapp"
                  className="w-full px-3.5 py-2 text-sm font-mono border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Google Play Store URL
                </label>
                <input
                  type="url"
                  maxLength={500}
                  value={form.playStoreUrl}
                  onChange={(e) => updateField('playStoreUrl', e.target.value)}
                  placeholder="https://play.google.com/store/apps/details?id=..."
                  className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Category
                </label>
                <select
                  value={form.category}
                  onChange={(e) => updateField('category', e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                >
                  {APP_CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                  {!APP_CATEGORIES.includes(form.category) && form.category && (
                    <option value={form.category}>{form.category}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Status
                </label>
                <select
                  value={form.status}
                  onChange={(e) => updateField('status', e.target.value as AppStatus)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                >
                  <option value="published">Published (Visible publicly)</option>
                  <option value="draft">Draft (Admin only)</option>
                  <option value="review">In Review (Admin only)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Developer / Studio Name
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={form.developerName}
                  onChange={(e) => updateField('developerName', e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Private Support Email (hidden unless enabled globally)
                </label>
                <input
                  type="email"
                  maxLength={180}
                  value={form.supportEmail}
                  onChange={(e) => updateField('supportEmail', e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Policy Effective Date
                </label>
                <input
                  type="date"
                  value={form.effectiveDate}
                  onChange={(e) => updateField('effectiveDate', e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1.5">Rating</label>
                  <input
                    type="text"
                    maxLength={20}
                    value={form.rating}
                    onChange={(e) => updateField('rating', e.target.value)}
                    placeholder="4.7"
                    className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1.5">Installs</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={form.installs}
                    onChange={(e) => updateField('installs', e.target.value)}
                    placeholder="10K+"
                    className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1.5">Version</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={form.version}
                    onChange={(e) => updateField('version', e.target.value)}
                    placeholder="1.0.0"
                    className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'media' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                    App Icon URL (HTTPS)
                  </label>
                  <input
                    type="url"
                    maxLength={800}
                    value={form.iconUrl}
                    onChange={(e) => updateField('iconUrl', e.target.value)}
                    placeholder="https://play-lh.googleusercontent.com/..."
                    className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                    Banner / Feature Graphic URL (optional)
                  </label>
                  <input
                    type="url"
                    maxLength={800}
                    value={form.bannerUrl}
                    onChange={(e) => updateField('bannerUrl', e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Short Description (shown on Home cards)
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={form.shortDescription}
                  onChange={(e) => updateField('shortDescription', e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Full Description
                </label>
                <textarea
                  rows={5}
                  maxLength={5000}
                  value={form.fullDescription}
                  onChange={(e) => updateField('fullDescription', e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 resize-y"
                />
              </div>

              {/* Dynamic Features List */}
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-2">
                  Key Features ({form.features.length}/16)
                </label>
                <div className="flex gap-2 mb-3">
                  <input
                    type="text"
                    value={newFeature}
                    onChange={(e) => setNewFeature(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addFeature();
                      }
                    }}
                    placeholder="Add a key feature highlight..."
                    className="flex-1 px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                  <button
                    type="button"
                    onClick={addFeature}
                    className="inline-flex items-center gap-1 px-3.5 py-2 bg-neutral-900 text-white text-sm rounded-md hover:bg-neutral-800 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add
                  </button>
                </div>
                <ul className="space-y-2">
                  {form.features.map((feat, idx) => (
                    <li key={idx} className="flex items-center justify-between gap-2 bg-neutral-50 border border-neutral-200 rounded-md px-3 py-2 text-sm">
                      <span className="truncate">{feat}</span>
                      <button
                        type="button"
                        onClick={() => updateField('features', form.features.filter((_, i) => i !== idx))}
                        className="text-neutral-400 hover:text-red-600 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Screenshots */}
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-2">
                  Screenshot URLs ({form.screenshots.length}/8)
                </label>
                <div className="flex gap-2 mb-3">
                  <input
                    type="url"
                    value={newScreenshot}
                    onChange={(e) => setNewScreenshot(e.target.value)}
                    placeholder="https://play-lh.googleusercontent.com/..."
                    className="flex-1 px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                  <button
                    type="button"
                    onClick={addScreenshot}
                    className="inline-flex items-center gap-1 px-3.5 py-2 bg-neutral-900 text-white text-sm rounded-md hover:bg-neutral-800 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add
                  </button>
                </div>
                <div className="flex gap-3 overflow-x-auto pb-2">
                  {form.screenshots.map((src, idx) => (
                    <div key={idx} className="relative shrink-0 group">
                      <img
                        src={src}
                        alt={`Screenshot ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="h-28 w-auto rounded-md border border-neutral-200 object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => updateField('screenshots', form.screenshots.filter((_, i) => i !== idx))}
                        className="absolute top-1 right-1 w-6 h-6 bg-neutral-900/80 text-white rounded flex items-center justify-center cursor-pointer"
                        aria-label="Remove screenshot"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'privacy' && (
            <div className="space-y-6">
              {/* Quick Compliance Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {(
                  [
                    { key: 'collectsNoData', label: 'Collects NO personal data' },
                    { key: 'dataEncryptedInTransit', label: 'Data encrypted in transit' },
                    { key: 'userCanRequestDeletion', label: 'Users can request deletion' },
                    { key: 'hasAds', label: 'Contains Advertisements' },
                    { key: 'hasInAppPurchases', label: 'Offers In-App Purchases' },
                  ] as const
                ).map((opt) => (
                  <label
                    key={opt.key}
                    className="flex items-center gap-2.5 p-3 border border-neutral-200 rounded-md text-sm text-neutral-800 cursor-pointer hover:bg-neutral-50"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(form[opt.key])}
                      onChange={(e) => updateField(opt.key, e.target.checked)}
                      className="w-4 h-4 accent-teal-700"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>

              {/* Data Categories */}
              {!form.collectsNoData && (
                <div>
                  <h3 className="text-sm font-semibold text-neutral-950 mb-2">
                    {lang === 'bn' ? 'কোন ধরনের ইউজার ডাটা সংগ্রহ করা হয়?' : 'User Data Collected'}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {DATA_CATEGORIES.map((cat) => (
                      <label
                        key={cat.id}
                        className="flex items-start gap-2.5 p-2.5 border border-neutral-200 rounded-md text-xs cursor-pointer hover:bg-neutral-50"
                      >
                        <input
                          type="checkbox"
                          checked={form.dataCategories.includes(cat.id)}
                          onChange={() => toggleInList('dataCategories', cat.id)}
                          className="mt-0.5 w-4 h-4 accent-teal-700"
                        />
                        <span>
                          <strong className="text-neutral-950 block">
                            {lang === 'bn' ? cat.labelBn : cat.label}
                          </strong>
                          <span className="text-neutral-500">{cat.description}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Data Usage Purposes */}
              <div>
                <h3 className="text-sm font-semibold text-neutral-950 mb-2">
                  {lang === 'bn' ? 'ডাটা ব্যবহারের উদ্দেশ্য' : 'Purposes of Data Use'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {DATA_PURPOSES.map((p) => (
                    <label
                      key={p.id}
                      className="flex items-center gap-2.5 p-2.5 border border-neutral-200 rounded-md text-xs cursor-pointer hover:bg-neutral-50"
                    >
                      <input
                        type="checkbox"
                        checked={form.dataUsagePurposes.includes(p.id)}
                        onChange={() => toggleInList('dataUsagePurposes', p.id)}
                        className="w-4 h-4 accent-teal-700"
                      />
                      <span className="text-neutral-800">{lang === 'bn' ? p.labelBn : p.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Android Permissions */}
              <div>
                <h3 className="text-sm font-semibold text-neutral-950 mb-2">
                  {lang === 'bn' ? 'ব্যবহৃত অ্যান্ড্রয়েড পারমিশন' : 'Android Permissions'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ANDROID_PERMISSIONS.map((perm) => (
                    <label
                      key={perm.id}
                      className="flex items-start gap-2.5 p-2.5 border border-neutral-200 rounded-md text-xs cursor-pointer hover:bg-neutral-50"
                    >
                      <input
                        type="checkbox"
                        checked={form.permissions.includes(perm.id)}
                        onChange={() => toggleInList('permissions', perm.id)}
                        className="mt-0.5 w-4 h-4 accent-teal-700"
                      />
                      <span>
                        <code className="text-neutral-950 font-medium block">{perm.label}</code>
                        <span className="text-neutral-500">{perm.description}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Third-Party SDKs */}
              <div>
                <h3 className="text-sm font-semibold text-neutral-950 mb-2">
                  {lang === 'bn' ? 'থার্ড-পার্টি SDK ও সার্ভিস' : 'Third-Party SDKs & Services'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {THIRD_PARTY_SDKS.map((sdk) => (
                    <label
                      key={sdk.id}
                      className="flex items-start gap-2.5 p-2.5 border border-neutral-200 rounded-md text-xs cursor-pointer hover:bg-neutral-50"
                    >
                      <input
                        type="checkbox"
                        checked={form.thirdPartySdks.includes(sdk.id)}
                        onChange={() => toggleInList('thirdPartySdks', sdk.id)}
                        className="mt-0.5 w-4 h-4 accent-teal-700"
                      />
                      <span>
                        <strong className="text-neutral-950 block">{sdk.label}</strong>
                        <span className="text-neutral-500">{sdk.description}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Retention, Deletion & Addendum */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                    Target Audience
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={form.targetAudience}
                    onChange={(e) => updateField('targetAudience', e.target.value)}
                    placeholder="13+ General Audience"
                    className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                    Data Retention Period
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={form.dataRetentionPeriod}
                    onChange={(e) => updateField('dataRetentionPeriod', e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Data &amp; Account Deletion Instructions
                </label>
                <textarea
                  rows={3}
                  maxLength={1500}
                  value={form.dataDeletionInfo}
                  onChange={(e) => updateField('dataDeletionInfo', e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Children&apos;s Privacy Note
                </label>
                <input
                  type="text"
                  maxLength={800}
                  value={form.childrenPrivacyNote}
                  onChange={(e) => updateField('childrenPrivacyNote', e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Custom App-Specific Policy Clause (optional)
                </label>
                <textarea
                  rows={3}
                  maxLength={4000}
                  value={form.customPolicyAddendum}
                  onChange={(e) => updateField('customPolicyAddendum', e.target.value)}
                  placeholder="Any special disclosure unique to this app..."
                  className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>
          )}

          {tab === 'policy' && (
            <div className="space-y-6">
              {loadingPolicy ? (
                <div className="py-12 text-center text-sm text-neutral-500">
                  Loading app policy page...
                </div>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-neutral-200">
                    <div>
                      <h3 className="text-sm font-semibold text-neutral-950 flex items-center gap-2">
                        <FileText className="w-4 h-4 text-teal-700" />
                        {lang === 'bn'
                          ? `${form.name || 'এই অ্যাপ'} এর আলাদা পলিসি পেইজ`
                          : `Dedicated Policy Page for ${form.name || 'This App'}`}
                      </h3>
                      <p className="text-xs text-neutral-500 mt-1 font-mono">
                        ?page=policy&amp;app={policyPreviewSlug}
                        {policyDraft.isGenerated ? ' · Auto-generated' : hasExistingPolicy ? ' · Custom' : ' · Template'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={resetPolicyToDefault}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-700 bg-white border border-neutral-300 rounded-md hover:bg-neutral-50 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAnalyzeAndGeneratePolicy(false)}
                        disabled={analyzing}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                      >
                        {analyzing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                        {analyzing
                          ? lang === 'bn' ? 'তৈরি হচ্ছে...' : 'Generating...'
                          : lang === 'bn' ? 'নতুন করে অটো-তৈরি করুন' : 'Regenerate from App Info'}
                      </button>
                    </div>
                  </div>

                  {/* Policy Page Metadata */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                        Policy Page Title
                      </label>
                      <input
                        type="text"
                        maxLength={200}
                        value={policyDraft.title}
                        onChange={(e) => patchPolicy({ title: e.target.value })}
                        placeholder={`Privacy Policy for ${form.name || 'My App'}`}
                        className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                        Policy Last Updated Date
                      </label>
                      <input
                        type="date"
                        value={policyDraft.lastUpdated}
                        onChange={(e) => patchPolicy({ lastUpdated: e.target.value })}
                        className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                        Subtitle / Tagline
                      </label>
                      <input
                        type="text"
                        maxLength={600}
                        value={policyDraft.subtitle}
                        onChange={(e) => patchPolicy({ subtitle: e.target.value })}
                        className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                        Jurisdiction / Compliance Note
                      </label>
                      <input
                        type="text"
                        maxLength={160}
                        value={policyDraft.jurisdiction}
                        onChange={(e) => patchPolicy({ jurisdiction: e.target.value })}
                        placeholder="Global · Google Play User Data Policy"
                        className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                        Opening / Intro Paragraph
                      </label>
                      <textarea
                        rows={3}
                        maxLength={4000}
                        value={policyDraft.intro}
                        onChange={(e) => patchPolicy({ intro: e.target.value })}
                        className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 resize-y"
                      />
                    </div>
                  </div>

                  {/* Per-app Section Visibility Toggles */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(
                      [
                        { key: 'showDataMatrix', label: 'Show Data Handling Matrix' },
                        { key: 'showPermissionsTable', label: 'Show Android Permissions Table' },
                        { key: 'showSdkDirectory', label: 'Show Third-Party SDK Directory' },
                        { key: 'showDeletionBox', label: 'Show Data Deletion Request Box' },
                      ] as const
                    ).map((opt) => (
                      <label
                        key={opt.key}
                        className="flex items-center gap-2.5 p-3 border border-neutral-200 rounded-md text-xs font-medium text-neutral-800 cursor-pointer hover:bg-neutral-50"
                      >
                        <input
                          type="checkbox"
                          checked={policyDraft[opt.key]}
                          onChange={(e) => patchPolicy({ [opt.key]: e.target.checked })}
                          className="w-4 h-4 accent-teal-700"
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>

                  {/* Deletion Box Text */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                        Deletion Box Heading
                      </label>
                      <input
                        type="text"
                        maxLength={200}
                        value={policyDraft.deletionHeading}
                        onChange={(e) => patchPolicy({ deletionHeading: e.target.value })}
                        className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                        Deletion Box Summary
                      </label>
                      <textarea
                        rows={2}
                        maxLength={2000}
                        value={policyDraft.deletionSummary}
                        onChange={(e) => patchPolicy({ deletionSummary: e.target.value })}
                        className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 resize-y"
                      />
                    </div>
                  </div>

                  {/* Ordered Custom Policy Sections */}
                  <div className="pt-4 border-t border-neutral-200 space-y-3">
                    <div className="flex items-center justify-between gap-4">
                      <h4 className="text-sm font-semibold text-neutral-950">
                        {lang === 'bn' ? 'পলিসি সেকশনসমূহ' : 'Custom Policy Sections'} ({policyDraft.sections.length}/20)
                      </h4>
                      <button
                        type="button"
                        onClick={addPolicySection}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900 text-white text-xs font-medium rounded-md hover:bg-neutral-800 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Section
                      </button>
                    </div>

                    {policyDraft.sections.length === 0 ? (
                      <p className="text-xs text-neutral-500 border border-dashed border-neutral-300 rounded-lg p-6 text-center">
                        No sections yet. Click &ldquo;Regenerate from App Info&rdquo; or &ldquo;Add Section&rdquo; to create custom policy text for this app.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {policyDraft.sections.map((sec, idx) => (
                          <div
                            key={`${sec.id}-${idx}`}
                            className={`border rounded-lg p-4 space-y-2.5 ${
                              sec.visible
                                ? 'border-neutral-200 bg-neutral-50/60'
                                : 'border-dashed border-neutral-300 bg-neutral-100/60 opacity-75'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-mono text-neutral-500 tabular-nums">
                                #{idx + 1} {!sec.visible ? '· Hidden' : ''}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => movePolicySection(idx, -1)}
                                  disabled={idx === 0}
                                  className="p-1.5 rounded hover:bg-white text-neutral-600 disabled:opacity-30 cursor-pointer"
                                  aria-label="Move up"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => movePolicySection(idx, 1)}
                                  disabled={idx === policyDraft.sections.length - 1}
                                  className="p-1.5 rounded hover:bg-white text-neutral-600 disabled:opacity-30 cursor-pointer"
                                  aria-label="Move down"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updatePolicySection(idx, { visible: !sec.visible })}
                                  className="p-1.5 rounded hover:bg-white text-neutral-600 cursor-pointer"
                                  aria-label="Toggle visibility"
                                >
                                  {sec.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removePolicySection(idx)}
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
                              onChange={(e) => updatePolicySection(idx, { heading: e.target.value })}
                              placeholder="Section heading"
                              className="w-full px-3 py-2 text-sm font-medium bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                            />
                            <textarea
                              rows={4}
                              maxLength={3000}
                              value={sec.body}
                              onChange={(e) => updatePolicySection(idx, { body: e.target.value })}
                              placeholder="Section content tailored for this app..."
                              className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 resize-y"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </form>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-neutral-200 bg-neutral-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-neutral-500">
            {policyDirty
              ? lang === 'bn'
                ? 'এই অ্যাপের নিজস্ব পলিসি পেইজে অসংরক্ষিত পরিবর্তন আছে।'
                : 'Custom policy page changes will be saved with this app.'
              : ''}
          </span>
          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-md hover:bg-neutral-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="app-record-form"
              disabled={saving || analyzing}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving
                ? 'Saving...'
                : isEditing
                  ? 'Save App & Policy'
                  : 'Publish App & Policy'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

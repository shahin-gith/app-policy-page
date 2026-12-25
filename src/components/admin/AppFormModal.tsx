import React, { useState } from 'react';
import {
  DownloadCloud,
  Loader2,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { TODAY_ISO } from '../../defaults';
import { saveAppRecord, slugifyId } from '../../lib/firestoreData';
import {
  ANDROID_PERMISSIONS,
  APP_CATEGORIES,
  AppRecord,
  AppStatus,
  DATA_CATEGORIES,
  DATA_PURPOSES,
  Language,
  THIRD_PARTY_SDKS,
} from '../../types';
import { AppIcon } from '../AppIcon';

interface AppFormModalProps {
  initialApp: AppRecord | null;
  defaultEmail: string;
  defaultDeveloper: string;
  lang: Language;
  onClose: () => void;
  onSaved: (saved: AppRecord) => void;
}

type FormTab = 'basic' | 'media' | 'privacy';

function makeEmptyForm(defaultEmail: string, defaultDeveloper: string): Omit<AppRecord, 'ownerId' | 'createdAt' | 'updatedAt'> {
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
      'Users can request data deletion via our Contact page or by emailing support. Local app data is removed when uninstalling the app.',
    dataRetentionPeriod: 'Retained only as long as needed to provide requested features or up to 90 days for diagnostic logs.',
    childrenPrivacyNote: 'Not directed toward children under the age of 13.',
    targetAudience: '13+ General Audience',
    hasAds: false,
    hasInAppPurchases: false,
    customPolicyAddendum: '',
  };
}

export function AppFormModal({
  initialApp,
  defaultEmail,
  defaultDeveloper,
  lang,
  onClose,
  onSaved,
}: AppFormModalProps) {
  const isEditing = Boolean(initialApp);
  const [tab, setTab] = useState<FormTab>('basic');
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

  const [fetchInput, setFetchInput] = useState(initialApp?.playStoreUrl || '');
  const [fetching, setFetching] = useState(false);
  const [fetchStatus, setFetchStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [newFeature, setNewFeature] = useState('');
  const [newScreenshot, setNewScreenshot] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const updateField = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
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

      setFetchStatus({
        kind: 'ok',
        text: lang === 'bn'
          ? `"${data.name}" এর তথ্য প্লে স্টোর থেকে সফলভাবে আনা হয়েছে।`
          : `Imported details for "${data.name}" from Google Play. Review and save below.`,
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
      const payload = {
        ...form,
        id: isEditing ? form.id : slugifyId(form.id || form.packageName || form.name, 'app'),
      };
      const saved = await saveAppRecord(payload, isEditing);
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

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <AppIcon name={form.name || 'New App'} iconUrl={form.iconUrl} size="sm" />
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-slate-900 truncate">
                {isEditing
                  ? lang === 'bn' ? 'অ্যাপ সম্পাদনা করুন' : `Edit ${form.name || 'App'}`
                  : lang === 'bn' ? 'নতুন অ্যাপ যোগ করুন' : 'Add New App'}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {form.packageName || (lang === 'bn' ? 'প্লে স্টোর লিংক দিয়ে অটো-ফিল করুন' : 'Paste a Play Store link to auto-fill')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Play Store Auto-Fetch Bar */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 shrink-0">
          <label htmlFor="ps-autofetch" className="block text-xs font-semibold text-slate-700 mb-2">
            {lang === 'bn'
              ? 'Google Play Store থেকে অটো-ফেচ (লিংক বা প্যাকেজ আইডি দিন)'
              : 'Auto-Fetch from Google Play Store (URL or Package Name)'}
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              id="ps-autofetch"
              type="text"
              value={fetchInput}
              onChange={(e) => setFetchInput(e.target.value)}
              placeholder="https://play.google.com/store/apps/details?id=com.example.app"
              className="flex-1 px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
            />
            <button
              type="button"
              onClick={handleAutoFetch}
              disabled={fetching}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-teal-700 text-white text-sm font-medium rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {fetching ? <Loader2 className="w-4 h-4 animate-spin" /> : <DownloadCloud className="w-4 h-4" />}
              {fetching
                ? lang === 'bn' ? 'আনা হচ্ছে...' : 'Fetching...'
                : lang === 'bn' ? 'অটো-ফেচ করুন' : 'Fetch Details'}
            </button>
          </div>
          {fetchStatus && (
            <p
              className={`mt-2 text-xs ${
                fetchStatus.kind === 'ok' ? 'text-teal-800' : 'text-red-700'
              }`}
            >
              {fetchStatus.text}
            </p>
          )}
        </div>

        {/* Form Tabs */}
        <div className="px-6 pt-3 border-b border-slate-200 flex items-center gap-1 overflow-x-auto shrink-0">
          {(
            [
              { id: 'basic', label: lang === 'bn' ? '১. মৌলিক তথ্য' : '1. Basic Info' },
              { id: 'media', label: lang === 'bn' ? '২. বিবরণ, ফিচার ও ছবি' : '2. Description & Media' },
              { id: 'privacy', label: lang === 'bn' ? '৩. ডাটা হ্যান্ডলিং ও পলিসি' : '3. Data Handling & Policy' },
            ] as { id: FormTab; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                tab === item.id
                  ? 'border-teal-700 text-teal-800'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Scrollable Form Body */}
        <form id="app-record-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
          {errorMsg && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
              {errorMsg}
            </p>
          )}

          {tab === 'basic' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  App Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Package Name (ID) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={150}
                  value={form.packageName}
                  onChange={(e) => updateField('packageName', e.target.value)}
                  placeholder="com.example.myapp"
                  className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Google Play Store URL
                </label>
                <input
                  type="url"
                  maxLength={500}
                  value={form.playStoreUrl}
                  onChange={(e) => updateField('playStoreUrl', e.target.value)}
                  placeholder="https://play.google.com/store/apps/details?id=..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Category
                </label>
                <select
                  value={form.category}
                  onChange={(e) => updateField('category', e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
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
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Status
                </label>
                <select
                  value={form.status}
                  onChange={(e) => updateField('status', e.target.value as AppStatus)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
                >
                  <option value="published">Published (Visible publicly)</option>
                  <option value="draft">Draft (Admin only)</option>
                  <option value="review">In Review (Admin only)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Developer / Studio Name
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={form.developerName}
                  onChange={(e) => updateField('developerName', e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Support Email
                </label>
                <input
                  type="email"
                  maxLength={180}
                  value={form.supportEmail}
                  onChange={(e) => updateField('supportEmail', e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Policy Effective Date
                </label>
                <input
                  type="date"
                  value={form.effectiveDate}
                  onChange={(e) => updateField('effectiveDate', e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Rating</label>
                  <input
                    type="text"
                    maxLength={20}
                    value={form.rating}
                    onChange={(e) => updateField('rating', e.target.value)}
                    placeholder="4.7"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Installs</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={form.installs}
                    onChange={(e) => updateField('installs', e.target.value)}
                    placeholder="10K+"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Version</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={form.version}
                    onChange={(e) => updateField('version', e.target.value)}
                    placeholder="1.0.0"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'media' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    App Icon URL (HTTPS)
                  </label>
                  <input
                    type="url"
                    maxLength={800}
                    value={form.iconUrl}
                    onChange={(e) => updateField('iconUrl', e.target.value)}
                    placeholder="https://play-lh.googleusercontent.com/..."
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Banner / Feature Graphic URL (optional)
                  </label>
                  <input
                    type="url"
                    maxLength={800}
                    value={form.bannerUrl}
                    onChange={(e) => updateField('bannerUrl', e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Short Description (shown on Home cards)
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={form.shortDescription}
                  onChange={(e) => updateField('shortDescription', e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Full Description
                </label>
                <textarea
                  rows={5}
                  maxLength={5000}
                  value={form.fullDescription}
                  onChange={(e) => updateField('fullDescription', e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700 resize-y"
                />
              </div>

              {/* Dynamic Features List */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">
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
                    className="flex-1 px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                  <button
                    type="button"
                    onClick={addFeature}
                    className="inline-flex items-center gap-1 px-3.5 py-2 bg-slate-900 text-white text-sm rounded-lg hover:bg-slate-800 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add
                  </button>
                </div>
                <ul className="space-y-2">
                  {form.features.map((feat, idx) => (
                    <li key={idx} className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm">
                      <span className="truncate">{feat}</span>
                      <button
                        type="button"
                        onClick={() => updateField('features', form.features.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Screenshots */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">
                  Screenshot URLs ({form.screenshots.length}/8)
                </label>
                <div className="flex gap-2 mb-3">
                  <input
                    type="url"
                    value={newScreenshot}
                    onChange={(e) => setNewScreenshot(e.target.value)}
                    placeholder="https://play-lh.googleusercontent.com/..."
                    className="flex-1 px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                  <button
                    type="button"
                    onClick={addScreenshot}
                    className="inline-flex items-center gap-1 px-3.5 py-2 bg-slate-900 text-white text-sm rounded-lg hover:bg-slate-800 cursor-pointer"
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
                        className="h-28 w-auto rounded-lg border border-slate-200 object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => updateField('screenshots', form.screenshots.filter((_, i) => i !== idx))}
                        className="absolute top-1 right-1 w-6 h-6 bg-slate-900/80 text-white rounded-md flex items-center justify-center cursor-pointer"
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
                    className="flex items-center gap-2.5 p-3 border border-slate-200 rounded-lg text-sm text-slate-800 cursor-pointer hover:bg-slate-50"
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
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">
                    {lang === 'bn' ? 'কোন ধরনের ইউজার ডাটা সংগ্রহ করা হয়?' : 'User Data Collected'}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {DATA_CATEGORIES.map((cat) => (
                      <label
                        key={cat.id}
                        className="flex items-start gap-2.5 p-2.5 border border-slate-200 rounded-lg text-xs cursor-pointer hover:bg-slate-50"
                      >
                        <input
                          type="checkbox"
                          checked={form.dataCategories.includes(cat.id)}
                          onChange={() => toggleInList('dataCategories', cat.id)}
                          className="mt-0.5 w-4 h-4 accent-teal-700"
                        />
                        <span>
                          <strong className="text-slate-900 block">
                            {lang === 'bn' ? cat.labelBn : cat.label}
                          </strong>
                          <span className="text-slate-500">{cat.description}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Data Usage Purposes */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-2">
                  {lang === 'bn' ? 'ডাটা ব্যবহারের উদ্দেশ্য' : 'Purposes of Data Use'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {DATA_PURPOSES.map((p) => (
                    <label
                      key={p.id}
                      className="flex items-center gap-2.5 p-2.5 border border-slate-200 rounded-lg text-xs cursor-pointer hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={form.dataUsagePurposes.includes(p.id)}
                        onChange={() => toggleInList('dataUsagePurposes', p.id)}
                        className="w-4 h-4 accent-teal-700"
                      />
                      <span className="text-slate-800">{lang === 'bn' ? p.labelBn : p.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Android Permissions */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-2">
                  {lang === 'bn' ? 'ব্যবহৃত অ্যান্ড্রয়েড পারমিশন' : 'Android Permissions'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ANDROID_PERMISSIONS.map((perm) => (
                    <label
                      key={perm.id}
                      className="flex items-start gap-2.5 p-2.5 border border-slate-200 rounded-lg text-xs cursor-pointer hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={form.permissions.includes(perm.id)}
                        onChange={() => toggleInList('permissions', perm.id)}
                        className="mt-0.5 w-4 h-4 accent-teal-700"
                      />
                      <span>
                        <code className="text-slate-900 font-medium block">{perm.label}</code>
                        <span className="text-slate-500">{perm.description}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Third-Party SDKs */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-2">
                  {lang === 'bn' ? 'থার্ড-পার্টি SDK ও সার্ভিস' : 'Third-Party SDKs & Services'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {THIRD_PARTY_SDKS.map((sdk) => (
                    <label
                      key={sdk.id}
                      className="flex items-start gap-2.5 p-2.5 border border-slate-200 rounded-lg text-xs cursor-pointer hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={form.thirdPartySdks.includes(sdk.id)}
                        onChange={() => toggleInList('thirdPartySdks', sdk.id)}
                        className="mt-0.5 w-4 h-4 accent-teal-700"
                      />
                      <span>
                        <strong className="text-slate-900 block">{sdk.label}</strong>
                        <span className="text-slate-500">{sdk.description}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Retention, Deletion & Addendum */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Target Audience
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={form.targetAudience}
                    onChange={(e) => updateField('targetAudience', e.target.value)}
                    placeholder="13+ General Audience"
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Data Retention Period
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={form.dataRetentionPeriod}
                    onChange={(e) => updateField('dataRetentionPeriod', e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Data &amp; Account Deletion Instructions
                </label>
                <textarea
                  rows={3}
                  maxLength={1500}
                  value={form.dataDeletionInfo}
                  onChange={(e) => updateField('dataDeletionInfo', e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Children&apos;s Privacy Note
                </label>
                <input
                  type="text"
                  maxLength={800}
                  value={form.childrenPrivacyNote}
                  onChange={(e) => updateField('childrenPrivacyNote', e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Custom App-Specific Policy Clause (optional)
                </label>
                <textarea
                  rows={3}
                  maxLength={4000}
                  value={form.customPolicyAddendum}
                  onChange={(e) => updateField('customPolicyAddendum', e.target.value)}
                  placeholder="Any special disclosure unique to this app..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>
          )}
        </form>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="app-record-form"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Publish / Save App'}
          </button>
        </div>
      </div>
    </div>
  );
}

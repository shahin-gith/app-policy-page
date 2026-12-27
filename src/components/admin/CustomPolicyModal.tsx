import { FormEvent, useState } from 'react';
import { Loader2, Plus, Save, Trash2, X } from 'lucide-react';
import { TODAY_ISO } from '../../defaults';
import {
  createSharedPolicy,
  slugifyId,
  splitTextIntoPolicyContent,
  updateSharedPolicy,
} from '../../lib/firestoreData';
import {
  APP_CATEGORIES,
  Language,
  PageSection,
  SharedPolicyRecord,
} from '../../types';

interface CustomPolicyModalProps {
  initialRecord: SharedPolicyRecord | null;
  defaultDeveloper: string;
  lang: Language;
  onClose: () => void;
  onSaved: (record: SharedPolicyRecord) => void;
}

const CATEGORY_OPTIONS = APP_CATEGORIES.filter((c) => c !== 'All');

export function CustomPolicyModal({
  initialRecord,
  defaultDeveloper,
  lang,
  onClose,
  onSaved,
}: CustomPolicyModalProps) {
  const isEditing = Boolean(initialRecord);
  const [appName, setAppName] = useState(initialRecord?.appName || '');
  const [customSlug, setCustomSlug] = useState(initialRecord?.id || '');
  const [packageName, setPackageName] = useState(initialRecord?.packageName || '');
  const [developerName, setDeveloperName] = useState(
    initialRecord?.developerName || defaultDeveloper,
  );
  const [category, setCategory] = useState(initialRecord?.category || 'Utilities');
  const [title, setTitle] = useState(initialRecord?.title || '');
  const [subtitle, setSubtitle] = useState(initialRecord?.subtitle || '');
  const [lastUpdated, setLastUpdated] = useState(initialRecord?.lastUpdated || TODAY_ISO);
  const [pasteMode, setPasteMode] = useState(!isEditing);
  const [fullText, setFullText] = useState(() => {
    if (!initialRecord) return '';
    const blocks: string[] = [];
    if (initialRecord.intro) blocks.push(initialRecord.intro);
    initialRecord.sections.forEach((s) => {
      if (s.heading && s.body) blocks.push(`${s.heading}\n${s.body}`);
      else if (s.body) blocks.push(s.body);
    });
    return blocks.join('\n\n');
  });
  const [intro, setIntro] = useState(initialRecord?.intro || '');
  const [sections, setSections] = useState<PageSection[]>(
    initialRecord?.sections || [],
  );
  const [deletionHeading, setDeletionHeading] = useState(
    initialRecord?.deletionHeading || 'Data Retention & Deletion Requests',
  );
  const [deletionSummary, setDeletionSummary] = useState(
    initialRecord?.deletionSummary || '',
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const effectiveSlugPreview = customSlug
    ? slugifyId(customSlug, 'policy')
    : appName || packageName
      ? slugifyId(packageName || appName, 'policy')
      : 'your-app-name';

  const addSection = () => {
    if (sections.length >= 20) return;
    setSections((prev) => [
      ...prev,
      {
        id: `sec-${Date.now().toString(36)}`,
        heading: '',
        body: '',
        visible: true,
      },
    ]);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = appName.trim();
    if (!cleanName) {
      setErrorMsg(lang === 'bn' ? 'অ্যাপের নাম লিখুন।' : 'App name is required.');
      return;
    }

    let finalIntro = intro.trim();
    let finalSections = sections.filter((s) => s.heading.trim() || s.body.trim());

    if (pasteMode) {
      const cleanedText = fullText.trim();
      if (!cleanedText) {
        setErrorMsg(
          lang === 'bn'
            ? 'পলিসির লেখা পেস্ট করুন বা লিখুন।'
            : 'Please paste or write your privacy policy text.',
        );
        return;
      }
      const parsed = splitTextIntoPolicyContent(cleanedText);
      finalIntro = parsed.intro;
      finalSections = parsed.sections;
    } else if (!finalIntro && finalSections.length === 0) {
      setErrorMsg(
        lang === 'bn'
          ? 'ভূমিকা অথবা অন্তত একটি সেকশন লিখুন।'
          : 'Please enter an intro paragraph or at least one policy section.',
      );
      return;
    }

    setSaving(true);
    setErrorMsg('');

    const payload = {
      appName: cleanName,
      packageName: packageName.trim(),
      developerName: developerName.trim(),
      category,
      referenceUrl: initialRecord?.referenceUrl || '',
      shortDescription: initialRecord?.shortDescription || finalIntro.slice(0, 350),
      collectsNoData: initialRecord?.collectsNoData ?? false,
      dataCategories: initialRecord?.dataCategories || [],
      dataUsagePurposes: initialRecord?.dataUsagePurposes || [],
      permissions: initialRecord?.permissions || [],
      thirdPartySdks: initialRecord?.thirdPartySdks || [],
      dataEncryptedInTransit: initialRecord?.dataEncryptedInTransit ?? true,
      userCanRequestDeletion: initialRecord?.userCanRequestDeletion ?? true,
      dataRetentionPeriod: initialRecord?.dataRetentionPeriod || '',
      dataDeletionInfo: initialRecord?.dataDeletionInfo || '',
      childrenPrivacyNote: initialRecord?.childrenPrivacyNote || '',
      targetAudience: initialRecord?.targetAudience || '13+ General Audience',
      hasAds: initialRecord?.hasAds ?? false,
      hasInAppPurchases: initialRecord?.hasInAppPurchases ?? false,
      customPolicyAddendum: initialRecord?.customPolicyAddendum || '',
      title: title.trim() || `Privacy Policy for ${cleanName}`,
      subtitle:
        subtitle.trim() ||
        (packageName.trim()
          ? `Privacy policy for ${packageName.trim()}`
          : `Dedicated privacy policy for ${cleanName}`),
      intro: finalIntro,
      lastUpdated: lastUpdated || TODAY_ISO,
      jurisdiction: initialRecord?.jurisdiction || '',
      deletionHeading: deletionHeading.trim(),
      deletionSummary: deletionSummary.trim(),
      sections: finalSections,
    };

    try {
      const saved =
        isEditing && initialRecord
          ? await updateSharedPolicy(initialRecord.id, payload)
          : await createSharedPolicy(payload, true, customSlug.trim() || packageName.trim() || cleanName);
      onSaved(saved);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save policy page.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-neutral-950/50 backdrop-blur-xs flex items-start justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-3xl bg-white border border-neutral-200 rounded-xl shadow-xl my-8 overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-neutral-950">
              {isEditing
                ? lang === 'bn'
                  ? 'কাস্টম পলিসি পেইজ এডিট করুন'
                  : 'Edit Custom Policy Page'
                : lang === 'bn'
                  ? 'নতুন কাস্টম পলিসি পেইজ তৈরি করুন'
                  : 'Create Custom Policy Page'}
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5 font-mono truncate">
              /?page=policy&amp;share={effectiveSlugPreview}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {errorMsg && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-4 py-2.5">
              {errorMsg}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                {lang === 'bn' ? 'অ্যাপের নাম *' : 'App Name *'}
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                placeholder="e.g. Daily Notes Pro"
                className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                {lang === 'bn' ? 'কাস্টম লিংক নাম (URL Slug)' : 'Custom Link Slug'}
              </label>
              <input
                type="text"
                maxLength={80}
                disabled={isEditing}
                value={customSlug}
                onChange={(e) => setCustomSlug(e.target.value)}
                placeholder="daily-notes-pro"
                className="w-full px-3.5 py-2 text-sm font-mono border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 disabled:bg-neutral-100 disabled:text-neutral-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                {lang === 'bn' ? 'প্যাকেজ আইডি (ঐচ্ছিক)' : 'Package ID (optional)'}
              </label>
              <input
                type="text"
                maxLength={150}
                value={packageName}
                onChange={(e) => setPackageName(e.target.value)}
                placeholder="com.yourstudio.dailynotes"
                className="w-full px-3.5 py-2 text-sm font-mono border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                {lang === 'bn' ? 'ডেভেলপারের নাম' : 'Developer Name'}
              </label>
              <input
                type="text"
                maxLength={120}
                value={developerName}
                onChange={(e) => setDeveloperName(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                {lang === 'bn' ? 'ক্যাটাগরি' : 'Category'}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 cursor-pointer"
              >
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                {lang === 'bn' ? 'সর্বশেষ আপডেটের তারিখ' : 'Last Updated Date'}
              </label>
              <input
                type="date"
                value={lastUpdated}
                onChange={(e) => setLastUpdated(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                {lang === 'bn' ? 'পেইজ শিরোনাম (ঐচ্ছিক)' : 'Policy Title (optional)'}
              </label>
              <input
                type="text"
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={appName ? `Privacy Policy for ${appName}` : 'Privacy Policy for Your App'}
                className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                {lang === 'bn' ? 'সাবটাইটেল (ঐচ্ছিক)' : 'Subtitle (optional)'}
              </label>
              <input
                type="text"
                maxLength={600}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Effective date and brief summary"
                className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-neutral-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-neutral-600 uppercase tracking-wider">
                {lang === 'bn' ? 'পলিসির লেখা' : 'Policy Content'}
              </span>
              <div className="inline-flex border border-neutral-200 rounded-md overflow-hidden text-xs">
                <button
                  type="button"
                  onClick={() => setPasteMode(true)}
                  className={`px-3 py-1.5 font-medium cursor-pointer ${
                    pasteMode ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-600 hover:bg-neutral-50'
                  }`}
                >
                  {lang === 'bn' ? 'সম্পূর্ণ লেখা পেস্ট করুন' : 'Paste Full Text'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (pasteMode && fullText.trim() && !intro && sections.length === 0) {
                      const parsed = splitTextIntoPolicyContent(fullText);
                      setIntro(parsed.intro);
                      setSections(parsed.sections);
                    }
                    setPasteMode(false);
                  }}
                  className={`px-3 py-1.5 font-medium cursor-pointer ${
                    !pasteMode ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-600 hover:bg-neutral-50'
                  }`}
                >
                  {lang === 'bn' ? 'সেকশন হিসেবে লিখুন' : 'Edit Sections'}
                </button>
              </div>
            </div>

            {pasteMode ? (
              <div>
                <textarea
                  rows={12}
                  value={fullText}
                  onChange={(e) => setFullText(e.target.value)}
                  placeholder={
                    lang === 'bn'
                      ? 'এখানে আপনার সম্পূর্ণ প্রাইভেসি পলিসি লিখুন বা পেস্ট করুন।\n\nশিরোনাম ও অনুচ্ছেদের মাঝে খালি লাইন রাখলে অটো সুন্দর সেকশন হিসেবে সাজিয়ে দেখাবে।'
                      : 'Write or paste your complete Privacy Policy here.\n\nPut blank lines between headings and paragraphs to format them cleanly into sections.'
                  }
                  className="w-full px-3.5 py-2.5 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 resize-y leading-relaxed"
                />
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    {lang === 'bn' ? 'ভূমিকা (Intro)' : 'Intro Paragraph'}
                  </label>
                  <textarea
                    rows={3}
                    maxLength={4000}
                    value={intro}
                    onChange={(e) => setIntro(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 resize-y"
                  />
                </div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-neutral-700">
                      {lang === 'bn' ? 'সেকশনসমূহ' : 'Sections'} ({sections.length}/20)
                    </span>
                    <button
                      type="button"
                      onClick={addSection}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-neutral-900 text-white text-xs font-medium rounded hover:bg-neutral-800 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      {lang === 'bn' ? 'সেকশন যোগ' : 'Add Section'}
                    </button>
                  </div>
                  {sections.map((sec, idx) => (
                    <div
                      key={sec.id}
                      className="border border-neutral-200 bg-neutral-50 rounded-md p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono text-neutral-500">#{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => setSections((p) => p.filter((_, i) => i !== idx))}
                          className="p-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <input
                        type="text"
                        maxLength={200}
                        value={sec.heading}
                        onChange={(e) =>
                          setSections((p) =>
                            p.map((item, i) =>
                              i === idx ? { ...item, heading: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Heading"
                        className="w-full px-3 py-1.5 text-sm font-medium bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                      />
                      <textarea
                        rows={3}
                        maxLength={3000}
                        value={sec.body}
                        onChange={(e) =>
                          setSections((p) =>
                            p.map((item, i) =>
                              i === idx ? { ...item, body: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Section body..."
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
                {lang === 'bn' ? 'ডাটা ডিলিট বক্স শিরোনাম (ঐচ্ছিক)' : 'Deletion Box Heading (optional)'}
              </label>
              <input
                type="text"
                maxLength={200}
                value={deletionHeading}
                onChange={(e) => setDeletionHeading(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                {lang === 'bn' ? 'ডাটা ডিলিট বিবরণ (ঐচ্ছিক)' : 'Deletion Box Summary (optional)'}
              </label>
              <input
                type="text"
                maxLength={2000}
                value={deletionSummary}
                onChange={(e) => setDeletionSummary(e.target.value)}
                placeholder="Users can request deletion via the Feedback page."
                className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-neutral-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white border border-neutral-300 text-neutral-700 text-sm font-medium rounded-md hover:bg-neutral-50 cursor-pointer"
            >
              {lang === 'bn' ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 bg-teal-700 text-white text-sm font-medium rounded-md hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {isEditing
                ? lang === 'bn'
                  ? 'পরিবর্তন সেভ করুন'
                  : 'Save Changes'
                : lang === 'bn'
                  ? 'পেইজ তৈরি ও লিংক নিন'
                  : 'Create Page & Get Link'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

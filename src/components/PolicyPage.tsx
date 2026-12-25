import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { UI_TEXT } from '../i18n';
import { generateStandalonePolicyHtml } from '../lib/policyExport';
import {
  ANDROID_PERMISSIONS,
  AppRecord,
  DATA_CATEGORIES,
  DATA_PURPOSES,
  Language,
  PageRoute,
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
  onSelectApp: (slug: string) => void;
  onNavigate: (route: PageRoute, appSlug?: string) => void;
}

export function PolicyPage({
  brand,
  privacy,
  apps,
  selectedAppSlug,
  lang,
  onSelectApp,
  onNavigate,
}: PolicyPageProps) {
  const t = UI_TEXT[lang];
  const [copied, setCopied] = useState(false);

  const selectedApp = useMemo(() => {
    if (!selectedAppSlug) return null;
    return (
      apps.find(
        (a) => a.id === selectedAppSlug || a.packageName === selectedAppSlug,
      ) || null
    );
  }, [apps, selectedAppSlug]);

  const coveredApps = selectedApp ? [selectedApp] : apps;
  const showAppsSection = privacy.meta.autoIncludeApps !== 'false';
  const showMatrix = privacy.meta.showDataMatrix !== 'false';
  const showPermissions = privacy.meta.showPermissionsTable !== 'false';
  const showSdks = privacy.meta.showSdkDirectory !== 'false';
  const showExportBar = privacy.meta.showExportBar !== 'false';
  const showDeletionBox = privacy.meta.showDeletionBox !== 'false';
  const visibleSections = privacy.sections.filter((s) => s.visible);

  const showEmail = brand.meta.showEmailPublicly === 'true';
  const contactEmail = showEmail ? selectedApp?.supportEmail || brand.meta.contactEmail || '' : '';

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
    if (selectedApp) {
      url.searchParams.set('app', selectedApp.id);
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

  const handleDownloadHtml = () => {
    const html = generateStandalonePolicyHtml({ brand, privacy, apps, selectedApp });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const dlUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = dlUrl;
    a.download = selectedApp ? `privacy-policy-${selectedApp.id}.html` : 'privacy-policy-unified.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(dlUrl);
  };

  const coveredHeading = privacy.meta.coveredAppsHeading || t.coveredApps;
  const matrixHeading = privacy.meta.dataMatrixHeading || t.dataHandlingMatrix;
  const permHeading = privacy.meta.permissionsHeading || t.permissionsTitle;
  const sdkHeading = privacy.meta.sdkHeading || t.thirdPartyTitle;
  const deletionHeading = privacy.meta.deletionHeading || t.retentionTitle;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 md:py-14">
      <div className="pb-8 border-b border-neutral-200 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-teal-700 mb-2">
            {selectedApp?.developerName || brand.meta.developerName || brand.title}
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-neutral-950">
            {selectedApp ? `${selectedApp.name} — ${privacy.title}` : privacy.title}
          </h1>
          <p className="mt-3 text-base text-neutral-600 leading-relaxed">
            {selectedApp
              ? `App-specific privacy disclosure for ${selectedApp.packageName}`
              : privacy.subtitle}
          </p>
          <p className="mt-3 text-xs text-neutral-500 tabular-nums">
            {t.lastUpdated}: {selectedApp?.effectiveDate || privacy.lastUpdated}
            {privacy.meta.jurisdiction ? ` · ${privacy.meta.jurisdiction}` : ''}
          </p>
        </div>

        {showExportBar && (
          <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-neutral-300 rounded-md text-xs font-medium text-neutral-800 hover:bg-neutral-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-teal-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? t.copied : t.copyLink}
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

      {apps.length > 0 && (
        <div className="no-print py-4 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
          <label htmlFor="policy-app-select" className="text-sm font-medium text-neutral-700">
            {t.selectAppPolicy}
          </label>
          <select
            id="policy-app-select"
            value={selectedApp ? selectedApp.id : ''}
            onChange={(e) => onSelectApp(e.target.value)}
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
            {privacy.intro}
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
                        <span className="text-xs font-mono text-neutral-500">{app.packageName}</span>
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
                {privacy.meta.deletionSummary}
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

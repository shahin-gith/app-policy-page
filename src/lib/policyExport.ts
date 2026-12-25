import {
  ANDROID_PERMISSIONS,
  AppRecord,
  DATA_CATEGORIES,
  DATA_PURPOSES,
  SitePageData,
  THIRD_PARTY_SDKS,
} from '../types';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function generateStandalonePolicyHtml(options: {
  brand: SitePageData;
  privacy: SitePageData;
  apps: AppRecord[];
  selectedApp: AppRecord | null;
}): string {
  const { brand, privacy, apps, selectedApp } = options;
  const coveredApps = selectedApp ? [selectedApp] : apps;
  const showEmail = brand.meta.showEmailPublicly === 'true';
  const contactEmail = showEmail ? selectedApp?.supportEmail || brand.meta.contactEmail || '' : '';
  const devName = selectedApp?.developerName || brand.meta.developerName || brand.title;
  const title = selectedApp
    ? `Privacy Policy — ${selectedApp.name}`
    : `${privacy.title} — ${brand.meta.brandName || brand.title}`;

  const sectionsHtml = privacy.sections
    .filter((s) => s.visible)
    .map(
      (s) => `
    <section style="margin-bottom:28px;">
      <h2 style="font-size:20px;margin:0 0 8px;color:#111827;">${escapeHtml(s.heading)}</h2>
      <p style="margin:0;color:#374151;line-height:1.7;">${escapeHtml(s.body).replace(/\n/g, '<br/>')}</p>
    </section>`,
    )
    .join('\n');

  const appsHtml = coveredApps
    .map((app) => {
      const catNames = app.collectsNoData
        ? 'No personal data collected'
        : app.dataCategories
            .map((id) => DATA_CATEGORIES.find((c) => c.id === id)?.label || id)
            .join(', ') || 'None specified';
      const purposeNames = app.dataUsagePurposes
        .map((id) => DATA_PURPOSES.find((p) => p.id === id)?.label || id)
        .join(', ') || 'Core functionality';
      const permNames = app.permissions
        .map((id) => ANDROID_PERMISSIONS.find((p) => p.id === id)?.label || id)
        .join(', ') || 'None declared';
      const sdkLinks = app.thirdPartySdks
        .map((id) => {
          const sdk = THIRD_PARTY_SDKS.find((s) => s.id === id);
          if (!sdk) return escapeHtml(id);
          return sdk.policyUrl
            ? `<a href="${escapeHtml(sdk.policyUrl)}" target="_blank" rel="noopener noreferrer" style="color:#0f766e;">${escapeHtml(sdk.label)}</a>`
            : escapeHtml(sdk.label);
        })
        .join(', ') || 'None';

      return `
      <div style="border-top:1px solid #e5e7eb;padding:18px 0;">
        <h3 style="margin:0 0 4px;font-size:17px;color:#111827;">${escapeHtml(app.name)}</h3>
        <p style="margin:0 0 12px;font-size:13px;color:#6b7280;font-family:monospace;">${escapeHtml(app.packageName)} · Effective ${escapeHtml(app.effectiveDate)}</p>
        <p style="margin:0 0 6px;font-size:14px;"><strong>Data Collected:</strong> ${escapeHtml(catNames)}</p>
        <p style="margin:0 0 6px;font-size:14px;"><strong>Purpose:</strong> ${escapeHtml(purposeNames)}</p>
        <p style="margin:0 0 6px;font-size:14px;"><strong>Permissions:</strong> ${escapeHtml(permNames)}</p>
        <p style="margin:0 0 6px;font-size:14px;"><strong>Third-Party SDKs:</strong> ${sdkLinks}</p>
        <p style="margin:0 0 6px;font-size:14px;"><strong>Encrypted in Transit:</strong> ${app.dataEncryptedInTransit ? 'Yes' : 'No'} · <strong>Ads:</strong> ${app.hasAds ? 'Yes' : 'No'} · <strong>Deletion Available:</strong> ${app.userCanRequestDeletion ? 'Yes' : 'No'}</p>
        ${app.dataRetentionPeriod ? `<p style="margin:0 0 6px;font-size:14px;"><strong>Retention:</strong> ${escapeHtml(app.dataRetentionPeriod)}</p>` : ''}
        ${app.dataDeletionInfo ? `<p style="margin:0 0 6px;font-size:14px;"><strong>Data Deletion:</strong> ${escapeHtml(app.dataDeletionInfo)}</p>` : ''}
        ${app.customPolicyAddendum ? `<p style="margin:10px 0 0;font-size:14px;color:#374151;"><strong>Additional Note:</strong> ${escapeHtml(app.customPolicyAddendum)}</p>` : ''}
      </div>`;
    })
    .join('\n');

  const contactFooter = contactEmail
    ? `Contact: <a href="mailto:${escapeHtml(contactEmail)}" style="color:#0f766e;">${escapeHtml(contactEmail)}</a>`
    : 'For questions or data deletion requests, please use the Feedback &amp; Data Request form on our portal.';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;background:#fafafa;color:#111827;margin:0;padding:32px 16px;">
  <main style="max-width:780px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;padding:40px 32px;">
    <p style="margin:0 0 6px;font-size:13px;color:#0f766e;font-weight:600;">${escapeHtml(devName)}</p>
    <h1 style="margin:0 0 8px;font-size:32px;line-height:1.15;letter-spacing:-0.02em;">${escapeHtml(title)}</h1>
    <p style="margin:0 0 24px;font-size:13px;color:#6b7280;">Last updated: ${escapeHtml(privacy.lastUpdated)}</p>
    <p style="margin:0 0 28px;color:#374151;line-height:1.7;">${escapeHtml(privacy.intro)}</p>
    ${appsHtml ? `<h2 style="font-size:20px;margin:0 0 8px;">${escapeHtml(privacy.meta.coveredAppsHeading || 'Covered Applications & Data Handling')}</h2>${appsHtml}` : ''}
    <div style="margin-top:28px;">${sectionsHtml}</div>
    <hr style="border:none;border-top:1px solid #e5e7eb;margin:32px 0;" />
    <p style="margin:0;font-size:14px;color:#4b5563;">${contactFooter}</p>
  </main>
</body>
</html>`;
}

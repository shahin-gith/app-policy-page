import { AppRecord } from '../types';

export interface PortfolioSummary {
  totalApps: number;
  categories: { name: string; count: number }[];
  totalInstalls: number;
  totalInstallsLabel: string;
  averageRating: string;
  ratedCount: number;
  noDataCount: number;
  encryptedCount: number;
  adsFreeCount: number;
  latestDate: string;
}

export function parseInstallsCount(raw: string): number {
  if (!raw) return 0;
  const cleaned = raw.trim().toUpperCase().replace(/,/g, '').replace(/\+/g, '').replace(/\s+DOWNLOADS?/, '');
  const match = cleaned.match(/^(\d+(?:\.\d+)?)([KMB])?$/);
  if (!match) {
    const digits = cleaned.match(/(\d+)/);
    return digits ? Number(digits[1]) : 0;
  }
  const num = Number(match[1]);
  if (Number.isNaN(num)) return 0;
  const suffix = match[2];
  if (suffix === 'B') return Math.round(num * 1_000_000_000);
  if (suffix === 'M') return Math.round(num * 1_000_000);
  if (suffix === 'K') return Math.round(num * 1_000);
  return Math.round(num);
}

export function formatCompactInstalls(total: number): string {
  if (total <= 0) return '—';
  if (total >= 1_000_000_000) return `${(total / 1_000_000_000).toFixed(total % 1_000_000_000 === 0 ? 0 : 1)}B+`;
  if (total >= 1_000_000) return `${(total / 1_000_000).toFixed(total % 1_000_000 === 0 ? 0 : 1)}M+`;
  if (total >= 1_000) return `${Math.round(total / 1_000).toLocaleString()}K+`;
  return `${total.toLocaleString()}+`;
}

export function computePortfolioSummary(apps: AppRecord[]): PortfolioSummary {
  const catMap = new Map<string, number>();
  let totalInstalls = 0;
  let ratingSum = 0;
  let ratedCount = 0;
  let noDataCount = 0;
  let encryptedCount = 0;
  let adsFreeCount = 0;
  let latestDate = '';

  for (const app of apps) {
    const cat = (app.category || 'Utilities').trim();
    catMap.set(cat, (catMap.get(cat) || 0) + 1);

    totalInstalls += parseInstallsCount(app.installs);

    const r = Number(app.rating);
    if (app.rating && !Number.isNaN(r) && r > 0 && r <= 5) {
      ratingSum += r;
      ratedCount += 1;
    }

    if (app.collectsNoData) noDataCount += 1;
    if (app.dataEncryptedInTransit) encryptedCount += 1;
    if (!app.hasAds) adsFreeCount += 1;
    if (app.effectiveDate && app.effectiveDate > latestDate) {
      latestDate = app.effectiveDate;
    }
  }

  const categories = Array.from(catMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  return {
    totalApps: apps.length,
    categories,
    totalInstalls,
    totalInstallsLabel: formatCompactInstalls(totalInstalls),
    averageRating: ratedCount > 0 ? (ratingSum / ratedCount).toFixed(1) : '—',
    ratedCount,
    noDataCount,
    encryptedCount,
    adsFreeCount,
    latestDate,
  };
}

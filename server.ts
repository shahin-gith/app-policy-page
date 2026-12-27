import express from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import * as cheerio from 'cheerio';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

const UPLOADS_DIR = path.resolve(__dirname, 'uploads');
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB
const PRIMARY_ADMIN_EMAIL = 'msreja.2019@gmail.com';

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function getFirebaseConfig(): { apiKey: string; projectId: string; firestoreDatabaseId: string } {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        apiKey?: string;
        projectId?: string;
        firestoreDatabaseId?: string;
      };
      return {
        apiKey: typeof cfg.apiKey === 'string' ? cfg.apiKey : '',
        projectId: typeof cfg.projectId === 'string' ? cfg.projectId : '',
        firestoreDatabaseId:
          typeof cfg.firestoreDatabaseId === 'string' && cfg.firestoreDatabaseId
            ? cfg.firestoreDatabaseId
            : '(default)',
      };
    }
  } catch {
    // ignore
  }
  return { apiKey: '', projectId: '', firestoreDatabaseId: '(default)' };
}

function getFirebaseApiKey(): string {
  return getFirebaseConfig().apiKey;
}

async function verifyAdminBearerToken(req: express.Request): Promise<{ ok: boolean; status: number; error?: string }> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Missing Authorization bearer token.' };
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 4096) {
    return { ok: false, status: 401, error: 'Invalid authentication token.' };
  }

  const apiKey = getFirebaseApiKey();
  if (!apiKey) {
    return { ok: false, status: 500, error: 'Firebase configuration is missing on server.' };
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!resp.ok) {
      return { ok: false, status: 401, error: 'Authentication verification failed.' };
    }
    const data = (await resp.json()) as {
      users?: { email?: string; emailVerified?: boolean }[];
    };
    const user = data.users?.[0];
    if (
      !user ||
      !user.emailVerified ||
      !user.email ||
      user.email.toLowerCase() !== PRIMARY_ADMIN_EMAIL.toLowerCase()
    ) {
      return { ok: false, status: 403, error: 'Only the verified admin account can manage media files.' };
    }
    return { ok: true, status: 200 };
  } catch {
    return { ok: false, status: 502, error: 'Unable to verify authentication right now.' };
  }
}

const ALLOWED_MEDIA_EXTS: Record<string, { mime: string; inline: boolean; kind: 'image' | 'audio' | 'video' | 'file' }> = {
  '.jpg': { mime: 'image/jpeg', inline: true, kind: 'image' },
  '.jpeg': { mime: 'image/jpeg', inline: true, kind: 'image' },
  '.png': { mime: 'image/png', inline: true, kind: 'image' },
  '.webp': { mime: 'image/webp', inline: true, kind: 'image' },
  '.gif': { mime: 'image/gif', inline: true, kind: 'image' },
  '.mp3': { mime: 'audio/mpeg', inline: true, kind: 'audio' },
  '.wav': { mime: 'audio/wav', inline: true, kind: 'audio' },
  '.ogg': { mime: 'audio/ogg', inline: true, kind: 'audio' },
  '.m4a': { mime: 'audio/mp4', inline: true, kind: 'audio' },
  '.aac': { mime: 'audio/aac', inline: true, kind: 'audio' },
  '.flac': { mime: 'audio/flac', inline: true, kind: 'audio' },
  '.mp4': { mime: 'video/mp4', inline: true, kind: 'video' },
  '.webm': { mime: 'video/webm', inline: true, kind: 'video' },
  '.mov': { mime: 'video/quicktime', inline: true, kind: 'video' },
  '.ogv': { mime: 'video/ogg', inline: true, kind: 'video' },
  '.pdf': { mime: 'application/pdf', inline: false, kind: 'file' },
  '.zip': { mime: 'application/zip', inline: false, kind: 'file' },
  '.apk': { mime: 'application/vnd.android.package-archive', inline: false, kind: 'file' },
  '.txt': { mime: 'text/plain; charset=utf-8', inline: false, kind: 'file' },
  '.csv': { mime: 'text/csv; charset=utf-8', inline: false, kind: 'file' },
  '.json': { mime: 'application/json; charset=utf-8', inline: false, kind: 'file' },
  '.doc': { mime: 'application/msword', inline: false, kind: 'file' },
  '.docx': { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', inline: false, kind: 'file' },
  '.xls': { mime: 'application/vnd.ms-excel', inline: false, kind: 'file' },
  '.xlsx': { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', inline: false, kind: 'file' },
  '.ppt': { mime: 'application/vnd.ms-powerpoint', inline: false, kind: 'file' },
  '.pptx': { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', inline: false, kind: 'file' },
};

const SAFE_STORED_FILE_REGEX = /^[a-z0-9\-]+\.(jpg|jpeg|png|webp|gif|mp3|wav|ogg|m4a|aac|flac|mp4|webm|mov|ogv|pdf|zip|apk|txt|csv|json|doc|docx|xls|xlsx|ppt|pptx)$/;

app.use(express.json({ limit: '100kb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Admin-only raw binary media upload (up to 50 MB)
app.post('/api/media/upload', async (req, res) => {
  const authResult = await verifyAdminBearerToken(req);
  if (!authResult.ok) {
    res.status(authResult.status).json({ error: authResult.error });
    return;
  }

  const rawNameHeader = typeof req.headers['x-file-name'] === 'string'
    ? decodeURIComponent(req.headers['x-file-name'])
    : '';
  const originalFileName = path.basename(rawNameHeader || 'upload.bin').slice(0, 200);
  const ext = path.extname(originalFileName).toLowerCase();
  const allowed = ALLOWED_MEDIA_EXTS[ext];

  if (!allowed) {
    res.status(400).json({
      error: `Unsupported file type (${ext || 'unknown'}). Allowed: images, audio, video, PDF, ZIP, APK, Office, TXT, CSV, JSON.`,
    });
    return;
  }

  const contentLen = Number(req.headers['content-length'] || 0);
  if (contentLen > MAX_UPLOAD_BYTES) {
    res.status(413).json({ error: 'File exceeds the 50 MB upload limit.' });
    return;
  }

  const storageFileName = `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const resolvedPath = path.resolve(UPLOADS_DIR, storageFileName);
  if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid upload path.' });
    return;
  }

  let bytesWritten = 0;
  let aborted = false;
  const out = fs.createWriteStream(resolvedPath);

  const cleanup = () => {
    out.destroy();
    if (fs.existsSync(resolvedPath)) {
      try {
        fs.unlinkSync(resolvedPath);
      } catch {
        // ignore
      }
    }
  };

  req.on('data', (chunk: Buffer) => {
    if (aborted) return;
    bytesWritten += chunk.length;
    if (bytesWritten > MAX_UPLOAD_BYTES) {
      aborted = true;
      cleanup();
      if (!res.headersSent) {
        res.status(413).json({ error: 'File exceeds the 50 MB upload limit.' });
      }
      req.destroy();
      return;
    }
    out.write(chunk);
  });

  req.on('end', () => {
    if (aborted) return;
    out.end(() => {
      if (bytesWritten === 0) {
        cleanup();
        if (!res.headersSent) {
          res.status(400).json({ error: 'Uploaded file is empty.' });
        }
        return;
      }
      res.status(201).json({
        storageFileName,
        originalFileName,
        fileUrl: `/api/media/file/${storageFileName}`,
        mimeType: allowed.mime,
        mediaType: allowed.kind,
        fileSize: bytesWritten,
      });
    });
  });

  req.on('error', () => {
    aborted = true;
    cleanup();
    if (!res.headersSent) {
      res.status(500).json({ error: 'Upload stream failed.' });
    }
  });
});

// Serve uploaded media safely (supports HTTP Range requests for audio/video seeking)
app.get('/api/media/file/:filename', (req, res) => {
  const filename = String(req.params.filename || '').toLowerCase();
  if (!SAFE_STORED_FILE_REGEX.test(filename)) {
    res.status(400).json({ error: 'Invalid file identifier.' });
    return;
  }

  const resolvedPath = path.resolve(UPLOADS_DIR, filename);
  if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }

  const ext = path.extname(filename).toLowerCase();
  const allowed = ALLOWED_MEDIA_EXTS[ext];
  if (!allowed) {
    res.status(404).json({ error: 'File type unavailable.' });
    return;
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', allowed.mime);
  const forceDownload = req.query.download === '1' || !allowed.inline;
  if (forceDownload) {
    const dlName = typeof req.query.name === 'string'
      ? path.basename(req.query.name).replace(/["\r\n]/g, '')
      : filename;
    res.setHeader('Content-Disposition', `attachment; filename="${dlName || filename}"`);
  } else {
    res.setHeader('Content-Disposition', 'inline');
  }
  res.setHeader('Cache-Control', 'public, max-age=3600');

  res.sendFile(resolvedPath);
});

// Admin-only delete uploaded file from disk
app.delete('/api/media/file/:filename', async (req, res) => {
  const authResult = await verifyAdminBearerToken(req);
  if (!authResult.ok) {
    res.status(authResult.status).json({ error: authResult.error });
    return;
  }

  const filename = String(req.params.filename || '').toLowerCase();
  if (!SAFE_STORED_FILE_REGEX.test(filename)) {
    res.status(400).json({ error: 'Invalid file identifier.' });
    return;
  }

  const resolvedPath = path.resolve(UPLOADS_DIR, filename);
  if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid file path.' });
    return;
  }

  if (fs.existsSync(resolvedPath)) {
    fs.unlinkSync(resolvedPath);
  }
  res.json({ ok: true });
});

const PACKAGE_REGEX = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/;

function extractPackageName(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 500) return null;

  if (PACKAGE_REGEX.test(trimmed) && trimmed.length <= 150) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.hostname !== 'play.google.com') return null;
    const id = parsed.searchParams.get('id')?.trim() || '';
    if (PACKAGE_REGEX.test(id) && id.length <= 150) {
      return id;
    }
    return null;
  } catch {
    return null;
  }
}

function safeHttpsUrl(raw: string | undefined | null, maxLen = 800): string {
  if (!raw || typeof raw !== 'string') return '';
  let candidate = raw.trim();
  if (candidate.startsWith('//')) {
    candidate = `https:${candidate}`;
  }
  if (candidate.length > maxLen) return '';
  try {
    const u = new URL(candidate);
    if (u.protocol !== 'https:') return '';
    return u.toString();
  } catch {
    return '';
  }
}

function cleanText(val: string | undefined | null, maxLen: number): string {
  if (!val || typeof val !== 'string') return '';
  return val.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function cleanMultiline(val: string | undefined | null, maxLen: number): string {
  if (!val || typeof val !== 'string') return '';
  return val
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, maxLen);
}

function extractFeaturesFromDescription(desc: string): string[] {
  const lines = desc
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 12 && l.length <= 140);

  const bulletLines = lines
    .filter((l) => /^([•\-*✓✔►▸▪●]|\d+[.)])\s+/.test(l))
    .map((l) => l.replace(/^([•\-*✓✔►▸▪●]|\d+[.)])\s+/, '').trim());

  const chosen = bulletLines.length >= 3 ? bulletLines : lines.slice(0, 6);
  return Array.from(new Set(chosen)).slice(0, 8);
}

function detectInstallCountFromHtml(html: string): string {
  const match = html.match(/(\d[\d,.]*[KMB+]?\+?)\s*<\/div>\s*<div[^>]*>\s*Downloads/i)
    || html.match(/"numDownloads"\s*:\s*"([^"]{1,30})"/i)
    || html.match(/\b(\d{1,3}(?:,\d{3})*\+|\d+[KMB]\+)\s+downloads/i);
  return match ? cleanText(match[1], 40) : '';
}

function detectVersionFromHtml(html: string): string {
  const match = html.match(/"softwareVersion"\s*:\s*"([^"]{1,30})"/i);
  return match ? cleanText(match[1], 40) : '';
}

function detectPrivacyEmailFromHtml(html: string): string {
  const match = html.match(/mailto:([a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,})/i);
  return match ? cleanText(match[1], 180) : '';
}

interface PlayStoreMetadata {
  packageName: string;
  playStoreUrl: string;
  name: string;
  developerName: string;
  category: string;
  shortDescription: string;
  fullDescription: string;
  iconUrl: string;
  bannerUrl: string;
  screenshots: string[];
  features: string[];
  rating: string;
  installs: string;
  version: string;
  supportEmail: string;
  hasAds: boolean;
  hasInAppPurchases: boolean;
  dataSafetySnippet: string;
}

class PlayStoreFetchError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function fetchPlayStoreMetadata(packageName: string): Promise<PlayStoreMetadata> {
  const targetUrl = `https://play.google.com/store/apps/details?id=${encodeURIComponent(packageName)}&hl=en&gl=US`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 9000);

  try {
    const response = await fetch(targetUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
        Accept: 'text/html,application/xhtml+xml',
      },
    });

    if (response.status >= 300 && response.status < 400) {
      throw new PlayStoreFetchError(
        502,
        'Google Play redirected this request. Confirm the package name is publicly available.',
      );
    }

    if (response.status === 404) {
      throw new PlayStoreFetchError(
        404,
        `App "${packageName}" was not found on Google Play Store.`,
      );
    }

    if (!response.ok) {
      throw new PlayStoreFetchError(
        502,
        `Google Play returned status ${response.status}. You can enter the details manually.`,
      );
    }

    const html = await response.text();
    if (html.length > 3_500_000) {
      throw new PlayStoreFetchError(502, 'Play Store response exceeded safe size limit.');
    }

    const $ = cheerio.load(html);

    const ldJsonList: Record<string, unknown>[] = [];
    $('script[type="application/ld+json"]').each((_idx, el) => {
      try {
        const text = $(el).text().trim();
        if (!text) return;
        const parsed = JSON.parse(text) as Record<string, unknown>;
        if (parsed && parsed['@type'] === 'SoftwareApplication') {
          ldJsonList.push(parsed);
        }
      } catch {
        // Ignore malformed script blocks
      }
    });
    const ldJson: Record<string, unknown> = ldJsonList[0] ?? {};

    const ogTitle = $('meta[property="og:title"]').attr('content') || '';
    const cleanedOgTitle = ogTitle.replace(/\s*-\s*Apps on Google Play\s*$/i, '').trim();
    const h1Title = $('h1').first().text().trim();
    const ldName = typeof ldJson.name === 'string' ? ldJson.name : '';

    const name = cleanText(ldName || h1Title || cleanedOgTitle || packageName, 120);

    const ldAuthor =
      ldJson.author && typeof ldJson.author === 'object'
        ? String((ldJson.author as Record<string, unknown>).name || '')
        : '';
    const devText = ldAuthor || $('a[href^="/store/apps/developer"]').first().text().trim()
      || $('a[href^="/store/apps/dev"]').first().text().trim();
    const developerName = cleanText(devText, 120);

    const ldCategory = typeof ldJson.applicationCategory === 'string'
      ? ldJson.applicationCategory.replace(/_/g, ' ')
      : '';
    const categoryText =
      ldCategory
      || $('a[itemprop="genre"]').first().text().trim()
      || $('a[href^="/store/apps/category/"]').first().text().trim();
    const category = cleanText(
      (categoryText || 'Productivity')
        .toLowerCase()
        .replace(/\b\w/g, (c: string) => c.toUpperCase()),
      80,
    );

    const ogDesc = $('meta[property="og:description"]').attr('content') || '';
    const ldDesc = typeof ldJson.description === 'string' ? ldJson.description : '';
    const descEl = $('[data-g-id="description"]').first();
    let fullDescRaw = '';
    if (descEl.length > 0) {
      descEl.find('br').replaceWith('\n');
      descEl.find('p, li').each((_i, node) => {
        $(node).append('\n');
      });
      fullDescRaw = descEl.text();
    } else {
      fullDescRaw = ldDesc || ogDesc;
    }

    const fullDescription = cleanMultiline(fullDescRaw, 4800);
    const shortDescription = cleanText(ogDesc || ldDesc || fullDescription.split('\n')[0], 380);

    const ldImage = typeof ldJson.image === 'string' ? ldJson.image : '';
    const ogImage = $('meta[property="og:image"]').attr('content') || '';
    const iconDom = $('img[alt="Icon image"]').first().attr('src') || '';
    let iconUrl = safeHttpsUrl(iconDom || ldImage || ogImage);
    if (iconUrl.includes('play-lh.googleusercontent.com') && !iconUrl.includes('=s')) {
      iconUrl = iconUrl.replace(/=w\d+-h\d+.*$/, '=w240-h240-rw');
    }

    const bannerUrl = safeHttpsUrl(ogImage !== iconUrl ? ogImage : '');

    const shotSet = new Set<string>();
    $('img[alt="Screenshot image"], img[data-screenshot-index]').each((_idx, el) => {
      const src = safeHttpsUrl($(el).attr('src') || $(el).attr('data-src'));
      if (src && src !== iconUrl && src.includes('googleusercontent.com')) {
        shotSet.add(src);
      }
    });
    const screenshots = Array.from(shotSet).slice(0, 6);

    let rating = '';
    const agg = ldJson.aggregateRating as Record<string, unknown> | undefined;
    if (agg && (typeof agg.ratingValue === 'string' || typeof agg.ratingValue === 'number')) {
      const num = Number(agg.ratingValue);
      if (!Number.isNaN(num) && num >= 0 && num <= 5) {
        rating = num.toFixed(1);
      }
    }
    if (!rating) {
      const ratingAria = $('[aria-label*="stars out of five stars"]').first().attr('aria-label') || '';
      const rMatch = ratingAria.match(/(\d\.\d)/);
      if (rMatch) rating = rMatch[1];
    }

    const installs = detectInstallCountFromHtml(html);
    const version = detectVersionFromHtml(html);
    const supportEmail = detectPrivacyEmailFromHtml(html);
    const features = extractFeaturesFromDescription(fullDescription);

    const lowerHtml = html.toLowerCase();
    const hasAds = lowerHtml.includes('contains ads');
    const hasInAppPurchases = lowerHtml.includes('in-app purchases');

    // Extract Google Play Data Safety summary snippet when present
    const safetyParts: string[] = [];
    $('section').each((_idx, sec) => {
      const heading = $(sec).find('h2').first().text().trim().toLowerCase();
      if (heading.includes('data safety')) {
        const text = cleanText($(sec).text(), 1500);
        if (text) safetyParts.push(text);
      }
    });
    const dataSafetySnippet = safetyParts.join(' | ').slice(0, 1500);

    return {
      packageName,
      playStoreUrl: targetUrl,
      name,
      developerName,
      category,
      shortDescription,
      fullDescription,
      iconUrl,
      bannerUrl,
      screenshots,
      features,
      rating,
      installs,
      version,
      supportEmail,
      hasAds,
      hasInAppPurchases,
      dataSafetySnippet,
    };
  } catch (err) {
    if (err instanceof PlayStoreFetchError) {
      throw err;
    }
    const isAbort = err instanceof Error && err.name === 'AbortError';
    throw new PlayStoreFetchError(
      isAbort ? 504 : 502,
      isAbort
        ? 'Timed out while contacting Google Play Store. Please try again or enter details manually.'
        : 'Could not reach Google Play Store right now. You can still fill the form manually.',
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

// Strict SSRF-safe Google Play Store metadata endpoint
app.get('/api/playstore-fetch', async (req, res) => {
  const rawInput = typeof req.query.url === 'string' ? req.query.url : '';
  const packageName = extractPackageName(rawInput);

  if (!packageName) {
    res.status(400).json({
      error: 'Please enter a valid Google Play Store URL or package name (e.g., com.example.app).',
    });
    return;
  }

  try {
    const metadata = await fetchPlayStoreMetadata(packageName);
    const { dataSafetySnippet: _ignored, ...publicMeta } = metadata;
    res.json(publicMeta);
  } catch (err) {
    if (err instanceof PlayStoreFetchError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    res.status(502).json({ error: 'Could not fetch app details from Google Play.' });
  }
});

const ALLOWED_DATA_CATEGORY_IDS = new Set([
  'name', 'email', 'phone', 'user_id', 'location_approx', 'location_precise',
  'device_id', 'app_interactions', 'search_history', 'crash_logs', 'diagnostics',
  'purchase_history', 'photos_videos', 'audio', 'files_docs', 'contacts',
]);

const ALLOWED_DATA_PURPOSE_IDS = new Set([
  'app_functionality', 'analytics', 'crash_fix', 'advertising',
  'account_management', 'security', 'customer_support', 'personalization',
]);

const ALLOWED_PERMISSION_IDS = new Set([
  'INTERNET', 'ACCESS_NETWORK_STATE', 'POST_NOTIFICATIONS', 'CAMERA',
  'READ_MEDIA_IMAGES', 'RECORD_AUDIO', 'ACCESS_COARSE_LOCATION',
  'ACCESS_FINE_LOCATION', 'READ_CONTACTS', 'USE_BIOMETRIC', 'AD_ID', 'BILLING',
]);

const ALLOWED_SDK_IDS = new Set([
  'google_play_services', 'admob', 'firebase_analytics', 'firebase_crashlytics',
  'firebase_auth', 'cloud_firestore', 'firebase_messaging', 'google_maps',
  'onesignal', 'play_billing', 'facebook_sdk',
]);

function filterAllowedIds(raw: unknown, allowlist: Set<string>, maxItems: number): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && allowlist.has(item) && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
    if (out.length >= maxItems) break;
  }
  return out;
}

function makeSlugId(raw: string, fallback: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return cleaned || fallback;
}

interface PolicyGenerationInput {
  appName: string;
  packageName: string;
  developerName: string;
  category: string;
  shortDescription: string;
  fullDescription: string;
  featuresList: string[];
  hasAds: boolean;
  hasInAppPurchases: boolean;
  dataSafetySnippet: string;
  policyLang: 'en' | 'bn';
  referenceContext?: {
    name: string;
    category: string;
    shortDescription: string;
    fullDescription: string;
    features: string[];
    hasAds: boolean;
    hasInAppPurchases: boolean;
    dataSafetySnippet: string;
  } | null;
  userDisclosures?: {
    collectsNoData?: boolean;
    dataCategories?: string[];
    dataUsagePurposes?: string[];
    permissions?: string[];
    thirdPartySdks?: string[];
    dataEncryptedInTransit?: boolean;
    userCanRequestDeletion?: boolean;
    dataRetentionPeriod?: string;
    dataDeletionInfo?: string;
    targetAudience?: string;
    childrenPrivacyNote?: string;
    customPolicyAddendum?: string;
  };
}

interface GeneratedPolicyResult {
  analysis: {
    collectsNoData: boolean;
    dataCategories: string[];
    dataUsagePurposes: string[];
    permissions: string[];
    thirdPartySdks: string[];
    dataEncryptedInTransit: boolean;
    userCanRequestDeletion: boolean;
    dataRetentionPeriod: string;
    dataDeletionInfo: string;
    childrenPrivacyNote: string;
    targetAudience: string;
    customPolicyAddendum: string;
  };
  policy: {
    title: string;
    subtitle: string;
    intro: string;
    jurisdiction: string;
    deletionHeading: string;
    deletionSummary: string;
    sections: { id: string; heading: string; body: string; visible: boolean }[];
  };
}

async function generateAppPolicyWithGemini(
  apiKey: string,
  input: PolicyGenerationInput,
): Promise<GeneratedPolicyResult> {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const ud = input.userDisclosures;
  const userDisclosureLines: string[] = [];
  if (ud) {
    if (ud.collectsNoData === true) userDisclosureLines.push('- User declared: Collects NO personal data');
    if (ud.dataCategories && ud.dataCategories.length > 0) {
      userDisclosureLines.push(`- User-selected dataCategories (MUST include): ${ud.dataCategories.join(', ')}`);
    }
    if (ud.dataUsagePurposes && ud.dataUsagePurposes.length > 0) {
      userDisclosureLines.push(`- User-selected dataUsagePurposes (MUST include): ${ud.dataUsagePurposes.join(', ')}`);
    }
    if (ud.permissions && ud.permissions.length > 0) {
      userDisclosureLines.push(`- User-selected permissions (MUST include): ${ud.permissions.join(', ')}`);
    }
    if (ud.thirdPartySdks && ud.thirdPartySdks.length > 0) {
      userDisclosureLines.push(`- User-selected thirdPartySdks (MUST include): ${ud.thirdPartySdks.join(', ')}`);
    }
    if (typeof ud.dataEncryptedInTransit === 'boolean') {
      userDisclosureLines.push(`- Encrypted in transit: ${ud.dataEncryptedInTransit ? 'Yes' : 'No'}`);
    }
    if (typeof ud.userCanRequestDeletion === 'boolean') {
      userDisclosureLines.push(`- User can request deletion: ${ud.userCanRequestDeletion ? 'Yes' : 'No'}`);
    }
    if (ud.dataRetentionPeriod) userDisclosureLines.push(`- Retention period note: ${ud.dataRetentionPeriod}`);
    if (ud.dataDeletionInfo) userDisclosureLines.push(`- Deletion instructions note: ${ud.dataDeletionInfo}`);
    if (ud.targetAudience) userDisclosureLines.push(`- Target audience: ${ud.targetAudience}`);
    if (ud.childrenPrivacyNote) userDisclosureLines.push(`- Children privacy note: ${ud.childrenPrivacyNote}`);
    if (ud.customPolicyAddendum) userDisclosureLines.push(`- Extra custom note from user: ${ud.customPolicyAddendum}`);
  }

  const ref = input.referenceContext;
  const refBlock = ref
    ? [
        ``,
        `REFERENCE APP FOR IDEA & STRUCTURE ONLY (CRITICAL: Do NOT copy the reference app's name, package ID, or developer name into the output. Use it ONLY to understand typical features, permissions, SDKs, and data practices for this type of app, then write the entire policy exclusively for "${input.appName || input.packageName}"):`,
        `- Reference Category: ${ref.category}`,
        `- Reference Has Ads: ${ref.hasAds ? 'Yes' : 'No'} | In-App Purchases: ${ref.hasInAppPurchases ? 'Yes' : 'No'}`,
        ref.shortDescription ? `- Reference Summary: ${ref.shortDescription}` : '',
        ref.features.length > 0 ? `- Reference Features: ${ref.features.slice(0, 10).join('; ')}` : '',
        ref.dataSafetySnippet ? `- Reference Data Safety: ${ref.dataSafetySnippet}` : '',
        ref.fullDescription ? `- Reference Description (excerpt):\n${ref.fullDescription.slice(0, 1800)}` : '',
      ].filter(Boolean)
    : [];

  const analysisPrompt = [
    `Analyze this Android application and generate a tailored, Google Play User Data Policy–compliant Privacy Policy specifically for this app.`,
    `Do NOT include personal email addresses inside the generated policy text unless explicitly instructed—direct users to the portal's Feedback / Data Deletion Request form instead.`,
    `Write all prose fields (title, subtitle, intro, deletionHeading, deletionSummary, dataRetentionPeriod, dataDeletionInfo, childrenPrivacyNote, customPolicyAddendum, and policySections headings/bodies) in ${input.policyLang === 'bn' ? 'Bengali (বাংলা)' : 'clear, professional English'}.`,
    `Keep array IDs strictly from the allowed ID lists.`,
    ``,
    `YOUR APP DETAILS (use these EXACT identity details in the policy):`,
    `- App Name: ${input.appName || input.packageName}`,
    `- Package ID: ${input.packageName || 'Not yet published'}`,
    `- Developer / Publisher: ${input.developerName || 'App Publisher'}`,
    `- Category: ${input.category}`,
    `- Contains Ads (flag): ${input.hasAds ? 'Yes' : 'No / Unknown'}`,
    `- In-App Purchases (flag): ${input.hasInAppPurchases ? 'Yes' : 'No / Unknown'}`,
    `- Short Description: ${input.shortDescription || 'None'}`,
    `- Features: ${input.featuresList.length > 0 ? input.featuresList.join('; ') : 'None listed'}`,
    input.dataSafetySnippet ? `- Google Play Data Safety Section: ${input.dataSafetySnippet}` : '',
    `- Full Description:\n${input.fullDescription || 'None provided'}`,
    ...userDisclosureLines,
    ...refBlock,
    ``,
    `ALLOWED IDs:`,
    `- dataCategories: ${Array.from(ALLOWED_DATA_CATEGORY_IDS).join(', ')}`,
    `- dataUsagePurposes: ${Array.from(ALLOWED_DATA_PURPOSE_IDS).join(', ')}`,
    `- permissions: ${Array.from(ALLOWED_PERMISSION_IDS).join(', ')}`,
    `- thirdPartySdks: ${Array.from(ALLOWED_SDK_IDS).join(', ')}`,
    ``,
    `Produce 7 to 8 comprehensive, app-specific sections tailored exclusively to "${input.appName || input.packageName}" (e.g. Information Collected by [App Name], How We Use Data, Permissions & Device Features, Advertising & Third-Party Services, Data Security & Encryption, Data Retention & Deletion Rights, Children's Privacy, Updates to This Policy).`,
  ]
    .filter(Boolean)
    .join('\n');

  const createCall = async () =>
    ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      store: false,
      generation_config: { thinking_level: 'minimal' },
      system_instruction:
        'You are a Google Play privacy compliance specialist. You carefully analyze Android app descriptions, features, ad/IAP flags, and Data Safety text to infer accurate, conservative privacy disclosures and draft clear, plain-language, app-specific Privacy Policy pages. Never invent fake email addresses, fake mailing addresses, or fake company registrations. Always return valid JSON strictly matching the schema.',
      input: analysisPrompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            collectsNoData: { type: 'boolean' },
            dataCategories: { type: 'array', items: { type: 'string' } },
            dataUsagePurposes: { type: 'array', items: { type: 'string' } },
            permissions: { type: 'array', items: { type: 'string' } },
            thirdPartySdks: { type: 'array', items: { type: 'string' } },
            dataEncryptedInTransit: { type: 'boolean' },
            userCanRequestDeletion: { type: 'boolean' },
            dataRetentionPeriod: { type: 'string' },
            dataDeletionInfo: { type: 'string' },
            childrenPrivacyNote: { type: 'string' },
            targetAudience: { type: 'string' },
            customPolicyAddendum: { type: 'string' },
            policyTitle: { type: 'string' },
            policySubtitle: { type: 'string' },
            policyIntro: { type: 'string' },
            jurisdiction: { type: 'string' },
            deletionHeading: { type: 'string' },
            deletionSummary: { type: 'string' },
            policySections: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  heading: { type: 'string' },
                  body: { type: 'string' },
                },
                required: ['id', 'heading', 'body'],
              },
            },
          },
          required: [
            'collectsNoData',
            'dataCategories',
            'dataUsagePurposes',
            'permissions',
            'thirdPartySdks',
            'dataEncryptedInTransit',
            'userCanRequestDeletion',
            'dataRetentionPeriod',
            'dataDeletionInfo',
            'childrenPrivacyNote',
            'targetAudience',
            'customPolicyAddendum',
            'policyTitle',
            'policySubtitle',
            'policyIntro',
            'jurisdiction',
            'deletionHeading',
            'deletionSummary',
            'policySections',
          ],
        },
      },
    });

  let interaction;
  try {
    interaction = await createCall();
  } catch (firstErr) {
    // Brief retry once on transient upstream glitches (do not retry auth/quota errors)
    const msg = firstErr instanceof Error ? firstErr.message : '';
    if (/400|401|403|404|429|INVALID|PERMISSION|API_KEY|RESOURCE_EXHAUSTED/i.test(msg)) {
      throw firstErr;
    }
    await new Promise((r) => setTimeout(r, 800));
    interaction = await createCall();
  }

  let rawText = interaction.output_text?.trim() || '';
  if (rawText.startsWith('```')) {
    rawText = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  if (!rawText) {
    throw new Error('The policy generator returned an empty response. Please try again.');
  }

  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  const collectsNoData = Boolean(parsed.collectsNoData);
  const rawSections = Array.isArray(parsed.policySections) ? parsed.policySections : [];
  const seenIds = new Set<string>();
  const sections = rawSections
    .slice(0, 12)
    .map((s, idx) => {
      const obj = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
      const heading = cleanText(typeof obj.heading === 'string' ? obj.heading : '', 200);
      const bodyText = cleanMultiline(typeof obj.body === 'string' ? obj.body : '', 3000);
      if (!heading || !bodyText) return null;
      let id = makeSlugId(typeof obj.id === 'string' && obj.id ? obj.id : heading, `section-${idx + 1}`);
      if (seenIds.has(id)) id = `${id}-${idx + 1}`;
      seenIds.add(id);
      return { id, heading, body: bodyText, visible: true };
    })
    .filter((s): s is { id: string; heading: string; body: string; visible: boolean } => Boolean(s));

  return {
    analysis: {
      collectsNoData,
      dataCategories: collectsNoData
        ? []
        : filterAllowedIds(parsed.dataCategories, ALLOWED_DATA_CATEGORY_IDS, 25),
      dataUsagePurposes: filterAllowedIds(parsed.dataUsagePurposes, ALLOWED_DATA_PURPOSE_IDS, 15),
      permissions: filterAllowedIds(parsed.permissions, ALLOWED_PERMISSION_IDS, 25),
      thirdPartySdks: filterAllowedIds(parsed.thirdPartySdks, ALLOWED_SDK_IDS, 20),
      dataEncryptedInTransit:
        typeof parsed.dataEncryptedInTransit === 'boolean' ? parsed.dataEncryptedInTransit : true,
      userCanRequestDeletion:
        typeof parsed.userCanRequestDeletion === 'boolean' ? parsed.userCanRequestDeletion : true,
      dataRetentionPeriod: cleanText(
        typeof parsed.dataRetentionPeriod === 'string' ? parsed.dataRetentionPeriod : '',
        200,
      ),
      dataDeletionInfo: cleanMultiline(
        typeof parsed.dataDeletionInfo === 'string' ? parsed.dataDeletionInfo : '',
        1500,
      ),
      childrenPrivacyNote: cleanText(
        typeof parsed.childrenPrivacyNote === 'string' ? parsed.childrenPrivacyNote : '',
        800,
      ),
      targetAudience:
        cleanText(typeof parsed.targetAudience === 'string' ? parsed.targetAudience : '', 80) ||
        '13+ General Audience',
      customPolicyAddendum: cleanMultiline(
        typeof parsed.customPolicyAddendum === 'string' ? parsed.customPolicyAddendum : '',
        4000,
      ),
    },
    policy: {
      title:
        cleanText(typeof parsed.policyTitle === 'string' ? parsed.policyTitle : '', 200) ||
        `Privacy Policy for ${input.appName}`,
      subtitle: cleanText(
        typeof parsed.policySubtitle === 'string' ? parsed.policySubtitle : '',
        600,
      ),
      intro: cleanMultiline(
        typeof parsed.policyIntro === 'string' ? parsed.policyIntro : '',
        4000,
      ),
      jurisdiction: cleanText(
        typeof parsed.jurisdiction === 'string' ? parsed.jurisdiction : '',
        160,
      ),
      deletionHeading:
        cleanText(typeof parsed.deletionHeading === 'string' ? parsed.deletionHeading : '', 200) ||
        'Data Retention & Deletion Requests',
      deletionSummary: cleanMultiline(
        typeof parsed.deletionSummary === 'string' ? parsed.deletionSummary : '',
        2000,
      ),
      sections,
    },
  };
}

let cachedPublicGenEnabled: { value: boolean; expiresAt: number } | null = null;

async function isPublicPolicyGeneratorEnabled(): Promise<boolean> {
  const now = Date.now();
  if (cachedPublicGenEnabled && cachedPublicGenEnabled.expiresAt > now) {
    return cachedPublicGenEnabled.value;
  }

  const { apiKey, projectId, firestoreDatabaseId } = getFirebaseConfig();
  if (!apiKey || !projectId) {
    return true;
  }

  try {
    const dbSeg = encodeURIComponent(firestoreDatabaseId || '(default)');
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${dbSeg}/documents/site_pages/privacy?key=${encodeURIComponent(apiKey)}`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (resp.status === 404) {
      cachedPublicGenEnabled = { value: true, expiresAt: now + 10_000 };
      return true;
    }
    if (!resp.ok) {
      return cachedPublicGenEnabled ? cachedPublicGenEnabled.value : true;
    }
    const docData = (await resp.json()) as {
      fields?: {
        meta?: {
          mapValue?: {
            fields?: Record<string, { stringValue?: string }>;
          };
        };
      };
    };
    const flag = docData.fields?.meta?.mapValue?.fields?.enablePublicGenerator?.stringValue;
    const enabled = flag !== 'false';
    cachedPublicGenEnabled = { value: enabled, expiresAt: now + 10_000 };
    return enabled;
  } catch {
    return cachedPublicGenEnabled ? cachedPublicGenEnabled.value : true;
  }
}

const PUBLIC_GEN_WINDOW_MS = 10 * 60 * 1000;
const PUBLIC_GEN_MAX_PER_WINDOW = 8;
const publicGenRateBuckets = new Map<string, number[]>();

function checkPublicGenRateLimit(ip: string): boolean {
  const now = Date.now();
  if (publicGenRateBuckets.size > 500) {
    for (const [key, timestamps] of publicGenRateBuckets.entries()) {
      const fresh = timestamps.filter((t) => now - t < PUBLIC_GEN_WINDOW_MS);
      if (fresh.length === 0) {
        publicGenRateBuckets.delete(key);
      } else {
        publicGenRateBuckets.set(key, fresh);
      }
    }
  }
  const existing = (publicGenRateBuckets.get(ip) || []).filter(
    (t) => now - t < PUBLIC_GEN_WINDOW_MS,
  );
  if (existing.length >= PUBLIC_GEN_MAX_PER_WINDOW) {
    publicGenRateBuckets.set(ip, existing);
    return false;
  }
  existing.push(now);
  publicGenRateBuckets.set(ip, existing);
  return true;
}

// Public helper: fetch a reference Play Store app's metadata for inspiration (strictly Play Store SSRF-safe)
app.post('/api/public/fetch-reference', async (req, res) => {
  const enabled = await isPublicPolicyGeneratorEnabled();
  if (!enabled) {
    res.status(403).json({
      error: 'The public policy generator is currently disabled by the site administrator.',
    });
    return;
  }

  const forwarded = req.headers['x-forwarded-for'];
  const rawIp =
    (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') ||
    req.socket.remoteAddress ||
    'unknown';
  if (!checkPublicGenRateLimit(rawIp)) {
    res.status(429).json({
      error: 'Too many requests from this network. Please wait a few minutes and try again.',
    });
    return;
  }

  const body = (req.body || {}) as { url?: unknown };
  const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
  const pkg = extractPackageName(rawUrl);
  if (!pkg) {
    res.status(400).json({
      error: 'Please enter a valid Google Play Store app URL or package ID (e.g. com.example.app).',
    });
    return;
  }

  try {
    const meta = await fetchPlayStoreMetadata(pkg);
    res.json({
      name: meta.name,
      packageName: meta.packageName,
      category: meta.category,
      shortDescription: meta.shortDescription,
      features: meta.features.slice(0, 10),
      hasAds: meta.hasAds,
      hasInAppPurchases: meta.hasInAppPurchases,
      canonicalUrl: meta.playStoreUrl,
    });
  } catch (err) {
    if (err instanceof PlayStoreFetchError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    res.status(502).json({ error: 'Could not read that Google Play Store link right now.' });
  }
});

// Public endpoint: anyone can generate a complete policy demo from own app details + optional reference Play Store app link (controlled by Admin toggle)
app.post('/api/public/generate-policy', async (req, res) => {
  const enabled = await isPublicPolicyGeneratorEnabled();
  if (!enabled) {
    res.status(403).json({
      error: 'The public policy generator is currently disabled by the site administrator.',
    });
    return;
  }

  const forwarded = req.headers['x-forwarded-for'];
  const rawIp =
    (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') ||
    req.socket.remoteAddress ||
    'unknown';
  if (!checkPublicGenRateLimit(rawIp)) {
    res.status(429).json({
      error: 'Too many generation requests from this network. Please wait a few minutes and try again.',
    });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey) {
    res.status(500).json({
      error: 'Policy generator is not configured on the server yet. Please contact the site administrator.',
    });
    return;
  }

  const body = (req.body || {}) as {
    appName?: unknown;
    description?: unknown;
    packageName?: unknown;
    developerName?: unknown;
    category?: unknown;
    referenceUrl?: unknown;
    collectsNoData?: unknown;
    dataCategories?: unknown;
    dataUsagePurposes?: unknown;
    permissions?: unknown;
    thirdPartySdks?: unknown;
    dataEncryptedInTransit?: unknown;
    userCanRequestDeletion?: unknown;
    dataRetentionPeriod?: unknown;
    dataDeletionInfo?: unknown;
    targetAudience?: unknown;
    childrenPrivacyNote?: unknown;
    customPolicyAddendum?: unknown;
    hasAds?: unknown;
    hasInAppPurchases?: unknown;
    language?: unknown;
  };

  const appName = cleanText(typeof body.appName === 'string' ? body.appName : '', 120);
  const description = cleanMultiline(
    typeof body.description === 'string' ? body.description : '',
    4500,
  );
  const rawRefUrl = typeof body.referenceUrl === 'string' ? body.referenceUrl.trim() : '';
  const refPkg = rawRefUrl ? extractPackageName(rawRefUrl) : null;

  if (!appName) {
    res.status(400).json({ error: 'Please enter your app name.' });
    return;
  }
  if (rawRefUrl && !refPkg) {
    res.status(400).json({
      error: 'Reference link must be a valid Google Play Store URL or package ID (or leave it empty).',
    });
    return;
  }
  if (description.length < 10 && !refPkg) {
    res.status(400).json({
      error: 'Please enter a short description of your app or provide a reference Play Store link.',
    });
    return;
  }

  let referenceMeta: PlayStoreMetadata | null = null;
  if (refPkg) {
    try {
      referenceMeta = await fetchPlayStoreMetadata(refPkg);
    } catch (err) {
      if (description.length < 10) {
        if (err instanceof PlayStoreFetchError) {
          res.status(err.status).json({ error: err.message });
          return;
        }
        res.status(502).json({
          error: 'Could not read the reference Play Store app link. Add a short description or check the link.',
        });
        return;
      }
    }
  }

  const packageName = cleanText(
    typeof body.packageName === 'string' ? body.packageName.replace(/[^a-zA-Z0-9._\-]/g, '') : '',
    150,
  );
  const developerName = cleanText(
    typeof body.developerName === 'string' ? body.developerName : '',
    120,
  );
  const category = cleanText(
    typeof body.category === 'string' && body.category.trim()
      ? body.category
      : referenceMeta?.category || 'Utilities',
    80,
  );
  const policyLang: 'en' | 'bn' = body.language === 'bn' ? 'bn' : 'en';

  const userCollectsNoData = Boolean(body.collectsNoData);
  const userDataCategories = userCollectsNoData
    ? []
    : filterAllowedIds(body.dataCategories, ALLOWED_DATA_CATEGORY_IDS, 25);
  const userDataPurposes = filterAllowedIds(body.dataUsagePurposes, ALLOWED_DATA_PURPOSE_IDS, 15);
  const userPermissions = filterAllowedIds(body.permissions, ALLOWED_PERMISSION_IDS, 25);
  const userSdks = filterAllowedIds(body.thirdPartySdks, ALLOWED_SDK_IDS, 20);
  const hasAds = Boolean(body.hasAds);
  const hasInAppPurchases = Boolean(body.hasInAppPurchases);
  const dataEncryptedInTransit =
    typeof body.dataEncryptedInTransit === 'boolean' ? body.dataEncryptedInTransit : true;
  const userCanRequestDeletion =
    typeof body.userCanRequestDeletion === 'boolean' ? body.userCanRequestDeletion : true;
  const dataRetentionPeriod = cleanText(
    typeof body.dataRetentionPeriod === 'string' ? body.dataRetentionPeriod : '',
    200,
  );
  const dataDeletionInfo = cleanMultiline(
    typeof body.dataDeletionInfo === 'string' ? body.dataDeletionInfo : '',
    1500,
  );
  const targetAudience = cleanText(
    typeof body.targetAudience === 'string' ? body.targetAudience : '',
    80,
  );
  const childrenPrivacyNote = cleanText(
    typeof body.childrenPrivacyNote === 'string' ? body.childrenPrivacyNote : '',
    800,
  );
  const customPolicyAddendum = cleanMultiline(
    typeof body.customPolicyAddendum === 'string' ? body.customPolicyAddendum : '',
    4000,
  );

  try {
    const generated = await generateAppPolicyWithGemini(apiKey, {
      appName,
      packageName,
      developerName,
      category,
      shortDescription: description.slice(0, 350),
      fullDescription: description,
      featuresList: [],
      hasAds,
      hasInAppPurchases,
      dataSafetySnippet: '',
      policyLang,
      referenceContext: referenceMeta
        ? {
            name: referenceMeta.name,
            category: referenceMeta.category,
            shortDescription: referenceMeta.shortDescription,
            fullDescription: referenceMeta.fullDescription,
            features: referenceMeta.features,
            hasAds: referenceMeta.hasAds,
            hasInAppPurchases: referenceMeta.hasInAppPurchases,
            dataSafetySnippet: referenceMeta.dataSafetySnippet,
          }
        : null,
      userDisclosures: {
        collectsNoData: userCollectsNoData,
        dataCategories: userDataCategories,
        dataUsagePurposes: userDataPurposes,
        permissions: userPermissions,
        thirdPartySdks: userSdks,
        dataEncryptedInTransit,
        userCanRequestDeletion,
        dataRetentionPeriod,
        dataDeletionInfo,
        targetAudience,
        childrenPrivacyNote,
        customPolicyAddendum,
      },
    });

    // Guarantee user's explicitly checked disclosures are preserved even if the model missed one
    const mergeUnique = (a: string[], b: string[], max: number) =>
      Array.from(new Set([...a, ...b])).slice(0, max);

    const finalCollectsNoData = userCollectsNoData
      ? true
      : userDataCategories.length > 0
        ? false
        : generated.analysis.collectsNoData;

    const mergedAnalysis = {
      ...generated.analysis,
      collectsNoData: finalCollectsNoData,
      dataCategories: finalCollectsNoData
        ? []
        : mergeUnique(userDataCategories, generated.analysis.dataCategories, 25),
      dataUsagePurposes: mergeUnique(userDataPurposes, generated.analysis.dataUsagePurposes, 15),
      permissions: mergeUnique(userPermissions, generated.analysis.permissions, 25),
      thirdPartySdks: mergeUnique(userSdks, generated.analysis.thirdPartySdks, 20),
      dataEncryptedInTransit,
      userCanRequestDeletion,
      dataRetentionPeriod: dataRetentionPeriod || generated.analysis.dataRetentionPeriod,
      dataDeletionInfo: dataDeletionInfo || generated.analysis.dataDeletionInfo,
      targetAudience: targetAudience || generated.analysis.targetAudience,
      childrenPrivacyNote: childrenPrivacyNote || generated.analysis.childrenPrivacyNote,
      customPolicyAddendum: customPolicyAddendum || generated.analysis.customPolicyAddendum,
    };

    res.json({
      analysis: mergedAnalysis,
      policy: generated.policy,
      referenceInfo: referenceMeta
        ? {
            name: referenceMeta.name,
            packageName: referenceMeta.packageName,
            category: referenceMeta.category,
            canonicalUrl: referenceMeta.playStoreUrl,
          }
        : null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Policy generation failed.';
    res.status(502).json({
      error: `Could not generate policy right now: ${message}`,
    });
  }
});

// Admin-only endpoint: analyze a Play Store app (or app name + description) and auto-generate a tailored per-app privacy policy
app.post('/api/analyze-app-policy', async (req, res) => {
  const authResult = await verifyAdminBearerToken(req);
  if (!authResult.ok) {
    res.status(authResult.status).json({ error: authResult.error });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey) {
    res.status(500).json({
      error: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable automatic policy generation.',
    });
    return;
  }

  const body = (req.body || {}) as {
    url?: unknown;
    language?: unknown;
    app?: Record<string, unknown>;
  };

  const policyLang: 'en' | 'bn' = body.language === 'bn' ? 'bn' : 'en';
  const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
  const packageFromUrl = rawUrl ? extractPackageName(rawUrl) : null;

  let fetchedMetadata: PlayStoreMetadata | null = null;
  if (rawUrl && packageFromUrl) {
    try {
      fetchedMetadata = await fetchPlayStoreMetadata(packageFromUrl);
    } catch (err) {
      const hasManualApp = Boolean(body.app && typeof body.app.name === 'string' && body.app.name.trim());
      if (!hasManualApp) {
        if (err instanceof PlayStoreFetchError) {
          res.status(err.status).json({ error: err.message });
          return;
        }
        res.status(502).json({ error: 'Could not reach Google Play Store for that URL.' });
        return;
      }
    }
  }

  const manualApp = body.app && typeof body.app === 'object' ? body.app : {};
  const appName = cleanText(
    fetchedMetadata?.name || (typeof manualApp.name === 'string' ? manualApp.name : ''),
    120,
  );
  const packageName = cleanText(
    fetchedMetadata?.packageName || (typeof manualApp.packageName === 'string' ? manualApp.packageName : ''),
    150,
  );
  const developerName = cleanText(
    fetchedMetadata?.developerName || (typeof manualApp.developerName === 'string' ? manualApp.developerName : ''),
    120,
  );
  const category = cleanText(
    fetchedMetadata?.category || (typeof manualApp.category === 'string' ? manualApp.category : 'Utilities'),
    80,
  );
  const shortDescription = cleanText(
    fetchedMetadata?.shortDescription || (typeof manualApp.shortDescription === 'string' ? manualApp.shortDescription : ''),
    400,
  );
  const fullDescription = cleanMultiline(
    fetchedMetadata?.fullDescription || (typeof manualApp.fullDescription === 'string' ? manualApp.fullDescription : ''),
    4500,
  );
  const featuresList: string[] =
    fetchedMetadata && fetchedMetadata.features.length > 0
      ? fetchedMetadata.features
      : Array.isArray(manualApp.features)
        ? manualApp.features.filter((f): f is string => typeof f === 'string').slice(0, 12)
        : [];
  const hasAds =
    typeof fetchedMetadata?.hasAds === 'boolean'
      ? fetchedMetadata.hasAds
      : Boolean(manualApp.hasAds);
  const hasInAppPurchases =
    typeof fetchedMetadata?.hasInAppPurchases === 'boolean'
      ? fetchedMetadata.hasInAppPurchases
      : Boolean(manualApp.hasInAppPurchases);
  const dataSafetySnippet = fetchedMetadata?.dataSafetySnippet || '';

  if (!appName && !packageName) {
    res.status(400).json({
      error: 'Provide a valid Google Play Store URL/package ID or enter the app name and description first.',
    });
    return;
  }

  try {
    const generated = await generateAppPolicyWithGemini(apiKey, {
      appName,
      packageName,
      developerName,
      category,
      shortDescription,
      fullDescription,
      featuresList,
      hasAds,
      hasInAppPurchases,
      dataSafetySnippet,
      policyLang,
    });

    const publicMetadata = fetchedMetadata
      ? (({ dataSafetySnippet: _ignored, ...rest }) => rest)(fetchedMetadata)
      : null;

    res.json({
      metadata: publicMetadata,
      ...generated,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Policy analysis failed.';
    res.status(502).json({
      error: `Could not generate policy right now: ${message}`,
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AppPolicy Hub server running on http://localhost:${PORT}`);
  });
}

startServer();

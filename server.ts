import express from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import * as cheerio from 'cheerio';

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

function getFirebaseApiKey(): string {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { apiKey?: string };
      return typeof cfg.apiKey === 'string' ? cfg.apiKey : '';
    }
  } catch {
    // ignore
  }
  return '';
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
      res.status(502).json({
        error: 'Google Play redirected this request. Confirm the package name is publicly available.',
      });
      return;
    }

    if (response.status === 404) {
      res.status(404).json({
        error: `App "${packageName}" was not found on Google Play Store.`,
      });
      return;
    }

    if (!response.ok) {
      res.status(502).json({
        error: `Google Play returned status ${response.status}. You can enter the details manually.`,
      });
      return;
    }

    const html = await response.text();
    if (html.length > 3_500_000) {
      res.status(502).json({ error: 'Play Store response exceeded safe size limit.' });
      return;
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

    res.json({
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
    });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    res.status(isAbort ? 504 : 502).json({
      error: isAbort
        ? 'Timed out while contacting Google Play Store. Please try again or enter details manually.'
        : 'Could not reach Google Play Store right now. You can still fill the form manually.',
    });
  } finally {
    clearTimeout(timeoutId);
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

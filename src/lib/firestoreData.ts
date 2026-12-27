import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { DEFAULT_SITE_PAGES, SAMPLE_APPS_SEED, TODAY_ISO } from '../defaults';
import {
  AppPolicyData,
  AppRecord,
  AppStatus,
  ContactMessage,
  ContactRequestType,
  ContactStatus,
  MediaItem,
  MediaSourceKind,
  MediaType,
  MediaVisibility,
  PageSection,
  SharedPolicyRecord,
  SitePageData,
  SitePageId,
} from '../types';

export function slugifyId(raw: string, fallbackPrefix = 'app'): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return cleaned || `${fallbackPrefix}-${Date.now().toString(36)}`;
}

function clampStr(val: unknown, maxLen: number): string {
  return typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
}

function clampUrl(val: unknown, maxLen = 800): string {
  const s = clampStr(val, maxLen);
  if (!s) return '';
  if (s.startsWith('/')) return s;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, maxLen);
    }
    return '';
  } catch {
    return '';
  }
}

function clampStringList(val: unknown, maxItems: number, maxItemLen = 800): string[] {
  if (!Array.isArray(val)) return [];
  const out: string[] = [];
  for (const item of val) {
    if (typeof item === 'string') {
      const t = item.trim().slice(0, maxItemLen);
      if (t) out.push(t);
    }
    if (out.length >= maxItems) break;
  }
  return out;
}

export async function fetchSitePages(): Promise<Record<SitePageId, SitePageData>> {
  const result: Record<SitePageId, SitePageData> = {
    brand: { ...DEFAULT_SITE_PAGES.brand },
    home: { ...DEFAULT_SITE_PAGES.home },
    privacy: { ...DEFAULT_SITE_PAGES.privacy },
    about: { ...DEFAULT_SITE_PAGES.about },
    terms: { ...DEFAULT_SITE_PAGES.terms },
    contact: { ...DEFAULT_SITE_PAGES.contact },
  };
  try {
    const q = query(
      collection(db, 'site_pages'),
      where('isPublic', '==', true),
      limit(10),
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Partial<SitePageData>;
      const id = docSnap.id as SitePageId;
      if (id in result) {
        const def = DEFAULT_SITE_PAGES[id];
        result[id] = {
          id,
          isPublic: true,
          title: typeof data.title === 'string' ? data.title : def.title,
          subtitle: typeof data.subtitle === 'string' ? data.subtitle : def.subtitle,
          lastUpdated: typeof data.lastUpdated === 'string' ? data.lastUpdated : def.lastUpdated,
          intro: typeof data.intro === 'string' ? data.intro : def.intro,
          meta:
            data.meta && typeof data.meta === 'object'
              ? { ...def.meta, ...(data.meta as Record<string, string>) }
              : { ...def.meta },
          sections: Array.isArray(data.sections)
            ? (data.sections as PageSection[])
            : [...def.sections],
          updatedAt: data.updatedAt,
          updatedBy: data.updatedBy,
        };
      }
    });
    return result;
  } catch (error) {
    // Public fallback to defaults only if rules block or transient offline; still log structured error
    handleFirestoreError(error, OperationType.LIST, 'site_pages');
  }
}

export async function saveSitePage(page: SitePageData): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You must be signed in as admin to save pages.');

  const sanitizedSections = page.sections.slice(0, 20).map((s, idx) => ({
    id: slugifyId(s.id || `sec-${idx + 1}`, 'sec'),
    heading: clampStr(s.heading, 200),
    body: clampStr(s.body, 3000),
    visible: Boolean(s.visible),
  }));

  const cleanMeta: Record<string, string> = {};
  const entries = Object.entries(page.meta || {}).slice(0, 30);
  for (const [k, v] of entries) {
    const key = clampStr(k, 60);
    if (key) cleanMeta[key] = clampStr(String(v ?? ''), 1000);
  }

  const docRef = doc(db, 'site_pages', page.id);
  const payload = {
    id: page.id,
    isPublic: true,
    title: clampStr(page.title, 200),
    subtitle: clampStr(page.subtitle, 600),
    lastUpdated: clampStr(page.lastUpdated, 40) || TODAY_ISO,
    intro: clampStr(page.intro, 4000),
    meta: cleanMeta,
    sections: sanitizedSections,
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  };

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        isPublic: payload.isPublic,
        title: payload.title,
        subtitle: payload.subtitle,
        lastUpdated: payload.lastUpdated,
        intro: payload.intro,
        meta: payload.meta,
        sections: payload.sections,
        updatedAt: payload.updatedAt,
        updatedBy: payload.updatedBy,
      });
    } else {
      await setDoc(docRef, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `site_pages/${page.id}`);
  }
}

export async function fetchPublishedApps(): Promise<AppRecord[]> {
  try {
    const q = query(
      collection(db, 'apps'),
      where('status', '==', 'published'),
      limit(50),
    );
    const snap = await getDocs(q);
    const list: AppRecord[] = [];
    snap.forEach((docSnap) => {
      list.push(docSnap.data() as AppRecord);
    });
    return list.sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'apps');
  }
}

export async function fetchAllAppsForAdmin(): Promise<AppRecord[]> {
  try {
    const q = query(collection(db, 'apps'), limit(100));
    const snap = await getDocs(q);
    const list: AppRecord[] = [];
    snap.forEach((docSnap) => {
      list.push(docSnap.data() as AppRecord);
    });
    return list.sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'apps');
  }
}

export async function saveAppRecord(
  input: Omit<AppRecord, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isExisting: boolean,
): Promise<AppRecord> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You must be signed in as admin to manage apps.');

  const validId = slugifyId(input.id || input.packageName || input.name, 'app');
  const status: AppStatus =
    input.status === 'draft' || input.status === 'review' ? input.status : 'published';

  const packageName = clampStr(input.packageName, 150).replace(/[^a-zA-Z0-9._\-]/g, '');
  if (!packageName) throw new Error('A valid package name is required (e.g., com.example.app).');

  const name = clampStr(input.name, 120);
  if (!name) throw new Error('App name is required.');

  const cleanFields = {
    name,
    packageName,
    playStoreUrl: clampUrl(input.playStoreUrl, 500),
    developerName: clampStr(input.developerName, 120),
    category: clampStr(input.category, 80) || 'Utilities',
    shortDescription: clampStr(input.shortDescription, 400),
    fullDescription: clampStr(input.fullDescription, 5000),
    iconUrl: clampUrl(input.iconUrl, 800),
    bannerUrl: clampUrl(input.bannerUrl, 800),
    screenshots: clampStringList(input.screenshots, 8, 800).filter((u) => u.startsWith('https://') || u.startsWith('/')),
    features: clampStringList(input.features, 16, 200),
    rating: clampStr(input.rating, 20),
    installs: clampStr(input.installs, 40),
    version: clampStr(input.version, 40),
    status,
    supportEmail: clampStr(input.supportEmail, 180),
    effectiveDate: clampStr(input.effectiveDate, 40) || TODAY_ISO,
    collectsNoData: Boolean(input.collectsNoData),
    dataCategories: input.collectsNoData ? [] : clampStringList(input.dataCategories, 25, 80),
    dataUsagePurposes: clampStringList(input.dataUsagePurposes, 15, 80),
    permissions: clampStringList(input.permissions, 25, 120),
    thirdPartySdks: clampStringList(input.thirdPartySdks, 20, 80),
    dataEncryptedInTransit: Boolean(input.dataEncryptedInTransit),
    userCanRequestDeletion: Boolean(input.userCanRequestDeletion),
    dataDeletionInfo: clampStr(input.dataDeletionInfo, 1500),
    dataRetentionPeriod: clampStr(input.dataRetentionPeriod, 200),
    childrenPrivacyNote: clampStr(input.childrenPrivacyNote, 800),
    targetAudience: clampStr(input.targetAudience, 80) || '13+ General Audience',
    hasAds: Boolean(input.hasAds),
    hasInAppPurchases: Boolean(input.hasInAppPurchases),
    customPolicyAddendum: clampStr(input.customPolicyAddendum, 4000),
  };

  const docRef = doc(db, 'apps', validId);
  try {
    if (isExisting) {
      await updateDoc(docRef, {
        ...cleanFields,
        updatedAt: serverTimestamp(),
      });
      const updated = await getDoc(docRef);
      return updated.data() as AppRecord;
    }

    const createPayload = {
      id: validId,
      ...cleanFields,
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(docRef, createPayload);
    return {
      ...createPayload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(
      error,
      isExisting ? OperationType.UPDATE : OperationType.CREATE,
      `apps/${validId}`,
    );
  }
}

export async function toggleAppStatus(app: AppRecord, nextStatus: AppStatus): Promise<void> {
  const docRef = doc(db, 'apps', app.id);
  try {
    await updateDoc(docRef, {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `apps/${app.id}`);
  }
}

export async function deleteAppRecord(appId: string): Promise<void> {
  const docRef = doc(db, 'apps', appId);
  try {
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `apps/${appId}`);
  }
}

export async function seedSampleApps(): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in as admin first.');
  let count = 0;
  for (const sample of SAMPLE_APPS_SEED) {
    const docRef = doc(db, 'apps', sample.id);
    try {
      const snap = await getDoc(docRef);
      if (!snap.exists()) {
        await setDoc(docRef, {
          ...sample,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        count += 1;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `apps/${sample.id}`);
    }
  }
  return count;
}

export async function submitContactMessage(input: {
  senderName: string;
  senderEmail: string;
  requestType: ContactRequestType;
  appPackage: string;
  subject: string;
  message: string;
}): Promise<string> {
  const id = `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const docRef = doc(db, 'contact_messages', id);
  const payload = {
    id,
    senderName: clampStr(input.senderName, 120),
    senderEmail: clampStr(input.senderEmail, 180),
    requestType: input.requestType,
    appPackage: clampStr(input.appPackage, 150),
    subject: clampStr(input.subject, 180),
    message: clampStr(input.message, 3000),
    status: 'new' as ContactStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(docRef, payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `contact_messages/${id}`);
  }
}

export async function fetchContactMessages(): Promise<ContactMessage[]> {
  try {
    const q = query(collection(db, 'contact_messages'), limit(100));
    const snap = await getDocs(q);
    const rows: ContactMessage[] = [];
    snap.forEach((docSnap) => {
      rows.push(docSnap.data() as ContactMessage);
    });
    return rows.sort((a, b) => b.id.localeCompare(a.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'contact_messages');
  }
}

export async function updateContactMessageStatus(
  id: string,
  status: ContactStatus,
): Promise<void> {
  const docRef = doc(db, 'contact_messages', id);
  try {
    await updateDoc(docRef, {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `contact_messages/${id}`);
  }
}

export async function deleteContactMessage(id: string): Promise<void> {
  const docRef = doc(db, 'contact_messages', id);
  try {
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `contact_messages/${id}`);
  }
}

export async function ensureAdminMarker(): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email || !user.emailVerified) return;
  const ref = doc(db, 'admins', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: user.email,
        createdAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-blocking: primary email rule grants access even if marker creation isn't needed
  }
}

// ---- Media & Files Management ----

function normalizeMediaFileUrl(raw: unknown): string {
  const s = clampStr(raw, 1000);
  if (!s) return '';
  if (s.startsWith('/api/media/file/')) return s;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:') {
      return parsed.toString().slice(0, 1000);
    }
    return '';
  } catch {
    return '';
  }
}

function normalizeThumbnailUrl(raw: unknown): string {
  const s = clampStr(raw, 1000);
  if (!s) return '';
  if (s.startsWith('/api/media/file/') || s.startsWith('/src/assets/')) return s;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:') {
      return parsed.toString().slice(0, 1000);
    }
    return '';
  } catch {
    return '';
  }
}

function sortMediaItemsNewest(list: MediaItem[]): MediaItem[] {
  const toMs = (val: unknown): number => {
    if (!val) return 0;
    if (typeof val === 'string') return Date.parse(val) || 0;
    if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis: unknown }).toMillis === 'function') {
      return (val as { toMillis: () => number }).toMillis();
    }
    return 0;
  };
  return [...list].sort((a, b) => {
    const diff = toMs(b.createdAt) - toMs(a.createdAt);
    if (diff !== 0) return diff;
    return a.title.localeCompare(b.title);
  });
}

export async function fetchPublicMediaItems(): Promise<MediaItem[]> {
  try {
    const q = query(
      collection(db, 'media_items'),
      where('visibility', '==', 'public'),
      limit(60),
    );
    const snap = await getDocs(q);
    const list: MediaItem[] = [];
    snap.forEach((docSnap) => {
      list.push(docSnap.data() as MediaItem);
    });
    return sortMediaItemsNewest(list);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'media_items');
  }
}

export async function fetchMediaItemBySlug(slug: string): Promise<MediaItem | null> {
  const cleanId = slug.trim();
  if (!cleanId || !/^[a-zA-Z0-9_\-]+$/.test(cleanId) || cleanId.length > 128) {
    return null;
  }
  try {
    const snap = await getDoc(doc(db, 'media_items', cleanId));
    if (!snap.exists()) return null;
    return snap.data() as MediaItem;
  } catch {
    // Missing or draft (permission-denied) should render a clean not-found view
    return null;
  }
}

export async function fetchAllMediaForAdmin(): Promise<MediaItem[]> {
  try {
    const q = query(collection(db, 'media_items'), limit(100));
    const snap = await getDocs(q);
    const list: MediaItem[] = [];
    snap.forEach((docSnap) => {
      list.push(docSnap.data() as MediaItem);
    });
    return sortMediaItemsNewest(list);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'media_items');
  }
}

export async function uploadMediaFile(file: File): Promise<{
  storageFileName: string;
  originalFileName: string;
  fileUrl: string;
  mimeType: string;
  mediaType: MediaType;
  fileSize: number;
}> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must be signed in as admin to upload files.');
  }
  const idToken = await user.getIdToken();
  const resp = await fetch('/api/media/upload', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'X-File-Name': encodeURIComponent(file.name),
      'Content-Type': file.type || 'application/octet-stream',
    },
    body: file,
  });

  const data = (await resp.json().catch(() => ({}))) as {
    error?: string;
    storageFileName?: string;
    originalFileName?: string;
    fileUrl?: string;
    mimeType?: string;
    mediaType?: MediaType;
    fileSize?: number;
  };

  if (!resp.ok || !data.fileUrl || !data.storageFileName) {
    throw new Error(data.error || 'File upload failed. Please try again.');
  }

  return {
    storageFileName: data.storageFileName,
    originalFileName: data.originalFileName || file.name,
    fileUrl: data.fileUrl,
    mimeType: data.mimeType || file.type || 'application/octet-stream',
    mediaType: data.mediaType || 'file',
    fileSize: Number(data.fileSize) || file.size,
  };
}

export async function deleteUploadedMediaFile(storageFileName: string): Promise<void> {
  if (!storageFileName) return;
  const user = auth.currentUser;
  if (!user) return;
  try {
    const idToken = await user.getIdToken();
    await fetch(`/api/media/file/${encodeURIComponent(storageFileName)}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
  } catch {
    // Non-blocking cleanup
  }
}

export async function saveMediaItem(
  input: Omit<MediaItem, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isExisting: boolean,
): Promise<MediaItem> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You must be signed in as admin to manage media.');

  const title = clampStr(input.title, 160);
  if (!title) throw new Error('Title is required.');

  const validId = slugifyId(input.id || title, 'media');
  const fileUrl = normalizeMediaFileUrl(input.fileUrl);
  if (!fileUrl) {
    throw new Error('Please upload a file or provide a valid https:// media URL.');
  }

  const mediaType: MediaType =
    input.mediaType === 'image' ||
    input.mediaType === 'audio' ||
    input.mediaType === 'video'
      ? input.mediaType
      : 'file';

  const sourceKind: MediaSourceKind = input.sourceKind === 'upload' ? 'upload' : 'url';

  const visibility: MediaVisibility =
    input.visibility === 'unlisted' || input.visibility === 'draft'
      ? input.visibility
      : 'public';

  const rawSize = Number(input.fileSize);
  const fileSize =
    Number.isFinite(rawSize) && rawSize >= 0
      ? Math.min(Math.round(rawSize), 104857600)
      : 0;

  const cleanFields = {
    title,
    description: clampStr(input.description, 2000),
    mediaType,
    sourceKind,
    fileUrl,
    storageFileName: sourceKind === 'upload' ? clampStr(input.storageFileName, 200) : '',
    originalFileName: clampStr(input.originalFileName, 240),
    mimeType: clampStr(input.mimeType, 120),
    fileSize,
    thumbnailUrl: normalizeThumbnailUrl(input.thumbnailUrl),
    visibility,
    allowDownload: Boolean(input.allowDownload),
  };

  const docRef = doc(db, 'media_items', validId);
  try {
    if (isExisting) {
      await updateDoc(docRef, {
        ...cleanFields,
        updatedAt: serverTimestamp(),
      });
      const updated = await getDoc(docRef);
      return updated.data() as MediaItem;
    }

    try {
      const existingSnap = await getDoc(docRef);
      if (existingSnap.exists()) {
        throw new Error(`A media item with URL slug "${validId}" already exists. Choose a different slug.`);
      }
    } catch (checkErr) {
      if (checkErr instanceof Error && checkErr.message.includes('already exists')) {
        throw checkErr;
      }
      // Continue to setDoc; Firestore rules will still enforce create authorization.
    }

    const createPayload = {
      id: validId,
      ...cleanFields,
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(docRef, createPayload);
    return {
      ...createPayload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('already exists')) {
      throw error;
    }
    handleFirestoreError(
      error,
      isExisting ? OperationType.UPDATE : OperationType.CREATE,
      `media_items/${validId}`,
    );
  }
}

export async function deleteMediaItem(item: MediaItem): Promise<void> {
  const docRef = doc(db, 'media_items', item.id);
  try {
    await deleteDoc(docRef);
    if (item.sourceKind === 'upload' && item.storageFileName) {
      await deleteUploadedMediaFile(item.storageFileName);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `media_items/${item.id}`);
  }
}

// ---- Per-App Custom Privacy Policy Pages ----

export function createDefaultAppPolicy(
  app: {
    id: string;
    name: string;
    packageName: string;
    effectiveDate?: string;
    status?: AppStatus;
    developerName?: string;
  },
  fallbackPrivacy?: SitePageData,
): AppPolicyData {
  const sections: PageSection[] = fallbackPrivacy?.sections
    ? fallbackPrivacy.sections.map((s) => ({ ...s }))
    : [
        {
          id: 'information-collection',
          heading: 'Information We Collect',
          body: `${app.name || 'This app'} processes only the data categories disclosed above to deliver its core features and maintain stability.`,
          visible: true,
        },
        {
          id: 'security',
          heading: 'Security & Encryption',
          body: 'Data transmitted by the app uses standard HTTPS/TLS encryption whenever network services are involved.',
          visible: true,
        },
        {
          id: 'changes',
          heading: 'Changes to This Policy',
          body: `We may update this privacy policy for ${app.name || 'this app'} periodically. Any updates will appear on this page with a revised effective date.`,
          visible: true,
        },
      ];

  return {
    appId: app.id,
    title: `Privacy Policy for ${app.name || 'App'}`,
    subtitle: app.packageName
      ? `Dedicated privacy policy and data safety disclosure for ${app.packageName}`
      : 'Dedicated privacy policy and data safety disclosure.',
    intro:
      fallbackPrivacy?.intro ||
      `This Privacy Policy explains how ${app.developerName || 'the publisher'} handles information when you use ${app.name || 'this application'}.`,
    lastUpdated: app.effectiveDate || TODAY_ISO,
    jurisdiction: fallbackPrivacy?.meta.jurisdiction || 'Global · Google Play User Data Policy',
    showDataMatrix: fallbackPrivacy ? fallbackPrivacy.meta.showDataMatrix !== 'false' : true,
    showPermissionsTable: fallbackPrivacy ? fallbackPrivacy.meta.showPermissionsTable !== 'false' : true,
    showSdkDirectory: fallbackPrivacy ? fallbackPrivacy.meta.showSdkDirectory !== 'false' : true,
    showDeletionBox: fallbackPrivacy ? fallbackPrivacy.meta.showDeletionBox !== 'false' : true,
    deletionHeading: fallbackPrivacy?.meta.deletionHeading || 'Data Retention & Deletion Requests',
    deletionSummary:
      fallbackPrivacy?.meta.deletionSummary ||
      'You may request deletion of any data associated with your use of this app through our Feedback & Data Request form.',
    sections,
    isPublished: app.status ? app.status === 'published' : true,
    isGenerated: false,
  };
}

export async function fetchAppPolicy(appId: string): Promise<AppPolicyData | null> {
  const cleanId = appId.trim();
  if (!cleanId || !/^[a-zA-Z0-9_\-]+$/.test(cleanId) || cleanId.length > 128) {
    return null;
  }
  try {
    const snap = await getDoc(doc(db, 'app_policies', cleanId));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<AppPolicyData>;
    return {
      appId: cleanId,
      title: typeof data.title === 'string' ? data.title : '',
      subtitle: typeof data.subtitle === 'string' ? data.subtitle : '',
      intro: typeof data.intro === 'string' ? data.intro : '',
      lastUpdated: typeof data.lastUpdated === 'string' ? data.lastUpdated : TODAY_ISO,
      jurisdiction: typeof data.jurisdiction === 'string' ? data.jurisdiction : '',
      showDataMatrix: data.showDataMatrix !== false,
      showPermissionsTable: data.showPermissionsTable !== false,
      showSdkDirectory: data.showSdkDirectory !== false,
      showDeletionBox: data.showDeletionBox !== false,
      deletionHeading: typeof data.deletionHeading === 'string' ? data.deletionHeading : '',
      deletionSummary: typeof data.deletionSummary === 'string' ? data.deletionSummary : '',
      sections: Array.isArray(data.sections) ? (data.sections as PageSection[]) : [],
      isPublished: Boolean(data.isPublished),
      isGenerated: Boolean(data.isGenerated),
      ownerId: data.ownerId,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  } catch {
    return null;
  }
}

export async function saveAppPolicy(
  policy: Omit<AppPolicyData, 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<AppPolicyData> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You must be signed in as admin to save an app policy.');

  const validAppId = slugifyId(policy.appId, 'app');
  const title = clampStr(policy.title, 200) || 'Privacy Policy';

  const sanitizedSections = policy.sections
    .slice(0, 20)
    .map((s, idx) => ({
      id: slugifyId(s.id || s.heading || `sec-${idx + 1}`, 'sec'),
      heading: clampStr(s.heading, 200),
      body: clampStr(s.body, 3000),
      visible: Boolean(s.visible),
    }))
    .filter((s) => s.heading || s.body);

  const cleanFields = {
    title,
    subtitle: clampStr(policy.subtitle, 600),
    intro: clampStr(policy.intro, 4000),
    lastUpdated: clampStr(policy.lastUpdated, 40) || TODAY_ISO,
    jurisdiction: clampStr(policy.jurisdiction, 160),
    showDataMatrix: Boolean(policy.showDataMatrix),
    showPermissionsTable: Boolean(policy.showPermissionsTable),
    showSdkDirectory: Boolean(policy.showSdkDirectory),
    showDeletionBox: Boolean(policy.showDeletionBox),
    deletionHeading: clampStr(policy.deletionHeading, 200),
    deletionSummary: clampStr(policy.deletionSummary, 2000),
    sections: sanitizedSections,
    isPublished: Boolean(policy.isPublished),
    isGenerated: Boolean(policy.isGenerated),
  };

  const docRef = doc(db, 'app_policies', validAppId);
  try {
    let exists = false;
    try {
      const snap = await getDoc(docRef);
      exists = snap.exists();
    } catch {
      exists = false;
    }

    if (exists) {
      await updateDoc(docRef, {
        ...cleanFields,
        updatedAt: serverTimestamp(),
      });
      return { ...policy, ...cleanFields, appId: validAppId };
    }

    const createPayload = {
      appId: validAppId,
      ...cleanFields,
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(docRef, createPayload);
    return {
      ...createPayload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `app_policies/${validAppId}`);
  }
}

export async function syncAppPolicyPublished(appId: string, isPublished: boolean): Promise<void> {
  const docRef = doc(db, 'app_policies', appId);
  try {
    let exists = false;
    try {
      const snap = await getDoc(docRef);
      exists = snap.exists();
    } catch {
      exists = false;
    }
    if (!exists) return;
    await updateDoc(docRef, {
      isPublished,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking sync when toggling app status
  }
}

export async function deleteAppPolicy(appId: string): Promise<void> {
  const docRef = doc(db, 'app_policies', appId);
  try {
    await deleteDoc(docRef);
  } catch {
    // Ignore if no custom policy doc existed for this app
  }
}

export interface AnalyzeAppPolicyResponse {
  metadata: Partial<AppRecord> | null;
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
    sections: PageSection[];
  };
}

export async function analyzeAppAndGeneratePolicy(params: {
  url?: string;
  language: 'en' | 'bn';
  app?: Partial<AppRecord>;
}): Promise<AnalyzeAppPolicyResponse> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must be signed in as admin to generate a policy.');
  }
  const idToken = await user.getIdToken();
  const resp = await fetch('/api/analyze-app-policy', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(params),
  });

  const data = (await resp.json().catch(() => ({}))) as Partial<AnalyzeAppPolicyResponse> & {
    error?: string;
  };

  if (!resp.ok || !data.analysis || !data.policy) {
    throw new Error(data.error || 'Could not analyze app and generate policy.');
  }

  return data as AnalyzeAppPolicyResponse;
}

export interface ReferenceAppPreview {
  name: string;
  packageName: string;
  category: string;
  shortDescription: string;
  features: string[];
  hasAds: boolean;
  hasInAppPurchases: boolean;
  canonicalUrl: string;
}

export async function fetchReferenceAppPreview(url: string): Promise<ReferenceAppPreview> {
  const resp = await fetch('/api/public/fetch-reference', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  const contentType = resp.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      resp.status === 404
        ? 'Reference link analyzer is not available on this hosted URL. Use "Write Policy Page" to create your policy link directly.'
        : `Could not fetch reference app (HTTP ${resp.status}).`,
    );
  }
  const data = (await resp.json().catch(() => ({}))) as Partial<ReferenceAppPreview> & {
    error?: string;
  };
  if (!resp.ok || !data.name) {
    throw new Error(data.error || 'Could not read that Play Store reference link.');
  }
  return {
    name: data.name,
    packageName: data.packageName || '',
    category: data.category || 'Utilities',
    shortDescription: data.shortDescription || '',
    features: Array.isArray(data.features) ? data.features : [],
    hasAds: Boolean(data.hasAds),
    hasInAppPurchases: Boolean(data.hasInAppPurchases),
    canonicalUrl: data.canonicalUrl || '',
  };
}

export interface PublicGeneratePolicyParams {
  appName: string;
  description: string;
  packageName?: string;
  developerName?: string;
  category?: string;
  referenceUrl?: string;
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
  hasAds?: boolean;
  hasInAppPurchases?: boolean;
  language: 'en' | 'bn';
}

export interface PublicGeneratePolicyResult {
  analysis: AnalyzeAppPolicyResponse['analysis'];
  policy: AnalyzeAppPolicyResponse['policy'];
  referenceInfo: {
    name: string;
    packageName: string;
    category: string;
    canonicalUrl: string;
  } | null;
}

export async function generatePublicAppPolicy(
  params: PublicGeneratePolicyParams,
): Promise<PublicGeneratePolicyResult> {
  const resp = await fetch('/api/public/generate-policy', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  });

  const contentType = resp.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      resp.status === 404
        ? 'Auto generator server route is not available on this host (HTTP 404). Please use “Write Policy Page” to paste your policy and get a shareable link instantly.'
        : resp.ok
          ? 'Unexpected server response. Please try again.'
          : `Server request failed (HTTP ${resp.status}). Please try again or use “Write Policy Page”.`,
    );
  }

  const data = (await resp.json().catch(() => ({}))) as Partial<PublicGeneratePolicyResult> & {
    error?: string;
  };

  if (!resp.ok || !data.analysis || !data.policy) {
    throw new Error(data.error || `Could not generate policy right now (HTTP ${resp.status}).`);
  }

  return {
    analysis: data.analysis,
    policy: data.policy,
    referenceInfo: data.referenceInfo || null,
  };
}

// ---- Public & Admin Shareable Policy Pages ----

function normalizePlayStoreRefUrl(raw: unknown): string {
  const s = clampStr(raw, 500);
  if (!s) return '';
  try {
    const parsed = new URL(s);
    if (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase() === 'play.google.com'
    ) {
      return parsed.toString().slice(0, 500);
    }
    return '';
  } catch {
    return '';
  }
}

export function splitTextIntoPolicyContent(rawText: string): {
  intro: string;
  sections: PageSection[];
} {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return { intro: '', sections: [] };

  // Split by blank lines into logical blocks
  const rawBlocks = normalized
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const sections: PageSection[] = [];
  let intro = '';

  const chunkString = (str: string, maxLen: number): string[] => {
    const chunks: string[] = [];
    let rest = str;
    while (rest.length > maxLen) {
      let cut = rest.lastIndexOf('\n', maxLen);
      if (cut < maxLen * 0.5) cut = rest.lastIndexOf(' ', maxLen);
      if (cut < maxLen * 0.5) cut = maxLen;
      chunks.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) chunks.push(rest);
    return chunks;
  };

  const blocks = rawBlocks.flatMap((b) => chunkString(b, 2600));

  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);

    // First block with no heading-like prefix becomes intro
    if (i === 0 && !intro) {
      if (lines.length === 1 && lines[0].length <= 120 && blocks.length > 1) {
        // Treat as first section heading + next block as body
        const nextBlock = blocks[i + 1] || '';
        sections.push({
          id: slugifyId(lines[0], `section-${sections.length + 1}`),
          heading: lines[0].slice(0, 200),
          body: nextBlock.slice(0, 3000),
          visible: true,
        });
        i += 1;
        continue;
      }
      intro = block.slice(0, 3800);
      continue;
    }

    if (sections.length >= 20) break;

    if (lines.length >= 2 && lines[0].length <= 95 && !/[.!?।]$/.test(lines[0])) {
      sections.push({
        id: slugifyId(lines[0], `section-${sections.length + 1}`),
        heading: lines[0].slice(0, 200),
        body: lines.slice(1).join('\n').slice(0, 3000),
        visible: true,
      });
    } else if (lines.length === 1 && lines[0].length <= 95 && blocks[i + 1] && !/[.!?।]$/.test(lines[0])) {
      sections.push({
        id: slugifyId(lines[0], `section-${sections.length + 1}`),
        heading: lines[0].slice(0, 200),
        body: blocks[i + 1].slice(0, 3000),
        visible: true,
      });
      i += 1;
    } else if (sections.length > 0 && sections[sections.length - 1].body.length + block.length + 2 <= 2900) {
      sections[sections.length - 1].body = `${sections[sections.length - 1].body}\n\n${block}`;
    } else {
      sections.push({
        id: `section-${sections.length + 1}`,
        heading: `Section ${sections.length + 1}`,
        body: block.slice(0, 3000),
        visible: true,
      });
    }
  }

  return { intro, sections: sections.slice(0, 20) };
}

function sanitizeSharedPolicyFields(
  id: string,
  input: Omit<SharedPolicyRecord, 'id' | 'isPublic' | 'createdByAdmin' | 'createdAt' | 'updatedAt'>,
) {
  const sanitizedSections = input.sections
    .slice(0, 20)
    .map((s, idx) => ({
      id: slugifyId(s.id || s.heading || `sec-${idx + 1}`, 'sec'),
      heading: clampStr(s.heading, 200),
      body: clampStr(s.body, 3000),
      visible: Boolean(s.visible),
    }))
    .filter((s) => s.heading || s.body);

  const cleanPackage = clampStr(input.packageName, 150).replace(/[^a-zA-Z0-9._\-]/g, '');

  return {
    id,
    appName: clampStr(input.appName, 120) || 'App',
    packageName: cleanPackage,
    developerName: clampStr(input.developerName, 120),
    category: clampStr(input.category, 80) || 'Utilities',
    referenceUrl: normalizePlayStoreRefUrl(input.referenceUrl),
    shortDescription: clampStr(input.shortDescription, 400),
    collectsNoData: Boolean(input.collectsNoData),
    dataCategories: input.collectsNoData ? [] : clampStringList(input.dataCategories, 25, 80),
    dataUsagePurposes: clampStringList(input.dataUsagePurposes, 15, 80),
    permissions: clampStringList(input.permissions, 25, 120),
    thirdPartySdks: clampStringList(input.thirdPartySdks, 20, 80),
    dataEncryptedInTransit: Boolean(input.dataEncryptedInTransit),
    userCanRequestDeletion: Boolean(input.userCanRequestDeletion),
    dataRetentionPeriod: clampStr(input.dataRetentionPeriod, 200),
    dataDeletionInfo: clampStr(input.dataDeletionInfo, 1500),
    childrenPrivacyNote: clampStr(input.childrenPrivacyNote, 800),
    targetAudience: clampStr(input.targetAudience, 80) || '13+ General Audience',
    hasAds: Boolean(input.hasAds),
    hasInAppPurchases: Boolean(input.hasInAppPurchases),
    customPolicyAddendum: clampStr(input.customPolicyAddendum, 4000),
    title: clampStr(input.title, 200) || `Privacy Policy for ${input.appName || 'App'}`,
    subtitle: clampStr(input.subtitle, 600),
    intro: clampStr(input.intro, 4000),
    lastUpdated: clampStr(input.lastUpdated, 40) || TODAY_ISO,
    jurisdiction: clampStr(input.jurisdiction, 160),
    deletionHeading: clampStr(input.deletionHeading, 200),
    deletionSummary: clampStr(input.deletionSummary, 2000),
    sections: sanitizedSections,
    isPublic: true,
  };
}

export async function createSharedPolicy(
  input: Omit<SharedPolicyRecord, 'id' | 'isPublic' | 'createdByAdmin' | 'createdAt' | 'updatedAt'>,
  createdByAdmin: boolean,
  customSlug?: string,
): Promise<SharedPolicyRecord> {
  const cleanCustom = customSlug ? slugifyId(customSlug, 'policy').slice(0, 80) : '';
  let id = cleanCustom;

  if (cleanCustom) {
    // Check if slug is already taken so we never fail on overwrite
    try {
      const existingSnap = await getDoc(doc(db, 'shared_policies', cleanCustom));
      if (existingSnap.exists()) {
        id = `${cleanCustom.slice(0, 50)}-${Math.random().toString(36).slice(2, 7)}`;
      }
    } catch {
      id = `${cleanCustom.slice(0, 50)}-${Math.random().toString(36).slice(2, 7)}`;
    }
  } else {
    const base = slugifyId(input.packageName || input.appName, 'policy');
    const suffix = Math.random().toString(36).slice(2, 7);
    id = `${base.slice(0, 50)}-${suffix}`;
  }

  const fields = {
    ...sanitizeSharedPolicyFields(id, input),
    createdByAdmin: Boolean(createdByAdmin && auth.currentUser),
  };

  try {
    await setDoc(doc(db, 'shared_policies', id), {
      ...fields,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      ...fields,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `shared_policies/${id}`);
  }
}

export async function updateSharedPolicy(
  shareId: string,
  input: Omit<SharedPolicyRecord, 'id' | 'isPublic' | 'createdByAdmin' | 'createdAt' | 'updatedAt'>,
): Promise<SharedPolicyRecord> {
  if (!auth.currentUser) {
    throw new Error('You must be signed in as admin to edit a shared policy page.');
  }
  const cleanId = slugifyId(shareId, 'policy');
  const fields = sanitizeSharedPolicyFields(cleanId, input);
  const { id: _ignored, ...updateData } = fields;

  try {
    await updateDoc(doc(db, 'shared_policies', cleanId), {
      ...updateData,
      updatedAt: serverTimestamp(),
    });
    return {
      ...fields,
      createdByAdmin: true,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `shared_policies/${cleanId}`);
  }
}

export async function fetchSharedPolicyById(shareId: string): Promise<SharedPolicyRecord | null> {
  const cleanId = shareId.trim();
  if (!cleanId || !/^[a-zA-Z0-9_\-]+$/.test(cleanId) || cleanId.length > 128) {
    return null;
  }
  try {
    const snap = await getDoc(doc(db, 'shared_policies', cleanId));
    if (!snap.exists()) return null;
    return snap.data() as SharedPolicyRecord;
  } catch {
    return null;
  }
}

export async function fetchAllSharedPoliciesForAdmin(): Promise<SharedPolicyRecord[]> {
  try {
    const q = query(collection(db, 'shared_policies'), limit(100));
    const snap = await getDocs(q);
    const list: SharedPolicyRecord[] = [];
    snap.forEach((docSnap) => {
      list.push(docSnap.data() as SharedPolicyRecord);
    });
    const toMs = (val: unknown): number => {
      if (!val) return 0;
      if (typeof val === 'string') return Date.parse(val) || 0;
      if (
        typeof val === 'object' &&
        val !== null &&
        'toMillis' in val &&
        typeof (val as { toMillis: unknown }).toMillis === 'function'
      ) {
        return (val as { toMillis: () => number }).toMillis();
      }
      return 0;
    };
    return list.sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'shared_policies');
  }
}

export async function deleteSharedPolicy(shareId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'shared_policies', shareId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `shared_policies/${shareId}`);
  }
}

export type Language = 'en' | 'bn';

export type PageRoute = 'home' | 'policy' | 'media' | 'about' | 'terms' | 'contact' | 'admin';

export type SitePageId = 'brand' | 'home' | 'privacy' | 'about' | 'terms' | 'contact';

export type AppStatus = 'published' | 'draft' | 'review';

export type ContactRequestType =
  | 'general'
  | 'data_deletion'
  | 'account_deletion'
  | 'privacy_inquiry'
  | 'bug_report';

export type ContactStatus = 'new' | 'read' | 'resolved';

export interface PageSection {
  id: string;
  heading: string;
  body: string;
  visible: boolean;
}

export interface SitePageData {
  id: SitePageId;
  isPublic: boolean;
  title: string;
  subtitle: string;
  lastUpdated: string;
  intro: string;
  meta: Record<string, string>;
  sections: PageSection[];
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface AppRecord {
  id: string;
  name: string;
  packageName: string;
  playStoreUrl: string;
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
  status: AppStatus;
  supportEmail: string;
  effectiveDate: string;
  collectsNoData: boolean;
  dataCategories: string[];
  dataUsagePurposes: string[];
  permissions: string[];
  thirdPartySdks: string[];
  dataEncryptedInTransit: boolean;
  userCanRequestDeletion: boolean;
  dataDeletionInfo: string;
  dataRetentionPeriod: string;
  childrenPrivacyNote: string;
  targetAudience: string;
  hasAds: boolean;
  hasInAppPurchases: boolean;
  customPolicyAddendum: string;
  ownerId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppPolicyData {
  appId: string;
  title: string;
  subtitle: string;
  intro: string;
  lastUpdated: string;
  jurisdiction: string;
  showDataMatrix: boolean;
  showPermissionsTable: boolean;
  showSdkDirectory: boolean;
  showDeletionBox: boolean;
  deletionHeading: string;
  deletionSummary: string;
  sections: PageSection[];
  isPublished: boolean;
  isGenerated: boolean;
  ownerId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SharedPolicyRecord {
  id: string;
  appName: string;
  packageName: string;
  developerName: string;
  category: string;
  referenceUrl: string;
  shortDescription: string;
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
  hasAds: boolean;
  hasInAppPurchases: boolean;
  customPolicyAddendum: string;
  title: string;
  subtitle: string;
  intro: string;
  lastUpdated: string;
  jurisdiction: string;
  deletionHeading: string;
  deletionSummary: string;
  sections: PageSection[];
  isPublic: boolean;
  createdByAdmin: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ContactMessage {
  id: string;
  senderName: string;
  senderEmail: string;
  requestType: ContactRequestType;
  appPackage: string;
  subject: string;
  message: string;
  status: ContactStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MediaType = 'image' | 'audio' | 'video' | 'file';

export type MediaSourceKind = 'upload' | 'url';

export type MediaVisibility = 'public' | 'unlisted' | 'draft';

export interface MediaItem {
  id: string;
  title: string;
  description: string;
  mediaType: MediaType;
  sourceKind: MediaSourceKind;
  fileUrl: string;
  storageFileName: string;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  thumbnailUrl: string;
  visibility: MediaVisibility;
  allowDownload: boolean;
  ownerId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CatalogOption {
  id: string;
  label: string;
  labelBn: string;
  group?: string;
  description: string;
  policyUrl?: string;
}

export const DATA_CATEGORIES: CatalogOption[] = [
  { id: 'name', label: 'Name', labelBn: 'নাম', group: 'Personal Info', description: 'User display or profile name' },
  { id: 'email', label: 'Email Address', labelBn: 'ইমেইল ঠিকানা', group: 'Personal Info', description: 'Account sign-in and support communication' },
  { id: 'phone', label: 'Phone Number', labelBn: 'ফোন নম্বর', group: 'Personal Info', description: 'OTP verification or optional contact' },
  { id: 'user_id', label: 'User IDs / Account ID', labelBn: 'ইউজার আইডি', group: 'Personal Info', description: 'Firebase or internal account identifier' },
  { id: 'location_approx', label: 'Approximate Location', labelBn: 'আনুমানিক লোকেশন', group: 'Location', description: 'City or region-level location' },
  { id: 'location_precise', label: 'Precise Location', labelBn: 'সঠিক GPS লোকেশন', group: 'Location', description: 'Fine GPS coordinates while using app features' },
  { id: 'device_id', label: 'Device or Other IDs', labelBn: 'ডিভাইস ও অ্যাড আইডি', group: 'Device', description: 'Advertising ID, Android ID, or installation tokens' },
  { id: 'app_interactions', label: 'App Interactions', labelBn: 'অ্যাপ ব্যবহারের তথ্য', group: 'App Activity', description: 'Feature usage, screen views, and in-app events' },
  { id: 'search_history', label: 'In-app Search History', labelBn: 'সার্চ হিস্ট্রি', group: 'App Activity', description: 'Queries typed inside the app' },
  { id: 'crash_logs', label: 'Crash Logs', labelBn: 'ক্র্যাশ লগ', group: 'Diagnostics', description: 'Stack traces and error reports to fix bugs' },
  { id: 'diagnostics', label: 'Performance Diagnostics', labelBn: 'পারফরম্যান্স ডায়াগনস্টিকস', group: 'Diagnostics', description: 'Load times, energy usage, and stability metrics' },
  { id: 'purchase_history', label: 'Purchase History', labelBn: 'ক্রয় ইতিহাস', group: 'Financial', description: 'Google Play in-app purchases or subscriptions' },
  { id: 'photos_videos', label: 'Photos & Videos', labelBn: 'ছবি ও ভিডিও', group: 'Media', description: 'Media selected or captured by the user' },
  { id: 'audio', label: 'Audio / Voice Input', labelBn: 'অডিও / ভয়েস', group: 'Media', description: 'Voice recording or microphone features' },
  { id: 'files_docs', label: 'Files & Documents', labelBn: 'ফাইল ও ডকুমেন্ট', group: 'Media', description: 'User-imported documents or backups' },
  { id: 'contacts', label: 'Contacts', labelBn: 'কন্টাক্ট তালিকা', group: 'Contacts', description: 'Address book access when explicitly enabled' },
];

export const DATA_PURPOSES: CatalogOption[] = [
  { id: 'app_functionality', label: 'App Functionality', labelBn: 'অ্যাপের মূল কার্যকারিতা', description: 'Core features, sync, and user settings' },
  { id: 'analytics', label: 'Analytics & Improvement', labelBn: 'অ্যানালিটিক্স ও উন্নয়ন', description: 'Understanding usage trends to improve features' },
  { id: 'crash_fix', label: 'Diagnostics & Stability', labelBn: 'বাগ ফিক্স ও স্থিতিশীলতা', description: 'Monitoring crashes and performance issues' },
  { id: 'advertising', label: 'Advertising & Monetization', labelBn: 'বিজ্ঞাপন প্রদর্শন', description: 'Serving relevant or non-personalized ads' },
  { id: 'account_management', label: 'Account Management', labelBn: 'অ্যাকাউন্ট ব্যবস্থাপনা', description: 'Authentication, login, and profile recovery' },
  { id: 'security', label: 'Fraud Prevention & Security', labelBn: 'নিরাপত্তা ও সুরক্ষা', description: 'Protecting users against abuse and unauthorized access' },
  { id: 'customer_support', label: 'Developer Communications', labelBn: 'সাপোর্ট ও যোগাযোগ', description: 'Replying to inquiries and service notices' },
  { id: 'personalization', label: 'Personalization', labelBn: 'পার্সোনালাইজেশন', description: 'Tailoring content and user experience' },
];

export const ANDROID_PERMISSIONS: CatalogOption[] = [
  { id: 'INTERNET', label: 'INTERNET', labelBn: 'ইন্টারনেট', description: 'Required to connect to online services, APIs, and sync data.' },
  { id: 'ACCESS_NETWORK_STATE', label: 'ACCESS_NETWORK_STATE', labelBn: 'নেটওয়ার্ক অবস্থা', description: 'Detects offline/online connectivity to prevent errors.' },
  { id: 'POST_NOTIFICATIONS', label: 'POST_NOTIFICATIONS', labelBn: 'নোটিফিকেশন', description: 'Sends reminders, alerts, and important updates.' },
  { id: 'CAMERA', label: 'CAMERA', labelBn: 'ক্যামেরা', description: 'Captures photos, scans QR codes, or creates media content.' },
  { id: 'READ_MEDIA_IMAGES', label: 'READ_MEDIA_IMAGES / STORAGE', labelBn: 'ছবি ও স্টোরেজ', description: 'Allows importing, saving, or sharing user-selected images.' },
  { id: 'RECORD_AUDIO', label: 'RECORD_AUDIO', labelBn: 'মাইক্রোফোন', description: 'Used only when the user triggers audio recording or voice input.' },
  { id: 'ACCESS_COARSE_LOCATION', label: 'ACCESS_COARSE_LOCATION', labelBn: 'আনুমানিক লোকেশন', description: 'Provides regional content or local weather/services.' },
  { id: 'ACCESS_FINE_LOCATION', label: 'ACCESS_FINE_LOCATION', labelBn: 'সঠিক GPS লোকেশন', description: 'Enables accurate maps, navigation, or location tagging.' },
  { id: 'READ_CONTACTS', label: 'READ_CONTACTS', labelBn: 'কন্টাক্টস', description: 'Helps users pick recipients or invite friends manually.' },
  { id: 'USE_BIOMETRIC', label: 'USE_BIOMETRIC', labelBn: 'ফিঙ্গারপ্রিন্ট / বায়োমেট্রিক', description: 'Optional local app lock authentication (never leaves device).' },
  { id: 'AD_ID', label: 'com.google.android.gms.permission.AD_ID', labelBn: 'অ্যাডভারটাইজিং আইডি', description: 'Used by Google Play Services / AdMob for ads and analytics.' },
  { id: 'BILLING', label: 'com.android.vending.BILLING', labelBn: 'গুগল প্লে বিলিং', description: 'Enables secure Google Play in-app purchases and subscriptions.' },
];

export const THIRD_PARTY_SDKS: CatalogOption[] = [
  {
    id: 'google_play_services',
    label: 'Google Play Services',
    labelBn: 'গুগল প্লে সার্ভিসেস',
    description: 'Core Android system integration and security APIs.',
    policyUrl: 'https://policies.google.com/privacy',
  },
  {
    id: 'admob',
    label: 'Google AdMob',
    labelBn: 'গুগল অ্যাডমব',
    description: 'Displays banner, interstitial, or rewarded ads.',
    policyUrl: 'https://support.google.com/admob/answer/6128543',
  },
  {
    id: 'firebase_analytics',
    label: 'Google Analytics for Firebase',
    labelBn: 'ফায়ারবেজ অ্যানালিটিক্স',
    description: 'Anonymous usage insights and feature engagement metrics.',
    policyUrl: 'https://firebase.google.com/support/privacy',
  },
  {
    id: 'firebase_crashlytics',
    label: 'Firebase Crashlytics',
    labelBn: 'ফায়ারবেজ ক্র্যাশলিটিক্স',
    description: 'Real-time crash diagnostics to keep apps stable.',
    policyUrl: 'https://firebase.google.com/support/privacy/',
  },
  {
    id: 'firebase_auth',
    label: 'Firebase Authentication',
    labelBn: 'ফায়ারবেজ অথেনটিকেশন',
    description: 'Secure account sign-in and identity management.',
    policyUrl: 'https://firebase.google.com/support/privacy/',
  },
  {
    id: 'cloud_firestore',
    label: 'Cloud Firestore',
    labelBn: 'ক্লাউড ফায়ারস্টোর',
    description: 'Cloud database for syncing user preferences and records.',
    policyUrl: 'https://firebase.google.com/support/privacy/',
  },
  {
    id: 'firebase_messaging',
    label: 'Firebase Cloud Messaging',
    labelBn: 'ফায়ারবেজ পুশ নোটিফিকেশন',
    description: 'Delivers push notifications and app announcements.',
    policyUrl: 'https://firebase.google.com/support/privacy/',
  },
  {
    id: 'google_maps',
    label: 'Google Maps Platform',
    labelBn: 'গুগল ম্যাপস',
    description: 'Interactive maps, directions, and geocoding.',
    policyUrl: 'https://policies.google.com/privacy',
  },
  {
    id: 'onesignal',
    label: 'OneSignal',
    labelBn: 'ওয়ানসিগন্যাল',
    description: 'Push notification delivery service.',
    policyUrl: 'https://onesignal.com/privacy_policy',
  },
  {
    id: 'play_billing',
    label: 'Google Play Billing',
    labelBn: 'গুগল প্লে বিলিং',
    description: 'Processes in-app purchases and subscriptions via Google.',
    policyUrl: 'https://policies.google.com/privacy',
  },
  {
    id: 'facebook_sdk',
    label: 'Meta Audience / Facebook SDK',
    labelBn: 'ফেসবুক SDK',
    description: 'App events, social sign-in, or ad attribution.',
    policyUrl: 'https://www.facebook.com/about/privacy/',
  },
];

export const APP_CATEGORIES = [
  'All',
  'Productivity',
  'Tools',
  'Utilities',
  'Education',
  'Finance',
  'Lifestyle',
  'Communication',
  'Media',
  'Health & Fitness',
  'Games',
];

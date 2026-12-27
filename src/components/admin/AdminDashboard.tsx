import { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  FileText,
  FolderOpen,
  Inbox,
  LayoutGrid,
  LogOut,
  Plus,
  Search,
  Settings2,
  Share2,
  ShieldAlert,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { PRIMARY_ADMIN_EMAIL, signInWithGoogle, signOutAdmin } from '../../firebase';
import { UI_TEXT } from '../../i18n';
import {
  deleteAppPolicy,
  deleteAppRecord,
  deleteContactMessage,
  deleteSharedPolicy,
  ensureAdminMarker,
  fetchAllAppsForAdmin,
  fetchAllSharedPoliciesForAdmin,
  fetchContactMessages,
  seedSampleApps,
  syncAppPolicyPublished,
  toggleAppStatus,
  updateContactMessageStatus,
} from '../../lib/firestoreData';
import {
  AppRecord,
  ContactMessage,
  ContactStatus,
  Language,
  PageRoute,
  SharedPolicyRecord,
  SitePageData,
  SitePageId,
} from '../../types';
import { AppIcon } from '../AppIcon';
import { AppFormModal, AppFormTab } from './AppFormModal';
import { CustomPolicyModal } from './CustomPolicyModal';
import { MediaManager } from './MediaManager';
import { PageCustomizer } from './PageCustomizer';

type AdminTab = 'overview' | 'apps' | 'shared' | 'media' | 'pages' | 'inbox';

interface AdminDashboardProps {
  user: User | null;
  authReady: boolean;
  sitePages: Record<SitePageId, SitePageData>;
  lang: Language;
  onSitePagesChange: (next: Record<SitePageId, SitePageData>) => void;
  onPublishedAppsChanged: () => void;
  onNavigate: (route: PageRoute, slug?: string) => void;
}

export function AdminDashboard({
  user,
  authReady,
  sitePages,
  lang,
  onSitePagesChange,
  onPublishedAppsChanged,
  onNavigate,
}: AdminDashboardProps) {
  const t = UI_TEXT[lang];
  const isAuthorized =
    Boolean(user?.emailVerified) &&
    user?.email?.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [apps, setApps] = useState<AppRecord[]>([]);
  const [sharedPolicies, setSharedPolicies] = useState<SharedPolicyRecord[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [authError, setAuthError] = useState('');
  const [actionError, setActionError] = useState('');
  const [search, setSearch] = useState('');
  const [editingApp, setEditingApp] = useState<AppRecord | null>(null);
  const [modalInitialTab, setModalInitialTab] = useState<AppFormTab>('basic');
  const [showAppModal, setShowAppModal] = useState(false);
  const [showCustomPolicyModal, setShowCustomPolicyModal] = useState(false);
  const [editingShared, setEditingShared] = useState<SharedPolicyRecord | null>(null);
  const [copiedId, setCopiedId] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState('');
  const [inboxFilter, setInboxFilter] = useState<'all' | 'new' | 'feedback' | 'deletion' | 'resolved'>('all');
  const [seeding, setSeeding] = useState(false);

  const loadAdminData = useCallback(async () => {
    if (!isAuthorized) return;
    setLoadingData(true);
    setActionError('');
    try {
      await ensureAdminMarker();
      const [allApps, inboxRows, sharedRows] = await Promise.all([
        fetchAllAppsForAdmin(),
        fetchContactMessages(),
        fetchAllSharedPoliciesForAdmin().catch(() => [] as SharedPolicyRecord[]),
      ]);
      setApps(allApps);
      setMessages(inboxRows);
      setSharedPolicies(sharedRows);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to load admin data.');
    } finally {
      setLoadingData(false);
    }
  }, [isAuthorized]);

  useEffect(() => {
    if (authReady && isAuthorized) {
      loadAdminData();
    }
  }, [authReady, isAuthorized, loadAdminData]);

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return apps;
    return apps.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.packageName.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q),
    );
  }, [apps, search]);

  const filteredMessages = useMemo(() => {
    return messages.filter((m) => {
      if (inboxFilter === 'new') return m.status === 'new';
      if (inboxFilter === 'resolved') return m.status === 'resolved';
      if (inboxFilter === 'feedback') return m.requestType === 'general' || m.requestType === 'bug_report';
      if (inboxFilter === 'deletion') {
        return m.requestType === 'data_deletion' || m.requestType === 'account_deletion';
      }
      return true;
    });
  }, [messages, inboxFilter]);

  const stats = useMemo(() => {
    const published = apps.filter((a) => a.status === 'published').length;
    const drafts = apps.length - published;
    const unread = messages.filter((m) => m.status === 'new').length;
    return { total: apps.length, published, drafts, unread };
  }, [apps, messages]);

  const copyPolicyLink = async (appSlug?: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('page', 'policy');
    if (appSlug) {
      url.searchParams.set('app', appSlug);
    } else {
      url.searchParams.delete('app');
    }
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopiedId(appSlug || '__unified__');
      setTimeout(() => setCopiedId(''), 2000);
    } catch {
      // ignore
    }
  };

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.',
      );
    }
  };

  const handleSeedSamples = async () => {
    setSeeding(true);
    setActionError('');
    try {
      await seedSampleApps();
      await loadAdminData();
      onPublishedAppsChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not load sample apps.');
    } finally {
      setSeeding(false);
    }
  };

  const handleToggleStatus = async (app: AppRecord) => {
    const next = app.status === 'published' ? 'draft' : 'published';
    try {
      await toggleAppStatus(app, next);
      await syncAppPolicyPublished(app.id, next === 'published');
      setApps((prev) => prev.map((a) => (a.id === app.id ? { ...a, status: next } : a)));
      onPublishedAppsChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update status.');
    }
  };

  const handleDeleteApp = async (app: AppRecord) => {
    try {
      await deleteAppRecord(app.id);
      await deleteAppPolicy(app.id);
      setApps((prev) => prev.filter((a) => a.id !== app.id));
      setConfirmDeleteId('');
      onPublishedAppsChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not delete app.');
    }
  };

  const handleDeleteSharedPolicy = async (shareId: string) => {
    try {
      await deleteSharedPolicy(shareId);
      setSharedPolicies((prev) => prev.filter((p) => p.id !== shareId));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not delete shared policy.');
    }
  };

  const copySharePolicyLink = async (shareId: string) => {
    const u = new URL(window.location.href);
    u.searchParams.set('page', 'policy');
    u.searchParams.set('share', shareId);
    u.searchParams.delete('app');
    u.searchParams.delete('item');
    try {
      await navigator.clipboard.writeText(u.toString());
      setCopiedId(`share:${shareId}`);
      setTimeout(() => setCopiedId(''), 2000);
    } catch {
      // ignore
    }
  };

  const handleMessageStatus = async (id: string, status: ContactStatus) => {
    try {
      await updateContactMessageStatus(id, status);
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, status } : m)));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update message status.');
    }
  };

  const handleDeleteMessage = async (id: string) => {
    try {
      await deleteContactMessage(id);
      setMessages((prev) => prev.filter((m) => m.id !== id));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not delete message.');
    }
  };

  // Sign-in gate
  if (!authReady) {
    return (
      <div className="max-w-md mx-auto px-4 py-24 text-center text-sm text-slate-500">
        Loading authentication...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-20">
        <div className="bg-white border border-neutral-200 rounded-xl p-8 text-center">
          <h1 className="text-2xl font-bold text-neutral-950">{t.adminSignInTitle}</h1>
          <p className="text-sm text-neutral-600 mt-3 leading-relaxed">
            {t.adminSignInSubtitle}
          </p>
          {authError && (
            <p className="mt-4 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
              {authError}
            </p>
          )}
          <button
            type="button"
            onClick={handleSignIn}
            className="mt-6 w-full py-3 px-4 bg-neutral-950 text-white text-sm font-medium rounded-md hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            {t.signInWithGoogle}
          </button>
        </div>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="max-w-md mx-auto px-4 py-20">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
          <div className="w-12 h-12 rounded-full bg-red-50 text-red-700 flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">{t.unauthorizedTitle}</h1>
          <p className="text-sm text-slate-600 mt-2">{t.unauthorizedBody}</p>
          <p className="text-xs font-mono text-slate-500 mt-3 break-all">
            Signed in as: {user.email}
          </p>
          <button
            type="button"
            onClick={() => signOutAdmin()}
            className="mt-6 px-5 py-2.5 border border-slate-200 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            {t.signOut}
          </button>
        </div>
      </div>
    );
  }

  const unifiedPolicyUrl = (() => {
    const u = new URL(window.location.href);
    u.searchParams.set('page', 'policy');
    u.searchParams.delete('app');
    return u.toString();
  })();

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 md:py-12">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {t.adminSignInTitle}
          </h1>
          <p className="text-xs text-slate-500 mt-1">{user.email}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setEditingApp(null);
              setModalInitialTab('basic');
              setShowAppModal(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 text-white text-sm font-medium rounded-lg hover:bg-teal-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {lang === 'bn' ? 'নতুন অ্যাপ যোগ' : 'Add App'}
          </button>
          <button
            type="button"
            onClick={() => signOutAdmin()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            {t.signOut}
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto mt-2 mb-8">
        {(
          [
            { id: 'overview', label: lang === 'bn' ? 'ওভারভিউ' : 'Overview', icon: LayoutGrid },
            { id: 'apps', label: `${lang === 'bn' ? 'অ্যাপসমূহ' : 'Apps'} (${apps.length})`, icon: Smartphone },
            { id: 'shared', label: `${lang === 'bn' ? 'শেয়ার লিংক' : 'Shared Links'} (${sharedPolicies.length})`, icon: Share2 },
            { id: 'media', label: lang === 'bn' ? 'মিডিয়া ও ফাইল' : 'Media & Files', icon: FolderOpen },
            { id: 'pages', label: lang === 'bn' ? 'পেইজ কাস্টমাইজ' : 'Customize Pages', icon: Settings2 },
            {
              id: 'inbox',
              label: `${lang === 'bn' ? 'ইনবক্স' : 'Inbox'}${stats.unread > 0 ? ` (${stats.unread})` : ''}`,
              icon: Inbox,
            },
          ] as { id: AdminTab; label: string; icon: typeof LayoutGrid }[]
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'border-teal-700 text-teal-800'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {actionError && (
        <div className="mb-6 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
          {actionError}
        </div>
      )}

      {/* Overview Tab */}
      {tab === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <span className="text-xs text-slate-500">{lang === 'bn' ? 'মোট অ্যাপ' : 'Total Apps'}</span>
              <p className="text-2xl font-bold text-slate-900 mt-1">{stats.total}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <span className="text-xs text-slate-500">{lang === 'bn' ? 'পাবলিশড' : 'Published'}</span>
              <p className="text-2xl font-bold text-teal-700 mt-1">{stats.published}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <span className="text-xs text-slate-500">{lang === 'bn' ? 'ড্রাফট / রিভিউ' : 'Draft / Review'}</span>
              <p className="text-2xl font-bold text-slate-700 mt-1">{stats.drafts}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <span className="text-xs text-slate-500">{lang === 'bn' ? 'নতুন বার্তা' : 'Unread Requests'}</span>
              <p className="text-2xl font-bold text-slate-900 mt-1">{stats.unread}</p>
            </div>
          </div>

          {/* Unified Policy URL Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              {lang === 'bn'
                ? 'Google Play Console-এ দেওয়ার একক প্রাইভেসি পলিসি লিংক'
                : 'Unified Privacy Policy URL (for Google Play Console)'}
            </h2>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <input
                type="text"
                readOnly
                value={unifiedPolicyUrl}
                className="flex-1 px-3.5 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
              />
              <button
                type="button"
                onClick={() => copyPolicyLink()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                {copiedId === '__unified__' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedId === '__unified__' ? t.copied : t.copyLink}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('policy')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 border border-slate-200 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                Preview
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {apps.length === 0 && !loadingData && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {lang === 'bn' ? 'দ্রুত শুরু করুন' : 'Quick start'}
                </h3>
                <p className="text-sm text-slate-600 mt-1">
                  {lang === 'bn'
                    ? 'আপনার প্রথম অ্যাপটি প্লে স্টোর লিংক দিয়ে যোগ করুন অথবা ২টি নমুনা অ্যাপ লোড করে দেখুন।'
                    : 'Add your first real app via Play Store link, or load 2 starter example apps to preview the portal.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSeedSamples}
                disabled={seeding}
                className="px-4 py-2.5 bg-white border border-slate-300 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
              >
                {seeding ? 'Loading...' : lang === 'bn' ? 'নমুনা অ্যাপ লোড করুন' : 'Load Example Apps'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Apps Manager Tab */}
      {tab === 'apps' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.searchApps}
                className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingApp(null);
                setModalInitialTab('basic');
                setShowAppModal(true);
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-teal-700 text-white text-sm font-medium rounded-lg hover:bg-teal-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {lang === 'bn' ? 'নতুন অ্যাপ যোগ করুন' : 'Add New App'}
            </button>
          </div>

          {filteredApps.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              {loadingData ? 'Loading apps...' : lang === 'bn' ? 'কোনো অ্যাপ পাওয়া যায়নি।' : 'No apps added yet.'}
            </div>
          ) : (
            <div className="overflow-x-auto bg-white border border-slate-200 rounded-xl">
              <table className="w-full text-sm text-left border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4">App</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredApps.map((app) => (
                    <tr key={app.id} className="hover:bg-slate-50/60">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <AppIcon name={app.name} iconUrl={app.iconUrl} size="sm" />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{app.name}</p>
                            <p className="text-xs font-mono text-slate-500 truncate">{app.packageName}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">{app.category}</td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(app)}
                          className={`text-xs font-medium px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                            app.status === 'published'
                              ? 'bg-teal-50 text-teal-800 hover:bg-teal-100'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {app.status === 'published' ? 'Published' : app.status === 'review' ? 'In Review' : 'Draft'}
                        </button>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onNavigate('policy', app.id)}
                            className="p-1.5 text-slate-500 hover:text-teal-700 rounded-md hover:bg-slate-100 cursor-pointer"
                            title="Open app policy page"
                            aria-label={`Open policy for ${app.name}`}
                          >
                            <ExternalLink className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => copyPolicyLink(app.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50 cursor-pointer"
                            title="Copy direct policy URL"
                          >
                            {copiedId === app.id ? <Check className="w-3.5 h-3.5 text-teal-700" /> : <Copy className="w-3.5 h-3.5" />}
                            Link
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingApp(app);
                              setModalInitialTab('policy');
                              setShowAppModal(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-teal-200 bg-teal-50/70 rounded-md text-teal-800 hover:bg-teal-100 cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            Policy
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingApp(app);
                              setModalInitialTab('basic');
                              setShowAppModal(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-md text-slate-800 hover:bg-slate-50 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          {confirmDeleteId === app.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDeleteApp(app)}
                                className="px-2.5 py-1.5 text-xs font-medium bg-red-600 text-white rounded-md hover:bg-red-700 cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId('')}
                                className="px-2 py-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(app.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 cursor-pointer"
                              aria-label={`Delete ${app.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Media & Files Manager Tab */}
      {tab === 'media' && (
        <MediaManager
          lang={lang}
          onPublicMediaChanged={onPublishedAppsChanged}
          onOpenMediaPage={(slug) => onNavigate('media', slug)}
        />
      )}

      {/* Customize Pages Tab */}
      {tab === 'pages' && (
        <PageCustomizer
          sitePages={sitePages}
          lang={lang}
          onUpdated={onSitePagesChange}
          onPreviewRoute={(route) => onNavigate(route)}
        />
      )}

      {/* Feedback & Deletion Inbox Tab */}
      {tab === 'inbox' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${messages.length})` },
                { id: 'new', label: `Unread (${stats.unread})` },
                { id: 'feedback', label: 'Feedback & Bugs' },
                { id: 'deletion', label: 'Data Deletion' },
                { id: 'resolved', label: 'Resolved' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setInboxFilter(f.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  inboxFilter === f.id
                    ? 'bg-neutral-900 text-white'
                    : 'bg-white border border-neutral-200 text-neutral-600 hover:bg-neutral-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredMessages.length === 0 ? (
            <div className="bg-white border border-neutral-200 rounded-xl p-10 text-center text-sm text-neutral-500">
              {loadingData
                ? 'Loading feedback...'
                : lang === 'bn'
                  ? 'এই ফিল্টারে কোনো বার্তা নেই।'
                  : 'No feedback or requests match this filter.'}
            </div>
          ) : (
            filteredMessages.map((msg) => (
              <div
                key={msg.id}
                className={`bg-white border rounded-xl p-5 space-y-3 ${
                  msg.status === 'new' ? 'border-teal-300' : 'border-neutral-200'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-neutral-950">{msg.subject}</h3>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      {msg.senderName} ({msg.senderEmail}) · {msg.requestType.replace(/_/g, ' ')}
                      {msg.appPackage ? ` · ${msg.appPackage}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={msg.status}
                      onChange={(e) => handleMessageStatus(msg.id, e.target.value as ContactStatus)}
                      className="px-2.5 py-1 text-xs bg-neutral-50 border border-neutral-200 rounded-md cursor-pointer"
                    >
                      <option value="new">New</option>
                      <option value="read">Read</option>
                      <option value="resolved">Resolved</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleDeleteMessage(msg.id)}
                      className="p-1.5 text-neutral-400 hover:text-red-600 rounded hover:bg-red-50 cursor-pointer"
                      aria-label="Delete message"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <p className="text-sm text-neutral-700 leading-relaxed whitespace-pre-line border-t border-neutral-100 pt-3">
                  {msg.message}
                </p>
              </div>
            ))
          )}
        </div>
      )}

      {/* Shared Policy Links Tab */}
      {tab === 'shared' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-neutral-950">
                {lang === 'bn' ? 'শেয়ারযোগ্য পলিসি পেইজসমূহ' : 'Shared Policy Pages'}
              </h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                {lang === 'bn'
                  ? 'পাবলিক জেনারেটর বা এডমিন থেকে তৈরি করা সব শেয়ারযোগ্য পলিসি লিংক এখানে দেখা ও মুছে ফেলা যাবে।'
                  : 'All shareable privacy policy links created from the public builder or admin panel.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setEditingShared(null);
                  setShowCustomPolicyModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                {lang === 'bn' ? 'নতুন পলিসি পেইজ' : 'New Policy Page'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('policy')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-neutral-300 text-neutral-800 text-xs font-medium rounded-md hover:bg-neutral-50 cursor-pointer whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {lang === 'bn' ? 'পলিসি বিল্ডার খুলুন' : 'Open Policy Builder'}
              </button>
            </div>
          </div>

          {sharedPolicies.length === 0 ? (
            <div className="bg-white border border-neutral-200 rounded-xl p-10 text-center text-sm text-neutral-500">
              {loadingData
                ? 'Loading shared policy links...'
                : lang === 'bn'
                  ? 'এখনো কোনো শেয়ারযোগ্য পলিসি পেইজ তৈরি করা হয়নি।'
                  : 'No shareable policy pages have been created yet.'}
            </div>
          ) : (
            <div className="bg-white border border-neutral-200 rounded-xl divide-y divide-neutral-200">
              {sharedPolicies.map((item) => {
                const shareHref = (() => {
                  const u = new URL(window.location.href);
                  u.searchParams.set('page', 'policy');
                  u.searchParams.set('share', item.id);
                  u.searchParams.delete('app');
                  u.searchParams.delete('item');
                  return u.toString();
                })();
                return (
                  <div
                    key={item.id}
                    className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-neutral-950 truncate">
                        {item.appName}
                      </p>
                      <p className="text-xs font-mono text-neutral-500 truncate mt-0.5">
                        {item.packageName || 'no-package-id'} · {item.category} ·{' '}
                        {item.createdByAdmin ? 'Admin' : 'Public'} · {item.lastUpdated}
                      </p>
                      <p className="text-xs text-neutral-600 truncate mt-1">{item.title}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => copySharePolicyLink(item.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-neutral-50 border border-neutral-200 text-neutral-700 text-xs font-medium rounded-md hover:bg-neutral-100 cursor-pointer whitespace-nowrap"
                      >
                        {copiedId === `share:${item.id}` ? (
                          <Check className="w-3.5 h-3.5 text-teal-700" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedId === `share:${item.id}` ? t.copied : t.copyLink}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingShared(item);
                          setShowCustomPolicyModal(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-neutral-300 text-neutral-800 text-xs font-medium rounded-md hover:bg-neutral-50 cursor-pointer whitespace-nowrap"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        {lang === 'bn' ? 'এডিট' : 'Edit'}
                      </button>
                      <a
                        href={shareHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-neutral-300 text-neutral-800 text-xs font-medium rounded-md hover:bg-neutral-50 whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        {lang === 'bn' ? 'খুলুন' : 'Open'}
                      </a>
                      <button
                        type="button"
                        onClick={() => handleDeleteSharedPolicy(item.id)}
                        className="p-1.5 text-neutral-400 hover:text-red-600 rounded hover:bg-red-50 cursor-pointer"
                        aria-label="Delete shared policy"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* App Editor Modal */}
      {showAppModal && (
        <AppFormModal
          initialApp={editingApp}
          initialTab={modalInitialTab}
          defaultEmail=""
          defaultDeveloper={sitePages.brand.meta.developerName || sitePages.brand.title}
          globalPrivacy={sitePages.privacy}
          lang={lang}
          onClose={() => {
            setShowAppModal(false);
            setEditingApp(null);
          }}
          onSaved={(saved) => {
            setApps((prev) => {
              const exists = prev.some((a) => a.id === saved.id);
              const next = exists
                ? prev.map((a) => (a.id === saved.id ? saved : a))
                : [...prev, saved];
              return next.sort((a, b) => a.name.localeCompare(b.name));
            });
            setShowAppModal(false);
            setEditingApp(null);
            onPublishedAppsChanged();
          }}
        />
      )}

      {/* Custom Written Policy Modal */}
      {showCustomPolicyModal && (
        <CustomPolicyModal
          initialRecord={editingShared}
          defaultDeveloper={sitePages.brand.meta.developerName || sitePages.brand.title}
          lang={lang}
          onClose={() => {
            setShowCustomPolicyModal(false);
            setEditingShared(null);
          }}
          onSaved={(saved) => {
            setSharedPolicies((prev) => {
              const exists = prev.some((p) => p.id === saved.id);
              return exists
                ? prev.map((p) => (p.id === saved.id ? saved : p))
                : [saved, ...prev];
            });
            setShowCustomPolicyModal(false);
            setEditingShared(null);
          }}
        />
      )}
    </div>
  );
}

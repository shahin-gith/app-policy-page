import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  FileText,
  Film,
  Image as ImageIcon,
  Link2,
  Music,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  deleteMediaItem,
  fetchAllMediaForAdmin,
  saveMediaItem,
  slugifyId,
  uploadMediaFile,
} from '../../lib/firestoreData';
import {
  buildMediaShareUrl,
  formatFileSize,
  guessMediaTypeFromUrl,
} from '../../lib/mediaHelpers';
import {
  Language,
  MediaItem,
  MediaSourceKind,
  MediaType,
  MediaVisibility,
} from '../../types';

interface MediaManagerProps {
  lang: Language;
  onPublicMediaChanged: () => void;
  onOpenMediaPage: (slug: string) => void;
}

const TYPE_OPTIONS: { value: MediaType; label: string; icon: typeof ImageIcon }[] = [
  { value: 'image', label: 'Image', icon: ImageIcon },
  { value: 'video', label: 'Video', icon: Film },
  { value: 'audio', label: 'Audio', icon: Music },
  { value: 'file', label: 'File', icon: FileText },
];

const VISIBILITY_LABELS: Record<MediaVisibility, { label: string; cls: string }> = {
  public: { label: 'Public', cls: 'bg-teal-50 text-teal-800' },
  unlisted: { label: 'Unlisted URL', cls: 'bg-amber-50 text-amber-800' },
  draft: { label: 'Draft', cls: 'bg-neutral-100 text-neutral-700' },
};

interface FormState {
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
}

function createEmptyForm(): FormState {
  return {
    id: '',
    title: '',
    description: '',
    mediaType: 'image',
    sourceKind: 'upload',
    fileUrl: '',
    storageFileName: '',
    originalFileName: '',
    mimeType: '',
    fileSize: 0,
    thumbnailUrl: '',
    visibility: 'public',
    allowDownload: true,
  };
}

export function MediaManager({
  lang,
  onPublicMediaChanged,
  onOpenMediaPage,
}: MediaManagerProps) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | MediaType>('all');
  const [copiedId, setCopiedId] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MediaItem | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [form, setForm] = useState<FormState>(createEmptyForm);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadMedia = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const list = await fetchAllMediaForAdmin();
      setItems(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load media library.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMedia();
  }, [loadMedia]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving && !uploading) setModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen, saving, uploading]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((m) => {
      const matchesType = filterType === 'all' || m.mediaType === filterType;
      const matchesSearch =
        !q ||
        m.title.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.originalFileName.toLowerCase().includes(q);
      return matchesType && matchesSearch;
    });
  }, [items, search, filterType]);

  const openCreateModal = () => {
    setEditingItem(null);
    setSlugTouched(false);
    setForm(createEmptyForm());
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (item: MediaItem) => {
    setEditingItem(item);
    setSlugTouched(true);
    setForm({
      id: item.id,
      title: item.title,
      description: item.description,
      mediaType: item.mediaType,
      sourceKind: item.sourceKind,
      fileUrl: item.fileUrl,
      storageFileName: item.storageFileName,
      originalFileName: item.originalFileName,
      mimeType: item.mimeType,
      fileSize: item.fileSize,
      thumbnailUrl: item.thumbnailUrl,
      visibility: item.visibility,
      allowDownload: item.allowDownload,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleTitleChange = (title: string) => {
    setForm((prev) => ({
      ...prev,
      title,
      id: !editingItem && !slugTouched ? slugifyId(title, 'media') : prev.id,
    }));
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setFormError('');
    try {
      const result = await uploadMediaFile(file);
      const baseTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      setForm((prev) => ({
        ...prev,
        title: prev.title || baseTitle,
        id:
          !editingItem && !slugTouched && !prev.id
            ? slugifyId(prev.title || baseTitle, 'media')
            : prev.id,
        sourceKind: 'upload',
        mediaType: result.mediaType,
        fileUrl: result.fileUrl,
        storageFileName: result.storageFileName,
        originalFileName: result.originalFileName,
        mimeType: result.mimeType,
        fileSize: result.fileSize,
      }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleExternalUrlChange = (url: string) => {
    const trimmed = url.trim();
    setForm((prev) => ({
      ...prev,
      fileUrl: url,
      mediaType:
        trimmed.startsWith('https://') ? guessMediaTypeFromUrl(trimmed) : prev.mediaType,
    }));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!form.title.trim()) {
      setFormError('Please enter a title.');
      return;
    }
    if (!form.fileUrl.trim()) {
      setFormError('Please upload a file or paste an https:// URL.');
      return;
    }
    if (form.sourceKind === 'url' && !form.fileUrl.trim().startsWith('https://')) {
      setFormError('External links must start with https://');
      return;
    }

    setSaving(true);
    try {
      const saved = await saveMediaItem(
        {
          ...form,
          id: editingItem ? editingItem.id : slugifyId(form.id || form.title, 'media'),
        },
        Boolean(editingItem),
      );
      setItems((prev) => {
        const exists = prev.some((m) => m.id === saved.id);
        return exists
          ? prev.map((m) => (m.id === saved.id ? saved : m))
          : [saved, ...prev];
      });
      setModalOpen(false);
      onPublicMediaChanged();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save media item.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: MediaItem) => {
    try {
      await deleteMediaItem(item);
      setItems((prev) => prev.filter((m) => m.id !== item.id));
      setConfirmDeleteId('');
      onPublicMediaChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete media item.');
    }
  };

  const copyShareLink = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(buildMediaShareUrl(slug));
      setCopiedId(slug);
      setTimeout(() => setCopiedId(''), 2000);
    } catch {
      // ignore
    }
  };

  const previewSlug = editingItem ? editingItem.id : slugifyId(form.id || form.title || 'my-file', 'media');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'bn' ? 'মিডিয়া খুঁজুন...' : 'Search title or slug...'}
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as 'all' | MediaType)}
            aria-label="Filter media type"
            className="px-3 py-2 text-sm bg-white border border-neutral-200 rounded-lg text-neutral-700 cursor-pointer"
          >
            <option value="all">All Types ({items.length})</option>
            <option value="image">Images</option>
            <option value="video">Video</option>
            <option value="audio">Audio</option>
            <option value="file">Files</option>
          </select>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-teal-700 text-white text-sm font-medium rounded-lg hover:bg-teal-800 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          {lang === 'bn' ? 'মিডিয়া যোগ করুন' : 'Add Media'}
        </button>
      </div>

      {errorMsg && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
          {errorMsg}
        </div>
      )}

      <p className="text-xs text-neutral-500">
        {lang === 'bn'
          ? 'পাবলিক আইটেমগুলো ওয়েবসাইটের Media পেইজে দেখাবে। Unlisted আইটেম শুধু শেয়ারেবল URL দিয়ে খোলা যাবে। আপলোড করা ফাইল অ্যাপ সার্ভারে সংরক্ষিত থাকে; স্থায়ী হোস্টিংয়ের জন্য https:// লিংকও ব্যবহার করতে পারেন।'
          : 'Public items appear in the website Media gallery. Unlisted items work only via direct share URL. Uploaded files are stored on the app server; external https:// URLs persist independently across server restarts.'}
      </p>

      {loading ? (
        <div className="bg-white border border-neutral-200 rounded-xl p-10 text-center text-sm text-neutral-500">
          Loading media...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white border border-neutral-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm text-neutral-600">
            {lang === 'bn'
              ? 'কোনো মিডিয়া বা ফাইল যোগ করা হয়নি।'
              : 'No audio, video, images, or files added yet.'}
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 bg-neutral-900 text-white text-xs font-medium rounded-md hover:bg-neutral-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {lang === 'bn' ? 'প্রথম মিডিয়া যোগ করুন' : 'Add First Media Item'}
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto bg-white border border-neutral-200 rounded-xl">
          <table className="w-full text-sm text-left border-collapse">
            <thead className="bg-neutral-50 border-b border-neutral-200 text-xs font-semibold text-neutral-600">
              <tr>
                <th className="py-3 px-4">Item</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Visibility</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {filteredItems.map((item) => {
                const typeDef = TYPE_OPTIONS.find((o) => o.value === item.mediaType)!;
                const Icon = typeDef.icon;
                const vis = VISIBILITY_LABELS[item.visibility];
                const previewImg = item.mediaType === 'image' ? item.fileUrl : item.thumbnailUrl;
                const sizeLabel = formatFileSize(item.fileSize);

                return (
                  <tr key={item.id} className="hover:bg-neutral-50/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3 min-w-[220px]">
                        <div className="w-11 h-11 rounded-md border border-neutral-200 bg-neutral-100 overflow-hidden flex items-center justify-center shrink-0">
                          {previewImg ? (
                            <img
                              src={previewImg}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Icon className="w-4 h-4 text-neutral-500" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-neutral-900 truncate max-w-[280px]">
                            {item.title}
                          </p>
                          <p className="text-[11px] font-mono text-neutral-500 truncate max-w-[280px]">
                            ?page=media&amp;item={item.id}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-neutral-600 whitespace-nowrap text-xs tabular-nums">
                      {typeDef.label}
                      {sizeLabel ? ` · ${sizeLabel}` : ''}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`text-xs font-medium px-2.5 py-1 rounded-md ${vis.cls}`}>
                        {vis.label}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => copyShareLink(item.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-neutral-200 rounded-md text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                          title="Copy share URL"
                        >
                          {copiedId === item.id ? (
                            <Check className="w-3.5 h-3.5 text-teal-700" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          Copy URL
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenMediaPage(item.id)}
                          className="p-1.5 text-neutral-500 hover:text-neutral-950 rounded-md hover:bg-neutral-100 cursor-pointer"
                          title="Open media page"
                          aria-label={`Open ${item.title}`}
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-neutral-200 rounded-md text-neutral-800 hover:bg-neutral-50 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        {confirmDeleteId === item.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDelete(item)}
                              className="px-2.5 py-1.5 text-xs font-medium bg-red-600 text-white rounded-md hover:bg-red-700 cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId('')}
                              className="px-2 py-1.5 text-xs text-neutral-600 hover:text-neutral-900 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="p-1.5 text-neutral-400 hover:text-red-600 rounded-md hover:bg-red-50 cursor-pointer"
                            aria-label={`Delete ${item.title}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Media Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-neutral-950/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="media-modal-title"
          onClick={() => !saving && !uploading && setModalOpen(false)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-neutral-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-5"
          >
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-neutral-100">
              <h2 id="media-modal-title" className="text-xl font-bold text-neutral-950">
                {editingItem
                  ? lang === 'bn' ? 'মিডিয়া সম্পাদনা' : 'Edit Media Item'
                  : lang === 'bn' ? 'নতুন মিডিয়া যোগ করুন' : 'Add Audio, Video, Image, or File'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={saving || uploading}
                aria-label="Close"
                className="w-9 h-9 rounded-md flex items-center justify-center text-neutral-500 hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-4 py-2.5">
                {formError}
              </p>
            )}

            {/* Source toggle: Upload vs External URL */}
            <div className="space-y-3">
              <div className="inline-flex rounded-md border border-neutral-200 p-0.5 bg-neutral-50">
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      sourceKind: 'upload',
                      fileUrl: prev.sourceKind === 'upload' ? prev.fileUrl : '',
                    }))
                  }
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded cursor-pointer ${
                    form.sourceKind === 'upload'
                      ? 'bg-white text-neutral-950 shadow-sm'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload File
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      sourceKind: 'url',
                      fileUrl: prev.sourceKind === 'url' ? prev.fileUrl : '',
                      storageFileName: '',
                      fileSize: 0,
                    }))
                  }
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded cursor-pointer ${
                    form.sourceKind === 'url'
                      ? 'bg-white text-neutral-950 shadow-sm'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  Paste HTTPS URL
                </button>
              </div>

              {form.sourceKind === 'upload' ? (
                <div className="border border-dashed border-neutral-300 rounded-lg p-5 bg-neutral-50/70 space-y-2.5">
                  <label className="inline-flex items-center gap-2 px-4 py-2 bg-neutral-900 text-white text-xs font-medium rounded-md hover:bg-neutral-800 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {uploading ? 'Uploading...' : form.fileUrl ? 'Replace File' : 'Choose File'}
                    <input
                      type="file"
                      onChange={handleFileUpload}
                      disabled={uploading}
                      accept="image/jpeg,image/png,image/webp,image/gif,audio/*,video/*,.pdf,.zip,.apk,.txt,.csv,.json,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                      className="sr-only"
                    />
                  </label>
                  <p className="text-xs text-neutral-500">
                    Max 50 MB. Supports JPG, PNG, WebP, GIF, MP3, WAV, M4A, MP4, WebM, PDF, ZIP, APK, Office docs, TXT, CSV, JSON.
                  </p>
                  {form.fileUrl && (
                    <p className="text-xs font-medium text-teal-800 break-all">
                      Uploaded: {form.originalFileName || form.fileUrl}
                      {form.fileSize > 0 ? ` (${formatFileSize(form.fileSize)})` : ''}
                    </p>
                  )}
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                    Media URL (https:// or YouTube link)
                  </label>
                  <input
                    type="url"
                    value={form.fileUrl}
                    onChange={(e) => handleExternalUrlChange(e.target.value)}
                    placeholder="https://example.com/file.mp4 or https://youtu.be/..."
                    className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Title
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={form.title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="e.g., App Demo Video, User Guide PDF, Promo Audio"
                  className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Custom URL Slug
                </label>
                <input
                  type="text"
                  maxLength={80}
                  disabled={Boolean(editingItem)}
                  value={form.id}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setForm((prev) => ({ ...prev, id: e.target.value }));
                  }}
                  placeholder="app-demo-video"
                  className="w-full px-3.5 py-2 text-sm font-mono border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 disabled:bg-neutral-100 disabled:text-neutral-500"
                />
                <p className="text-[11px] text-neutral-500 mt-1 truncate font-mono">
                  ?page=media&amp;item={previewSlug}
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Media Type
                </label>
                <select
                  value={form.mediaType}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, mediaType: e.target.value as MediaType }))
                  }
                  className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md bg-white focus:outline-none focus:border-teal-700 cursor-pointer"
                >
                  {TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Description
                </label>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={form.description}
                  onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Short explanation shown on the website and shareable link page..."
                  className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 resize-y"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Visibility
                </label>
                <select
                  value={form.visibility}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      visibility: e.target.value as MediaVisibility,
                    }))
                  }
                  className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md bg-white focus:outline-none focus:border-teal-700 cursor-pointer"
                >
                  <option value="public">Public (show on website &amp; URL)</option>
                  <option value="unlisted">Unlisted (direct share URL only)</option>
                  <option value="draft">Draft (admin only)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Cover / Thumbnail URL (optional)
                </label>
                <input
                  type="url"
                  value={form.thumbnailUrl}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, thumbnailUrl: e.target.value }))
                  }
                  placeholder="https://... (for audio/video cards)"
                  className="w-full px-3.5 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-neutral-800 cursor-pointer">
              <input
                type="checkbox"
                checked={form.allowDownload}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, allowDownload: e.target.checked }))
                }
                className="w-4 h-4 accent-teal-700"
              />
              <span>Allow visitors to download this file</span>
            </label>

            <div className="pt-4 border-t border-neutral-100 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={saving || uploading}
                className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-md hover:bg-neutral-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || uploading}
                className="px-5 py-2 text-sm font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Saving...' : editingItem ? 'Save Changes' : 'Publish Media'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

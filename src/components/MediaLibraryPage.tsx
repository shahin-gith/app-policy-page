import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  Music,
  Search,
} from 'lucide-react';
import { fetchMediaItemBySlug } from '../lib/firestoreData';
import {
  buildMediaShareUrl,
  extractYouTubeEmbedUrl,
  formatFileSize,
  getMediaDownloadHref,
} from '../lib/mediaHelpers';
import { Language, MediaItem, MediaType, PageRoute, SitePageData } from '../types';

interface MediaLibraryPageProps {
  brand: SitePageData;
  mediaItems: MediaItem[];
  selectedSlug: string;
  loading: boolean;
  lang: Language;
  onSelectSlug: (slug: string) => void;
  onNavigate: (route: PageRoute) => void;
}

const TYPE_META: Record<
  MediaType,
  { labelEn: string; labelBn: string; icon: typeof ImageIcon }
> = {
  image: { labelEn: 'Image', labelBn: 'ছবি', icon: ImageIcon },
  audio: { labelEn: 'Audio', labelBn: 'অডিও', icon: Music },
  video: { labelEn: 'Video', labelBn: 'ভিডিও', icon: Film },
  file: { labelEn: 'File', labelBn: 'ফাইল', icon: FileText },
};

export function MediaLibraryPage({
  brand,
  mediaItems,
  selectedSlug,
  loading,
  lang,
  onSelectSlug,
  onNavigate,
}: MediaLibraryPageProps) {
  const [filterType, setFilterType] = useState<'all' | MediaType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [detailItem, setDetailItem] = useState<MediaItem | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Load dedicated item (supports public & unlisted direct URLs)
  useEffect(() => {
    if (!selectedSlug) {
      setDetailItem(null);
      setLoadingDetail(false);
      return;
    }

    const fromList = mediaItems.find((m) => m.id === selectedSlug);
    if (fromList) {
      setDetailItem(fromList);
      setLoadingDetail(false);
      return;
    }

    let cancelled = false;
    setLoadingDetail(true);
    fetchMediaItemBySlug(selectedSlug)
      .then((found) => {
        if (!cancelled) setDetailItem(found);
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedSlug, mediaItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mediaItems.filter((item) => {
      const matchesType = filterType === 'all' || item.mediaType === filterType;
      const matchesQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.originalFileName.toLowerCase().includes(q);
      return matchesType && matchesQuery;
    });
  }, [mediaItems, filterType, searchQuery]);

  const counts = useMemo(() => {
    const res = { all: mediaItems.length, image: 0, audio: 0, video: 0, file: 0 };
    mediaItems.forEach((m) => {
      res[m.mediaType] += 1;
    });
    return res;
  }, [mediaItems]);

  const copyShareUrl = async (slug: string) => {
    const shareUrl = buildMediaShareUrl(slug);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedKey(slug);
      setTimeout(() => setCopiedKey(''), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  // Dedicated shareable media viewer (/?page=media&item=<slug>)
  if (selectedSlug) {
    if (loadingDetail) {
      return (
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-20 text-center text-sm text-neutral-500">
          {lang === 'bn' ? 'লোড হচ্ছে...' : 'Loading media...'}
        </div>
      );
    }

    if (!detailItem) {
      return (
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20">
          <div className="bg-white border border-neutral-200 rounded-xl p-10 text-center space-y-4">
            <h1 className="text-xl font-bold text-neutral-950">
              {lang === 'bn' ? 'মিডিয়া পাওয়া যায়নি' : 'Media not found'}
            </h1>
            <p className="text-sm text-neutral-600 max-w-md mx-auto">
              {lang === 'bn'
                ? 'এই লিংকটি সরানো হয়েছে, খসড়া অবস্থায় আছে অথবা ভুল URL দেওয়া হয়েছে।'
                : 'This link may have been removed, set to draft, or the address may be incorrect.'}
            </p>
            <button
              type="button"
              onClick={() => onSelectSlug('')}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-950 text-white text-sm font-medium rounded-md hover:bg-neutral-800 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              {lang === 'bn' ? 'সব মিডিয়া দেখুন' : 'Back to Media Library'}
            </button>
          </div>
        </div>
      );
    }

    const typeMeta = TYPE_META[detailItem.mediaType];
    const TypeIcon = typeMeta.icon;
    const ytEmbed =
      detailItem.mediaType === 'video' ? extractYouTubeEmbedUrl(detailItem.fileUrl) : null;
    const shareUrl = buildMediaShareUrl(detailItem.id);
    const downloadHref = getMediaDownloadHref(detailItem);
    const sizeLabel = formatFileSize(detailItem.fileSize);

    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 md:py-14 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onSelectSlug('')}
            className="inline-flex items-center gap-2 text-sm font-medium text-neutral-600 hover:text-neutral-950 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {lang === 'bn' ? 'মিডিয়া লাইব্রেরি' : 'Media Library'}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => copyShareUrl(detailItem.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-neutral-300 rounded-md text-neutral-800 hover:bg-neutral-50 cursor-pointer whitespace-nowrap"
            >
              {copiedKey === detailItem.id ? (
                <Check className="w-3.5 h-3.5 text-teal-700" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedKey === detailItem.id
                ? lang === 'bn' ? 'লিংক কপি হয়েছে' : 'Link copied'
                : lang === 'bn' ? 'শেয়ার লিংক কপি' : 'Copy Share Link'}
            </button>

            {detailItem.allowDownload && !ytEmbed && (
              <a
                href={downloadHref}
                target={detailItem.sourceKind === 'url' ? '_blank' : undefined}
                rel={detailItem.sourceKind === 'url' ? 'noopener noreferrer' : undefined}
                download={detailItem.originalFileName || undefined}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-neutral-950 text-white rounded-md hover:bg-neutral-800 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                {lang === 'bn' ? 'ডাউনলোড' : 'Download'}
              </a>
            )}
          </div>
        </div>

        {/* Viewer Surface */}
        <article className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
          {detailItem.mediaType === 'image' && (
            <div className="bg-neutral-100 flex items-center justify-center p-2 sm:p-4">
              <img
                src={detailItem.fileUrl}
                alt={detailItem.title}
                referrerPolicy="no-referrer"
                className="max-h-[70vh] w-auto max-w-full rounded-md object-contain"
              />
            </div>
          )}

          {detailItem.mediaType === 'video' && (
            <div className="bg-neutral-950">
              {ytEmbed ? (
                <div className="aspect-video w-full">
                  <iframe
                    src={ytEmbed}
                    title={detailItem.title}
                    className="w-full h-full border-0"
                    sandbox="allow-scripts allow-same-origin allow-presentation"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              ) : (
                <video
                  controls
                  playsInline
                  preload="metadata"
                  poster={detailItem.thumbnailUrl || undefined}
                  src={detailItem.fileUrl}
                  className="w-full max-h-[70vh] bg-black"
                />
              )}
            </div>
          )}

          {detailItem.mediaType === 'audio' && (
            <div className="p-6 sm:p-8 bg-neutral-50 border-b border-neutral-200 flex flex-col sm:flex-row items-center gap-6">
              {detailItem.thumbnailUrl ? (
                <img
                  src={detailItem.thumbnailUrl}
                  alt={detailItem.title}
                  referrerPolicy="no-referrer"
                  className="w-28 h-28 rounded-lg object-cover border border-neutral-200 shrink-0 bg-white"
                />
              ) : (
                <div className="w-24 h-24 rounded-lg bg-neutral-900 text-white flex items-center justify-center shrink-0">
                  <Music className="w-10 h-10" />
                </div>
              )}
              <div className="w-full space-y-3">
                <p className="text-xs font-medium text-neutral-500">
                  {detailItem.originalFileName || (lang === 'bn' ? 'অডিও ফাইল' : 'Audio Track')}
                </p>
                <audio controls preload="metadata" src={detailItem.fileUrl} className="w-full" />
              </div>
            </div>
          )}

          {detailItem.mediaType === 'file' && (
            <div className="p-8 bg-neutral-50 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="flex items-start gap-4 min-w-0">
                <div className="w-12 h-12 rounded-lg bg-neutral-900 text-white flex items-center justify-center shrink-0">
                  <FileText className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-neutral-950 truncate">
                    {detailItem.originalFileName || detailItem.title}
                  </p>
                  <p className="text-xs text-neutral-500 mt-1 tabular-nums">
                    {detailItem.mimeType || 'Document'}
                    {sizeLabel ? ` · ${sizeLabel}` : ''}
                  </p>
                </div>
              </div>
              {detailItem.allowDownload && (
                <a
                  href={downloadHref}
                  target={detailItem.sourceKind === 'url' ? '_blank' : undefined}
                  rel={detailItem.sourceKind === 'url' ? 'noopener noreferrer' : undefined}
                  download={detailItem.originalFileName || undefined}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-teal-700 text-white text-sm font-medium rounded-md hover:bg-teal-800 whitespace-nowrap shrink-0"
                >
                  {detailItem.sourceKind === 'url' ? (
                    <>
                      {lang === 'bn' ? 'ফাইল খুলুন' : 'Open File'}
                      <ArrowUpRight className="w-4 h-4" />
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      {lang === 'bn' ? 'ডাউনলোড করুন' : 'Download File'}
                    </>
                  )}
                </a>
              )}
            </div>
          )}

          {/* Details & Shareable URL */}
          <div className="p-6 sm:p-8 space-y-5">
            <div className="space-y-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700">
                <TypeIcon className="w-3.5 h-3.5" />
                {lang === 'bn' ? typeMeta.labelBn : typeMeta.labelEn}
                {sizeLabel ? ` · ${sizeLabel}` : ''}
                {detailItem.visibility === 'unlisted'
                  ? ` · ${lang === 'bn' ? 'শুধু লিংক' : 'Unlisted link'}`
                  : ''}
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-neutral-950">
                {detailItem.title}
              </h1>
            </div>

            {detailItem.description && (
              <p className="text-sm sm:text-base text-neutral-600 leading-relaxed whitespace-pre-line max-w-3xl">
                {detailItem.description}
              </p>
            )}

            <div className="pt-5 border-t border-neutral-100 space-y-2">
              <span className="text-xs font-medium text-neutral-500 block">
                {lang === 'bn' ? 'শেয়ারেবল লিংক' : 'Direct Share URL'}
              </span>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  aria-label="Direct share URL"
                  className="flex-1 px-3 py-2 text-xs font-mono bg-neutral-50 border border-neutral-200 rounded-md text-neutral-700"
                />
                <button
                  type="button"
                  onClick={() => copyShareUrl(detailItem.id)}
                  className="px-4 py-2 text-xs font-medium bg-neutral-900 text-white rounded-md hover:bg-neutral-800 cursor-pointer whitespace-nowrap"
                >
                  {copiedKey === detailItem.id
                    ? lang === 'bn' ? 'কপি হয়েছে' : 'Copied'
                    : lang === 'bn' ? 'কপি করুন' : 'Copy'}
                </button>
              </div>
            </div>
          </div>
        </article>
      </div>
    );
  }

  // Public Media Library Gallery
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 md:py-16 space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-neutral-200 pb-8">
        <div>
          <p className="text-sm font-medium text-teal-700 mb-2">
            {brand.meta.brandName || brand.title}
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-neutral-950">
            {lang === 'bn' ? 'মিডিয়া ও ডাউনলোড' : 'Media & Downloads'}
          </h1>
          <p className="mt-2.5 text-sm sm:text-base text-neutral-600 max-w-2xl">
            {lang === 'bn'
              ? 'ছবি, অডিও, ভিডিও এবং শেয়ারেবল ফাইল — প্রতিটি আইটেমের নিজস্ব লিংকসহ।'
              : 'Images, audio recordings, videos, and downloadable files published with direct shareable links.'}
          </p>
        </div>

        {mediaItems.length > 0 && (
          <div className="relative w-full md:w-72 shrink-0">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={lang === 'bn' ? 'টাইটেল বা ফাইল খুঁজুন...' : 'Search media...'}
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-neutral-300 rounded-md text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-teal-700"
            />
          </div>
        )}
      </div>

      {/* Type filter tabs */}
      {mediaItems.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(
            [
              { id: 'all', label: `${lang === 'bn' ? 'সব' : 'All'} (${counts.all})` },
              { id: 'image', label: `${lang === 'bn' ? 'ছবি' : 'Images'} (${counts.image})` },
              { id: 'video', label: `${lang === 'bn' ? 'ভিডিও' : 'Video'} (${counts.video})` },
              { id: 'audio', label: `${lang === 'bn' ? 'অডিও' : 'Audio'} (${counts.audio})` },
              { id: 'file', label: `${lang === 'bn' ? 'ফাইল' : 'Files'} (${counts.file})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterType(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                filterType === tab.id
                  ? 'bg-neutral-900 text-white'
                  : 'bg-transparent text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white border border-neutral-200 rounded-xl overflow-hidden animate-pulse">
              <div className="aspect-video bg-neutral-200" />
              <div className="p-5 space-y-2">
                <div className="h-4 bg-neutral-200 rounded w-2/3" />
                <div className="h-3 bg-neutral-100 rounded w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : mediaItems.length === 0 ? (
        <div className="bg-white border border-neutral-200 rounded-xl p-12 text-center">
          <h2 className="text-lg font-semibold text-neutral-900">
            {lang === 'bn' ? 'এখনো কোনো মিডিয়া যোগ করা হয়নি' : 'No media items published yet'}
          </h2>
          <p className="text-sm text-neutral-600 mt-2 max-w-md mx-auto">
            {lang === 'bn'
              ? 'অ্যাডমিন প্যানেল থেকে ছবি, অডিও, ভিডিও বা ফাইল আপলোড করুন অথবা URL যোগ করুন।'
              : 'Upload audio, video, images, or files from the Admin Panel to display them here or create shareable links.'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="mt-6 inline-flex items-center px-5 py-2.5 bg-neutral-900 text-white text-sm font-medium rounded-md hover:bg-neutral-800 cursor-pointer"
          >
            {lang === 'bn' ? 'অ্যাডমিন প্যানেল খুলুন' : 'Open Admin Panel'}
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white border border-neutral-200 rounded-xl p-10 text-center text-sm text-neutral-600">
          {lang === 'bn' ? 'আপনার খোঁজের সাথে কোনো মিডিয়া মেলেনি।' : 'No media matches your filter.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredItems.map((item) => {
            const typeMeta = TYPE_META[item.mediaType];
            const TypeIcon = typeMeta.icon;
            const previewImg =
              item.mediaType === 'image' ? item.fileUrl : item.thumbnailUrl || '';
            const sizeLabel = formatFileSize(item.fileSize);

            return (
              <article
                key={item.id}
                className="group bg-white border border-neutral-200 rounded-xl overflow-hidden flex flex-col hover:border-neutral-400 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onSelectSlug(item.id)}
                  className="aspect-video w-full bg-neutral-100 overflow-hidden relative flex items-center justify-center cursor-pointer border-b border-neutral-100"
                >
                  {previewImg ? (
                    <img
                      src={previewImg}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-neutral-400">
                      <TypeIcon className="w-8 h-8" />
                      <span className="text-xs font-medium">
                        {lang === 'bn' ? typeMeta.labelBn : typeMeta.labelEn}
                      </span>
                    </div>
                  )}
                </button>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-medium text-neutral-500 flex items-center gap-1.5 tabular-nums">
                      <TypeIcon className="w-3.5 h-3.5 text-teal-700" />
                      {lang === 'bn' ? typeMeta.labelBn : typeMeta.labelEn}
                      {sizeLabel ? ` · ${sizeLabel}` : ''}
                    </p>
                    <h2 className="mt-1.5 text-base font-semibold text-neutral-950 line-clamp-1 group-hover:text-teal-800 transition-colors">
                      <button
                        type="button"
                        onClick={() => onSelectSlug(item.id)}
                        className="text-left cursor-pointer hover:underline"
                      >
                        {item.title}
                      </button>
                    </h2>
                    {item.description && (
                      <p className="mt-1.5 text-xs text-neutral-600 leading-relaxed line-clamp-2">
                        {item.description}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-neutral-100 flex items-center justify-between gap-2 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => onSelectSlug(item.id)}
                      className="text-neutral-900 hover:text-teal-700 cursor-pointer"
                    >
                      {lang === 'bn' ? 'খুলুন' : 'Open Page'}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyShareUrl(item.id)}
                      className="inline-flex items-center gap-1 text-neutral-500 hover:text-neutral-950 cursor-pointer"
                    >
                      {copiedKey === item.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-teal-700" />
                          {lang === 'bn' ? 'কপি হয়েছে' : 'Copied'}
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          {lang === 'bn' ? 'লিংক কপি' : 'Copy URL'}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

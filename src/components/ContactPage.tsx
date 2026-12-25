import React, { useState } from 'react';
import { Check, Clock, MapPin, Send } from 'lucide-react';
import { UI_TEXT } from '../i18n';
import { submitContactMessage } from '../lib/firestoreData';
import { AppRecord, ContactRequestType, Language, SitePageData } from '../types';

interface ContactPageProps {
  brand: SitePageData;
  contact: SitePageData;
  apps: AppRecord[];
  prefillPackage: string;
  lang: Language;
}

export function ContactPage({ brand, contact, apps, prefillPackage, lang }: ContactPageProps) {
  const t = UI_TEXT[lang];
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [requestType, setRequestType] = useState<ContactRequestType>(
    prefillPackage ? 'data_deletion' : 'general',
  );
  const [appPackage, setAppPackage] = useState(prefillPackage);
  const [subject, setSubject] = useState(
    prefillPackage ? `Data Deletion Request — ${prefillPackage}` : '',
  );
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const showEmail = brand.meta.showEmailPublicly === 'true' && Boolean(brand.meta.contactEmail);
  const showInfoPanel = contact.meta.showInfoPanel !== 'false';
  const showDeletionGuide = contact.meta.showDeletionGuide !== 'false';
  const enableForm = contact.meta.enableForm !== 'false';
  const visibleSections = contact.sections.filter((s) => s.visible);

  const hasSidebar =
    (showInfoPanel && (showEmail || contact.meta.supportHours || contact.meta.officeLocation)) ||
    (showDeletionGuide && Boolean(contact.meta.deletionNote));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = senderName.trim();
    const cleanEmail = senderEmail.trim();
    const cleanSubject = subject.trim();
    const cleanMsg = message.trim();

    if (!cleanName || !cleanEmail || !cleanSubject || !cleanMsg) {
      setErrorMsg(
        lang === 'bn'
          ? 'অনুগ্রহ করে সব প্রয়োজনীয় ঘর পূরণ করুন।'
          : 'Please complete all required fields.',
      );
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg(
        lang === 'bn'
          ? 'সঠিক ইমেইল ঠিকানা লিখুন।'
          : 'Please enter a valid reply email address.',
      );
      return;
    }

    setSubmitting(true);
    try {
      await submitContactMessage({
        senderName: cleanName,
        senderEmail: cleanEmail,
        requestType,
        appPackage: appPackage.trim(),
        subject: cleanSubject,
        message: cleanMsg,
      });
      setSubmitted(true);
      setSenderName('');
      setSenderEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? 'Could not send your feedback right now. Please try again shortly.'
          : 'Submission failed. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 md:py-16">
      <div className="max-w-2xl mb-12">
        <p className="text-sm font-medium text-teal-700 mb-2">
          {brand.meta.developerName || brand.meta.brandName || brand.title}
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-neutral-950">
          {contact.title}
        </h1>
        <p className="mt-3 text-base text-neutral-600 leading-relaxed">{contact.subtitle}</p>
        {contact.intro && (
          <p className="mt-3 text-sm text-neutral-700 leading-relaxed whitespace-pre-line">
            {contact.intro}
          </p>
        )}
      </div>

      <div className={`grid grid-cols-1 ${hasSidebar ? 'lg:grid-cols-12' : 'max-w-2xl'} gap-10`}>
        {/* Feedback Form (Primary) */}
        {enableForm && (
          <div className={hasSidebar ? 'lg:col-span-7' : ''}>
            <div className="bg-white border border-neutral-200 rounded-xl p-6 sm:p-8">
              <h2 className="text-lg font-bold text-neutral-950 mb-6">
                {contact.meta.formHeading || t.contactTitle}
              </h2>

              {submitted ? (
                <div className="py-10 text-center space-y-3">
                  <div className="w-11 h-11 rounded-full bg-teal-50 text-teal-700 flex items-center justify-center mx-auto">
                    <Check className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-semibold text-neutral-950">
                    {contact.meta.successTitle || t.messageSentTitle}
                  </h3>
                  <p className="text-sm text-neutral-600 max-w-md mx-auto">
                    {contact.meta.successBody || t.messageSentBody}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubmitted(false)}
                    className="mt-4 px-4 py-2 text-sm font-medium text-neutral-800 border border-neutral-300 rounded-md hover:bg-neutral-50 transition-colors cursor-pointer"
                  >
                    {lang === 'bn' ? 'আরেকটি ফিডব্যাক পাঠান' : 'Send another message'}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="c-name" className="block text-xs font-medium text-neutral-700 mb-1.5">
                        {contact.meta.nameLabel || t.yourName} *
                      </label>
                      <input
                        id="c-name"
                        type="text"
                        required
                        maxLength={120}
                        value={senderName}
                        onChange={(e) => setSenderName(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                      />
                    </div>
                    <div>
                      <label htmlFor="c-email" className="block text-xs font-medium text-neutral-700 mb-1.5">
                        {contact.meta.emailLabel || t.yourEmail} *
                      </label>
                      <input
                        id="c-email"
                        type="email"
                        required
                        maxLength={180}
                        value={senderEmail}
                        onChange={(e) => setSenderEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="c-type" className="block text-xs font-medium text-neutral-700 mb-1.5">
                        {t.requestType}
                      </label>
                      <select
                        id="c-type"
                        value={requestType}
                        onChange={(e) => setRequestType(e.target.value as ContactRequestType)}
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 cursor-pointer"
                      >
                        <option value="general">{lang === 'bn' ? 'ফিডব্যাক / সাধারণ বার্তা' : 'Feedback / General'}</option>
                        <option value="data_deletion">{t.data_deletion}</option>
                        <option value="account_deletion">{t.account_deletion}</option>
                        <option value="privacy_inquiry">{t.privacy_inquiry}</option>
                        <option value="bug_report">{t.bug_report}</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="c-app" className="block text-xs font-medium text-neutral-700 mb-1.5">
                        {t.appPackageOptional}
                      </label>
                      <input
                        id="c-app"
                        type="text"
                        list="published-apps-list"
                        maxLength={150}
                        value={appPackage}
                        onChange={(e) => setAppPackage(e.target.value)}
                        placeholder="com.example.app"
                        className="w-full px-3.5 py-2.5 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                      />
                      <datalist id="published-apps-list">
                        {apps.map((a) => (
                          <option key={a.id} value={a.packageName}>
                            {a.name}
                          </option>
                        ))}
                      </datalist>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="c-subject" className="block text-xs font-medium text-neutral-700 mb-1.5">
                      {contact.meta.subjectLabel || t.subject} *
                    </label>
                    <input
                      id="c-subject"
                      type="text"
                      required
                      maxLength={180}
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700"
                    />
                  </div>

                  <div>
                    <label htmlFor="c-message" className="block text-xs font-medium text-neutral-700 mb-1.5">
                      {contact.meta.messageLabel || t.messageLabel} *
                    </label>
                    <textarea
                      id="c-message"
                      rows={5}
                      required
                      maxLength={3000}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-neutral-300 rounded-md focus:outline-none focus:border-teal-700 resize-y"
                    />
                  </div>

                  {errorMsg && (
                    <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3.5 py-2.5">
                      {errorMsg}
                    </p>
                  )}

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-2 px-6 py-2.5 bg-neutral-950 text-white text-sm font-medium rounded-md hover:bg-neutral-800 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      {submitting
                        ? lang === 'bn' ? 'পাঠানো হচ্ছে...' : 'Sending...'
                        : contact.meta.submitLabel || t.sendMessage}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* Right Info Column (No exposed developer email!) */}
        {hasSidebar && (
          <div className="lg:col-span-5 space-y-6">
            {showInfoPanel && (showEmail || contact.meta.supportHours || contact.meta.officeLocation) && (
              <div className="border-t border-neutral-200 pt-6 space-y-5">
                {showEmail && (
                  <div>
                    <p className="text-xs font-medium text-neutral-500">{t.supportEmail}</p>
                    <a
                      href={`mailto:${brand.meta.contactEmail}`}
                      className="text-sm font-semibold text-teal-700 hover:underline mt-0.5 block"
                    >
                      {brand.meta.contactEmail}
                    </a>
                  </div>
                )}

                {contact.meta.supportHours && (
                  <div className="flex items-start gap-3">
                    <Clock className="w-4 h-4 text-neutral-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-medium text-neutral-500">
                        {lang === 'bn' ? 'সাপোর্ট সময়' : 'Review Hours'}
                      </p>
                      <p className="text-sm text-neutral-800 mt-0.5">{contact.meta.supportHours}</p>
                      {contact.meta.responseTime && (
                        <p className="text-xs text-neutral-500 mt-1">{contact.meta.responseTime}</p>
                      )}
                    </div>
                  </div>
                )}

                {contact.meta.officeLocation && (
                  <div className="flex items-start gap-3">
                    <MapPin className="w-4 h-4 text-neutral-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-medium text-neutral-500">
                        {lang === 'bn' ? 'অবস্থান' : 'Location'}
                      </p>
                      <p className="text-sm text-neutral-800 mt-0.5">{contact.meta.officeLocation}</p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {showDeletionGuide && contact.meta.deletionNote && (
              <div className="border-t border-neutral-200 pt-6">
                <h2 className="text-sm font-semibold text-neutral-950 mb-2">
                  {contact.meta.deletionGuideHeading || (lang === 'bn' ? 'ডাটা ডিলিট নির্দেশিকা' : 'Data & Account Deletion')}
                </h2>
                <p className="text-sm text-neutral-600 leading-relaxed whitespace-pre-line">
                  {contact.meta.deletionNote}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Customizable Extra Sections / FAQs on Feedback Page */}
      {visibleSections.length > 0 && (
        <section className="mt-16 pt-12 border-t border-neutral-200 max-w-3xl space-y-8">
          {visibleSections.map((sec) => (
            <div key={sec.id}>
              <h2 className="text-lg font-bold text-neutral-950 mb-2">{sec.heading}</h2>
              <p className="text-sm text-neutral-600 leading-relaxed whitespace-pre-line">
                {sec.body}
              </p>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

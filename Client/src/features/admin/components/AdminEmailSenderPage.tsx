import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Code2,
  Database,
  Download,
  Eye,
  FileSpreadsheet,
  Filter,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  XCircle,
} from 'lucide-react';
import { Attendee } from '../../../types';
import {
  AdminFeedbackRecord,
  AdminService,
  EmailQuotaResponse,
  EmailRecipientPayload,
  SendBulkEmailResponse,
} from '../services/adminService';
import {
  applyTemplateVariablesPreview,
  parseCsvRecipients,
  parseMimeOrHtmlPreview,
} from '../utils/emailInputParser';

interface AdminEmailSenderPageProps {
  onNavigateHome: () => void;
  onNavigateAdminPortal: () => void;
  token: string;
  onLogout?: () => void;
}

type RecipientSource = 'db' | 'csv';
type CheckInFilter = 'all' | 'checked_in' | 'not_checked_in';
type StatusFilter = 'all' | 'approved' | 'pending' | 'rejected';
type FeedbackFilter = 'all' | 'not_submitted' | 'submitted';

const SAMPLE_HTML_SNIPPET = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Official Certificate Ready: AWS re:Invent Watch &amp; Build Party Dhule (ID: {{TICKET_ID}})</title>
</head>
<body style="margin:0;padding:24px;background:#090D16;color:#F3F4F6;font-family:Arial,sans-serif;">
  <div style="max-width:580px;margin:0 auto;background:#0E1526;border:1px solid #1E293B;border-radius:16px;padding:28px;">
    <h2 style="margin:0 0 12px 0;color:#FFFFFF;">Hello {{FULL_NAME}},</h2>
    <p style="color:#CBD5E1;line-height:1.6;">
      Your check-in at <strong>AWS re:Invent Watch &amp; Build Party Dhule 2026</strong> is verified (Pass ID: <code>{{TICKET_ID}}</code>).
    </p>
    <p style="color:#CBD5E1;line-height:1.6;">
      Visit <a href="https://reinvent.awssbgdhule.in/feedback" style="color:#3FB1FF;">reinvent.awssbgdhule.in/feedback</a> to submit quick feedback and download your Certificate of Participation.
    </p>
  </div>
</body>
</html>`;

export const AdminEmailSenderPage: React.FC<AdminEmailSenderPageProps> = ({
  onNavigateHome,
  onNavigateAdminPortal,
  token,
  onLogout,
}) => {
  const [source, setSource] = useState<RecipientSource>('db');

  // DB State & Filters
  const [dbRegistrations, setDbRegistrations] = useState<Attendee[]>([]);
  const [feedbackIds, setFeedbackIds] = useState<Set<string>>(new Set());
  const [isLoadingDb, setIsLoadingDb] = useState(true);
  const [checkInFilter, setCheckInFilter] = useState<CheckInFilter>('checked_in');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [feedbackFilter, setFeedbackFilter] = useState<FeedbackFilter>('all');
  const [dbSearch, setDbSearch] = useState('');
  const [selectedDbIds, setSelectedDbIds] = useState<Set<string>>(new Set());

  // CSV State
  const [csvText, setCsvText] = useState('');
  const [selectedCsvKeys, setSelectedCsvKeys] = useState<Set<string>>(new Set());

  // Quota State
  const [quota, setQuota] = useState<EmailQuotaResponse | null>(null);

  // Composer State
  const [subject, setSubject] = useState('');
  const [replyTo, setReplyTo] = useState('');
  const [rawContent, setRawContent] = useState('');
  const [customTextContent, setCustomTextContent] = useState('');
  const [showPlainTextOverride, setShowPlainTextOverride] = useState(false);
  const [composerTab, setComposerTab] = useState<'edit' | 'preview'>('edit');
  const [previewSampleIdx, setPreviewSampleIdx] = useState(0);

  // Dispatch State
  const [testEmail, setTestEmail] = useState('saurabhgirase2005@gmail.com');
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [isSendingBulk, setIsSendingBulk] = useState(false);
  const [dispatchError, setDispatchError] = useState<string | null>(null);
  const [dispatchResult, setDispatchResult] = useState<SendBulkEmailResponse | null>(null);

  const rawTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const csvFileInputRef = useRef<HTMLInputElement | null>(null);
  const emlFileInputRef = useRef<HTMLInputElement | null>(null);

  const loadData = async () => {
    setIsLoadingDb(true);
    try {
      const [regs, feedbacks, quotaRes] = await Promise.all([
        AdminService.getRegistrations(token),
        AdminService.getFeedback(token).catch(() => [] as AdminFeedbackRecord[]),
        AdminService.getEmailQuota(token).catch(() => null),
      ]);
      setDbRegistrations(regs);
      const submittedSet = new Set(feedbacks.map((f) => String(f.registrationId).toLowerCase()));
      setFeedbackIds(submittedSet);
      if (quotaRes) setQuota(quotaRes);

      // Pre-select checked-in attendees initially
      setSelectedDbIds(new Set(regs.filter((r) => r.checkedIn).map((r) => r.id)));
    } catch (err: any) {
      setDispatchError(err?.message || 'Failed to load DB attendees.');
    } finally {
      setIsLoadingDb(false);
    }
  };

  useEffect(() => {
    document.title = 'Bulk Email Sender · AWS re:Invent Dhule 2026';
    loadData();
  }, [token]);

  // Filtered DB recipients
  const filteredDbAttendees = useMemo(() => {
    const q = dbSearch.trim().toLowerCase();
    return dbRegistrations.filter((r) => {
      if (checkInFilter === 'checked_in' && !r.checkedIn) return false;
      if (checkInFilter === 'not_checked_in' && r.checkedIn) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;

      const hasFeedback = feedbackIds.has(r.id.toLowerCase());
      if (feedbackFilter === 'submitted' && !hasFeedback) return false;
      if (feedbackFilter === 'not_submitted' && hasFeedback) return false;

      if (!q) return true;
      return (
        r.fullName.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        r.builderId.toLowerCase().includes(q) ||
        r.college.toLowerCase().includes(q)
      );
    });
  }, [dbRegistrations, checkInFilter, statusFilter, feedbackFilter, feedbackIds, dbSearch]);

  // Parsed CSV recipients
  const parsedCsv = useMemo(() => parseCsvRecipients(csvText), [csvText]);

  // Auto-select all valid CSV recipients whenever CSV parses new items
  useEffect(() => {
    setSelectedCsvKeys(new Set(parsedCsv.recipients.map((r) => r.key)));
  }, [csvText]);

  // Active selected recipients ready for dispatch
  const activeSelectedRecipients: EmailRecipientPayload[] = useMemo(() => {
    if (source === 'db') {
      return dbRegistrations
        .filter((r) => selectedDbIds.has(r.id))
        .map((r) => ({
          email: r.email,
          fullName: r.fullName,
          id: r.id,
          ticketId: r.id,
          builderId: r.builderId,
          college: r.college,
        }));
    }
    return parsedCsv.recipients
      .filter((r) => selectedCsvKeys.has(r.key))
      .map((r) => ({
        email: r.email,
        fullName: r.fullName,
        id: r.ticketId,
        ticketId: r.ticketId,
        builderId: r.builderId,
        college: r.college,
      }));
  }, [source, dbRegistrations, selectedDbIds, parsedCsv.recipients, selectedCsvKeys]);

  // Parsed MIME / HTML content for preview
  const parsedContent = useMemo(() => parseMimeOrHtmlPreview(rawContent), [rawContent]);

  // Auto-populate Subject from pasted MIME headers when subject input is empty
  useEffect(() => {
    if (!subject.trim() && parsedContent.subject) {
      setSubject(parsedContent.subject);
    }
  }, [parsedContent.subject]);

  const effectiveSubject = (subject || parsedContent.subject || '').trim();
  const sampleRecipient = activeSelectedRecipients[previewSampleIdx] ||
    activeSelectedRecipients[0] || {
      fullName: 'Saurabh Narayansing Girase',
      ticketId: 'riv-26-7023',
      email: 'saurabhgirase2005@gmail.com',
      builderId: 'saurabhrajput',
      college: "SVKM's IOT, Dhule",
    };

  const resolvedPreviewSubject = applyTemplateVariablesPreview(
    effectiveSubject || '(No Subject Entered)',
    sampleRecipient
  );
  const resolvedPreviewHtml = applyTemplateVariablesPreview(parsedContent.htmlContent, sampleRecipient);
  const resolvedPreviewText = applyTemplateVariablesPreview(
    customTextContent.trim() || parsedContent.textContent,
    sampleRecipient
  );

  // Quick selection helpers
  const toggleDbItem = (id: string) => {
    setSelectedDbIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllFilteredDb = () => {
    setSelectedDbIds((prev) => {
      const next = new Set(prev);
      filteredDbAttendees.forEach((r) => next.add(r.id));
      return next;
    });
  };

  const deselectAllFilteredDb = () => {
    const visibleSet = new Set(filteredDbAttendees.map((r) => r.id));
    setSelectedDbIds((prev) => {
      const next = new Set<string>();
      prev.forEach((id) => {
        if (!visibleSet.has(id)) next.add(id);
      });
      return next;
    });
  };

  const toggleCsvItem = (key: string) => {
    setSelectedCsvKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const applyPreset = (preset: 'checked_in_no_feedback' | 'checked_in_all' | 'approved_all' | 'reset') => {
    if (preset === 'checked_in_no_feedback') {
      setCheckInFilter('checked_in');
      setStatusFilter('all');
      setFeedbackFilter('not_submitted');
      const matches = dbRegistrations.filter((r) => r.checkedIn && !feedbackIds.has(r.id.toLowerCase()));
      setSelectedDbIds(new Set(matches.map((r) => r.id)));
    } else if (preset === 'checked_in_all') {
      setCheckInFilter('checked_in');
      setStatusFilter('all');
      setFeedbackFilter('all');
      setSelectedDbIds(new Set(dbRegistrations.filter((r) => r.checkedIn).map((r) => r.id)));
    } else if (preset === 'approved_all') {
      setCheckInFilter('all');
      setStatusFilter('approved');
      setFeedbackFilter('all');
      setSelectedDbIds(new Set(dbRegistrations.filter((r) => r.status === 'approved').map((r) => r.id)));
    } else {
      setCheckInFilter('all');
      setStatusFilter('all');
      setFeedbackFilter('all');
      setDbSearch('');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, target: 'csv' | 'email') => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      if (target === 'csv') {
        setCsvText(content);
      } else {
        setRawContent(content);
        const parsed = parseMimeOrHtmlPreview(content);
        if (parsed.subject) setSubject(parsed.subject);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const insertPlaceholder = (tokenStr: string) => {
    const el = rawTextareaRef.current;
    if (!el) {
      setRawContent((prev) => prev + tokenStr);
      return;
    }
    const start = el.selectionStart ?? rawContent.length;
    const end = el.selectionEnd ?? rawContent.length;
    const next = rawContent.slice(0, start) + tokenStr + rawContent.slice(end);
    setRawContent(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + tokenStr.length, start + tokenStr.length);
    });
  };

  const handleSendTest = async () => {
    setDispatchError(null);
    const target = testEmail.trim();
    if (!target || !target.includes('@')) {
      setDispatchError('Enter a valid email address for Test Send.');
      return;
    }
    if (!rawContent.trim()) {
      setDispatchError('Paste an HTML or MIME-formatted email before sending.');
      return;
    }
    if (!effectiveSubject) {
      setDispatchError('Enter an email Subject line (or include Subject: header in pasted MIME).');
      return;
    }

    setIsSendingTest(true);
    try {
      const res = await AdminService.sendBulkEmails(token, {
        subject: effectiveSubject,
        rawContent,
        textContent: customTextContent.trim() || undefined,
        replyTo: replyTo.trim() || undefined,
        recipients: [
          {
            ...sampleRecipient,
            email: target,
          },
        ],
      });
      setDispatchResult(res);
      const q = await AdminService.getEmailQuota(token).catch(() => null);
      if (q) setQuota(q);
    } catch (err: any) {
      setDispatchError(err?.message || 'Test email failed.');
    } finally {
      setIsSendingTest(false);
    }
  };

  const handleSendBulk = async () => {
    setDispatchError(null);
    if (activeSelectedRecipients.length === 0) {
      setDispatchError('Select at least one recipient to send.');
      return;
    }
    if (!rawContent.trim()) {
      setDispatchError('Paste an HTML or MIME-formatted email before sending.');
      return;
    }
    if (!effectiveSubject) {
      setDispatchError('Enter an email Subject line (or include Subject: header in pasted MIME).');
      return;
    }

    const confirmed = window.confirm(
      `Ready to send personalized emails to ${activeSelectedRecipients.length} selected recipient(s) via Brevo?\n\nSource: ${source === 'db' ? 'Database List' : 'Uploaded/Pasted CSV'}\nSubject: ${effectiveSubject}`
    );
    if (!confirmed) return;

    setIsSendingBulk(true);
    try {
      const res = await AdminService.sendBulkEmails(token, {
        subject: effectiveSubject,
        rawContent,
        textContent: customTextContent.trim() || undefined,
        replyTo: replyTo.trim() || undefined,
        recipients: activeSelectedRecipients,
      });
      setDispatchResult(res);
      const q = await AdminService.getEmailQuota(token).catch(() => null);
      if (q) setQuota(q);
    } catch (err: any) {
      setDispatchError(err?.message || 'Campaign dispatch failed.');
    } finally {
      setIsSendingBulk(false);
    }
  };

  const handleDownloadLogsCsv = () => {
    if (!dispatchResult?.results?.length) return;
    const headers = ['Email', 'Full Name', 'Pass ID', 'Status', 'Message ID', 'Error'];
    const rows = dispatchResult.results.map((r) => [
      r.email,
      `"${(r.fullName || '').replace(/"/g, '""')}"`,
      r.ticketId || '',
      r.success ? 'Sent' : 'Failed',
      r.messageId || '',
      `"${(r.error || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.setAttribute('download', `email_dispatch_log_${Date.now()}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#090D16] text-[#F3F4F6] flex flex-col">
      <div className="h-0.5 w-full bg-linear-to-r from-aws-blue/70 via-aws-magenta/70 to-aws-green/70" />

      {/* Header */}
      <header className="sticky top-0 z-40 w-full border-b border-white/5 bg-[#090D16]/95 backdrop-blur-xl shadow-lg shadow-black/25">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              onClick={onNavigateAdminPortal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-aws-blue" />
              <span>Admin Portal</span>
            </button>
            <button
              onClick={onNavigateHome}
              className="hidden sm:inline-flex items-center text-xs font-medium text-slate-400 hover:text-white transition cursor-pointer"
            >
              Event Home
            </button>
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-aws-orange/15 border border-aws-orange/30 text-[11px] font-mono font-bold text-aws-orange">
              <Mail className="h-3.5 w-3.5" />
              <span>Email Sender (/email-sender)</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {quota && (
              <div className="hidden lg:inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-[#0E1526] px-3 py-1.5 text-[11px] font-mono text-slate-300">
                <ShieldCheck className="h-3.5 w-3.5 text-aws-green" />
                <span>{quota.senderEmail}</span>
                {quota.creditsRemaining !== null && (
                  <span className="text-aws-orange font-bold">· {quota.creditsRemaining} credits left</span>
                )}
              </div>
            )}

            <button
              onClick={loadData}
              title="Refresh DB attendees & credits"
              className="p-1.5 rounded-lg border border-slate-700 bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-700 transition cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${isLoadingDb ? 'animate-spin text-aws-blue' : ''}`} />
            </button>

            {onLogout && (
              <button
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/80 hover:bg-red-500/10 hover:border-red-500/40 hover:text-red-300 px-3 py-1.5 text-xs font-semibold text-slate-300 transition cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Lock</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT PANEL: RECIPIENT SOURCE & FILTERS */}
          <section className="lg:col-span-5 rounded-2xl border border-slate-800 bg-[#0E1526] p-4 sm:p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h1 className="text-base font-bold text-white flex items-center gap-2">
                  <Users className="h-4 w-4 text-aws-blue" />
                  <span>1. Select Recipients</span>
                </h1>
                <p className="text-xs text-slate-400">Choose filtered DB attendees or import CSV rows</p>
              </div>
              <span className="rounded-full bg-aws-green/15 border border-aws-green/35 px-3 py-1 text-xs font-mono font-bold text-aws-green">
                Selected: {activeSelectedRecipients.length}
              </span>
            </div>

            {/* Source Tabs */}
            <div className="grid grid-cols-2 rounded-xl bg-slate-900 p-1 border border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setSource('db')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg font-semibold transition cursor-pointer ${
                  source === 'db'
                    ? 'bg-aws-blue text-[#090D16] font-bold shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Database className="h-3.5 w-3.5" />
                <span>Database ({dbRegistrations.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setSource('csv')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg font-semibold transition cursor-pointer ${
                  source === 'csv'
                    ? 'bg-aws-orange text-[#090D16] font-bold shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>CSV List ({parsedCsv.recipients.length})</span>
              </button>
            </div>

            {source === 'db' ? (
              <div className="space-y-3">
                {/* Quick Presets */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyPreset('checked_in_no_feedback')}
                    className="rounded-lg border border-aws-orange/40 bg-aws-orange/10 hover:bg-aws-orange/20 px-2.5 py-1 text-[11px] font-semibold text-aws-orange transition cursor-pointer"
                  >
                    Checked-In · No Feedback
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('checked_in_all')}
                    className="rounded-lg border border-aws-green/40 bg-aws-green/10 hover:bg-aws-green/20 px-2.5 py-1 text-[11px] font-semibold text-aws-green transition cursor-pointer"
                  >
                    All Checked-In
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('approved_all')}
                    className="rounded-lg border border-aws-blue/40 bg-aws-blue/10 hover:bg-aws-blue/20 px-2.5 py-1 text-[11px] font-semibold text-aws-blue transition cursor-pointer"
                  >
                    All Approved
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('reset')}
                    className="rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition cursor-pointer"
                  >
                    Reset
                  </button>
                </div>

                {/* Filters Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                      Check-In
                    </label>
                    <select
                      value={checkInFilter}
                      onChange={(e) => setCheckInFilter(e.target.value as CheckInFilter)}
                      className="w-full rounded-lg border border-slate-700 bg-[#090D16] px-2.5 py-1.5 text-xs text-white focus:border-aws-blue focus:outline-none"
                    >
                      <option value="all">All</option>
                      <option value="checked_in">Checked In Only</option>
                      <option value="not_checked_in">Not Checked In</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                      Reg Status
                    </label>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                      className="w-full rounded-lg border border-slate-700 bg-[#090D16] px-2.5 py-1.5 text-xs text-white focus:border-aws-blue focus:outline-none"
                    >
                      <option value="all">All</option>
                      <option value="approved">Approved</option>
                      <option value="pending">Pending</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                      Feedback / Cert
                    </label>
                    <select
                      value={feedbackFilter}
                      onChange={(e) => setFeedbackFilter(e.target.value as FeedbackFilter)}
                      className="w-full rounded-lg border border-slate-700 bg-[#090D16] px-2.5 py-1.5 text-xs text-white focus:border-aws-blue focus:outline-none"
                    >
                      <option value="all">All</option>
                      <option value="not_submitted">Not Submitted Yet</option>
                      <option value="submitted">Submitted</option>
                    </select>
                  </div>
                </div>

                {/* Search Input */}
                <div className="relative">
                  <Filter className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
                  <input
                    type="text"
                    value={dbSearch}
                    onChange={(e) => setDbSearch(e.target.value)}
                    placeholder="Filter by name, email, Pass ID, @builderId, college..."
                    className="w-full rounded-lg border border-slate-700 bg-[#090D16] pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-aws-blue focus:outline-none"
                  />
                </div>

                {/* Selection Toolbar */}
                <div className="flex items-center justify-between text-[11px] text-slate-400 border-b border-slate-800 pb-2">
                  <span>Showing {filteredDbAttendees.length} matching records</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={selectAllFilteredDb}
                      className="text-aws-blue hover:underline font-semibold cursor-pointer"
                    >
                      Select Visible
                    </button>
                    <span>·</span>
                    <button
                      type="button"
                      onClick={deselectAllFilteredDb}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      Clear Visible
                    </button>
                  </div>
                </div>

                {/* Attendee Checklist */}
                <div className="max-h-[430px] overflow-y-auto divide-y divide-slate-800/70 rounded-xl border border-slate-800 bg-[#090D16]/70">
                  {isLoadingDb ? (
                    <div className="py-10 text-center text-xs text-slate-400">
                      Loading attendees from Supabase...
                    </div>
                  ) : filteredDbAttendees.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500">
                      No attendees match the selected filters.
                    </div>
                  ) : (
                    filteredDbAttendees.map((item) => {
                      const checked = selectedDbIds.has(item.id);
                      const hasFb = feedbackIds.has(item.id.toLowerCase());
                      return (
                        <label
                          key={item.id}
                          className="flex items-start gap-2.5 p-2.5 hover:bg-slate-900/60 cursor-pointer transition text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleDbItem(item.id)}
                            className="mt-1 h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 text-aws-blue cursor-pointer"
                          />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-white truncate">{item.fullName}</span>
                              <span className="font-mono text-[11px] text-aws-blue shrink-0">{item.id}</span>
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">{item.email}</div>
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {item.checkedIn && (
                                <span className="px-1.5 py-0.5 rounded bg-aws-green/15 text-aws-green text-[10px] font-mono font-bold">
                                  Checked In
                                </span>
                              )}
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase ${
                                  item.status === 'approved'
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : item.status === 'rejected'
                                    ? 'bg-rose-500/15 text-rose-300'
                                    : 'bg-amber-500/15 text-amber-300'
                                }`}
                              >
                                {item.status}
                              </span>
                              {hasFb && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-aws-orange/15 text-aws-orange text-[10px] font-mono">
                                  <Award className="h-2.5 w-2.5" />
                                  Feedback
                                </span>
                              )}
                            </div>
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              /* CSV MODE */
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <input
                    ref={csvFileInputRef}
                    type="file"
                    accept=".csv,.txt"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e, 'csv')}
                  />
                  <button
                    type="button"
                    onClick={() => csvFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-aws-orange/40 bg-aws-orange/10 hover:bg-aws-orange/20 px-3 py-1.5 text-xs font-semibold text-aws-orange transition cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload CSV File</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCsvText(
                        'email,fullName,ticketId,builderId,college\nsaurabhgirase2005@gmail.com,Saurabh Narayansing Girase,riv-26-7023,saurabhrajput,SVKM IOT Dhule'
                      )
                    }
                    className="text-[11px] text-aws-blue hover:underline cursor-pointer"
                  >
                    Insert Sample CSV
                  </button>
                </div>

                <textarea
                  rows={5}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder="email,fullName,ticketId,builderId,college&#10;user@example.com,Full Name,riv-26-1001,alias,College"
                  className="w-full rounded-xl border border-slate-700 bg-[#090D16] p-3 text-xs text-white placeholder-slate-500 font-mono focus:border-aws-orange focus:outline-none"
                />

                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>
                    Valid: <strong className="text-aws-green">{parsedCsv.recipients.length}</strong> · Dupes:{' '}
                    {parsedCsv.duplicateCount} · Invalid: {parsedCsv.invalidCount}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedCsvKeys(new Set(parsedCsv.recipients.map((r) => r.key)))}
                      className="text-aws-orange hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                    <span>·</span>
                    <button
                      type="button"
                      onClick={() => setSelectedCsvKeys(new Set())}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="max-h-[290px] overflow-y-auto divide-y divide-slate-800/70 rounded-xl border border-slate-800 bg-[#090D16]/70">
                  {parsedCsv.recipients.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-500">
                      Upload a CSV file or paste rows above to preview recipients.
                    </div>
                  ) : (
                    parsedCsv.recipients.map((item) => (
                      <label
                        key={item.key}
                        className="flex items-start gap-2.5 p-2.5 hover:bg-slate-900/60 cursor-pointer text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={selectedCsvKeys.has(item.key)}
                          onChange={() => toggleCsvItem(item.key)}
                          className="mt-1 h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 text-aws-orange cursor-pointer"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-white truncate">{item.fullName}</span>
                            {item.ticketId && (
                              <span className="font-mono text-[11px] text-aws-blue shrink-0">{item.ticketId}</span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">{item.email}</div>
                        </div>
                      </label>
                    ))
                  )}
                </div>
              </div>
            )}
          </section>

          {/* RIGHT PANEL: MIME / HTML COMPOSER & LIVE PREVIEW */}
          <section className="lg:col-span-7 rounded-2xl border border-slate-800 bg-[#0E1526] p-4 sm:p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-aws-orange" />
                  <span>2. Paste MIME / HTML Email &amp; Preview</span>
                </h2>
                <p className="text-xs text-slate-400">
                  Paste raw HTML or an `.eml` MIME message (`Subject:`, `multipart/alternative`, `quoted-printable`/`base64`)
                </p>
              </div>

              <div className="flex items-center gap-2">
                {rawContent.trim() && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold border ${
                      parsedContent.detectedFormat === 'mime'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-aws-blue/15 text-aws-blue border-aws-blue/30'
                    }`}
                  >
                    {parsedContent.detectedFormat === 'mime' ? 'MIME PARSED' : 'RAW HTML'}
                  </span>
                )}

                <div className="inline-flex rounded-lg bg-slate-900 p-0.5 border border-slate-800 text-xs">
                  <button
                    type="button"
                    onClick={() => setComposerTab('edit')}
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-md font-semibold transition cursor-pointer ${
                      composerTab === 'edit' ? 'bg-aws-purple text-[#090D16] font-bold' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    <span>Editor</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setComposerTab('preview')}
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-md font-semibold transition cursor-pointer ${
                      composerTab === 'preview' ? 'bg-aws-green text-[#090D16] font-bold' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Preview</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Subject & Reply-To */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono uppercase text-slate-400 mb-1">
                  Subject Line *
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Official Certificate Ready: AWS re:Invent Dhule (ID: {{TICKET_ID}})"
                  className="w-full rounded-xl border border-slate-700 bg-[#090D16] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-aws-blue focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono uppercase text-slate-400 mb-1">
                  Reply-To (Optional)
                </label>
                <input
                  type="email"
                  value={replyTo}
                  onChange={(e) => setReplyTo(e.target.value)}
                  placeholder="Leave blank for noreply@"
                  className="w-full rounded-xl border border-slate-700 bg-[#090D16] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-aws-blue focus:outline-none"
                />
              </div>
            </div>

            {composerTab === 'edit' ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-mono uppercase text-slate-500 mr-1">Variables:</span>
                    {['{{FULL_NAME}}', '{{TICKET_ID}}', '{{EMAIL}}', '{{BUILDER_ID}}', '{{COLLEGE}}'].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => insertPlaceholder(tag)}
                        className="rounded border border-slate-700 bg-slate-800/90 hover:border-aws-blue/60 px-2 py-0.5 text-[10px] font-mono text-aws-blue cursor-pointer"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      ref={emlFileInputRef}
                      type="file"
                      accept=".html,.htm,.eml,.txt"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e, 'email')}
                    />
                    <button
                      type="button"
                      onClick={() => emlFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-200 cursor-pointer"
                    >
                      <Upload className="h-3 w-3" />
                      <span>Load .html / .eml</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRawContent(SAMPLE_HTML_SNIPPET);
                        if (!subject.trim()) {
                          setSubject('Official Certificate Ready: AWS re:Invent Watch & Build Party Dhule (ID: {{TICKET_ID}})');
                        }
                      }}
                      className="text-[11px] text-aws-orange hover:underline cursor-pointer"
                    >
                      Sample Template
                    </button>
                  </div>
                </div>

                <textarea
                  ref={rawTextareaRef}
                  rows={14}
                  value={rawContent}
                  onChange={(e) => setRawContent(e.target.value)}
                  placeholder="Paste full MIME email (headers + boundary parts) OR paste raw HTML (<!DOCTYPE html>...) here..."
                  className="w-full rounded-xl border border-slate-700 bg-[#090D16] p-3 text-xs text-slate-200 placeholder-slate-500 font-mono leading-relaxed focus:border-aws-purple focus:outline-none"
                />

                <div>
                  <button
                    type="button"
                    onClick={() => setShowPlainTextOverride((v) => !v)}
                    className="text-[11px] text-slate-400 hover:text-white underline cursor-pointer"
                  >
                    {showPlainTextOverride
                      ? 'Hide Plain-Text MIME Part Override'
                      : 'Optional: Customize Plain-Text MIME Part (auto-extracted/generated by default)'}
                  </button>
                  {showPlainTextOverride && (
                    <textarea
                      rows={4}
                      value={customTextContent}
                      onChange={(e) => setCustomTextContent(e.target.value)}
                      placeholder={parsedContent.textContent || 'Plain-text alternative for MIME multipart...'}
                      className="mt-2 w-full rounded-xl border border-slate-700 bg-[#090D16] p-2.5 text-xs text-slate-300 font-mono focus:border-aws-blue focus:outline-none"
                    />
                  )}
                </div>
              </div>
            ) : (
              /* LIVE RENDERED PREVIEW */
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#090D16] px-3 py-2 text-xs">
                  <div className="truncate">
                    <span className="text-slate-500 mr-1.5">Subject:</span>
                    <strong className="text-white">{resolvedPreviewSubject}</strong>
                  </div>
                  {activeSelectedRecipients.length > 1 && (
                    <select
                      value={previewSampleIdx}
                      onChange={(e) => setPreviewSampleIdx(Number(e.target.value))}
                      className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200"
                    >
                      {activeSelectedRecipients.slice(0, 20).map((r, idx) => (
                        <option key={r.email} value={idx}>
                          Preview: {r.fullName || r.email}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {resolvedPreviewHtml ? (
                  <iframe
                    title="Email Preview"
                    sandbox="allow-same-origin"
                    srcDoc={resolvedPreviewHtml}
                    className="w-full h-[460px] rounded-xl border border-slate-700 bg-[#090D16]"
                  />
                ) : (
                  <div className="h-[300px] flex items-center justify-center rounded-xl border border-dashed border-slate-700 text-xs text-slate-500">
                    Paste HTML or MIME content in Editor to preview rendered output.
                  </div>
                )}

                {resolvedPreviewText && (
                  <details className="rounded-xl border border-slate-800 bg-[#090D16] p-3 text-xs">
                    <summary className="cursor-pointer font-mono text-[11px] text-slate-400">
                      View Plain-Text MIME Part ({resolvedPreviewText.length} chars)
                    </summary>
                    <pre className="mt-2 whitespace-pre-wrap text-[11px] text-slate-300 font-mono">
                      {resolvedPreviewText}
                    </pre>
                  </details>
                )}
              </div>
            )}

            {dispatchError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                {dispatchError}
              </div>
            )}

            {/* DISPATCH ACTIONS */}
            <div className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              {/* Test Send */}
              <div className="flex items-center gap-2">
                <input
                  type="email"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="test@example.com"
                  className="w-full sm:w-52 rounded-lg border border-slate-700 bg-[#090D16] px-2.5 py-2 text-xs text-white focus:border-aws-blue focus:outline-none"
                />
                <button
                  type="button"
                  disabled={isSendingTest || isSendingBulk}
                  onClick={handleSendTest}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-aws-blue/50 bg-aws-blue/10 hover:bg-aws-blue/20 px-3 py-2 text-xs font-semibold text-aws-blue transition cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {isSendingTest ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
                  <span>Send Test</span>
                </button>
              </div>

              {/* Bulk Send */}
              <button
                type="button"
                disabled={isSendingBulk || isSendingTest || activeSelectedRecipients.length === 0}
                onClick={handleSendBulk}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-linear-to-r from-aws-orange to-aws-green hover:opacity-95 text-[#090D16] px-5 py-2.5 text-xs font-extrabold transition cursor-pointer disabled:opacity-40 shadow-lg"
              >
                {isSendingBulk ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                <span>
                  {isSendingBulk
                    ? `Sending (${activeSelectedRecipients.length})...`
                    : `Send to ${activeSelectedRecipients.length} Selected Recipient${activeSelectedRecipients.length === 1 ? '' : 's'}`}
                </span>
              </button>
            </div>
          </section>
        </div>

        {/* DISPATCH LOG SUMMARY */}
        {dispatchResult && (
          <section className="rounded-2xl border border-slate-800 bg-[#0E1526] p-4 sm:p-5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-3 flex-wrap">
                <h3 className="text-sm font-bold text-white">Dispatch Results</h3>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-xs font-mono text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Sent: {dispatchResult.sentCount}
                </span>
                {dispatchResult.failedCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 border border-rose-500/30 px-2.5 py-0.5 text-xs font-mono text-rose-300">
                    <XCircle className="h-3.5 w-3.5" />
                    Failed: {dispatchResult.failedCount}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleDownloadLogsCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export Delivery Log CSV</span>
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-800 bg-[#090D16] divide-y divide-slate-800/70 text-xs">
              {dispatchResult.results.map((r) => (
                <div key={r.email} className="px-3.5 py-2 flex items-center justify-between gap-3 flex-wrap">
                  <div className="min-w-0">
                    <span className="font-semibold text-white mr-2">{r.fullName}</span>
                    <span className="text-slate-400">{r.email}</span>
                    {r.ticketId && <span className="ml-2 font-mono text-aws-blue text-[11px]">{r.ticketId}</span>}
                  </div>
                  <div className="font-mono text-[11px]">
                    {r.success ? (
                      <span className="text-emerald-400">Sent · {r.messageId}</span>
                    ) : (
                      <span className="text-rose-400">Failed · {r.error}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
};

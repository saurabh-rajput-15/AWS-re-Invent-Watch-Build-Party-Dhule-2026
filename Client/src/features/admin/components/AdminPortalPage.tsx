import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Search,
  RefreshCw,
  Check,
  X,
  ExternalLink,
  ArrowLeft,
  Users,
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  Download,
  Trash2,
  LogOut,
  Mail,
  Camera,
  QrCode,
  PhoneCall,
  Award,
  MessageSquare,
  Star,
} from 'lucide-react';
import { Attendee, RegistrationStatus } from '../../../types';
import { cleanBuilderAlias } from '../../registration/components/Registration';
import { formatSubmittedDateTime, formatTitleCaseName, getTelHref } from '../../../utils/formatters';
import { AdminFeedbackRecord, AdminService } from '../services/adminService';

interface AdminPortalPageProps {
  onNavigateHome: () => void;
  onNavigateScanner?: () => void;
  onNavigateEmailSender?: () => void;
  token?: string;
  onLogout?: () => void;
}

interface ToastNotification {
  id: number;
  title: string;
  message: string;
  type: 'success' | 'warning' | 'error' | 'info';
  alias?: string;
}

const STORAGE_KEY_ALL = 'aws_reinvent_dhule_all_registrations';

export const AdminPortalPage: React.FC<AdminPortalPageProps> = ({
  onNavigateHome,
  onNavigateScanner,
  onNavigateEmailSender,
  token,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<'registrations' | 'feedback'>('registrations');
  const [allRegistrations, setAllRegistrations] = useState<Attendee[]>([]);
  const [feedbackList, setFeedbackList] = useState<AdminFeedbackRecord[]>([]);
  const [feedbackSearch, setFeedbackSearch] = useState('');
  const [isLoadingFeedback, setIsLoadingFeedback] = useState(false);
  const [adminFilter, setAdminFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastNotification | null>(null);
  const [isSendingTicketId, setIsSendingTicketId] = useState<string | null>(null);

  const showToast = (
    toastData: Omit<ToastNotification, 'id'>,
    duration = 5000
  ) => {
    const id = Date.now();
    setToast({ ...toastData, id });
    setActionFeedback(toastData.message);
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, duration);
  };

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.title = 'Admin Portal · AWS re:Invent Dhule 2026';
    return () => {
      document.title = 'AWS re:Invent Watch & Build Party Dhule';
    };
  }, []);

  // Fetch registrations from Server using token (with fallback to localStorage)
  const loadRegistrations = async () => {
    setIsLoadingData(true);
    if (token) {
      try {
        const remoteRegistrations = await AdminService.getRegistrations(token);
        setAllRegistrations(remoteRegistrations);
        localStorage.setItem(STORAGE_KEY_ALL, JSON.stringify(remoteRegistrations));
        setIsLoadingData(false);
        return;
      } catch (err) {
        console.warn('Could not fetch from server, checking local fallback', err);
      }
    }

    try {
      const stored = localStorage.getItem(STORAGE_KEY_ALL);
      if (stored) {
        setAllRegistrations(JSON.parse(stored));
      }
    } catch (e) {
      console.warn('Could not load registrations from localStorage', e);
    }
    setIsLoadingData(false);
  };

  const loadFeedback = async () => {
    if (!token) return;
    setIsLoadingFeedback(true);
    try {
      const items = await AdminService.getFeedback(token);
      setFeedbackList(items);
    } catch (err) {
      console.warn('Could not fetch feedback from server', err);
    } finally {
      setIsLoadingFeedback(false);
    }
  };

  useEffect(() => {
    loadRegistrations();
    loadFeedback();
  }, [token]);

  const handleUpdateStatus = async (id: string, newStatus: RegistrationStatus) => {
    // If approving, warn if saved status shows missing Builder Center RSVP
    if (newStatus === 'approved') {
      const item = allRegistrations.find((r) => r.id === id);
      if (item?.builderCenterStatus === 'not_registered') {
        if (!window.confirm(`⚠️ WARNING: @${item?.builderId || id} does not have a confirmed event registration on AWS Builder Center.\n\nAre you sure you want to approve this applicant?`)) {
          return;
        }
      }
    }

    // Optimistic local update
    const targetItem = allRegistrations.find((r) => r.id === id);
    const targetAlias = targetItem ? cleanBuilderAlias(targetItem.builderId) : '';

    const updated = allRegistrations.map((r) => {
      if (r.id === id) {
        return {
          ...r,
          status: newStatus,
          reviewedAt: Date.now(),
          reviewedBy: 'Event Organizer (Server Authenticated)',
        };
      }
      return r;
    });
    setAllRegistrations(updated);
    localStorage.setItem(STORAGE_KEY_ALL, JSON.stringify(updated));

    // Server update
    if (token) {
      try {
        const res = await AdminService.updateStatus(token, id, newStatus, 'Event Organizer');
        if (newStatus === 'approved') {
          let toastMessage = `✓ Registration approved for @${targetAlias || id} & QR ticket dispatched.`;

          if (res.awsApproval?.actionTaken === 'approved') {
            toastMessage = `🎉 Registration approved & automatically approved on AWS Builder Center!`;
          } else if (res.awsApproval?.actionTaken === 'already_member') {
            toastMessage = `✓ Approved! @${targetAlias || id} is already an accepted member on AWS Builder Center.`;
          } else if (res.awsApproval?.message) {
            toastMessage = `✓ Approved! Builder Center: ${res.awsApproval.message}`;
          }

          showToast({
            title: 'Builder Center Accepted or Approved',
            message: toastMessage,
            type: 'success',
            alias: targetAlias,
          });
        } else if (newStatus === 'rejected') {
          showToast({
            title: 'Registration Rejected',
            message: `Registration marked as rejected for @${targetAlias || id}.`,
            type: 'info',
            alias: targetAlias,
          });
        } else {
          showToast({
            title: 'Status Reset',
            message: `Registration status reset to pending for @${targetAlias || id}.`,
            type: 'info',
            alias: targetAlias,
          });
        }
      } catch (err: any) {
        console.error('Failed to sync status update with server', err);
        showToast({
          title: 'Update Error',
          message: err.message || 'Failed to sync status update with server',
          type: 'error',
        });
      }
    } else if (newStatus === 'approved') {
      showToast({
        title: 'Builder Center Accepted or Approved',
        message: `✓ Status updated to approved for @${targetAlias || id} (offline mode).`,
        type: 'success',
        alias: targetAlias,
      });
    }

    // Also update single stored attendee if matching
    try {
      const single = localStorage.getItem('aws_reinvent_dhule_attendee');
      if (single) {
        const parsed: Attendee = JSON.parse(single);
        if (parsed.id === id) {
          const updatedAttendee = updated.find((r) => r.id === id);
          if (updatedAttendee) {
            localStorage.setItem('aws_reinvent_dhule_attendee', JSON.stringify(updatedAttendee));
          }
        }
      }
    } catch (e) {
      console.warn('Could not sync single attendee', e);
    }
  };

  const handleDeleteRegistration = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this registration record?')) {
      const updated = allRegistrations.filter((r) => r.id !== id);
      setAllRegistrations(updated);
      localStorage.setItem(STORAGE_KEY_ALL, JSON.stringify(updated));

      if (token) {
        try {
          await AdminService.deleteRegistration(token, id);
        } catch (err) {
          console.error('Failed to delete on server', err);
        }
      }
    }
  };

  const handleResendTicket = async (id: string, email: string) => {
    if (!token) return;
    setIsSendingTicketId(id);
    try {
      await AdminService.resendTicket(token, id);
      showToast({
        title: 'Ticket Dispatched',
        message: `Confirmed ticket with QR code dispatched to ${email}`,
        type: 'success',
      });
    } catch (err: any) {
      showToast({
        title: 'Email Delivery Failed',
        message: err.message || 'Check Brevo credentials or sender settings',
        type: 'error',
      });
    } finally {
      setIsSendingTicketId(null);
    }
  };

  const handleExportCSV = () => {
    const headers = ['ID', 'Full Name', 'Email', 'Phone', 'Builder Alias', 'College', 'Year', 'Why Join', 'Status', 'Registered At'];
    const rows = allRegistrations.map((r) => [
      r.id,
      `"${r.fullName.replace(/"/g, '""')}"`,
      r.email,
      r.phone,
      r.builderId,
      `"${r.college.replace(/"/g, '""')}"`,
      r.year,
      `"${(r.whyJoin || '').replace(/"/g, '""')}"`,
      r.status,
      new Date(r.registeredAt).toISOString(),
    ]);
    const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `aws_reinvent_registrations_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportFeedbackCSV = () => {
    const headers = [
      'Certificate ID',
      'Pass ID',
      'Full Name',
      'Email',
      'Builder ID',
      'College',
      'Overall Rating',
      'Session Rating',
      'Organization Rating',
      'Favorite Part',
      'Key Takeaway',
      'Improvements',
      'Testimonial',
      'Would Recommend',
      'Future Events',
      'Issued At',
    ];
    const rows = feedbackList.map((f) => [
      f.certificateId,
      f.registrationId,
      `"${formatTitleCaseName(f.fullName).replace(/"/g, '""')}"`,
      f.email,
      f.builderId,
      `"${(f.college || '').replace(/"/g, '""')}"`,
      f.overallRating,
      f.sessionRating,
      f.organizationRating,
      `"${(f.favoritePart || '').replace(/"/g, '""')}"`,
      `"${(f.keyTakeaway || '').replace(/"/g, '""')}"`,
      `"${(f.improvements || '').replace(/"/g, '""')}"`,
      `"${(f.testimonial || '').replace(/"/g, '""')}"`,
      f.wouldRecommend ? 'Yes' : 'No',
      f.interestedFutureEvents ? 'Yes' : 'No',
      f.certificateIssuedAt || '',
    ]);
    const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `aws_reinvent_feedback_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredRegistrations = allRegistrations.filter((r) => {
    const matchesFilter = adminFilter === 'all' ? true : r.status === adminFilter;
    const matchesQuery =
      searchQuery.trim() === '' ||
      r.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.builderId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.college.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.phone.includes(searchQuery);
    return matchesFilter && matchesQuery;
  });

  const pendingCount = allRegistrations.filter((r) => r.status === 'pending').length;
  const approvedCount = allRegistrations.filter((r) => r.status === 'approved').length;
  const rejectedCount = allRegistrations.filter((r) => r.status === 'rejected').length;

  const filteredFeedback = feedbackList.filter((f) => {
    const q = feedbackSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      f.fullName.toLowerCase().includes(q) ||
      f.email.toLowerCase().includes(q) ||
      f.builderId.toLowerCase().includes(q) ||
      f.college.toLowerCase().includes(q) ||
      f.certificateId.toLowerCase().includes(q) ||
      f.registrationId.toLowerCase().includes(q) ||
      f.favoritePart.toLowerCase().includes(q) ||
      (f.keyTakeaway || '').toLowerCase().includes(q) ||
      (f.improvements || '').toLowerCase().includes(q) ||
      (f.testimonial || '').toLowerCase().includes(q)
    );
  });

  const avgOverall =
    feedbackList.length > 0
      ? (feedbackList.reduce((sum, f) => sum + Number(f.overallRating || 0), 0) / feedbackList.length).toFixed(1)
      : '—';
  const avgSession =
    feedbackList.length > 0
      ? (feedbackList.reduce((sum, f) => sum + Number(f.sessionRating || 0), 0) / feedbackList.length).toFixed(1)
      : '—';
  const recommendPct =
    feedbackList.length > 0
      ? `${Math.round((feedbackList.filter((f) => f.wouldRecommend).length / feedbackList.length) * 100)}%`
      : '—';

  return (
    <div className="min-h-screen bg-[#090D16] text-[#F3F4F6] selection:bg-aws-purple/30 selection:text-white flex flex-col">
      {/* Top Hairline */}
      <div className="h-0.5 w-full bg-linear-to-r from-aws-blue/70 via-aws-magenta/70 to-aws-green/70" />

      {/* Top Bar */}
      <header className="sticky top-0 z-40 w-full border-b border-white/5 bg-linear-to-r from-[#090D16]/90 via-[#0C1222]/85 to-[#090D16]/90 backdrop-blur-xl shadow-lg shadow-black/20">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={onNavigateHome}
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer group"
            >
              <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1 text-aws-blue" />
              <span>Back to Event</span>
            </button>
            <span className="text-slate-700 hidden sm:inline">|</span>
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-aws-purple/15 border border-aws-purple/30 text-[11px] font-mono font-bold text-aws-purple">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Organizer Portal (/admin)</span>
            </span>
          </div>

          <a href="#home" onClick={onNavigateHome} className="flex items-center shrink-0">
            <img
              src="/AWS_reinvent-dark.png"
              alt="AWS re:Invent Dhule 2026"
              className="h-8 sm:h-9 md:h-10 w-auto object-contain"
            />
          </a>

          <div className="flex items-center gap-2">
            <button
              onClick={onNavigateEmailSender ? onNavigateEmailSender : () => { window.location.href = '/email-sender'; }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-aws-orange/50 bg-aws-orange/10 hover:bg-aws-orange/20 px-3 py-1.5 text-xs font-semibold text-aws-orange transition cursor-pointer"
              title="Open Bulk MIME/HTML Email Sender (/email-sender)"
            >
              <Mail className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Email Sender</span>
            </button>

            <button
              onClick={onNavigateScanner ? onNavigateScanner : () => { window.location.href = '/scanner'; }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-aws-blue/50 bg-aws-blue/10 hover:bg-aws-blue/20 px-3 py-1.5 text-xs font-semibold text-aws-blue transition cursor-pointer"
              title="Open QR Camera Scanner for Reception Check-In (/scanner)"
            >
              <Camera className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">QR Scanner</span>
            </button>

            <button
              onClick={() => {
                loadRegistrations();
                loadFeedback();
              }}
              title="Refresh registrations and feedback from server"
              className="p-1.5 rounded-lg border border-slate-700 bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-700 transition cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${isLoadingData || isLoadingFeedback ? 'animate-spin text-aws-blue' : ''}`} />
            </button>
            {onLogout && (
              <button
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/80 hover:bg-red-500/10 hover:border-red-500/40 hover:text-red-300 px-3.5 py-1.5 text-xs font-semibold text-slate-300 transition cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Lock Session</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Sticky Dock: Mode Tabs, Top Stats Strip & Action Toolbar */}
      <div className="sticky top-16 z-30 w-full border-b border-slate-800/80 bg-[#090D16]/95 backdrop-blur-xl shadow-xl shadow-black/40">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-3 sm:py-4 space-y-3">
          {/* Primary Section Tabs */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="inline-flex rounded-xl bg-slate-900 p-1 border border-slate-800 text-xs">
              <button
                onClick={() => setActiveTab('registrations')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold transition cursor-pointer ${
                  activeTab === 'registrations'
                    ? 'bg-aws-purple text-[#090D16] font-bold shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Registrations ({allRegistrations.length})</span>
              </button>
              <button
                onClick={() => setActiveTab('feedback')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold transition cursor-pointer ${
                  activeTab === 'feedback'
                    ? 'bg-aws-orange text-[#090D16] font-bold shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Feedback &amp; Certificates ({feedbackList.length})</span>
              </button>
            </div>
          </div>

          {activeTab === 'registrations' ? (
            <>
              {/* Top Stats Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4">
                <div className="rounded-xl border border-slate-800 bg-[#0E1526]/90 p-3 sm:p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] sm:text-xs font-mono uppercase text-slate-400">Total Applications</span>
                    <Users className="h-4 w-4 text-aws-blue" />
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-white mt-1 font-mono">
                    {allRegistrations.length}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0E1526]/90 p-3 sm:p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] sm:text-xs font-mono uppercase text-aws-orange">Pending Review</span>
                    <Clock className="h-4 w-4 text-aws-orange" />
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-aws-orange mt-1 font-mono">
                    {pendingCount}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0E1526]/90 p-3 sm:p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] sm:text-xs font-mono uppercase text-aws-green">Approved Passes</span>
                    <CheckCircle2 className="h-4 w-4 text-aws-green" />
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-aws-green mt-1 font-mono">
                    {approvedCount}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0E1526]/90 p-3 sm:p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] sm:text-xs font-mono uppercase text-rose-400">Rejected</span>
                    <XCircle className="h-4 w-4 text-rose-400" />
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-rose-400 mt-1 font-mono">
                    {rejectedCount}
                  </div>
                </div>
              </div>

              {/* Action Toolbar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-[#0E1526]/90 p-3 sm:p-4 rounded-xl border border-slate-800 shadow-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 sm:flex-initial">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                    <input
                      type="text"
                      placeholder="Search applicant, alias, email, college..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="rounded-lg border border-slate-700 bg-[#090D16] pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-aws-purple focus:outline-none w-full sm:w-64"
                    />
                  </div>

                  <div className="flex rounded-lg bg-slate-900 p-0.5 border border-slate-800 text-xs">
                    {(['all', 'pending', 'approved', 'rejected'] as const).map((filter) => (
                      <button
                        key={filter}
                        onClick={() => setAdminFilter(filter)}
                        className={`px-3 py-1 rounded-md capitalize font-medium transition cursor-pointer ${
                          adminFilter === filter
                            ? 'bg-aws-purple text-[#090D16] font-bold shadow-sm'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {filter}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={handleExportCSV}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Feedback Stats Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4">
                <div className="rounded-xl border border-slate-800 bg-[#0E1526]/90 p-3 sm:p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] sm:text-xs font-mono uppercase text-slate-400">Responses &amp; Certs</span>
                    <Award className="h-4 w-4 text-aws-orange" />
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-white mt-1 font-mono">
                    {feedbackList.length}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0E1526]/90 p-3 sm:p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] sm:text-xs font-mono uppercase text-aws-orange">Avg Overall</span>
                    <Star className="h-4 w-4 text-aws-orange" />
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-aws-orange mt-1 font-mono">
                    {avgOverall} / 5
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0E1526]/90 p-3 sm:p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] sm:text-xs font-mono uppercase text-aws-blue">Keynote Rating</span>
                    <Star className="h-4 w-4 text-aws-blue" />
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-aws-blue mt-1 font-mono">
                    {avgSession} / 5
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0E1526]/90 p-3 sm:p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] sm:text-xs font-mono uppercase text-aws-green">Recommend</span>
                    <CheckCircle2 className="h-4 w-4 text-aws-green" />
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-aws-green mt-1 font-mono">
                    {recommendPct}
                  </div>
                </div>
              </div>

              {/* Feedback Toolbar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-[#0E1526]/90 p-3 sm:p-4 rounded-xl border border-slate-800 shadow-sm">
                <div className="relative flex-1 sm:max-w-md">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                  <input
                    type="text"
                    placeholder="Search feedback by name, email, cert ID, takeaway..."
                    value={feedbackSearch}
                    onChange={(e) => setFeedbackSearch(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-[#090D16] pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-aws-orange focus:outline-none w-full"
                  />
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <a
                    href="/feedback"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-aws-orange/40 bg-aws-orange/10 hover:bg-aws-orange/20 px-3 py-1.5 text-xs font-semibold text-aws-orange transition"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open /feedback</span>
                  </a>

                  <button
                    onClick={handleExportFeedbackCSV}
                    disabled={feedbackList.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export Feedback CSV</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <main className="flex-1 pb-12 pt-6">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-4">
          {actionFeedback && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-medium text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-aws-green shrink-0" />
              <span>{actionFeedback}</span>
            </div>
          )}

          {activeTab === 'feedback' ? (
            <div className="rounded-xl border border-slate-800 bg-[#0E1526] overflow-hidden">
              {isLoadingFeedback ? (
                <div className="py-12 text-center text-slate-400 text-sm">
                  Loading submitted feedback responses...
                </div>
              ) : filteredFeedback.length === 0 ? (
                <div className="py-12 text-center text-slate-500 text-sm">
                  {feedbackList.length === 0
                    ? 'No feedback responses have been submitted yet.'
                    : 'No feedback responses match your current search query.'}
                </div>
              ) : (
                <div className="divide-y divide-slate-800/80">
                  {filteredFeedback.map((fb) => (
                    <div key={fb.certificateId} className="p-4 sm:p-5 hover:bg-slate-900/40 transition space-y-3">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-aws-green">{fb.certificateId}</span>
                            <h3 className="text-sm font-semibold text-white">{formatTitleCaseName(fb.fullName)}</h3>
                            <span className="font-mono text-[11px] text-aws-blue">({fb.registrationId})</span>
                            {fb.createdAt && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900/90 border border-slate-800 text-[11px] font-mono text-slate-300">
                                <Clock className="h-3 w-3 text-aws-purple" />
                                <span>{formatSubmittedDateTime(fb.createdAt)}</span>
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span>{fb.email}</span>
                            <span>•</span>
                            <span className="font-mono text-aws-purple">@{fb.builderId}</span>
                            <span>•</span>
                            <span>{fb.college}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-xs font-mono font-bold text-aws-orange">
                            Overall {fb.overallRating}/5
                          </span>
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-aws-blue/15 border border-aws-blue/30 text-xs font-mono font-semibold text-aws-blue">
                            Keynote {fb.sessionRating}/5
                          </span>
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-xs font-mono text-slate-200">
                            Org {fb.organizationRating}/5
                          </span>
                          <a
                            href={`/feedback?cert=${encodeURIComponent(fb.certificateId)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-2.5 py-1 text-xs font-semibold text-emerald-300 transition"
                          >
                            <Award className="h-3.5 w-3.5" />
                            <span>View Cert</span>
                          </a>
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-800/80 bg-[#090D16]/70 p-3 space-y-1.5 text-xs text-slate-300">
                        <p>
                          <strong className="text-white">Highlight:</strong> {fb.favoritePart}
                        </p>
                        {fb.keyTakeaway && (
                          <p>
                            <strong className="text-white">Key Takeaway:</strong> {fb.keyTakeaway}
                          </p>
                        )}
                        {fb.improvements && (
                          <p>
                            <strong className="text-white">Suggestions:</strong> {fb.improvements}
                          </p>
                        )}
                        {fb.testimonial && (
                          <p className="text-amber-200/95">
                            <strong className="text-white">Testimonial:</strong> &ldquo;{fb.testimonial}&rdquo;
                          </p>
                        )}
                        <div className="flex flex-wrap gap-3 pt-1 font-mono text-[11px] text-slate-400">
                          <span>Recommend: <strong className={fb.wouldRecommend ? 'text-aws-green' : 'text-rose-400'}>{fb.wouldRecommend ? 'Yes' : 'No'}</strong></span>
                          <span>Future Workshops: <strong className={fb.interestedFutureEvents ? 'text-aws-green' : 'text-slate-400'}>{fb.interestedFutureEvents ? 'Yes' : 'No'}</strong></span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* Applicant Cards / Table */
            <div className="rounded-xl border border-slate-800 bg-[#0E1526] overflow-hidden">
            {filteredRegistrations.length === 0 ? (
              <div className="py-12 text-center text-slate-500 text-sm">
                No registration records match the current filter or search criteria.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {filteredRegistrations.map((item) => {
                  const cleanAlias = cleanBuilderAlias(item.builderId);

                  return (
                    <div
                      key={item.id}
                      className="p-4 sm:p-5 hover:bg-slate-900/40 transition flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-aws-blue">{item.id}</span>
                          <h3 className="text-sm font-semibold text-white">{item.fullName}</h3>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold uppercase font-mono ${
                              item.status === 'approved'
                                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                : item.status === 'rejected'
                                ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                                : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                            }`}
                          >
                            {item.status}
                          </span>
                          {item.checkedIn && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-aws-green/15 text-aws-green border border-aws-green/30 font-mono">
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Checked In</span>
                            </span>
                          )}
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900/90 border border-slate-800 text-[11px] font-mono text-slate-300"
                            title="Submitted Date & Time"
                          >
                            <Clock className="h-3 w-3 text-aws-purple" />
                            <span>{formatSubmittedDateTime(item.registeredAt)}</span>
                          </span>
                        </div>

                        <div className="text-xs text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                          <a
                            href={`mailto:${item.email}`}
                            className="inline-flex items-center gap-1 hover:text-white transition-colors"
                          >
                            <Mail className="h-3 w-3 text-slate-500" />
                            <span>{item.email}</span>
                          </a>
                          <span className="text-slate-600">·</span>
                          <a
                            href={getTelHref(item.phone)}
                            title={`Call ${item.fullName}`}
                            className="inline-flex items-center gap-1.5 rounded-md bg-aws-green/15 hover:bg-aws-green/25 border border-aws-green/35 px-2.5 py-0.5 text-aws-green hover:text-white font-mono font-semibold transition-colors"
                          >
                            <PhoneCall className="h-3 w-3 shrink-0" />
                            <span>{item.phone}</span>
                          </a>
                          <span className="text-slate-600">·</span>
                          <span>{item.college} ({item.year || 'Student'})</span>
                        </div>

                        {/* Builder Alias & Saved Status */}
                        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                          <span className="text-slate-500">Builder Alias:</span>
                          <a
                            href={`https://builder.aws.com/community/@${cleanAlias}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono font-medium text-aws-blue hover:underline"
                          >
                            <span>@{cleanAlias}</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>

                          {item.builderCenterVerified && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded border border-emerald-500/30">
                              <CheckCircle2 className="h-3 w-3" />
                              <span>✓ Confirmed on AWS Event</span>
                            </span>
                          )}

                          {!item.builderCenterVerified && item.builderCenterStatus === 'not_registered' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded border border-amber-500/30">
                              <AlertTriangle className="h-3 w-3" />
                              <span>Missing Event RSVP</span>
                            </span>
                          )}
                        </div>

                        {item.whyJoin && (
                          <div className="text-xs text-slate-300 pt-1 flex items-start gap-1.5">
                            <span className="text-slate-500 font-medium shrink-0">Goal / Why Join:</span>
                            <span className="text-amber-200/90 italic">"{item.whyJoin}"</span>
                          </div>
                        )}
                      </div>

                      {/* Status Action Controls */}
                      <div className="flex items-center gap-2 shrink-0">
                        {item.status === 'approved' && (
                          <>
                            <a
                              href={`/ticketid=${encodeURIComponent(item.id)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="View digital QR ticket pass in browser (/ticketid=[id])"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer"
                            >
                              <QrCode className="h-3.5 w-3.5 text-aws-green" />
                              <span>Pass</span>
                            </a>

                            <button
                              onClick={() => handleResendTicket(item.id, item.email)}
                              disabled={isSendingTicketId === item.id}
                              title="Resend confirmed QR ticket pass via email"
                              className="inline-flex items-center gap-1 rounded-lg border border-aws-blue/40 bg-aws-blue/10 hover:bg-aws-blue/20 text-aws-blue px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                            >
                              <Mail className={`h-3.5 w-3.5 ${isSendingTicketId === item.id ? 'animate-spin' : ''}`} />
                              <span>{isSendingTicketId === item.id ? 'Sending...' : 'Ticket'}</span>
                            </button>
                          </>
                        )}

                        {item.status !== 'approved' && (
                          <button
                            onClick={() => handleUpdateStatus(item.id, 'approved')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 text-xs font-semibold transition cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Approve</span>
                          </button>
                        )}

                        {item.status !== 'rejected' && (
                          <button
                            onClick={() => handleUpdateStatus(item.id, 'rejected')}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 px-3 py-1.5 text-xs font-semibold transition cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Reject</span>
                          </button>
                        )}

                        {item.status !== 'pending' && (
                          <button
                            onClick={() => handleUpdateStatus(item.id, 'pending')}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1.5 text-xs font-medium transition cursor-pointer"
                          >
                            Reset
                          </button>
                        )}

                        <button
                          onClick={() => handleDeleteRegistration(item.id)}
                          title="Delete registration"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          )}
        </div>
      </main>

      {/* Floating Toast Notification */}
      {toast && (
        <aside
          role="status"
          aria-live="polite"
          className={`fixed top-20 right-4 sm:right-6 z-50 max-w-md w-[calc(100vw-2rem)] sm:w-auto rounded-2xl border p-4 shadow-2xl backdrop-blur-xl text-white flex items-start gap-3.5 transition-all duration-300 animate-in fade-in slide-in-from-top-4 ${
            toast.type === 'error'
              ? 'bg-[#180A0A]/95 border-rose-500/50 shadow-rose-950/40'
              : toast.type === 'warning'
              ? 'bg-[#181108]/95 border-amber-500/50 shadow-amber-950/40'
              : 'bg-[#0E1526]/95 border-emerald-500/50 shadow-emerald-950/40'
          }`}
        >
          <div
            className={`rounded-xl p-2 shrink-0 ${
              toast.type === 'error'
                ? 'bg-rose-500/20 text-rose-400'
                : toast.type === 'warning'
                ? 'bg-amber-500/20 text-amber-400'
                : 'bg-emerald-500/20 text-aws-green'
            }`}
          >
            {toast.type === 'error' ? (
              <XCircle className="h-5 w-5" />
            ) : toast.type === 'warning' ? (
              <AlertTriangle className="h-5 w-5" />
            ) : (
              <CheckCircle2 className="h-5 w-5" />
            )}
          </div>
          <div className="flex-1 min-w-0 pr-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h4
                className={`text-xs font-bold tracking-wide uppercase font-mono ${
                  toast.type === 'error'
                    ? 'text-rose-400'
                    : toast.type === 'warning'
                    ? 'text-amber-400'
                    : 'text-emerald-400'
                }`}
              >
                {toast.title}
              </h4>
              {toast.alias && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800/80 text-slate-300 border border-slate-700">
                  @{toast.alias}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-200 mt-1 leading-relaxed">
              {toast.message}
            </p>
          </div>
          <button
            onClick={() => setToast(null)}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition shrink-0 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" />
          </button>
        </aside>
      )}
    </div>
  );
};


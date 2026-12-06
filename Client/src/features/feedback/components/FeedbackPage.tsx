import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Printer,
  ShieldCheck,
  Sparkles,
  Star,
  Ticket,
} from 'lucide-react';
import { Footer } from '../../../components/Footer';
import { apiUrl } from '../../../utils/api';
import { formatTitleCaseName } from '../../../utils/formatters';
import { CertificateData, generateCertificatePng } from '../utils/certificateGenerator';

interface VerifiedAttendee {
  id: string;
  fullName: string;
  email: string;
  builderId: string;
  college: string;
  checkedInAt?: string;
}

interface FeedbackRecord {
  registrationId: string;
  certificateId: string;
  fullName: string;
  email: string;
  builderId: string;
  college: string;
  overallRating: number;
  sessionRating: number;
  organizationRating: number;
  favoritePart: string;
  certificateIssuedAt: string;
}

interface FeedbackPageProps {
  onBack: () => void;
}

const FAVORITE_OPTIONS = [
  'Multi-Agent Systems Keynote by Abhishek Maurya',
  'Global AWS re:Invent Keynotes',
  'Live Kahoot & Quiz Battles',
  'Community Networking & Builder Peers',
  'Overall Event Atmosphere & Experience',
] as const;

const RATING_LABELS: Record<number, string> = {
  1: 'Needs Work',
  2: 'Fair',
  3: 'Good',
  4: 'Great',
  5: 'Outstanding',
};

const MIN_TEXT_LENGTH = 10;

function CharCountBadge({ value }: { value: string }) {
  const len = value.trim().length;
  const met = len >= MIN_TEXT_LENGTH;
  return (
    <span
      className={`font-mono text-[11px] font-semibold ${
        met ? 'text-emerald-400' : len > 0 ? 'text-aws-orange' : 'text-slate-400'
      }`}
    >
      {met ? `${len} chars · OK` : `${len}/${MIN_TEXT_LENGTH} min chars`}
    </span>
  );
}

function StarRatingInput({
  label,
  helper,
  value,
  onChange,
}: {
  label: string;
  helper?: string;
  value: number;
  onChange: (val: number) => void;
}) {
  const [hovered, setHovered] = useState<number>(0);
  const activeValue = hovered || value;

  return (
    <div className="rounded-xl border border-white/10 bg-[#090D16]/70 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div>
        <p className="text-sm font-semibold text-white">{label}</p>
        {helper && <p className="text-xs text-slate-400 mt-0.5">{helper}</p>}
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-1" role="radiogroup" aria-label={label}>
          {[1, 2, 3, 4, 5].map((star) => {
            const filled = star <= activeValue;
            return (
              <button
                key={star}
                type="button"
                onClick={() => onChange(star)}
                onMouseEnter={() => setHovered(star)}
                onMouseLeave={() => setHovered(0)}
                aria-label={`${star} out of 5 stars`}
                aria-checked={value === star}
                role="radio"
                className="p-1 rounded-lg transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-aws-orange/60 cursor-pointer"
              >
                <Star
                  className={`w-6 h-6 transition-colors ${
                    filled
                      ? 'fill-[#FF9F1C] text-[#FF9F1C]'
                      : 'text-slate-600 hover:text-slate-400'
                  }`}
                />
              </button>
            );
          })}
        </div>
        <span className="min-w-[84px] text-right font-mono text-xs font-semibold text-aws-orange">
          {activeValue}/5 · {RATING_LABELS[activeValue] || ''}
        </span>
      </div>
    </div>
  );
}

export const FeedbackPage: React.FC<FeedbackPageProps> = ({ onBack }) => {
  const [phase, setPhase] = useState<'verify' | 'form' | 'certificate'>('verify');
  const [identifier, setIdentifier] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifyReason, setVerifyReason] = useState<string | null>(null);

  const [attendee, setAttendee] = useState<VerifiedAttendee | null>(null);

  // Form State
  const [overallRating, setOverallRating] = useState<number>(5);
  const [sessionRating, setSessionRating] = useState<number>(5);
  const [organizationRating, setOrganizationRating] = useState<number>(5);
  const [favoriteParts, setFavoriteParts] = useState<string[]>([]);
  const [keyTakeaway, setKeyTakeaway] = useState('');
  const [improvements, setImprovements] = useState('');
  const [testimonial, setTestimonial] = useState('');
  const [wouldRecommend, setWouldRecommend] = useState(true);
  const [interestedFutureEvents, setInterestedFutureEvents] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Certificate State
  const [certificate, setCertificate] = useState<CertificateData | null>(null);
  const [certificateUrl, setCertificateUrl] = useState<string | null>(null);
  const [isGeneratingCert, setIsGeneratingCert] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isPublicLookup, setIsPublicLookup] = useState(false);

  const renderCertificate = async (certData: CertificateData) => {
    const normalized: CertificateData = {
      ...certData,
      fullName: formatTitleCaseName(certData.fullName),
    };
    setCertificate(normalized);
    setPhase('certificate');
    setIsGeneratingCert(true);
    try {
      const pngDataUrl = await generateCertificatePng(normalized);
      setCertificateUrl(pngDataUrl);
    } catch (err) {
      console.error('Failed to generate certificate canvas:', err);
    } finally {
      setIsGeneratingCert(false);
    }
  };

  // Prefill from ?cert=..., ?id=..., ?email=..., or localStorage pass cache
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const certParam = params.get('cert')?.trim();
    const idParam = params.get('id')?.trim() || params.get('email')?.trim();

    if (certParam) {
      setIsPublicLookup(true);
      setIsVerifying(true);
      fetch(apiUrl(`/api/feedback/certificate/${encodeURIComponent(certParam)}`))
        .then(async (res) => {
          const data = await res.json();
          if (!res.ok || !data.success || !data.certificate) {
            throw new Error(data.message || 'Certificate not found.');
          }
          await renderCertificate(data.certificate);
        })
        .catch((err: any) => {
          setIsPublicLookup(false);
          setPhase('verify');
          setVerifyError(err.message || 'Could not locate that Certificate ID.');
        })
        .finally(() => setIsVerifying(false));
      return;
    }

    if (idParam) {
      setIdentifier(idParam);
      return;
    }

    try {
      const cached = localStorage.getItem('aws_reinvent_dhule_attendee');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed?.id) {
          setIdentifier(String(parsed.id));
        } else if (parsed?.email) {
          setIdentifier(String(parsed.email));
        }
      }
    } catch {
      // Ignore invalid JSON in localStorage
    }
  }, []);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = identifier.trim();
    if (!cleaned) {
      setVerifyError('Enter your Pass ID (e.g. riv-26-xxxx) or registered Email address.');
      return;
    }

    setIsVerifying(true);
    setVerifyError(null);
    setVerifyReason(null);

    try {
      const res = await fetch(apiUrl('/api/feedback/verify'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: cleaned }),
      });

      const data = await res.json();

      if (!res.ok || !data.eligible || !data.attendee) {
        setVerifyReason(data.reason || null);
        setVerifyError(
          data.message || 'Could not verify your venue check-in status.'
        );
        return;
      }

      setAttendee(data.attendee);
      setIsPublicLookup(false);

      if (data.alreadySubmitted && data.feedback) {
        const fb: FeedbackRecord = data.feedback;
        await renderCertificate({
          certificateId: fb.certificateId,
          registrationId: fb.registrationId,
          fullName: fb.fullName,
          builderId: fb.builderId,
          college: fb.college,
          issuedAt: fb.certificateIssuedAt,
        });
        return;
      }

      setPhase('form');
    } catch (err: any) {
      setVerifyError(
        err.message || 'Unable to reach verification server. Please try again.'
      );
    } finally {
      setIsVerifying(false);
    }
  };

  const toggleFavoritePart = (option: string) => {
    setFavoriteParts((prev) =>
      prev.includes(option) ? prev.filter((item) => item !== option) : [...prev, option]
    );
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attendee) return;

    if (favoriteParts.length === 0) {
      setSubmitError('Please select at least one highlight from AWS re:Invent Dhule 2026.');
      return;
    }

    const requiredTextFields = [
      { value: keyTakeaway, label: 'Key takeaway' },
      { value: improvements, label: 'Suggestions / improvements' },
      { value: testimonial, label: 'Shoutout / testimonial' },
    ];
    for (const field of requiredTextFields) {
      if (field.value.trim().length < MIN_TEXT_LENGTH) {
        setSubmitError(
          `${field.label} must be filled with at least ${MIN_TEXT_LENGTH} characters.`
        );
        return;
      }
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const res = await fetch(apiUrl('/api/feedback'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: attendee.id,
          overallRating,
          sessionRating,
          organizationRating,
          favoriteParts,
          favoritePart: favoriteParts.join(', '),
          keyTakeaway: keyTakeaway.trim(),
          improvements: improvements.trim(),
          testimonial: testimonial.trim(),
          wouldRecommend,
          interestedFutureEvents,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success || !data.feedback) {
        throw new Error(data.message || 'Failed to submit feedback.');
      }

      const fb: FeedbackRecord = data.feedback;
      await renderCertificate({
        certificateId: fb.certificateId,
        registrationId: fb.registrationId,
        fullName: fb.fullName,
        builderId: fb.builderId,
        college: fb.college,
        issuedAt: fb.certificateIssuedAt,
      });

      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setSubmitError(err.message || 'Could not save your feedback. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyShareLink = async () => {
    if (!certificate) return;
    const shareUrl = `${window.location.origin}/feedback?cert=${encodeURIComponent(
      certificate.certificateId
    )}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      window.prompt('Copy your verified certificate link:', shareUrl);
    }
  };

  const handleReset = () => {
    window.history.replaceState({}, '', '/feedback');
    setPhase('verify');
    setAttendee(null);
    setCertificate(null);
    setCertificateUrl(null);
    setIsPublicLookup(false);
    setVerifyError(null);
    setVerifyReason(null);
    setSubmitError(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#090D16] text-white selection:bg-aws-purple/30 print:min-h-0 print:h-auto print:block print:bg-black">
      {/* Top Accent Hairline */}
      <div className="print:hidden h-0.5 w-full bg-linear-to-r from-aws-blue/70 via-aws-magenta/70 to-aws-green/70" />

      {/* Top Bar */}
      <header className="print:hidden sticky top-0 z-40 w-full border-b border-white/10 bg-linear-to-r from-[#090D16]/95 via-[#0C1222]/90 to-[#090D16]/95 backdrop-blur-xl shadow-lg shadow-black/20">
        <div className="mx-auto grid h-20 max-w-7xl grid-cols-3 items-center gap-2 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-start">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onBack();
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white group"
            >
              <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5 text-aws-blue" />
              <span className="sm:hidden">Home</span>
              <span className="hidden sm:inline">Back to Event</span>
            </a>
          </div>

          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onBack();
            }}
            className="flex items-center justify-center shrink-0"
          >
            <img
              src="/AWS_reinvent-dark.png"
              alt="AWS re:Invent Dhule 2026"
              width={783}
              height={281}
              className="h-9 sm:h-11 md:h-13 w-auto object-contain"
            />
          </a>

          <div className="flex items-center justify-end gap-2.5">
            <span className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-aws-orange/30 bg-aws-orange/10 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-aws-orange whitespace-nowrap">
              <Award className="h-3.5 w-3.5" />
              Feedback &amp; Certificate
            </span>
            <a
              href="/ticket"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap"
            >
              <Ticket className="h-3.5 w-3.5 text-aws-blue" />
              <span className="sm:hidden">Pass ID</span>
              <span className="hidden sm:inline">Find Pass ID</span>
            </a>
          </div>
        </div>
      </header>

      <main className="flex-1 py-10 sm:py-14 px-4 sm:px-6 lg:px-8 print:m-0 print:p-0">
        <div className="mx-auto max-w-4xl print:max-w-none print:m-0 print:p-0">
          {/* Header Intro */}
          {phase !== 'certificate' && (
            <div className="print:hidden text-center mb-8 sm:mb-10">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-aws-blue">
                AWS re:Invent Watch &amp; Build Party Dhule 2026
              </p>
              <h1 className="mt-2 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                Share Your{' '}
                <span className="bg-gradient-to-r from-[#3FB1FF] via-[#FF57E8] to-[#FF9F1C] bg-clip-text text-transparent">
                  Event Feedback
                </span>
              </h1>
              <p className="mt-3 mx-auto max-w-2xl text-sm sm:text-base text-slate-300">
                Help AWS Student Builder Group Dhule make upcoming community events even better.
                Checked-in attendees unlock their verified Certificate of Participation immediately after submitting.
              </p>
            </div>
          )}

          {/* PHASE 1: VERIFY VENUE CHECK-IN */}
          {phase === 'verify' && (
            <div className="print:hidden rounded-2xl border border-white/10 bg-[#0E131D] p-6 sm:p-8 shadow-2xl">
              <div className="flex items-start gap-3 rounded-xl border border-aws-blue/20 bg-aws-blue/5 p-4 mb-6">
                <ShieldCheck className="h-5 w-5 text-aws-blue shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  <strong className="text-white">Checked-In Attendees Only:</strong>{' '}
                  Enter your Pass ID (for example <code className="font-mono text-aws-blue">riv-26-XXXX</code>) or the email you registered with to verify attendance at Hotel Anand Regency Riverfront.
                </div>
              </div>

              <form onSubmit={handleVerify} className="space-y-4">
                <div>
                  <label
                    htmlFor="feedback-identifier"
                    className="block text-sm font-medium text-slate-200 mb-2"
                  >
                    Pass ID or Registered Email
                  </label>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      id="feedback-identifier"
                      type="text"
                      value={identifier}
                      onChange={(e) => {
                        setIdentifier(e.target.value);
                        if (verifyError) setVerifyError(null);
                      }}
                      placeholder="e.g. riv-26-8421 or yourname@gmail.com"
                      autoComplete="email"
                      className="flex-1 rounded-xl border border-white/15 bg-[#090D16] px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-aws-blue focus:outline-none focus:ring-2 focus:ring-aws-blue/25"
                    />
                    <button
                      type="submit"
                      disabled={isVerifying}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF9900] to-[#FF9F1C] px-6 py-3 text-sm font-bold text-[#090D16] transition-all hover:brightness-105 disabled:opacity-60 cursor-pointer shrink-0"
                    >
                      {isVerifying ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Verifying...
                        </>
                      ) : (
                        <>
                          Verify Check-In
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {verifyError && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 flex items-start gap-3">
                    <AlertCircle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
                    <div className="text-sm text-rose-200 space-y-1.5">
                      <p>{verifyError}</p>
                      {verifyReason === 'not_found' && (
                        <p className="text-xs text-rose-300/90">
                          Forgot your Pass ID?{' '}
                          <a href="/ticket" className="underline font-semibold text-white hover:text-aws-blue">
                            Look up your ticket pass
                          </a>{' '}
                          with your registered email.
                        </p>
                      )}
                      {verifyReason === 'not_checked_in' && (
                        <p className="text-xs text-rose-300/90">
                          If you attended the event on 04 Dec 2026 and your QR was not scanned at the desk, reach out to{' '}
                          <a href="mailto:info@reinvent.awssbgdhule.in" className="underline font-semibold text-white">
                            info@reinvent.awssbgdhule.in
                          </a>{' '}
                          with your Pass ID.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </form>
            </div>
          )}

          {/* PHASE 2: FEEDBACK FORM */}
          {phase === 'form' && attendee && (
            <form
              onSubmit={handleSubmitFeedback}
              className="print:hidden rounded-2xl border border-white/10 bg-[#0E131D] p-6 sm:p-8 shadow-2xl space-y-6"
            >
              {/* Verified Identity Banner */}
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-bold text-white">
                      {formatTitleCaseName(attendee.fullName)}{' '}
                      <span className="font-mono text-xs font-normal text-emerald-300">
                        (@{attendee.builderId})
                      </span>
                    </p>
                    <p className="text-xs text-slate-300 mt-0.5">
                      {attendee.college} · Pass <span className="font-mono">{attendee.id}</span> · Venue Check-In Verified
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  className="self-start sm:self-center text-xs font-medium text-slate-300 underline hover:text-white cursor-pointer"
                >
                  Use different Pass ID
                </button>
              </div>

              {/* Ratings */}
              <div className="space-y-3">
                <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-aws-orange" />
                  Rate Your Experience
                </h2>
                <StarRatingInput
                  label="Overall Event Experience"
                  helper="Atmosphere, keynote screenings & community vibe"
                  value={overallRating}
                  onChange={setOverallRating}
                />
                <StarRatingInput
                  label="Technical Session by Abhishek Maurya"
                  helper="From Single Agent to Multi-Agent Systems on AWS"
                  value={sessionRating}
                  onChange={setSessionRating}
                />
                <StarRatingInput
                  label="Organization, Venue & Hospitality"
                  helper="Check-in experience, Symphony Hall & buffet lunch"
                  value={organizationRating}
                  onChange={setOrganizationRating}
                />
              </div>

              {/* Favorite Parts (Multiple Select) */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <p className="text-sm font-semibold text-white">
                    What were your highlights of AWS re:Invent Dhule 2026?{' '}
                    <span className="text-aws-orange">*</span>
                  </p>
                  <span className="font-mono text-[11px] text-slate-400">
                    Select all that apply ({favoriteParts.length} selected)
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {FAVORITE_OPTIONS.map((option) => {
                    const selected = favoriteParts.includes(option);
                    return (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleFavoritePart(option)}
                        className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                          selected
                            ? 'border-aws-blue bg-aws-blue/15 text-white shadow-[0_0_16px_rgba(63,177,255,0.2)]'
                            : 'border-white/10 bg-[#090D16] text-slate-300 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        <span
                          className={`inline-flex h-4 w-4 items-center justify-center rounded border text-[10px] ${
                            selected
                              ? 'border-aws-blue bg-aws-blue text-[#090D16]'
                              : 'border-slate-600 bg-transparent'
                          }`}
                        >
                          {selected && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>
                        <span>{option}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Open Text Responses (All Required, Min 10 Chars) */}
              <div className="grid grid-cols-1 gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="keyTakeaway" className="block text-sm font-medium text-slate-200">
                      One key takeaway or AWS service you plan to explore next{' '}
                      <span className="text-aws-orange">*</span>
                    </label>
                    <CharCountBadge value={keyTakeaway} />
                  </div>
                  <input
                    id="keyTakeaway"
                    type="text"
                    required
                    minLength={MIN_TEXT_LENGTH}
                    maxLength={500}
                    value={keyTakeaway}
                    onChange={(e) => setKeyTakeaway(e.target.value)}
                    placeholder="Minimum 10 characters — e.g. Building multi-agent workflows with Amazon Bedrock..."
                    className="w-full rounded-xl border border-white/15 bg-[#090D16] px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-aws-blue focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="improvements" className="block text-sm font-medium text-slate-200">
                      Suggestions or topics you want at our next AWS Dhule meetup{' '}
                      <span className="text-aws-orange">*</span>
                    </label>
                    <CharCountBadge value={improvements} />
                  </div>
                  <textarea
                    id="improvements"
                    rows={3}
                    required
                    minLength={MIN_TEXT_LENGTH}
                    maxLength={800}
                    value={improvements}
                    onChange={(e) => setImprovements(e.target.value)}
                    placeholder="Minimum 10 characters — hands-on workshops, serverless labs, career panels, timings..."
                    className="w-full rounded-xl border border-white/15 bg-[#090D16] px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-aws-blue focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="testimonial" className="block text-sm font-medium text-slate-200">
                      Shoutout or testimonial for AWS SBG Dhule{' '}
                      <span className="text-aws-orange">*</span>
                    </label>
                    <CharCountBadge value={testimonial} />
                  </div>
                  <textarea
                    id="testimonial"
                    rows={2}
                    required
                    minLength={MIN_TEXT_LENGTH}
                    maxLength={600}
                    value={testimonial}
                    onChange={(e) => setTestimonial(e.target.value)}
                    placeholder="Minimum 10 characters — share a quote about your experience..."
                    className="w-full rounded-xl border border-white/15 bg-[#090D16] px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-aws-blue focus:outline-none"
                  />
                </div>
              </div>

              {/* Checkboxes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <label className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#090D16]/70 px-4 py-3 text-xs sm:text-sm text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wouldRecommend}
                    onChange={(e) => setWouldRecommend(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#FF9F1C]"
                  />
                  I would recommend AWS SBG Dhule events to peers
                </label>
                <label className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#090D16]/70 px-4 py-3 text-xs sm:text-sm text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={interestedFutureEvents}
                    onChange={(e) => setInterestedFutureEvents(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#05E08A]"
                  />
                  Notify me about future hands-on AWS workshops
                </label>
              </div>

              {submitError && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-sm text-rose-200 flex items-center gap-2.5">
                  <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-white/10">
                <p className="text-xs text-slate-400">
                  Clicking submit records your feedback and immediately unlocks your certificate.
                </p>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#3FB1FF] via-[#AB5CFF] to-[#FF57E8] px-7 py-3 text-sm font-bold text-white shadow-lg transition-transform hover:scale-[1.02] disabled:opacity-60 cursor-pointer shrink-0"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating Certificate...
                    </>
                  ) : (
                    <>
                      Submit &amp; Unlock Certificate
                      <Award className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* PHASE 3: UNLOCKED CERTIFICATE */}
          {phase === 'certificate' && certificate && (
            <div className="space-y-6">
              {/* Celebration & Action Bar */}
              <div className="print:hidden rounded-2xl border border-emerald-500/30 bg-[#0E131D] p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {isPublicLookup ? 'Verified Official Credential' : 'Certificate Unlocked'}
                  </div>
                  <h1 className="mt-2 font-display text-2xl sm:text-3xl font-extrabold text-white">
                    {certificate.fullName}
                  </h1>
                  <p className="mt-1 font-mono text-xs text-slate-400">
                    ID: <span className="text-aws-blue">{certificate.certificateId}</span> · Pass{' '}
                    <span>{certificate.registrationId}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {certificateUrl && (
                    <a
                      href={certificateUrl}
                      download={`${certificate.certificateId}.png`}
                      className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF9900] to-[#FF9F1C] px-5 py-2.5 text-xs sm:text-sm font-bold text-[#090D16] shadow-md transition-transform hover:scale-[1.02]"
                    >
                      <Download className="h-4 w-4" />
                      Download PNG
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-white/10 cursor-pointer"
                  >
                    <Printer className="h-4 w-4" />
                    Save PDF
                  </button>
                  <a
                    href={`/certificate.html?name=${encodeURIComponent(
                      certificate.fullName
                    )}&college=${encodeURIComponent(
                      certificate.college || ''
                    )}&builder=${encodeURIComponent(
                      certificate.builderId || ''
                    )}&cert=${encodeURIComponent(
                      certificate.certificateId
                    )}&id=${encodeURIComponent(
                      certificate.registrationId
                    )}&date=${encodeURIComponent(
                      (() => {
                        try {
                          const d = new Date(certificate.issuedAt);
                          return Number.isNaN(d.getTime())
                            ? '04 December 2026'
                            : d.toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'long',
                                year: 'numeric',
                              });
                        } catch {
                          return '04 December 2026';
                        }
                      })()
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-white/10"
                  >
                    HTML View
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-white/10 cursor-pointer"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-400" />
                        Copied Link
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        Verification Link
                      </>
                    )}
                  </button>
                  <a
                    href={`https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME&name=${encodeURIComponent(
                      'AWS re:Invent Watch & Build Party Dhule 2026'
                    )}&organizationName=${encodeURIComponent(
                      'AWS Student Builder Group Dhule'
                    )}&issueYear=2026&issueMonth=12&certId=${encodeURIComponent(
                      certificate.certificateId
                    )}&certUrl=${encodeURIComponent(
                      `${window.location.origin}/feedback?cert=${certificate.certificateId}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-aws-blue/30 bg-aws-blue/10 px-4 py-2.5 text-xs sm:text-sm font-semibold text-aws-blue transition-colors hover:bg-aws-blue/20"
                  >
                    Add to LinkedIn
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>

              {/* Rendered High-Res  Certificate Preview */}
              <div className="rounded-2xl border border-white/10 bg-black p-2 sm:p-4 shadow-2xl print:border-none print:bg-transparent print:p-0 print:shadow-none">
                {isGeneratingCert || !certificateUrl ? (
                  <div className="flex flex-col items-center justify-center py-28 text-slate-400 gap-3">
                    <Loader2 className="h-8 w-8 animate-spin text-aws-orange" />
                    <p className="font-mono text-xs uppercase tracking-wider">
                      Rendering 4K Certificate (4000×2828)...
                    </p>
                  </div>
                ) : (
                  <img
                    src={certificateUrl}
                    alt={`Official AWS re:Invent Dhule 2026 Certificate for ${certificate.fullName}`}
                    className="w-full h-auto rounded-xl block print:fixed print:inset-0 print:w-[297mm] print:h-[210mm] print:max-w-none print:max-h-none print:object-contain print:rounded-none print:bg-black"
                  />
                )}
              </div>

              <div className="print:hidden flex items-center justify-between text-xs text-slate-400 pt-2">
                <button
                  type="button"
                  onClick={handleReset}
                  className="underline hover:text-white cursor-pointer"
                >
                  Check or submit for another attendee
                </button>
                <a href="/" className="underline hover:text-white">
                  Back to Event Homepage
                </a>
              </div>
            </div>
          )}
        </div>
      </main>

      <div className="print:hidden">
        <Footer />
      </div>
    </div>
  );
};

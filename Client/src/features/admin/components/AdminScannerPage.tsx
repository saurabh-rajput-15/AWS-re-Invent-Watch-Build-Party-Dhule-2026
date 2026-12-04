import React, { useState, useEffect, useRef } from 'react';
import {
  Camera,
  QrCode,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  ArrowLeft,
  KeyRound,
  Lock,
  Volume2,
  VolumeX,
  FlipHorizontal,
  Search,
  UserCheck,
  Users,
  Clock,
  Zap,
  ZapOff,
  ExternalLink,
  X,
  HelpCircle,
} from 'lucide-react';
import jsQR from 'jsqr';
import { Attendee } from '../../../types';
import { apiUrl, FRONTEND_URL } from '../../../utils/api';
import { formatSubmittedDateTime } from '../../../utils/formatters';

interface AdminScannerPageProps {
  onNavigateHome: () => void;
  onNavigateAdminPortal?: () => void;
}

// Robust Ticket ID Extractor from any format (raw ID, URL, JSON, QR payload)
export const extractCleanTicketId = (raw: string): string => {
  if (!raw) return '';
  let str = raw.trim().replace(/^["']|["']$/g, '');

  // 1. If scanned content is JSON e.g. {"id": "riv-26-9932"}
  if (str.startsWith('{') && str.endsWith('}')) {
    try {
      const obj = JSON.parse(str);
      const extracted = obj.id || obj.ticketId || obj.ticket_id || obj.ticket;
      if (extracted) str = String(extracted).trim();
    } catch {}
  }

  // 2. Direct regex for new format riv-26-XXXX (case-insensitive)
  const rivMatch = str.match(/(riv-26-[a-zA-Z0-9]+)/i);
  if (rivMatch && rivMatch[1]) {
    return rivMatch[1].toLowerCase();
  }

  // 3. Direct regex for legacy format DHU-XXXX (case-insensitive)
  const dhuMatch = str.match(/(DHU-[a-zA-Z0-9]+)/i);
  if (dhuMatch && dhuMatch[1]) {
    return dhuMatch[1].toUpperCase();
  }

  // 4. Look for ticketid= in path or query
  if (/ticketid[=/]/i.test(str)) {
    const m = str.match(/ticketid[=/]([a-zA-Z0-9_-]+)/i);
    if (m && m[1]) return m[1].toLowerCase();
  }

  // 5. Look for /ticket/ in URL path
  if (/\/ticket\/([a-zA-Z0-9_-]+)/i.test(str)) {
    const m = str.match(/\/ticket\/([a-zA-Z0-9_-]+)/i);
    if (m && m[1]) return m[1].toLowerCase();
  }

  // 6. Look for verify= parameter in URL
  if (/verify=([a-zA-Z0-9_-]+)/i.test(str)) {
    const m = str.match(/verify=([a-zA-Z0-9_-]+)/i);
    if (m && m[1]) return m[1].toLowerCase();
  }

  // 7. General search param parsing
  if (str.includes('?')) {
    try {
      const url = new URL(str, FRONTEND_URL || 'https://reinvent.awssbgdhule.in');
      const param = url.searchParams.get('ticketid') || url.searchParams.get('ticket') || url.searchParams.get('id');
      if (param) return param.trim().toLowerCase();
    } catch {}
  }

  return str.trim();
};

export const AdminScannerPage: React.FC<AdminScannerPageProps> = ({ onNavigateHome, onNavigateAdminPortal }) => {
  // Authentication State (Supports SCANNER_KEY or ADMIN_KEY from Server .env)
  const [token, setToken] = useState<string | null>(() => {
    return localStorage.getItem('aws_reinvent_admin_token') || null;
  });
  const [userRole, setUserRole] = useState<'admin' | 'scanner'>(() => {
    return (localStorage.getItem('aws_reinvent_scanner_role') as 'admin' | 'scanner') || 'scanner';
  });
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  // Scanner State
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [manualTicketInput, setManualTicketInput] = useState('');
  const [nameSearchResults, setNameSearchResults] = useState<Attendee[]>([]);
  const [isSearchingByName, setIsSearchingByName] = useState(false);
  const [nameSearchError, setNameSearchError] = useState<string | null>(null);
  const [hasSearchedByName, setHasSearchedByName] = useState(false);

  // Scan & Confirmation State
  const [isProcessing, setIsProcessing] = useState(false);
  const [isConfirmingCheckIn, setIsConfirmingCheckIn] = useState(false);
  const [pendingConfirmation, setPendingConfirmation] = useState<{
    ticketId: string;
    attendee: Attendee;
  } | null>(null);

  // Scan Result State
  const [lastScannedResult, setLastScannedResult] = useState<{
    success: boolean;
    alreadyCheckedIn?: boolean;
    message: string;
    attendee?: Attendee;
    scannedAt?: string;
  } | null>(null);

  // Live Database Check-In Counts & Enlisted Attendees
  const [checkInCounts, setCheckInCounts] = useState<{
    checkedIn: number;
    approved: number;
    remaining: number;
    pendingApproval: number;
  }>({ checkedIn: 0, approved: 0, remaining: 0, pendingApproval: 0 });
  const [checkedInList, setCheckedInList] = useState<Attendee[]>([]);
  const [pendingEntryList, setPendingEntryList] = useState<Attendee[]>([]);
  const [pendingApprovalList, setPendingApprovalList] = useState<Attendee[]>([]);
  const [rosterTab, setRosterTab] = useState<'checkedIn' | 'pendingEntry' | 'pendingApproval'>('checkedIn');
  const [isLoadingCheckIns, setIsLoadingCheckIns] = useState(false);
  const [checkInSearch, setCheckInSearch] = useState('');
  const [checkInSyncError, setCheckInSyncError] = useState<string | null>(null);

  // Fetch all checked-in & pending attendees + live counts across all scanners
  const fetchCheckInRoster = async (silent = false) => {
    if (!token) return;
    if (!silent) setIsLoadingCheckIns(true);

    try {
      let res = await fetch(apiUrl('/api/admin/checkins'), {
        headers: { Authorization: `Bearer ${token}` },
      });

      // Fallback for admins if backend hasn't restarted yet with updated /checkins
      if (res.status === 404 && userRole === 'admin') {
        const fallbackRes = await fetch(apiUrl('/api/admin/registrations'), {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (fallbackRes.ok) {
          const fallbackData = await fallbackRes.json();
          const all: Attendee[] = fallbackData?.registrations || [];
          const approved = all.filter((r) => r.status === 'approved').length;
          const checkedIn = all
            .filter((r) => Boolean(r.checkedIn))
            .sort((a, b) => (b.checkedInAt || b.registeredAt || 0) - (a.checkedInAt || a.registeredAt || 0));
          const pendingEntry = all
            .filter((r) => r.status === 'approved' && !r.checkedIn)
            .sort((a, b) => a.fullName.localeCompare(b.fullName));
          const pendingApproval = all
            .filter((r) => r.status === 'pending')
            .sort((a, b) => (b.registeredAt || 0) - (a.registeredAt || 0));

          setCheckInCounts({
            checkedIn: checkedIn.length,
            approved,
            remaining: Math.max(0, approved - checkedIn.length),
            pendingApproval: pendingApproval.length,
          });
          setCheckedInList(checkedIn);
          setPendingEntryList(pendingEntry);
          setPendingApprovalList(pendingApproval);
          setCheckInSyncError(null);
          return;
        }
      }

      if (res.status === 401) {
        localStorage.removeItem('aws_reinvent_admin_token');
        localStorage.removeItem('aws_reinvent_scanner_role');
        setToken(null);
        return;
      }

      const data = await res.json();
      if (res.ok && data?.success) {
        const nextCheckedIn: Attendee[] = Array.isArray(data.checkins) ? data.checkins : [];
        const nextPendingEntry: Attendee[] = Array.isArray(data.pendingEntry) ? data.pendingEntry : [];
        const nextPendingApproval: Attendee[] = Array.isArray(data.pendingApproval) ? data.pendingApproval : [];
        setCheckInCounts({
          checkedIn: data.counts?.checkedIn ?? nextCheckedIn.length,
          approved: data.counts?.approved ?? 0,
          remaining: data.counts?.remaining ?? nextPendingEntry.length,
          pendingApproval: data.counts?.pendingApproval ?? nextPendingApproval.length,
        });
        setCheckedInList(nextCheckedIn);
        setPendingEntryList(nextPendingEntry);
        setPendingApprovalList(nextPendingApproval);
        setCheckInSyncError(null);
      } else if (!silent) {
        setCheckInSyncError(data?.message || 'Unable to load check-in list.');
      }
    } catch (err: any) {
      if (!silent) {
        setCheckInSyncError(`Sync warning: ${err.message}`);
      }
    } finally {
      if (!silent) setIsLoadingCheckIns(false);
    }
  };

  // DOM Refs
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameId = useRef<number | null>(null);
  const lastScannedTime = useRef<number>(0);
  const lastScannedCode = useRef<string>('');

  // Increased Haptic Feedback for physical phones & handheld scanners
  const triggerHaptic = (pattern: 'scan' | 'confirm_success' | 'warning' | 'error' | 'cancel') => {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        switch (pattern) {
          case 'scan':
            // High-intensity double pulse when camera detects QR
            navigator.vibrate([180, 70, 180]);
            break;
          case 'confirm_success':
            // Strong rhythmic celebratory pattern on confirmed check-in
            navigator.vibrate([250, 90, 250, 90, 350]);
            break;
          case 'warning':
            // Distinct warning triple pulse
            navigator.vibrate([150, 80, 150, 80, 150]);
            break;
          case 'error':
            // Long heavy buzz for rejected/invalid
            navigator.vibrate([400, 150, 400]);
            break;
          case 'cancel':
            navigator.vibrate(80);
            break;
        }
      } catch {}
    }
  };

  // Web Audio Synth for Check-In Sounds
  const playBeep = (type: 'success' | 'warning' | 'error') => {
    if (!soundEnabled || typeof window === 'undefined') return;
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      const audioCtx = new AudioContextClass();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (type === 'success') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(880, audioCtx.currentTime); // A5
        osc.frequency.exponentialRampToValueAtTime(1320, audioCtx.currentTime + 0.15); // E6
        gain.gain.setValueAtTime(0.35, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.28);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.28);
      } else if (type === 'warning') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(550, audioCtx.currentTime);
        gain.gain.setValueAtTime(0.25, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.3);
      } else {
        osc.type = 'square';
        osc.frequency.setValueAtTime(220, audioCtx.currentTime);
        gain.gain.setValueAtTime(0.35, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.35);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.35);
      }
    } catch {}
  };

  // Handle Passcode Login (Validates SCANNER_KEY or ADMIN_KEY)
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcode.trim()) return;

    setIsAuthenticating(true);
    setAuthError('');

    try {
      const res = await fetch(apiUrl('/api/admin/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: passcode.trim() }),
      });
      const data = await res.json();
      if (res.ok && data?.token) {
        setToken(data.token);
        setUserRole(data.role || 'scanner');
        localStorage.setItem('aws_reinvent_admin_token', data.token);
        localStorage.setItem('aws_reinvent_scanner_role', data.role || 'scanner');
      } else {
        setAuthError(data?.message || 'Invalid passcode. Access denied.');
      }
    } catch (err: any) {
      setAuthError(`Connection error: ${err.message}`);
    } finally {
      setIsAuthenticating(false);
    }
  };

  // QR Scan Lookup (Fetches attendee details and prompts confirmation)
  const handleScanDetected = async (rawCode: string) => {
    if (!token || isProcessing || pendingConfirmation) return;

    const ticketId = extractCleanTicketId(rawCode);
    if (!ticketId) return;

    // Rate-limit identical scan triggers within 2 seconds
    const now = Date.now();
    if (ticketId === lastScannedCode.current && now - lastScannedTime.current < 2000) {
      return;
    }
    lastScannedTime.current = now;
    lastScannedCode.current = ticketId;

    // Trigger immediate strong haptic feedback on scan
    triggerHaptic('scan');

    setIsProcessing(true);

    try {
      // Look up ticket details
      const res = await fetch(apiUrl(`/api/admin/ticket/${encodeURIComponent(ticketId)}`), {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();
      const currentTimeStr = new Date().toLocaleTimeString();

      if (res.ok && data?.success) {
        if (data.canCheckIn && data.attendee) {
          // Open Confirmation Dialog: ask volunteer Yes / No
          setPendingConfirmation({
            ticketId: data.attendee.id,
            attendee: data.attendee,
          });
        } else if (data.alreadyCheckedIn) {
          triggerHaptic('warning');
          playBeep('warning');
          setLastScannedResult({
            success: true,
            alreadyCheckedIn: true,
            message: data.message,
            attendee: data.attendee,
            scannedAt: currentTimeStr,
          });
          fetchCheckInRoster(true);
        }
      } else {
        triggerHaptic('error');
        playBeep('error');
        setLastScannedResult({
          success: false,
          message: data?.message || `Pass #${ticketId} is not approved or invalid.`,
          attendee: data?.attendee,
          scannedAt: currentTimeStr,
        });
      }
    } catch (err: any) {
      triggerHaptic('error');
      playBeep('error');
      setLastScannedResult({
        success: false,
        message: `Network error verifying pass: ${err.message}`,
        scannedAt: new Date().toLocaleTimeString(),
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // Confirm Check-In (Volunteer taps YES)
  const handleConfirmCheckIn = async () => {
    if (!pendingConfirmation || isConfirmingCheckIn || !token) return;

    const { ticketId, attendee } = pendingConfirmation;
    setIsConfirmingCheckIn(true);

    try {
      const res = await fetch(apiUrl('/api/admin/checkin'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ticketId }),
      });

      const data = await res.json();
      const currentTimeStr = new Date().toLocaleTimeString();

      if (res.ok && data?.success) {
        // High-intensity celebratory haptic & audio
        triggerHaptic('confirm_success');
        playBeep('success');

        const updatedAttendee: Attendee = data.attendee || attendee;
        setLastScannedResult({
          success: true,
          alreadyCheckedIn: false,
          message: data.message || `Checked in successfully! Welcome, ${attendee.fullName}!`,
          attendee: updatedAttendee,
          scannedAt: currentTimeStr,
        });

        // Optimistically move from pending entry -> checked in immediately, then sync DB totals
        const confirmedRecord: Attendee = {
          ...updatedAttendee,
          checkedIn: true,
          checkedInAt: updatedAttendee.checkedInAt || Date.now(),
        };
        setPendingEntryList((prev) => prev.filter((item) => item.id !== confirmedRecord.id));
        setCheckedInList((prev) => {
          if (prev.some((item) => item.id === confirmedRecord.id)) return prev;
          const next = [confirmedRecord, ...prev];
          setCheckInCounts((counts) => ({
            ...counts,
            checkedIn: Math.max(counts.checkedIn + 1, next.length),
            remaining: counts.approved > 0 ? Math.max(0, counts.approved - Math.max(counts.checkedIn + 1, next.length)) : 0,
          }));
          return next;
        });
        fetchCheckInRoster(true);
        setNameSearchResults((prev) =>
          prev.map((item) =>
            item.id === updatedAttendee.id
              ? { ...item, checkedIn: true, checkedInAt: updatedAttendee.checkedInAt || Date.now() }
              : item
          )
        );

        setPendingConfirmation(null);
      } else {
        triggerHaptic('error');
        playBeep('error');
        setLastScannedResult({
          success: false,
          message: data?.message || 'Check-in failed.',
          attendee,
          scannedAt: currentTimeStr,
        });
        setPendingConfirmation(null);
      }
    } catch (err: any) {
      triggerHaptic('error');
      playBeep('error');
      setLastScannedResult({
        success: false,
        message: `Network error checking in: ${err.message}`,
        attendee,
        scannedAt: new Date().toLocaleTimeString(),
      });
      setPendingConfirmation(null);
    } finally {
      setIsConfirmingCheckIn(false);
    }
  };

  // Cancel Check-In (Volunteer taps NO)
  const handleCancelCheckIn = () => {
    triggerHaptic('cancel');
    setPendingConfirmation(null);
  };

  // Start Camera Stream with Cross-Device Fallback
  const startCamera = async () => {
    setCameraError(null);
    setHasTorch(false);
    setTorchOn(false);

    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }

      if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error(
          window.isSecureContext === false
            ? 'Camera requires a secure HTTPS connection or localhost. Please access via https:// or localhost.'
            : 'Camera access is not supported on this browser.'
        );
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch (firstErr) {
        console.warn('Initial camera constraints failed, attempting fallback:', firstErr);
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      streamRef.current = stream;

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        const capabilities: any = typeof videoTrack.getCapabilities === 'function' ? videoTrack.getCapabilities() : {};
        if (capabilities.torch) {
          setHasTorch(true);
        }
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute('playsinline', 'true');
        videoRef.current.setAttribute('webkit-playsinline', 'true');
        await videoRef.current.play().catch((playErr) => {
          console.warn('Video play was delayed or auto-play prevented:', playErr);
        });
        setIsCameraActive(true);
      }
    } catch (err: any) {
      console.error('Camera access error:', err);
      setCameraError(
        err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError'
          ? 'Camera permission denied. Please allow camera access in browser permissions.'
          : err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError'
          ? 'No camera found on this device. You can still use the manual ticket ID input below.'
          : `Camera error: ${err.message || 'Unable to access camera device'}`
      );
      setIsCameraActive(false);
    }
  };

  // Toggle Torch / Flashlight
  const toggleTorch = async () => {
    if (!streamRef.current) return;
    const track: any = streamRef.current.getVideoTracks()[0];
    if (track && typeof track.applyConstraints === 'function') {
      try {
        const nextState = !torchOn;
        await track.applyConstraints({
          advanced: [{ torch: nextState }],
        });
        setTorchOn(nextState);
      } catch (e) {
        console.warn('Torch toggle failed:', e);
      }
    }
  };

  // Stop Camera
  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (animationFrameId.current) {
      cancelAnimationFrame(animationFrameId.current);
      animationFrameId.current = null;
    }
    setIsCameraActive(false);
  };

  // Video Frame Scanning Loop
  useEffect(() => {
    if (!token || !isCameraActive || pendingConfirmation) return;

    let isScanning = true;

    const scanFrame = () => {
      if (!isScanning) return;

      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (video && canvas && video.readyState >= video.HAVE_CURRENT_DATA && video.videoWidth > 0) {
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          const maxDim = 640;
          const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
          const targetWidth = Math.round(video.videoWidth * scale);
          const targetHeight = Math.round(video.videoHeight * scale);

          if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
            canvas.width = targetWidth;
            canvas.height = targetHeight;
          }

          ctx.drawImage(video, 0, 0, targetWidth, targetHeight);

          const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
          const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'attemptBoth',
          });

          if (code && code.data) {
            handleScanDetected(code.data);
          }
        }
      }

      animationFrameId.current = requestAnimationFrame(scanFrame);
    };

    animationFrameId.current = requestAnimationFrame(scanFrame);

    return () => {
      isScanning = false;
      if (animationFrameId.current) {
        cancelAnimationFrame(animationFrameId.current);
      }
    };
  }, [token, isCameraActive, isProcessing, pendingConfirmation]);

  // Fetch & auto-sync live check-in counts and enlisted roster across scanners
  useEffect(() => {
    if (!token) return;
    fetchCheckInRoster(false);
    const intervalId = setInterval(() => {
      fetchCheckInRoster(true);
    }, 15000);
    return () => clearInterval(intervalId);
  }, [token, userRole]);

  // Active roster list & filtered entries for selected tab
  const activeRosterList =
    rosterTab === 'checkedIn'
      ? checkedInList
      : rosterTab === 'pendingEntry'
      ? pendingEntryList
      : pendingApprovalList;
  const normalizedCheckInQuery = checkInSearch.trim().toLowerCase();
  const filteredRosterList = normalizedCheckInQuery
    ? activeRosterList.filter(
        (item) =>
          item.fullName.toLowerCase().includes(normalizedCheckInQuery) ||
          item.id.toLowerCase().includes(normalizedCheckInQuery) ||
          item.builderId.toLowerCase().includes(normalizedCheckInQuery) ||
          item.college.toLowerCase().includes(normalizedCheckInQuery)
      )
    : activeRosterList;

  // Lifecycle Camera Activation
  useEffect(() => {
    if (token) {
      startCamera();
    }
    return () => {
      stopCamera();
    };
  }, [token, facingMode]);

  // Toggle Camera Front / Back
  const toggleFacingMode = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  // Detect whether manual input looks like a ticket ID / QR payload vs a person's name
  const isLikelyTicketPayload = (raw: string): boolean => {
    const val = raw.trim();
    return val.startsWith('{') || /(riv-26-|dhu-|ticketid[=/]|\/ticket\/|verify=)/i.test(val);
  };

  // Search registrations by name, Pass ID, @builderId, college, email, or phone
  const searchAttendeesByName = async (query: string, isCancelled?: () => boolean) => {
    const trimmed = query.trim();
    if (!token || trimmed.length < 2) {
      setNameSearchResults([]);
      setHasSearchedByName(false);
      setNameSearchError(null);
      return;
    }

    setIsSearchingByName(true);
    setNameSearchError(null);

    try {
      const res = await fetch(apiUrl(`/api/admin/attendees/search?q=${encodeURIComponent(trimmed)}`), {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.status === 404 && userRole === 'admin') {
        const fallbackRes = await fetch(apiUrl('/api/admin/registrations'), {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (fallbackRes.ok) {
          const fallbackData = await fallbackRes.json();
          const q = trimmed.toLowerCase();
          const cleanQ = q.replace(/^@/, '');
          const all: Attendee[] = fallbackData?.registrations || [];
          const filtered = all
            .filter(
              (r) =>
                r.fullName.toLowerCase().includes(q) ||
                r.id.toLowerCase().includes(q) ||
                r.builderId.toLowerCase().includes(cleanQ) ||
                r.college.toLowerCase().includes(q) ||
                r.email.toLowerCase().includes(q) ||
                r.phone.toLowerCase().includes(q)
            )
            .slice(0, 25);
          if (!isCancelled?.()) {
            setNameSearchResults(filtered);
            setHasSearchedByName(true);
          }
          return;
        }
      }

      if (res.status === 401) {
        localStorage.removeItem('aws_reinvent_admin_token');
        localStorage.removeItem('aws_reinvent_scanner_role');
        setToken(null);
        return;
      }

      const data = await res.json();
      if (isCancelled?.()) return;

      if (res.ok && data?.success) {
        setNameSearchResults(Array.isArray(data.matches) ? data.matches : []);
        setHasSearchedByName(true);
      } else {
        setNameSearchError(data?.message || 'Unable to search attendees.');
      }
    } catch (err: any) {
      if (!isCancelled?.()) {
        setNameSearchError(`Search error: ${err.message}`);
      }
    } finally {
      if (!isCancelled?.()) {
        setIsSearchingByName(false);
      }
    }
  };

  // Debounced live search when volunteer types a name
  useEffect(() => {
    const trimmed = manualTicketInput.trim();
    if (!token || trimmed.length < 2 || isLikelyTicketPayload(trimmed)) {
      setNameSearchResults([]);
      setHasSearchedByName(false);
      setNameSearchError(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      searchAttendeesByName(trimmed, () => cancelled);
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [manualTicketInput, token, userRole]);

  // Manual Check-In or Find-by-Name Submit
  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualTicketInput.trim();
    if (!trimmed) return;

    if (isLikelyTicketPayload(trimmed)) {
      setNameSearchResults([]);
      setHasSearchedByName(false);
      handleScanDetected(trimmed);
      setManualTicketInput('');
    } else {
      searchAttendeesByName(trimmed);
    }
  };

  // 1. Password Protection Screen
  if (!token) {
    return (
      <div className="min-h-screen bg-[#090D16] text-white flex flex-col justify-center items-center px-4 selection:bg-aws-blue/30">
        <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-[#0E1526] p-8 shadow-2xl relative overflow-hidden">
          <div className="h-1.5 w-full bg-linear-to-r from-aws-blue via-aws-magenta to-aws-green absolute top-0 left-0" />

          <button
            onClick={onNavigateHome}
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors mb-6 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </button>

          <div className="text-center space-y-2 mb-6">
            <div className="w-14 h-14 rounded-2xl bg-aws-blue/10 border border-aws-blue/30 text-aws-blue flex items-center justify-center mx-auto">
              <QrCode className="w-7 h-7" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white">Reception QR Scanner</h1>
            <p className="text-xs text-slate-400">
              Enter your <code className="text-aws-blue font-mono">SCANNER_KEY</code> or <code className="text-slate-300 font-mono">ADMIN_KEY</code> from Server .env to unlock live check-in camera.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Scanner Passcode
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                <input
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter SCANNER_KEY or ADMIN_KEY..."
                  autoFocus
                  required
                  className="w-full rounded-xl bg-[#090D16] border border-slate-700/80 pl-10 pr-4 py-2.5 text-sm text-white focus:border-aws-blue focus:outline-none focus:ring-1 focus:ring-aws-blue"
                />
              </div>
            </div>

            {authError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isAuthenticating}
              className="w-full py-3 rounded-xl bg-linear-to-r from-aws-blue to-aws-green text-[#090D16] font-bold text-sm hover:opacity-95 transition-opacity disabled:opacity-50 cursor-pointer shadow-lg shadow-aws-blue/20"
            >
              {isAuthenticating ? 'Verifying Passcode...' : 'Unlock QR Scanner'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // 2. Active Scanner Screen
  return (
    <div className="min-h-screen bg-[#090D16] text-white flex flex-col selection:bg-aws-blue/30 relative">
      {/* Top Navigation Bar */}
      <header className="border-b border-slate-800 bg-[#0A0E1A]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={onNavigateHome}
              className="p-2 rounded-xl bg-slate-800/80 text-slate-400 hover:text-white transition-colors cursor-pointer"
              title="Return to Home"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <span>Reception Scanner</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-aws-green/15 text-aws-green border border-aws-green/30">
                  LIVE
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-slate-800 text-slate-300 border border-slate-700">
                  {userRole === 'admin' ? 'ADMIN' : 'SCANNER'}
                </span>
              </h1>
              <p className="text-[11px] text-slate-400">AWS re:Invent Dhule 2026</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setSoundEnabled((prev) => !prev)}
              className={`p-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                soundEnabled
                  ? 'border-aws-blue/30 bg-aws-blue/10 text-aws-blue'
                  : 'border-slate-800 bg-slate-900 text-slate-500'
              }`}
              title={soundEnabled ? 'Mute Beep Chime' : 'Enable Beep Chime'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            {hasTorch && (
              <button
                onClick={toggleTorch}
                className={`p-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                  torchOn
                    ? 'border-amber-400/50 bg-amber-400/20 text-amber-300'
                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                }`}
                title={torchOn ? 'Turn Off Flashlight' : 'Turn On Flashlight'}
              >
                {torchOn ? <Zap className="w-4 h-4 text-amber-300" /> : <ZapOff className="w-4 h-4" />}
              </button>
            )}

            <button
              onClick={toggleFacingMode}
              className="p-2 rounded-xl border border-slate-700 bg-slate-800 text-slate-300 hover:text-white cursor-pointer transition-colors"
              title="Flip Camera (Front/Rear)"
            >
              <FlipHorizontal className="w-4 h-4" />
            </button>

            {userRole === 'admin' && onNavigateAdminPortal && (
              <button
                onClick={onNavigateAdminPortal}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-700 bg-slate-800 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                <span>Admin Dashboard</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Scanner Section */}
      <main className="flex-1 max-w-xl w-full mx-auto px-4 py-6 flex flex-col space-y-5">
        {/* Live Check-In Count Summary */}
        <div className="rounded-2xl border border-slate-800 bg-[#0E1526] p-3.5 sm:p-4 space-y-2.5 shadow-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[11px] font-mono font-bold uppercase tracking-wider text-slate-400">
              <UserCheck className="w-3.5 h-3.5 text-aws-green" />
              <span>Live Attendance Counter</span>
            </div>
            <button
              type="button"
              onClick={() => fetchCheckInRoster(false)}
              disabled={isLoadingCheckIns}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
              title="Refresh check-in counts"
            >
              <RefreshCw className={`w-3 h-3 ${isLoadingCheckIns ? 'animate-spin text-aws-blue' : ''}`} />
              <span>Sync</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => setRosterTab('checkedIn')}
              className={`text-left rounded-xl border px-3 py-2 transition-colors cursor-pointer ${
                rosterTab === 'checkedIn'
                  ? 'border-aws-green/60 bg-aws-green/15'
                  : 'border-aws-green/30 bg-aws-green/10 hover:border-aws-green/50'
              }`}
            >
              <span className="text-[10px] font-mono uppercase tracking-wider text-aws-green block">Checked In</span>
              <span className="text-xl sm:text-2xl font-extrabold font-mono text-white tabular-nums">
                {checkInCounts.checkedIn}
              </span>
            </button>
            <div className="rounded-xl border border-aws-blue/25 bg-aws-blue/10 px-3 py-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-aws-blue block">Approved</span>
              <span className="text-xl sm:text-2xl font-extrabold font-mono text-white tabular-nums">
                {checkInCounts.approved}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setRosterTab('pendingEntry')}
              className={`text-left rounded-xl border px-3 py-2 transition-colors cursor-pointer ${
                rosterTab === 'pendingEntry'
                  ? 'border-aws-orange/60 bg-aws-orange/15'
                  : 'border-slate-700/80 bg-slate-900/80 hover:border-slate-600'
              }`}
            >
              <span className={`text-[10px] font-mono uppercase tracking-wider block ${rosterTab === 'pendingEntry' ? 'text-aws-orange' : 'text-slate-400'}`}>
                Pending Entry
              </span>
              <span className="text-xl sm:text-2xl font-extrabold font-mono text-slate-200 tabular-nums">
                {checkInCounts.remaining}
              </span>
            </button>
          </div>

          {checkInCounts.approved > 0 && (
            <div className="space-y-1">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-900">
                <div
                  className="h-full rounded-full bg-linear-to-r from-aws-green to-aws-blue transition-all duration-500"
                  style={{
                    width: `${Math.min(100, Math.round((checkInCounts.checkedIn / checkInCounts.approved) * 100))}%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-[10px] font-mono text-slate-400">
                <span>
                  {Math.round((checkInCounts.checkedIn / checkInCounts.approved) * 100)}% checked in
                </span>
                <span>
                  {checkInCounts.checkedIn} / {checkInCounts.approved} passes
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Camera Viewport Container */}
        <div className="relative rounded-3xl border border-slate-800 bg-black overflow-hidden shadow-2xl aspect-4/3 flex items-center justify-center">
          <video
            ref={videoRef}
            className="w-full h-full object-cover"
            playsInline
            muted
            autoPlay
          />
          {/* Hidden Canvas for QR decoding */}
          <canvas ref={canvasRef} className="hidden" />

          {/* Viewfinder Overlay with Reticle */}
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="w-64 h-64 border-2 border-white/20 rounded-2xl relative">
              {/* Corner brackets */}
              <div className="absolute -top-1 -left-1 w-6 h-6 border-t-4 border-l-4 border-aws-blue rounded-tl-lg" />
              <div className="absolute -top-1 -right-1 w-6 h-6 border-t-4 border-r-4 border-aws-blue rounded-tr-lg" />
              <div className="absolute -bottom-1 -left-1 w-6 h-6 border-b-4 border-l-4 border-aws-green rounded-bl-lg" />
              <div className="absolute -bottom-1 -right-1 w-6 h-6 border-b-4 border-r-4 border-aws-green rounded-br-lg" />

              {/* Pulsing scanning line */}
              <div className="w-full h-0.5 bg-linear-to-r from-transparent via-aws-blue to-transparent shadow-[0_0_8px_#3FB1FF] absolute top-1/2 -translate-y-1/2 animate-pulse" />
            </div>
          </div>

          {/* Camera Error Message */}
          {cameraError && (
            <div className="absolute inset-0 bg-[#090D16]/95 p-6 flex flex-col items-center justify-center text-center space-y-3 z-10">
              <AlertTriangle className="w-10 h-10 text-amber-400" />
              <p className="text-xs sm:text-sm text-slate-300 max-w-xs">{cameraError}</p>
              <button
                onClick={startCamera}
                className="px-4 py-2 rounded-xl bg-aws-blue text-[#090D16] font-bold text-xs cursor-pointer"
              >
                Retry Camera
              </button>
            </div>
          )}

          {/* Scanning indicator */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/70 backdrop-blur-md text-[11px] font-mono text-slate-300 border border-white/10 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-aws-green animate-ping" />
            <span>Point camera at attendee QR pass</span>
          </div>
        </div>

        {/* Scan Result Feedback Card */}
        {lastScannedResult && !pendingConfirmation && (
          <div
            className={`rounded-2xl border p-5 shadow-xl transition-all ${
              !lastScannedResult.success
                ? 'bg-rose-950/30 border-rose-500/40 text-rose-200'
                : lastScannedResult.alreadyCheckedIn
                ? 'bg-amber-950/30 border-amber-500/40 text-amber-200'
                : 'bg-emerald-950/30 border-aws-green/50 text-emerald-200'
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                {!lastScannedResult.success ? (
                  <XCircle className="w-6 h-6 text-rose-400 shrink-0" />
                ) : lastScannedResult.alreadyCheckedIn ? (
                  <AlertTriangle className="w-6 h-6 text-amber-400 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-6 h-6 text-aws-green shrink-0" />
                )}
                <div>
                  <h3 className="font-bold text-sm sm:text-base text-white">
                    {!lastScannedResult.success
                      ? 'Invalid / Not Approved'
                      : lastScannedResult.alreadyCheckedIn
                      ? 'Already Checked In!'
                      : 'Verified & Checked In!'}
                  </h3>
                  <p className="text-xs opacity-90">{lastScannedResult.message}</p>
                </div>
              </div>

              <button
                onClick={() => setLastScannedResult(null)}
                className="text-xs text-slate-400 hover:text-white px-2 py-1 rounded-lg bg-black/20 cursor-pointer"
              >
                Dismiss
              </button>
            </div>

            {lastScannedResult.attendee && (
              <>
                <div className="mt-4 pt-3 border-t border-white/10 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-slate-400 text-[11px] block">Attendee Name</span>
                    <span className="font-bold text-white">{lastScannedResult.attendee.fullName}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[11px] block">Pass ID</span>
                    <span className="font-mono font-bold text-aws-blue">{lastScannedResult.attendee.id}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[11px] block">AWS Builder ID</span>
                    <span className="font-mono text-aws-blue">@{lastScannedResult.attendee.builderId}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[11px] block">College</span>
                    <span className="truncate text-white block">{lastScannedResult.attendee.college}</span>
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between text-xs">
                  <a
                    href={`/ticketid=${encodeURIComponent(lastScannedResult.attendee.id)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-aws-blue hover:underline cursor-pointer"
                  >
                    <span>View Pass Page</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>

                  <button
                    onClick={() => setLastScannedResult(null)}
                    className="px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-semibold text-[11px] cursor-pointer transition-colors"
                  >
                    Scan Next Pass →
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Find Attendee by Name or Manual Ticket ID / USB Scanner Input */}
        <div className="rounded-2xl border border-slate-800 bg-[#0E1526] p-4 space-y-3 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <label className="block text-xs font-semibold text-slate-300">
              Find by Name, Pass ID, or Email
            </label>
            {manualTicketInput && (
              <button
                type="button"
                onClick={() => {
                  setManualTicketInput('');
                  setNameSearchResults([]);
                  setHasSearchedByName(false);
                  setNameSearchError(null);
                }}
                className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <form onSubmit={handleManualSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
              <input
                type="text"
                value={manualTicketInput}
                onChange={(e) => setManualTicketInput(e.target.value)}
                placeholder="Type full name, riv-26-XXXX, @builderId..."
                className="w-full rounded-xl bg-[#090D16] border border-slate-700 pl-9 pr-3 py-2 text-xs sm:text-sm text-white focus:border-aws-blue focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!manualTicketInput.trim() || isProcessing || isSearchingByName}
              className="px-4 py-2 rounded-xl bg-aws-blue text-[#090D16] font-bold text-xs hover:opacity-90 disabled:opacity-50 cursor-pointer shrink-0"
            >
              {isLikelyTicketPayload(manualTicketInput) ? 'Verify' : isSearchingByName ? 'Finding...' : 'Find'}
            </button>
          </form>

          {nameSearchError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 px-3 py-2 text-[11px] text-rose-200 flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span>{nameSearchError}</span>
            </div>
          )}

          {isSearchingByName && nameSearchResults.length === 0 && (
            <div className="py-3 text-center text-xs text-slate-400">
              Searching registered attendees...
            </div>
          )}

          {hasSearchedByName && !isSearchingByName && nameSearchResults.length === 0 && !nameSearchError && (
            <div className="rounded-xl border border-slate-800 bg-[#090D16]/70 px-3 py-3 text-center text-xs text-slate-400">
              No attendee found matching &ldquo;{manualTicketInput.trim()}&rdquo;.
            </div>
          )}

          {nameSearchResults.length > 0 && (
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-[#090D16]/80 px-3 text-xs">
              {nameSearchResults.map((match) => {
                const isApproved = match.status === 'approved';
                const checkedTime = match.checkedInAt
                  ? new Date(match.checkedInAt).toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: true,
                    })
                  : null;

                return (
                  <div key={match.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-white truncate">{match.fullName}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase ${
                            match.checkedIn
                              ? 'bg-emerald-500/20 text-aws-green border border-aws-green/40'
                              : isApproved
                              ? 'bg-aws-blue/15 text-aws-blue border border-aws-blue/30'
                              : match.status === 'pending'
                              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                              : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                          }`}
                        >
                          {match.checkedIn ? 'Checked In' : match.status}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 text-[10px] font-mono text-slate-400">
                        <span className="text-aws-blue">{match.id}</span>
                        <span>@{match.builderId}</span>
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {match.college}{match.email ? ` · ${match.email}` : ''}
                      </div>
                    </div>

                    <div className="shrink-0 flex flex-col items-end gap-1">
                      {match.checkedIn ? (
                        <>
                          <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 text-[10px] font-bold text-amber-300">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{checkedTime || 'Checked In'}</span>
                          </span>
                          <a
                            href={`/ticketid=${encodeURIComponent(match.id)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] text-aws-blue hover:underline"
                          >
                            <span>View Pass</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        </>
                      ) : isApproved ? (
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic('scan');
                            setPendingConfirmation({
                              ticketId: match.id,
                              attendee: match,
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-linear-to-r from-aws-green to-aws-blue px-3 py-1.5 text-[11px] font-bold text-[#090D16] hover:opacity-95 active:scale-95 transition-all cursor-pointer shadow-md"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Check In</span>
                        </button>
                      ) : (
                        <span className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[10px] font-semibold text-slate-400">
                          Not Approved
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Enlisted Checked-In & Pending Attendees Roster */}
        <div className="rounded-2xl border border-slate-800 bg-[#0E1526] p-4 space-y-3 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
              <Users className="w-4 h-4 text-aws-green" />
              <span>Attendance Roster</span>
            </h4>
            <button
              type="button"
              onClick={() => fetchCheckInRoster(false)}
              disabled={isLoadingCheckIns}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${isLoadingCheckIns ? 'animate-spin text-aws-blue' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          {/* 3-Tab Filter: Checked In / Pending Entry / Pending Review */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#090D16] p-1 border border-slate-800">
            {[
              { key: 'checkedIn' as const, label: 'Checked In', count: checkedInList.length, activeCls: 'bg-aws-green/20 text-aws-green border-aws-green/40' },
              { key: 'pendingEntry' as const, label: 'Pending Entry', count: pendingEntryList.length, activeCls: 'bg-aws-blue/20 text-aws-blue border-aws-blue/40' },
              { key: 'pendingApproval' as const, label: 'Pending Review', count: pendingApprovalList.length, activeCls: 'bg-aws-orange/20 text-aws-orange border-aws-orange/40' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setRosterTab(tab.key)}
                className={`rounded-lg border px-2 py-1.5 text-[10px] sm:text-[11px] font-mono font-bold transition-colors cursor-pointer truncate ${
                  rosterTab === tab.key
                    ? tab.activeCls
                    : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>

          {activeRosterList.length > 0 && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={checkInSearch}
                onChange={(e) => setCheckInSearch(e.target.value)}
                placeholder={`Filter ${rosterTab === 'checkedIn' ? 'checked-in' : rosterTab === 'pendingEntry' ? 'pending entry' : 'pending review'} by name, ID, @alias...`}
                className="w-full rounded-xl bg-[#090D16] border border-slate-700/80 pl-8 pr-3 py-1.5 text-xs text-white focus:border-aws-blue focus:outline-none"
              />
            </div>
          )}

          {checkInSyncError && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 px-3 py-2 text-[11px] text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>{checkInSyncError}</span>
            </div>
          )}

          {isLoadingCheckIns && activeRosterList.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">
              Loading attendee list...
            </div>
          ) : filteredRosterList.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">
              {activeRosterList.length === 0
                ? rosterTab === 'checkedIn'
                  ? 'No attendees checked in yet. Scan a pass to begin.'
                  : rosterTab === 'pendingEntry'
                  ? 'All approved attendees have checked in!'
                  : 'No unapproved pending requests.'
                : 'No attendee matches your filter.'}
            </div>
          ) : (
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-800/80 pr-1 text-xs">
              {filteredRosterList.map((item, idx) => {
                const entryNumber =
                  rosterTab === 'checkedIn'
                    ? checkedInList.length - checkedInList.indexOf(item)
                    : idx + 1;
                const timeLabel = item.checkedInAt
                  ? new Date(item.checkedInAt).toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: true,
                    })
                  : 'Checked In';

                return (
                  <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex items-start gap-2.5">
                      <span className="mt-0.5 inline-flex h-5 min-w-6 items-center justify-center rounded bg-slate-900 border border-slate-800 px-1 font-mono text-[10px] font-bold text-slate-400">
                        #{entryNumber}
                      </span>
                      <div className="min-w-0">
                        <span className="font-semibold text-white block truncate">{item.fullName}</span>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-mono text-slate-400">
                          <span className="text-aws-blue">{item.id}</span>
                          <span>@{item.builderId}</span>
                        </div>
                        {item.college && (
                          <span className="text-[10px] text-slate-500 block truncate">{item.college}</span>
                        )}
                      </div>
                    </div>

                    {rosterTab === 'checkedIn' ? (
                      <div className="text-right shrink-0">
                        <span className="inline-flex items-center gap-1 rounded bg-aws-green/15 border border-aws-green/30 px-1.5 py-0.5 text-[10px] text-aws-green font-bold">
                          Checked In
                        </span>
                        <span
                          title={formatSubmittedDateTime(item.checkedInAt)}
                          className="mt-1 flex items-center justify-end gap-1 text-[10px] font-mono text-slate-400"
                        >
                          <Clock className="w-2.5 h-2.5 text-slate-500" />
                          <span>{timeLabel}</span>
                        </span>
                      </div>
                    ) : rosterTab === 'pendingEntry' ? (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('scan');
                          setPendingConfirmation({
                            ticketId: item.id,
                            attendee: item,
                          });
                        }}
                        className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-linear-to-r from-aws-green to-aws-blue px-3 py-1.5 text-[11px] font-bold text-[#090D16] hover:opacity-95 active:scale-95 transition-all cursor-pointer shadow-md"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Check In</span>
                      </button>
                    ) : (
                      <div className="text-right shrink-0">
                        <span className="inline-flex items-center rounded bg-amber-500/15 border border-amber-500/35 px-2 py-0.5 text-[10px] font-mono font-bold text-amber-300">
                          Pending Review
                        </span>
                        <span className="mt-1 block text-[10px] font-mono text-slate-500">
                          {formatSubmittedDateTime(item.registeredAt)}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* Check-In Confirmation Modal (YES / NO Dialog) */}
      {pendingConfirmation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="w-full max-w-md rounded-3xl border border-aws-blue/40 bg-[#0E1526] p-6 shadow-2xl space-y-5 relative overflow-hidden">
            <div className="h-1.5 w-full bg-linear-to-r from-aws-blue via-aws-magenta to-aws-green absolute top-0 left-0" />

            {/* Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-aws-blue/10 text-aws-blue border border-aws-blue/30">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">Check-In Confirmation</h3>
                  <p className="text-xs text-slate-400">Verify attendee pass before granting entry</p>
                </div>
              </div>
              <button
                onClick={handleCancelCheckIn}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white bg-slate-800/80 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Attendee Details Card */}
            <div className="rounded-2xl border border-slate-700/60 bg-[#090D16] p-4 space-y-3">
              <div>
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Attendee Name</span>
                <span className="text-lg font-bold text-white block">{pendingConfirmation.attendee.fullName}</span>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800 text-xs">
                <div>
                  <span className="text-slate-400 text-[11px] block">Pass ID</span>
                  <span className="font-mono font-bold text-aws-blue">{pendingConfirmation.attendee.id}</span>
                </div>
                <div>
                  <span className="text-slate-400 text-[11px] block">Status</span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-aws-green/15 text-aws-green border border-aws-green/30">
                    APPROVED
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 text-[11px] block">AWS Builder ID</span>
                  <span className="font-mono text-slate-200">@{pendingConfirmation.attendee.builderId}</span>
                </div>
                <div>
                  <span className="text-slate-400 text-[11px] block">College</span>
                  <span className="truncate text-slate-200 block">{pendingConfirmation.attendee.college}</span>
                </div>
              </div>
            </div>

            {/* Confirmation Question */}
            <div className="text-center py-1">
              <p className="text-sm font-semibold text-slate-200">
                Check in this attendee now?
              </p>
            </div>

            {/* Confirmation Actions (Yes / No) */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleCancelCheckIn}
                disabled={isConfirmingCheckIn}
                className="w-full py-3 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-300 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4 text-slate-400" />
                <span>No, Cancel</span>
              </button>

              <button
                type="button"
                onClick={handleConfirmCheckIn}
                disabled={isConfirmingCheckIn}
                className="w-full py-3 rounded-xl bg-linear-to-r from-aws-green to-aws-blue hover:opacity-95 text-[#090D16] font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-opacity shadow-lg shadow-aws-green/20"
              >
                <CheckCircle2 className="w-4 h-4 text-[#090D16]" />
                <span>{isConfirmingCheckIn ? 'Checking In...' : 'Yes, Check In'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

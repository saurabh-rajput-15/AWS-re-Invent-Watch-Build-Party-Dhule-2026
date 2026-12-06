import { supabase } from '../../config/supabase.js';
import { registrationsService, Attendee } from '../registrations/registrations.service.js';

export interface EventFeedbackRecord {
  id?: number;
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
  keyTakeaway?: string;
  improvements?: string;
  testimonial?: string;
  wouldRecommend: boolean;
  interestedFutureEvents: boolean;
  certificateIssuedAt: string;
  createdAt: string;
}

export interface SafeVerifiedAttendee {
  id: string;
  fullName: string;
  email: string;
  builderId: string;
  college: string;
  checkedInAt?: number;
}

export interface SubmitFeedbackInput {
  identifier: string;
  overallRating: number;
  sessionRating: number;
  organizationRating: number;
  favoritePart?: string | string[];
  favoriteParts?: string[];
  keyTakeaway?: string;
  improvements?: string;
  testimonial?: string;
  wouldRecommend?: boolean;
  interestedFutureEvents?: boolean;
}

function rowToFeedback(row: any): EventFeedbackRecord {
  return {
    id: row.id,
    registrationId: row.registration_id,
    certificateId: row.certificate_id,
    fullName: row.full_name,
    email: row.email,
    builderId: row.builder_id,
    college: row.college,
    overallRating: Number(row.overall_rating),
    sessionRating: Number(row.session_rating),
    organizationRating: Number(row.organization_rating),
    favoritePart: row.favorite_part,
    keyTakeaway: row.key_takeaway || undefined,
    improvements: row.improvements || undefined,
    testimonial: row.testimonial || undefined,
    wouldRecommend: Boolean(row.would_recommend),
    interestedFutureEvents: Boolean(row.interested_future_events),
    certificateIssuedAt: row.certificate_issued_at || new Date().toISOString(),
    createdAt: row.created_at || new Date().toISOString(),
  };
}

function toSafeAttendee(attendee: Attendee): SafeVerifiedAttendee {
  return {
    id: attendee.id,
    fullName: attendee.fullName,
    email: attendee.email,
    builderId: attendee.builderId,
    college: attendee.college,
    checkedInAt: attendee.checkedInAt,
  };
}

class FeedbackService {
  private inMemoryFeedback: EventFeedbackRecord[] = [];

  private async findAttendeeByIdentifier(rawIdentifier: string): Promise<Attendee | undefined> {
    const clean = rawIdentifier.trim();
    if (!clean) return undefined;
    if (clean.includes('@')) {
      return registrationsService.getByEmail(clean);
    }
    return registrationsService.getById(clean);
  }

  public async getByRegistrationId(registrationId: string): Promise<EventFeedbackRecord | undefined> {
    if (supabase) {
      const { data, error } = await supabase
        .from('event_feedback')
        .select('*')
        .eq('registration_id', registrationId)
        .maybeSingle();

      if (!error && data) {
        return rowToFeedback(data);
      }
    }
    return this.inMemoryFeedback.find((f) => f.registrationId === registrationId);
  }

  public async getByCertificateId(rawCertId: string): Promise<EventFeedbackRecord | undefined> {
    const cleanCertId = rawCertId.trim().toUpperCase();
    if (!cleanCertId) return undefined;

    if (supabase) {
      const { data, error } = await supabase
        .from('event_feedback')
        .select('*')
        .ilike('certificate_id', cleanCertId)
        .maybeSingle();

      if (!error && data) {
        return rowToFeedback(data);
      }
    }
    return this.inMemoryFeedback.find((f) => f.certificateId.toUpperCase() === cleanCertId);
  }

  public async verifyEligibility(rawIdentifier: string): Promise<{
    eligible: boolean;
    reason?: 'not_found' | 'not_checked_in';
    message: string;
    alreadySubmitted?: boolean;
    attendee?: SafeVerifiedAttendee;
    feedback?: EventFeedbackRecord;
  }> {
    const attendee = await this.findAttendeeByIdentifier(rawIdentifier);
    if (!attendee) {
      return {
        eligible: false,
        reason: 'not_found',
        message: 'No registration found for that Pass ID or Email. Please double-check and try again.',
      };
    }

    if (!attendee.checkedIn) {
      return {
        eligible: false,
        reason: 'not_checked_in',
        message:
          'Feedback & Certificate access is exclusively unlocked for attendees who checked in at the venue on 04 December 2026.',
      };
    }

    const existing = await this.getByRegistrationId(attendee.id);
    if (existing) {
      return {
        eligible: true,
        alreadySubmitted: true,
        message: 'Check-in & feedback verified! Your Certificate of Participation is ready.',
        attendee: toSafeAttendee(attendee),
        feedback: existing,
      };
    }

    return {
      eligible: true,
      alreadySubmitted: false,
      message: 'Venue check-in verified! Please complete your event feedback to unlock your certificate.',
      attendee: toSafeAttendee(attendee),
    };
  }

  public async submitFeedback(input: SubmitFeedbackInput): Promise<{
    attendee: SafeVerifiedAttendee;
    feedback: EventFeedbackRecord;
    alreadySubmitted: boolean;
  }> {
    const check = await this.verifyEligibility(input.identifier);
    if (!check.eligible || !check.attendee) {
      throw new Error(check.message);
    }

    if (check.alreadySubmitted && check.feedback) {
      return {
        attendee: check.attendee,
        feedback: check.feedback,
        alreadySubmitted: true,
      };
    }

    const validateRating = (val: unknown, label: string): number => {
      const num = Number(val);
      if (!Number.isInteger(num) || num < 1 || num > 5) {
        throw new Error(`${label} must be between 1 and 5.`);
      }
      return num;
    };

    const overallRating = validateRating(input.overallRating, 'Overall rating');
    const sessionRating = validateRating(input.sessionRating, 'Session rating');
    const organizationRating = validateRating(input.organizationRating, 'Organization rating');

    const rawHighlights = Array.isArray(input.favoriteParts)
      ? input.favoriteParts
      : Array.isArray(input.favoritePart)
      ? input.favoritePart
      : typeof input.favoritePart === 'string'
      ? [input.favoritePart]
      : [];

    const highlights = rawHighlights.map((h) => String(h).trim()).filter(Boolean);
    const favoritePart = highlights.join(', ');
    if (!favoritePart) {
      throw new Error('Please select at least one highlight from the event.');
    }

    const validateRequiredText = (val: unknown, label: string, minLength = 10): string => {
      const cleaned = typeof val === 'string' ? val.trim() : '';
      if (cleaned.length < minLength) {
        throw new Error(`${label} is required and must be at least ${minLength} characters.`);
      }
      return cleaned;
    };

    const keyTakeaway = validateRequiredText(input.keyTakeaway, 'Key takeaway');
    const improvements = validateRequiredText(input.improvements, 'Suggestions / improvements');
    const testimonial = validateRequiredText(input.testimonial, 'Shoutout / testimonial');

    const nowIso = new Date().toISOString();
    const certificateId = `CERT-${check.attendee.id.toUpperCase()}`;

    const record: EventFeedbackRecord = {
      registrationId: check.attendee.id,
      certificateId,
      fullName: check.attendee.fullName,
      email: check.attendee.email,
      builderId: check.attendee.builderId,
      college: check.attendee.college,
      overallRating,
      sessionRating,
      organizationRating,
      favoritePart,
      keyTakeaway,
      improvements,
      testimonial,
      wouldRecommend: input.wouldRecommend !== false,
      interestedFutureEvents: input.interestedFutureEvents !== false,
      certificateIssuedAt: nowIso,
      createdAt: nowIso,
    };

    if (supabase) {
      const { data, error } = await supabase
        .from('event_feedback')
        .insert({
          registration_id: record.registrationId,
          certificate_id: record.certificateId,
          full_name: record.fullName,
          email: record.email,
          builder_id: record.builderId,
          college: record.college,
          overall_rating: record.overallRating,
          session_rating: record.sessionRating,
          organization_rating: record.organizationRating,
          favorite_part: record.favoritePart,
          key_takeaway: record.keyTakeaway || null,
          improvements: record.improvements || null,
          testimonial: record.testimonial || null,
          would_recommend: record.wouldRecommend,
          interested_future_events: record.interestedFutureEvents,
          certificate_issued_at: record.certificateIssuedAt,
        })
        .select('*')
        .single();

      if (error) {
        // Handle concurrent double-submit cleanly
        if (error.code === '23505') {
          const existing = await this.getByRegistrationId(record.registrationId);
          if (existing) {
            return {
              attendee: check.attendee,
              feedback: existing,
              alreadySubmitted: true,
            };
          }
        }
        throw new Error(`Database error saving feedback: ${error.message}`);
      }

      return {
        attendee: check.attendee,
        feedback: rowToFeedback(data),
        alreadySubmitted: false,
      };
    }

    this.inMemoryFeedback.unshift(record);
    return {
      attendee: check.attendee,
      feedback: record,
      alreadySubmitted: false,
    };
  }

  public async getAllFeedback(): Promise<EventFeedbackRecord[]> {
    if (supabase) {
      const { data, error } = await supabase
        .from('event_feedback')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data) {
        return data.map(rowToFeedback);
      }
    }
    return [...this.inMemoryFeedback];
  }
}

export const feedbackService = new FeedbackService();

import { Attendee, RegistrationStatus } from '../../../types';
import { apiUrl } from '../../../utils/api';

export interface AdminFeedbackRecord {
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
  createdAt?: string;
}

export interface EmailQuotaResponse {
  success: boolean;
  configured: boolean;
  senderEmail: string;
  senderName: string;
  creditsRemaining: number | null;
  planType: string | null;
  accountEmail: string | null;
}

export interface EmailRecipientPayload {
  email: string;
  fullName?: string;
  id?: string;
  ticketId?: string;
  builderId?: string;
  college?: string;
}

export interface SendBulkEmailPayload {
  subject: string;
  rawContent: string;
  textContent?: string;
  replyTo?: string;
  senderName?: string;
  recipients: EmailRecipientPayload[];
}

export interface RecipientSendResult {
  email: string;
  fullName: string;
  ticketId: string;
  success: boolean;
  messageId?: string;
  error?: string;
}

export interface SendBulkEmailResponse {
  success: boolean;
  message: string;
  sentCount: number;
  failedCount: number;
  totalRequested: number;
  results: RecipientSendResult[];
}

export interface AdminLoginResponse {
  success: boolean;
  message?: string;
  token?: string;
  admin?: {
    role: string;
    title: string;
  };
}

export class AdminService {
  private static getHeaders(token?: string): HeadersInit {
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  }

  public static async login(key: string): Promise<AdminLoginResponse> {
    const res = await fetch(apiUrl('/api/admin/login'), {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ key }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Admin authentication failed');
    }
    return data;
  }

  public static async verifySession(token: string): Promise<boolean> {
    try {
      const res = await fetch(apiUrl('/api/admin/verify'), {
        headers: this.getHeaders(token),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  public static async getRegistrations(token: string): Promise<Attendee[]> {
    const res = await fetch(apiUrl('/api/admin/registrations'), {
      headers: this.getHeaders(token),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Failed to fetch registrations');
    }
    return data.registrations || [];
  }

  public static async updateStatus(
    token: string,
    id: string,
    status: RegistrationStatus,
    reviewedBy?: string
  ): Promise<{ registration: Attendee; awsApproval?: any; message?: string }> {
    const res = await fetch(apiUrl(`/api/admin/registrations/${id}/status`), {
      method: 'PATCH',
      headers: this.getHeaders(token),
      body: JSON.stringify({ status, reviewedBy }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Failed to update registration status');
    }
    return data;
  }

  public static async deleteRegistration(token: string, id: string): Promise<void> {
    const res = await fetch(apiUrl(`/api/admin/registrations/${id}`), {
      method: 'DELETE',
      headers: this.getHeaders(token),
    });
    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.message || 'Failed to delete registration');
    }
  }

  public static async resendTicket(token: string, id: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(apiUrl(`/api/admin/registrations/${id}/resend-ticket`), {
      method: 'POST',
      headers: this.getHeaders(token),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Failed to resend ticket');
    }
    return data;
  }

  public static async batchVerify(token: string): Promise<Record<string, any>> {
    const res = await fetch(apiUrl('/api/admin/registrations/batch-verify'), {
      method: 'POST',
      headers: this.getHeaders(token),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Failed to batch verify');
    }
    return data.results || {};
  }

  public static async triggerLiveSync(
    token: string
  ): Promise<{ success: boolean; totalSynced: number; message: string }> {
    const res = await fetch(apiUrl('/api/admin/builder-center/sync'), {
      method: 'POST',
      headers: this.getHeaders(token),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Failed to sync with AWS Builder Center');
    }
    return data;
  }

  public static async importBuilderCenterAttendees(
    token: string,
    items: Array<{ builderId: string; displayName?: string; email?: string }>
  ): Promise<{ success: boolean; count: number; message: string }> {
    const res = await fetch(apiUrl('/api/admin/builder-center/import'), {
      method: 'POST',
      headers: this.getHeaders(token),
      body: JSON.stringify({ items }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Failed to import attendees');
    }
    return data;
  }

  public static async getFeedback(token: string): Promise<AdminFeedbackRecord[]> {
    const res = await fetch(apiUrl('/api/admin/feedback'), {
      headers: this.getHeaders(token),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Failed to fetch event feedback');
    }
    return data.feedback || [];
  }

  public static async getEmailQuota(token: string): Promise<EmailQuotaResponse> {
    const res = await fetch(apiUrl('/api/admin/emails/quota'), {
      headers: this.getHeaders(token),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Failed to fetch email quota');
    }
    return data;
  }

  public static async sendBulkEmails(
    token: string,
    payload: SendBulkEmailPayload
  ): Promise<SendBulkEmailResponse> {
    const res = await fetch(apiUrl('/api/admin/emails/send'), {
      method: 'POST',
      headers: this.getHeaders(token),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok && !Array.isArray(data?.results)) {
      throw new Error(data.message || 'Failed to dispatch email campaign');
    }
    return data;
  }
}


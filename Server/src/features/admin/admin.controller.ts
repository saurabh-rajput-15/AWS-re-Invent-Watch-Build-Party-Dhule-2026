import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../../config/env.js';
import { registrationsService, RegistrationStatus } from '../registrations/registrations.service.js';
import { sendTicketApprovedEmail } from '../../services/email.service.js';

import { builderCenterAgentService } from '../../services/builderCenterAgent.service.js';
import { feedbackService } from '../feedback/feedback.service.js';
import { adminEmailService } from './adminEmail.service.js';

export class AdminController {
  public static async login(req: Request, res: Response): Promise<void> {
    const rawKey = req.body.key || req.body.passcode || req.body.adminKey || req.body.scannerKey;

    if (!rawKey || typeof rawKey !== 'string') {
      res.status(400).json({ success: false, message: 'Passcode is required' });
      return;
    }

    const trimmedKey = rawKey.trim();
    let role: 'admin' | 'scanner' | null = null;

    if (config.adminKey && trimmedKey === config.adminKey) {
      role = 'admin';
    } else if (config.scannerKey && trimmedKey === config.scannerKey) {
      role = 'scanner';
    }

    if (!role) {
      res.status(401).json({ success: false, message: 'Invalid passcode. Access denied.' });
      return;
    }

    const token = jwt.sign(
      { role, authenticatedAt: Date.now() },
      config.jwtSecret,
      { expiresIn: '24h' }
    );

    res.json({
      success: true,
      message: role === 'admin' ? 'Admin access granted' : 'Scanner access granted',
      token,
      role,
      admin: {
        role,
        title: role === 'admin' ? 'AWS re:Invent Event Organizer' : 'Reception Scanner Volunteer',
      },
    });
  }

  public static async verifySession(req: Request, res: Response): Promise<void> {
    res.json({
      success: true,
      valid: true,
      message: 'Admin session is active',
    });
  }

  public static async getRegistrations(req: Request, res: Response): Promise<void> {
    const list = await registrationsService.getAll();
    res.json({
      success: true,
      registrations: list,
      count: list.length,
    });
  }

  public static async getFeedback(_req: Request, res: Response): Promise<void> {
    const feedback = await feedbackService.getAllFeedback();
    res.json({
      success: true,
      feedback,
      count: feedback.length,
    });
  }

  public static async getEmailQuota(_req: Request, res: Response): Promise<void> {
    const quota = await adminEmailService.getQuotaInfo();
    res.json({
      success: true,
      ...quota,
    });
  }

  public static async sendBulkEmails(req: Request, res: Response): Promise<void> {
    const { subject, rawContent, textContent, replyTo, senderName, recipients } = req.body || {};

    if (!rawContent || typeof rawContent !== 'string' || !rawContent.trim()) {
      res.status(400).json({ success: false, message: 'Email HTML or MIME content is required.' });
      return;
    }

    if (!Array.isArray(recipients) || recipients.length === 0) {
      res.status(400).json({ success: false, message: 'At least one recipient is required.' });
      return;
    }

    try {
      const summary = await adminEmailService.sendBulkCampaign({
        subject: typeof subject === 'string' ? subject : '',
        rawContent,
        textContent: typeof textContent === 'string' ? textContent : undefined,
        replyTo: typeof replyTo === 'string' ? replyTo : undefined,
        senderName: typeof senderName === 'string' ? senderName : undefined,
        recipients,
      });

      res.json({
        success: summary.failedCount === 0,
        message: `Dispatched ${summary.sentCount} of ${summary.totalRequested} emails${summary.failedCount > 0 ? ` (${summary.failedCount} failed)` : ''}.`,
        ...summary,
      });
    } catch (err: any) {
      res.status(400).json({
        success: false,
        message: err?.message || 'Failed to dispatch emails.',
      });
    }
  }

  public static async updateRegistrationStatus(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    const { status, reviewedBy } = req.body;

    if (!['pending', 'approved', 'rejected'].includes(status)) {
      res.status(400).json({ success: false, message: 'Invalid status' });
      return;
    }

    const updated = await registrationsService.updateStatus(id, status as RegistrationStatus, reviewedBy);
    if (!updated) {
      res.status(404).json({ success: false, message: 'Registration not found' });
      return;
    }

    // Automatically send Confirmed QR Ticket Pass via Brevo when attendee is approved
    const awsApproval: any = null;
    if (status === 'approved') {
      sendTicketApprovedEmail(updated).catch((err) => {
        console.error(`Failed to dispatch approved ticket email for ${updated.id}:`, err);
      });
    }

    const message =
      awsApproval?.success && awsApproval.actionTaken === 'approved'
        ? `Registration approved & Builder Center request approved for @${updated.builderId}`
        : `Registration status updated to ${status}`;

    res.json({
      success: true,
      message,
      registration: updated,
      awsApproval,
    });
  }

  public static async resendTicket(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    const attendee = await registrationsService.getById(id);

    if (!attendee) {
      res.status(404).json({ success: false, message: 'Registration not found' });
      return;
    }

    const success = await sendTicketApprovedEmail(attendee);
    res.json({
      success,
      message: success
        ? `Confirmed ticket email dispatched to ${attendee.email}`
        : 'Could not deliver email. Check Brevo settings or authorized IPs.',
    });
  }

  public static async deleteRegistration(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    const success = await registrationsService.delete(id);
    if (!success) {
      res.status(404).json({ success: false, message: 'Registration not found' });
      return;
    }

    res.json({
      success: true,
      message: 'Registration deleted successfully',
    });
  }

  public static async batchVerify(req: Request, res: Response): Promise<void> {
    const all = await registrationsService.getAll();
    const list = all.filter((r) => r.status === 'pending');
    const results: Record<string, any> = {};

    for (const item of list) {
      const resVal = await registrationsService.verifyAwsBuilderAlias(item.builderId);
      results[item.id] = resVal;
    }

    res.json({
      success: true,
      results,
    });
  }

  public static async getBuilderCenterStats(_req: Request, res: Response): Promise<void> {
    const stats = await builderCenterAgentService.getStats();
    res.json({
      success: true,
      stats,
    });
  }

  public static async syncBuilderCenterRoster(_req: Request, res: Response): Promise<void> {
    try {
      const result = await builderCenterAgentService.syncRosterFromBuilderCenter('admin_manual_trigger');
      res.json({
        success: result.success,
        message: result.message,
        totalSynced: result.totalSynced,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  public static async importBuilderCenterRoster(req: Request, res: Response): Promise<void> {
    const items = req.body?.items || [];
    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ success: false, message: 'Array of items { builderId } is required' });
      return;
    }

    const count = await builderCenterAgentService.syncBulkAttendees(items);
    res.json({
      success: true,
      message: `Successfully synced ${count} attendees into Builder Center registry`,
      count,
    });
  }

  public static async getCheckIns(_req: Request, res: Response): Promise<void> {
    const all = await registrationsService.getAll();
    const approvedCount = all.filter((r) => r.status === 'approved').length;
    const checkedInRecords = all
      .filter((r) => Boolean(r.checkedIn))
      .sort((a, b) => (b.checkedInAt || b.registeredAt || 0) - (a.checkedInAt || a.registeredAt || 0));
    const pendingEntryRecords = all
      .filter((r) => r.status === 'approved' && !r.checkedIn)
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
    const pendingApprovalRecords = all
      .filter((r) => r.status === 'pending')
      .sort((a, b) => (b.registeredAt || 0) - (a.registeredAt || 0));

    const toScannerAttendee = (item: (typeof all)[number]) => ({
      id: item.id,
      fullName: item.fullName,
      email: item.email,
      phone: item.phone,
      builderId: item.builderId,
      college: item.college,
      year: item.year,
      status: item.status,
      registeredAt: item.registeredAt,
      checkedIn: Boolean(item.checkedIn),
      checkedInAt: item.checkedInAt,
      reviewedBy: item.reviewedBy,
    });

    res.json({
      success: true,
      counts: {
        checkedIn: checkedInRecords.length,
        approved: approvedCount,
        remaining: Math.max(0, approvedCount - checkedInRecords.length),
        pendingApproval: pendingApprovalRecords.length,
        totalRegistrations: all.length,
      },
      checkins: checkedInRecords.map(toScannerAttendee),
      pendingEntry: pendingEntryRecords.map(toScannerAttendee),
      pendingApproval: pendingApprovalRecords.map(toScannerAttendee),
    });
  }

  public static async searchAttendees(req: Request, res: Response): Promise<void> {
    const rawQ = String(req.query.q || '').trim().toLowerCase();
    if (rawQ.length < 2) {
      res.json({ success: true, matches: [] });
      return;
    }

    const cleanQ = rawQ.replace(/^@/, '');
    const all = await registrationsService.getAll();

    const rankOf = (a: { status: string; checkedIn?: boolean }): number => {
      if (a.status === 'approved' && !a.checkedIn) return 0;
      if (a.status === 'approved' && a.checkedIn) return 1;
      if (a.status === 'pending') return 2;
      return 3;
    };

    const matches = all
      .filter(
        (r) =>
          r.fullName.toLowerCase().includes(rawQ) ||
          r.id.toLowerCase().includes(rawQ) ||
          r.builderId.toLowerCase().includes(cleanQ) ||
          r.college.toLowerCase().includes(rawQ) ||
          r.email.toLowerCase().includes(rawQ) ||
          r.phone.toLowerCase().includes(rawQ)
      )
      .sort((a, b) => {
        const rankDiff = rankOf(a) - rankOf(b);
        if (rankDiff !== 0) return rankDiff;
        const aStarts = a.fullName.toLowerCase().startsWith(rawQ) ? 0 : 1;
        const bStarts = b.fullName.toLowerCase().startsWith(rawQ) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.fullName.localeCompare(b.fullName);
      })
      .slice(0, 25);

    res.json({
      success: true,
      count: matches.length,
      matches,
    });
  }

  public static async getTicketForCheckin(req: Request, res: Response): Promise<void> {
    const ticketId = (req.params.ticketId || req.query.ticketId || '') as string;
    if (!ticketId) {
      res.status(400).json({ success: false, message: 'Ticket ID is required' });
      return;
    }

    const attendee = await registrationsService.getById(ticketId.trim());
    if (!attendee) {
      res.status(404).json({ success: false, message: `Ticket "${ticketId}" was not found in the event database.` });
      return;
    }

    if (attendee.status !== 'approved') {
      res.status(400).json({
        success: false,
        canCheckIn: false,
        attendee,
        message: `Ticket "${ticketId}" is ${attendee.status.toUpperCase()} (Not Approved). Entry Denied.`,
      });
      return;
    }

    if (attendee.checkedIn) {
      res.json({
        success: true,
        canCheckIn: false,
        alreadyCheckedIn: true,
        attendee,
        message: `Already checked in at ${new Date(attendee.checkedInAt || Date.now()).toLocaleTimeString()}`,
      });
      return;
    }

    res.json({
      success: true,
      canCheckIn: true,
      alreadyCheckedIn: false,
      attendee,
      message: `Pass verified. Ready for check-in.`,
    });
  }

  public static async checkIn(req: any, res: Response): Promise<void> {
    const ticketId = (req.body?.ticketId || req.query?.ticketId || '') as string;
    if (!ticketId) {
      res.status(400).json({ success: false, message: 'Ticket ID is required' });
      return;
    }

    const reviewer = req.adminUser?.role === 'scanner' ? 'Reception Scanner Volunteer' : 'Admin Reception';
    const result = await registrationsService.checkIn(ticketId.trim(), reviewer);
    res.status(result.success ? 200 : 400).json(result);
  }
}


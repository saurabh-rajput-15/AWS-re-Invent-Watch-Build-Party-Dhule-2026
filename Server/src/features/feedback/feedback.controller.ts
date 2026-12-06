import { Request, Response } from 'express';
import { feedbackService } from './feedback.service.js';

export class FeedbackController {
  public static async verify(req: Request, res: Response): Promise<void> {
    const identifier = String(req.body?.identifier || req.query?.identifier || '').trim();
    if (!identifier) {
      res.status(400).json({
        success: false,
        eligible: false,
        message: 'Please enter your Pass ID (riv-26-XXXX) or registered Email address.',
      });
      return;
    }

    try {
      const result = await feedbackService.verifyEligibility(identifier);
      if (!result.eligible) {
        res.status(result.reason === 'not_found' ? 404 : 403).json({
          success: false,
          ...result,
        });
        return;
      }

      res.json({
        success: true,
        ...result,
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        eligible: false,
        message: err.message || 'Unable to verify check-in status.',
      });
    }
  }

  public static async submit(req: Request, res: Response): Promise<void> {
    const {
      identifier,
      overallRating,
      sessionRating,
      organizationRating,
      favoritePart,
      favoriteParts,
      keyTakeaway,
      improvements,
      testimonial,
      wouldRecommend,
      interestedFutureEvents,
    } = req.body || {};

    if (!identifier || typeof identifier !== 'string') {
      res.status(400).json({
        success: false,
        message: 'Pass ID or Email identifier is required.',
      });
      return;
    }

    try {
      const result = await feedbackService.submitFeedback({
        identifier,
        overallRating,
        sessionRating,
        organizationRating,
        favoritePart,
        favoriteParts,
        keyTakeaway,
        improvements,
        testimonial,
        wouldRecommend,
        interestedFutureEvents,
      });

      res.status(result.alreadySubmitted ? 200 : 201).json({
        success: true,
        message: result.alreadySubmitted
          ? 'Feedback already submitted. Loaded your official Certificate!'
          : 'Thank you for your feedback! Your Certificate of Participation is unlocked.',
        ...result,
      });
    } catch (err: any) {
      const msg = err.message || 'Could not submit feedback';
      const status = msg.includes('checked in') ? 403 : msg.includes('No registration') ? 404 : 400;
      res.status(status).json({
        success: false,
        message: msg,
      });
    }
  }

  public static async getCertificate(req: Request, res: Response): Promise<void> {
    const certificateId = String(req.params.certificateId || '').trim();
    if (!certificateId) {
      res.status(400).json({ success: false, message: 'Certificate ID is required' });
      return;
    }

    try {
      const record = await feedbackService.getByCertificateId(certificateId);
      if (!record) {
        res.status(404).json({ success: false, message: 'Certificate not found or invalid ID.' });
        return;
      }

      res.json({
        success: true,
        certificate: {
          certificateId: record.certificateId,
          registrationId: record.registrationId,
          fullName: record.fullName,
          builderId: record.builderId,
          college: record.college,
          issuedAt: record.certificateIssuedAt,
        },
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err.message || 'Unable to verify certificate.',
      });
    }
  }
}

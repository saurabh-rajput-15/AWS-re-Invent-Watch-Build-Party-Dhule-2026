import { Router } from 'express';
import { FeedbackController } from './feedback.controller.js';

const router = Router();

router.post('/verify', FeedbackController.verify);
router.get('/verify', FeedbackController.verify);
router.post('/', FeedbackController.submit);
router.get('/certificate/:certificateId', FeedbackController.getCertificate);

export const feedbackRoutes = router;

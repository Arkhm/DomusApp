import { Router } from 'express';
import { z } from 'zod';
import { notificationController } from '../controllers/notificationController';
import { authMiddleware } from '../middlewares/authMiddleware';
import { validate, validateEmptyBody } from '../middlewares/validate';
import { idParamsSchema } from '../schemas/common';

const router = Router();
router.use(authMiddleware);
router.post('/inbox/:id/read', validate(idParamsSchema, 'params'), validateEmptyBody, notificationController.readInbox);
router.get('/', notificationController.list);
router.post('/:type/:id/read', validate(idParamsSchema.extend({
  type: z.enum(['NOTICE', 'EVENT', 'INCIDENT'], { error: 'Use NOTICE, EVENT ou INCIDENT.' }),
}), 'params'), validateEmptyBody, notificationController.markRead);
export default router;

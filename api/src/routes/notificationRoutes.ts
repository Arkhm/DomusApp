import { Router } from 'express';
import { z } from 'zod';
import { notificationController } from '../controllers/notificationController';
import { authMiddleware } from '../middlewares/authMiddleware';
import { validate, validateEmptyBody } from '../middlewares/validate';
import { idParamsSchema } from '../schemas/common';
import { registerPushTokenSchema, removePushTokenSchema } from '../schemas/pushTokenSchema';
import { pushTokenController } from '../controllers/pushTokenController';

const router = Router();
router.use(authMiddleware);
router.post('/push-token', validate(registerPushTokenSchema), pushTokenController.register);
router.delete('/push-token', validate(removePushTokenSchema), pushTokenController.remove);
router.post('/inbox/:id/read', validate(idParamsSchema, 'params'), validateEmptyBody, notificationController.readInbox);
router.get('/', notificationController.list);
router.post('/:type/:id/read', validate(idParamsSchema.extend({
  type: z.enum(['NOTICE', 'EVENT', 'INCIDENT'], { error: 'Use NOTICE, EVENT ou INCIDENT.' }),
}), 'params'), validateEmptyBody, notificationController.markRead);
export default router;

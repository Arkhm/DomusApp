import type { Response } from 'express';
import type { AuthRequest } from '../middlewares/authMiddleware';
import { pushService } from '../services/pushService';

export const pushTokenController = {
  async register(req: AuthRequest, res: Response) {
    try {
      await pushService.register(req.user!.id, req.body);
      res.sendStatus(204);
    } catch {
      res.status(500).json({ error: 'Não foi possível registrar o dispositivo.' });
    }
  },
  async remove(req: AuthRequest, res: Response) {
    try {
      await pushService.remove(req.user!.id, req.body.token);
      res.sendStatus(204);
    } catch {
      res.status(500).json({ error: 'Não foi possível remover o dispositivo.' });
    }
  },
};

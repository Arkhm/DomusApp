import { Response } from 'express';
import { HttpError } from '../lib/httpError';
import { AuthRequest } from '../middlewares/authMiddleware';
import { supplierService } from '../services/supplierService';

function respondWithError(res: Response, error: unknown) {
  if (error instanceof HttpError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  res.status(500).json({ error: 'Não foi possível concluir a operação com fornecedores.' });
}

export const supplierController = {
  async list(req: AuthRequest, res: Response) {
    try {
      res.json(await supplierService.list(req.user!));
    } catch (error) {
      respondWithError(res, error);
    }
  },
  async create(req: AuthRequest, res: Response) {
    try {
      res.status(201).json(await supplierService.create(req.body));
    } catch (error) {
      respondWithError(res, error);
    }
  },
  async update(req: AuthRequest, res: Response) {
    try {
      res.json(await supplierService.update(req.params.id as string, req.body));
    } catch (error) {
      respondWithError(res, error);
    }
  },
  async delete(req: AuthRequest, res: Response) {
    try {
      res.json(await supplierService.delete(req.params.id as string));
    } catch (error) {
      respondWithError(res, error);
    }
  },
};

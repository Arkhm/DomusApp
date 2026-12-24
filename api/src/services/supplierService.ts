import { Prisma } from '@prisma/client';
import { hasPanelAccess } from '../lib/access';
import { HttpError } from '../lib/httpError';
import { supplierRepository } from '../repositories/supplierRepository';
import { SupplierInput } from '../schemas/supplierSchema';

function handleMissingSupplier(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
    throw new HttpError(404, 'Fornecedor não encontrado.');
  }
  throw error;
}

export const supplierService = {
  list: (user: Parameters<typeof hasPanelAccess>[0]) => supplierRepository.findAll(hasPanelAccess(user)),
  create: (data: SupplierInput) => supplierRepository.create(data),
  update: (id: string, data: Partial<SupplierInput>) =>
    supplierRepository.update(id, data).catch(handleMissingSupplier),
  async delete(id: string) {
    await supplierRepository.delete(id).catch(handleMissingSupplier);
    return { message: 'Fornecedor removido com sucesso.' };
  },
};

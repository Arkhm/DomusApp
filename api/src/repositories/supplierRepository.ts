import { prisma } from '../lib/prisma';
import { SupplierInput } from '../schemas/supplierSchema';

export const supplierRepository = {
  findAll: (panel: boolean) => prisma.supplier.findMany({
    where: panel ? {} : { isActive: true },
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
  }),
  create: (data: SupplierInput) => prisma.supplier.create({ data }),
  update: (id: string, data: Partial<SupplierInput>) => prisma.supplier.update({ where: { id }, data }),
  delete: (id: string) => prisma.supplier.delete({ where: { id } }),
};

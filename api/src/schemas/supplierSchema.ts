import { z } from 'zod';

const fields = {
  name: z.string({ error: 'Informe o nome.' }).trim()
    .min(2, 'O nome deve ter pelo menos 2 caracteres.').max(120, 'O nome deve ter até 120 caracteres.'),
  category: z.string({ error: 'Informe a categoria.' }).trim()
    .min(2, 'A categoria deve ter pelo menos 2 caracteres.').max(60, 'A categoria deve ter até 60 caracteres.'),
  phone: z.string({ error: 'Informe o telefone.' }).trim()
    .regex(/^[0-9 ()+\-]{8,20}$/, 'Use de 8 a 20 caracteres: dígitos, espaços, parênteses, + ou -.'),
  email: z.email({ error: 'Informe um e-mail válido.' }).nullable().optional(),
  notes: z.string().trim().max(500, 'As observações devem ter até 500 caracteres.').nullable().optional(),
  isActive: z.boolean().optional(),
};

export const supplierQuerySchema = z.object({});
export const createSupplierSchema = z.object(fields);
export const updateSupplierSchema = createSupplierSchema.partial()
  .refine(data => Object.values(data).some(value => value !== undefined), 'Informe pelo menos um campo.');

export type SupplierInput = z.infer<typeof createSupplierSchema>;

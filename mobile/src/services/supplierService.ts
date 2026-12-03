import { api } from './api';
import type { Supplier } from '../types';

export interface SupplierSection {
  title: string;
  data: Supplier[];
}

/** `GET /suppliers` -> `Supplier[]`, ordenados por categoria e nome. */
export async function listSuppliers(): Promise<Supplier[]> {
  const { data } = await api.get<Supplier[]>('/suppliers');
  return data;
}

/** Agrupa fornecedores por categoria em ordem alfabética (pt-BR). */
export function groupSuppliersByCategory(suppliers: Supplier[]): SupplierSection[] {
  const grouped = new Map<string, Supplier[]>();
  const sorted = [...suppliers].sort(
    (a, b) => a.category.localeCompare(b.category, 'pt-BR') || a.name.localeCompare(b.name, 'pt-BR'),
  );
  for (const supplier of sorted) {
    const items = grouped.get(supplier.category);
    if (items) items.push(supplier);
    else grouped.set(supplier.category, [supplier]);
  }
  return Array.from(grouped.entries()).map(([title, data]) => ({ title, data }));
}

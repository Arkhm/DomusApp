import api from './api';
import type { Supplier, SupplierFormData } from '../types/supplier';

export const supplierService = {
    async getAll(): Promise<Supplier[]> {
        const response = await api.get<Supplier[]>('/suppliers');
        return response.data;
    },
    async create(data: SupplierFormData): Promise<Supplier> {
        const response = await api.post<Supplier>('/suppliers', data);
        return response.data;
    },
    async update(id: string, data: Partial<SupplierFormData>): Promise<Supplier> {
        const response = await api.put<Supplier>(`/suppliers/${id}`, data);
        return response.data;
    },
    async delete(id: string): Promise<void> {
        await api.delete(`/suppliers/${id}`);
    },
};

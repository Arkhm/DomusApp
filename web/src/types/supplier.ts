export interface Supplier {
    id: string;
    name: string;
    category: string;
    phone: string;
    email: string | null;
    notes: string | null;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
}

export interface SupplierFormData {
    name: string;
    category: string;
    phone: string;
    email?: string | null;
    notes?: string | null;
    isActive?: boolean;
}

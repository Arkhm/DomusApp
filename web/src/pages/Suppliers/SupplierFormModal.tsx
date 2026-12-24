import { useState, type FormEvent } from 'react';
import { Wrench } from 'lucide-react';
import toast from 'react-hot-toast';
import LuxuryModal, { LuxuryModalFooter } from '../../components/luxury/LuxuryModal';
import { supplierService } from '../../services/supplierService';
import type { Supplier } from '../../types/supplier';
import { apiErrorMessage } from '../../lib/apiError';

interface Props {
    supplier: Supplier | null;
    onClose: () => void;
    onSuccess: () => void;
}

const PHONE_REGEX = /^[0-9 ()+-]{8,20}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SupplierFormModal({ supplier, onClose, onSuccess }: Props) {
    const [name, setName] = useState(supplier?.name ?? '');
    const [category, setCategory] = useState(supplier?.category ?? '');
    const [phone, setPhone] = useState(supplier?.phone ?? '');
    const [email, setEmail] = useState(supplier?.email ?? '');
    const [notes, setNotes] = useState(supplier?.notes ?? '');
    const [isActive, setIsActive] = useState(supplier?.isActive ?? true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        if (busy) return;

        const cleanName = name.trim();
        const cleanCategory = category.trim();
        const cleanPhone = phone.trim();
        const cleanEmail = email.trim();
        const cleanNotes = notes.trim();

        if (cleanName.length < 2 || cleanName.length > 120) {
            setError('Informe um nome entre 2 e 120 caracteres.');
            return;
        }
        if (cleanCategory.length < 2 || cleanCategory.length > 60) {
            setError('Informe uma categoria entre 2 e 60 caracteres.');
            return;
        }
        if (!PHONE_REGEX.test(cleanPhone)) {
            setError('Informe um telefone válido com 8 a 20 caracteres (dígitos, espaços, parênteses, + ou -).');
            return;
        }
        if (cleanEmail && !EMAIL_REGEX.test(cleanEmail)) {
            setError('Informe um e-mail válido.');
            return;
        }
        if (cleanNotes.length > 500) {
            setError('As observações devem ter no máximo 500 caracteres.');
            return;
        }

        setBusy(true);
        setError('');
        const data = {
            name: cleanName,
            category: cleanCategory,
            phone: cleanPhone,
            email: cleanEmail || null,
            notes: cleanNotes || null,
            isActive,
        };

        try {
            if (supplier) await supplierService.update(supplier.id, data);
            else await supplierService.create(data);
            toast.success(supplier ? 'Fornecedor atualizado.' : 'Fornecedor cadastrado.');
            onSuccess();
        } catch (err) {
            setError(apiErrorMessage(err, 'Erro ao salvar fornecedor.'));
        } finally {
            setBusy(false);
        }
    }

    return (
        <LuxuryModal
            open
            onClose={onClose}
            busy={busy}
            icon={<Wrench size={18} />}
            title={supplier ? 'Editar fornecedor' : 'Novo fornecedor'}
            size="lg"
        >
            <form
                onSubmit={handleSubmit}
                aria-label="Dados do fornecedor"
                style={{ padding: 28, display: 'grid', gap: 18 }}
            >
                {error && <p role="alert" style={{ color: 'var(--color-err)' }}>{error}</p>}
                <label>
                    Nome
                    <input
                        autoFocus
                        required
                        minLength={2}
                        maxLength={120}
                        className="luxe-input"
                        value={name}
                        disabled={busy}
                        onChange={event => setName(event.target.value)}
                    />
                </label>
                <label>
                    Categoria
                    <input
                        required
                        minLength={2}
                        maxLength={60}
                        placeholder="Ex.: Elétrica, Hidráulica, Jardinagem"
                        className="luxe-input"
                        value={category}
                        disabled={busy}
                        onChange={event => setCategory(event.target.value)}
                    />
                </label>
                <label>
                    Telefone
                    <input
                        required
                        type="tel"
                        minLength={8}
                        maxLength={20}
                        placeholder="(11) 99999-0000"
                        className="luxe-input"
                        value={phone}
                        disabled={busy}
                        onChange={event => setPhone(event.target.value)}
                    />
                </label>
                <label>
                    E-mail (opcional)
                    <input
                        type="email"
                        className="luxe-input"
                        value={email}
                        disabled={busy}
                        onChange={event => setEmail(event.target.value)}
                    />
                </label>
                <label>
                    Observações (opcional)
                    <textarea
                        className="luxe-input"
                        rows={3}
                        maxLength={500}
                        value={notes}
                        disabled={busy}
                        onChange={event => setNotes(event.target.value)}
                    />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input
                        type="checkbox"
                        checked={isActive}
                        disabled={busy}
                        onChange={event => setIsActive(event.target.checked)}
                    />{' '}
                    Fornecedor ativo
                </label>
                <LuxuryModalFooter
                    onCancel={onClose}
                    submitLabel="Salvar"
                    loadingLabel="Salvando..."
                    isSubmitting={busy}
                />
            </form>
        </LuxuryModal>
    );
}

import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import Header from '../../components/layout/Header';
import PageBody from '../../components/luxury/PageBody';
import SectionHeader from '../../components/luxury/SectionHeader';
import Tag from '../../components/luxury/Tag';
import { DeleteModal, EmptyTable, FilterSelect, IconBtn, ListMeta } from '../../components/luxury/ListHelpers';
import { useAuth } from '../../hooks/useAuth';
import { canManageSuppliers } from '../../lib/access';
import { apiErrorMessage } from '../../lib/apiError';
import { supplierService } from '../../services/supplierService';
import type { Supplier } from '../../types/supplier';
import SupplierFormModal from './SupplierFormModal';

export default function SuppliersList() {
    const { user } = useAuth();
    const canManage = canManageSuppliers(user);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [categoryFilter, setCategoryFilter] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [revision, setRevision] = useState(0);
    const [editing, setEditing] = useState<Supplier | null | undefined>(undefined);
    const [deleting, setDeleting] = useState<Supplier | null>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let cancelled = false;
        async function load() {
            setLoading(true);
            setError('');
            try {
                const data = await supplierService.getAll();
                if (!cancelled) setSuppliers(data);
            } catch (err) {
                if (!cancelled) setError(apiErrorMessage(err, 'Erro ao carregar fornecedores.'));
            } finally {
                if (!cancelled) setLoading(false);
            }
        }
        void load();
        return () => { cancelled = true; };
    }, [revision]);

    async function handleDelete() {
        if (!deleting || !canManage || busy) return;
        setBusy(true);
        try {
            await supplierService.delete(deleting.id);
            toast.success('Fornecedor removido.');
            setDeleting(null);
            setRevision(value => value + 1);
        } catch (err) {
            toast.error(apiErrorMessage(err, 'Erro ao remover fornecedor.'));
        } finally {
            setBusy(false);
        }
    }

    const categories = Array.from(new Set(suppliers.map(s => s.category))).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const activeCategoryFilter = categories.includes(categoryFilter) ? categoryFilter : '';
    const filteredSuppliers = activeCategoryFilter
        ? suppliers.filter(s => s.category === activeCategoryFilter)
        : suppliers;

    return (
        <div>
            <Header title="Fornecedores" eyebrow="Prestadores de serviço" />
            <PageBody>
                <SectionHeader
                    title="Fornecedores"
                    eyebrow="Manutenção e serviços"
                    subtitle="Consulte contatos e categorias dos prestadores cadastrados."
                    action={
                        canManage && (
                            <button className="btn-gold" onClick={() => setEditing(null)}>
                                <Plus size={14} /> Novo fornecedor
                            </button>
                        )
                    }
                />
                {categories.length > 0 && (
                    <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-start' }}>
                        <FilterSelect
                            value={activeCategoryFilter}
                            onChange={setCategoryFilter}
                            placeholder="Todas as categorias"
                            options={categories.map(category => ({ value: category, label: category }))}
                        />
                    </div>
                )}
                <ListMeta
                    count={filteredSuppliers.length}
                    singular="fornecedor"
                    plural="fornecedores"
                    filtered={Boolean(activeCategoryFilter)}
                />
                {error ? (
                    <div role="alert" className="luxe-card" style={{ padding: 24, color: 'var(--color-err)' }}>
                        <p>{error}</p>
                        <button className="btn-ghost" onClick={() => setRevision(value => value + 1)}>
                            Tentar novamente
                        </button>
                    </div>
                ) : loading ? (
                    <p role="status">
                        <Loader2 size={18} className="animate-spin" /> Carregando fornecedores...
                    </p>
                ) : filteredSuppliers.length === 0 ? (
                    <div className="luxe-card">
                        <EmptyTable
                            title={activeCategoryFilter ? 'Nenhum fornecedor nesta categoria' : 'Nenhum fornecedor cadastrado'}
                        />
                    </div>
                ) : (
                    <div className="luxe-card" style={{ overflowX: 'auto' }}>
                        <table className="luxe-table">
                            <thead>
                                <tr>
                                    <th>Nome</th>
                                    <th>Categoria</th>
                                    <th>Telefone</th>
                                    <th>E-mail</th>
                                    <th>Status</th>
                                    {canManage && <th>Ações</th>}
                                </tr>
                            </thead>
                            <tbody>
                                {filteredSuppliers.map(supplier => (
                                    <tr key={supplier.id}>
                                        <td>
                                            <strong>{supplier.name}</strong>
                                            {supplier.notes && (
                                                <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                                                    {supplier.notes}
                                                </p>
                                            )}
                                        </td>
                                        <td>{supplier.category}</td>
                                        <td>{supplier.phone}</td>
                                        <td>{supplier.email || 'Não informado'}</td>
                                        <td>
                                            <Tag tone={supplier.isActive ? 'ok' : 'neutral'} dot>
                                                {supplier.isActive ? 'Ativo' : 'Inativo'}
                                            </Tag>
                                        </td>
                                        {canManage && (
                                            <td>
                                                <div style={{ display: 'flex', gap: 8 }}>
                                                    <IconBtn
                                                        icon={<Pencil size={14} />}
                                                        title={`Editar ${supplier.name}`}
                                                        onClick={() => setEditing(supplier)}
                                                    />
                                                    <IconBtn
                                                        icon={<Trash2 size={14} />}
                                                        danger
                                                        title={`Remover ${supplier.name}`}
                                                        onClick={() => setDeleting(supplier)}
                                                    />
                                                </div>
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </PageBody>
            {canManage && editing !== undefined && (
                <SupplierFormModal
                    supplier={editing}
                    onClose={() => setEditing(undefined)}
                    onSuccess={() => {
                        setEditing(undefined);
                        setRevision(value => value + 1);
                    }}
                />
            )}
            {canManage && (
                <DeleteModal
                    open={!!deleting}
                    isDeleting={busy}
                    title="Remover fornecedor"
                    description={
                        <>
                            Deseja remover o fornecedor {deleting?.name}? Se precisar manter o histórico, desative o
                            cadastro pela edição.
                        </>
                    }
                    onClose={() => setDeleting(null)}
                    onConfirm={handleDelete}
                />
            )}
        </div>
    );
}

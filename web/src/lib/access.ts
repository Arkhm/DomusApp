import type { User } from '../types/user';

/**
 * Quem tem acesso ao painel administrativo do DomusApp.
 * Espelha `api/src/lib/access.ts` — qualquer mudança aqui precisa ser
 * replicada lá. ADMIN e FUNCIONARIO têm acesso; MORADOR só se for síndica.
 */
export function hasPanelAccess(user: User | null | undefined): boolean {
    if (!user) return false;
    if (user.role === 'ADMIN' || user.role === 'FUNCIONARIO') return true;
    if (user.role === 'MORADOR' && user.isSyndic) return true;
    return false;
}

/**
 * RF-017: apenas ADMIN e FUNCIONARIO gerenciam fornecedores (síndica vê em leitura).
 */
export function canManageSuppliers(user: User | null | undefined): boolean {
    return !!user && (user.role === 'ADMIN' || user.role === 'FUNCIONARIO');
}

/**
 * Apenas ADMIN cria, edita ou remove residentes e unidades (FUNCIONARIO consulta em leitura).
 */
export function canManageUsers(user: User | null | undefined): boolean {
    return user?.role === 'ADMIN';
}

export function canManageUnits(user: User | null | undefined): boolean {
    return user?.role === 'ADMIN';
}

/** Seções restritas à equipe (ADMIN e FUNCIONARIO), indisponíveis para MORADOR síndico. */
export const STAFF_ONLY_PATHS = [
    '/usuarios',
    '/unidades',
    '/vagas',
    '/veiculos',
    '/pets',
] as const;

function normalizePath(pathname: string): string {
    const base = pathname.split(/[?#]/, 1)[0].trim();
    let decoded = base;
    try {
        decoded = decodeURIComponent(base);
    } catch {
        decoded = base;
    }
    const collapsed = decoded.toLowerCase().replace(/\/+/g, '/').replace(/\/+$/, '');
    return collapsed || '/';
}

export function isStaffOnlyPath(pathname: string): boolean {
    const normalized = normalizePath(pathname);
    return STAFF_ONLY_PATHS.some(
        (path) => normalized === path || normalized.startsWith(`${path}/`),
    );
}

/**
 * Autorização de rota do painel (fail-closed): exige acesso ao painel e restringe
 * as cinco seções operacionais apenas a ADMIN e FUNCIONARIO.
 */
export function canAccessPanelPath(user: User | null | undefined, pathname: string): boolean {
    if (!hasPanelAccess(user)) return false;
    if (isStaffOnlyPath(pathname)) {
        return user?.role === 'ADMIN' || user?.role === 'FUNCIONARIO';
    }
    return true;
}

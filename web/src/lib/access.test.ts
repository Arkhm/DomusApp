import { describe, expect, it } from 'vitest';
import type { User } from '../types/user';
import {
    STAFF_ONLY_PATHS,
    canAccessPanelPath,
    canManageSuppliers,
    canManageUnits,
    canManageUsers,
    hasPanelAccess,
    isStaffOnlyPath,
} from './access';

function fakeUser(overrides: Partial<User>): User {
    return {
        id: 'u-1',
        name: 'Pessoa Teste',
        email: 'teste@example.invalid',
        cpf: '00000000000',
        phone: null,
        role: 'MORADOR',
        status: 'ACTIVE',
        isSyndic: false,
        isCouncilMember: false,
        unitId: null,
        unit: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        ...overrides,
    };
}

const admin = fakeUser({ role: 'ADMIN' });
const employee = fakeUser({ role: 'FUNCIONARIO' });
const syndic = fakeUser({ role: 'MORADOR', isSyndic: true });
const resident = fakeUser({ role: 'MORADOR', isSyndic: false });

describe('access rules', () => {
    it('mantém acesso ao painel apenas para ADMIN, FUNCIONARIO e MORADOR síndico', () => {
        expect(hasPanelAccess(admin)).toBe(true);
        expect(hasPanelAccess(employee)).toBe(true);
        expect(hasPanelAccess(syndic)).toBe(true);
        expect(hasPanelAccess(resident)).toBe(false);
        expect(hasPanelAccess(null)).toBe(false);
        expect(hasPanelAccess(undefined)).toBe(false);
    });

    it('restringe escrita de residentes e unidades apenas para ADMIN', () => {
        expect(canManageUsers(admin)).toBe(true);
        expect(canManageUnits(admin)).toBe(true);

        for (const u of [employee, syndic, resident, null, undefined]) {
            expect(canManageUsers(u)).toBe(false);
            expect(canManageUnits(u)).toBe(false);
        }

        // Preserva regra existente de fornecedores.
        expect(canManageSuppliers(admin)).toBe(true);
        expect(canManageSuppliers(employee)).toBe(true);
        expect(canManageSuppliers(syndic)).toBe(false);
    });

    it('bloqueia as cinco seções restritas para MORADOR síndico com variações de caixa e barra', () => {
        const blockedVariants = [
            ...STAFF_ONLY_PATHS,
            '/Usuarios',
            '/UNIDADES',
            '/Vagas/',
            '/veiculos///',
            '/PETS/',
            '//usuarios/',
            '/usuarios/123',
            '/%75suarios',
            '/unidades?bloco=A',
        ];

        for (const path of blockedVariants) {
            expect(isStaffOnlyPath(path)).toBe(true);
            expect(canAccessPanelPath(syndic, path)).toBe(false);
            expect(canAccessPanelPath(resident, path)).toBe(false);
            expect(canAccessPanelPath(null, path)).toBe(false);
            expect(canAccessPanelPath(admin, path)).toBe(true);
            expect(canAccessPanelPath(employee, path)).toBe(true);
        }
    });

    it('preserva as demais seções do painel para síndico e bloqueia morador comum', () => {
        const allowedForSyndic = [
            '/dashboard',
            '/relatorios',
            '/comunicados',
            '/eventos',
            '/votacoes',
            '/areas-comuns',
            '/fornecedores',
            '/reservas',
            '/ocorrencias',
            '/cobrancas',
        ];

        for (const path of allowedForSyndic) {
            expect(isStaffOnlyPath(path)).toBe(false);
            expect(canAccessPanelPath(syndic, path)).toBe(true);
            expect(canAccessPanelPath(admin, path)).toBe(true);
            expect(canAccessPanelPath(employee, path)).toBe(true);
            expect(canAccessPanelPath(resident, path)).toBe(false);
        }

        // Sequência malformada não quebra a verificação.
        expect(isStaffOnlyPath('/%E0%A4%A')).toBe(false);
    });
});

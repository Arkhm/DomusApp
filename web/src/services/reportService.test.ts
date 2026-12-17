import { beforeEach, expect, it, vi } from 'vitest';
import { reportService } from './reportService';

const get = vi.hoisted(() => vi.fn());
vi.mock('./api', () => ({ default: { get } }));
beforeEach(() => { get.mockReset(); });

const empty = { totalUsers: 0, activeUsers: 0, residents: 0, employees: 0, adminUsers: 0 };

it('aceita totais zerados sem buscar cadastros', async () => {
    get.mockResolvedValue({ data: empty });
    await expect(reportService.userCounts()).resolves.toEqual(empty);
    expect(get.mock.calls).toEqual([['/reports/user-counts']]);
});

it.each([{}, { ...empty, residents: -1 }, { ...empty, employees: 0.5 }])(
    'rejeita totais incompletos ou inválidos sem recorrer à lista de usuários',
    async data => {
        get.mockResolvedValue({ data });
        await expect(reportService.userCounts()).rejects.toThrow('Contagens de usuários inválidas');
        expect(get.mock.calls).toEqual([['/reports/user-counts']]);
    },
);

import api from './api';
import type { ChargesReport, IncidentsReport, OccupancyReport, ReportPeriod, ReservationsReport, UserCounts } from '../types/report';
export const reportService = {
    async userCounts(): Promise<UserCounts> {
        const { data } = await api.get<UserCounts>('/reports/user-counts');
        const counts = [data.totalUsers, data.activeUsers, data.adminUsers, data.residents, data.employees];
        if (!counts.every(n => Number.isSafeInteger(n) && n >= 0)) {
            throw new Error('Contagens de usuários inválidas.');
        }
        return data;
    },
    async occupancy() { return (await api.get<OccupancyReport>('/reports/occupancy')).data; },
    async charges(params: ReportPeriod) { return (await api.get<ChargesReport>('/reports/charges-summary', { params })).data; },
    async incidents(params: ReportPeriod) { return (await api.get<IncidentsReport>('/reports/incidents', { params })).data; },
    async reservations(params: ReportPeriod) { return (await api.get<ReservationsReport>('/reports/reservations', { params })).data; },
};

import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { IncidentCategory, IncidentStatus, ParkingType, Prisma, ReservationStatus } from '@prisma/client';
import type { CommonArea, Event, Notice, Unit, User } from '@prisma/client';
import { prisma } from './lib/prisma';

function fakeCpf(base9: string): string {
    const digits = base9.split('').map(Number);
    const calcDigit = (slice: number[], startWeight: number) => {
        const rest = slice.reduce((sum, digit, index) => sum + digit * (startWeight - index), 0) % 11;
        return rest < 2 ? 0 : 11 - rest;
    };
    const d1 = calcDigit(digits, 10);
    const d2 = calcDigit([...digits, d1], 11);
    return `${base9}${d1}${d2}`;
}

const unitsData = [
    // Bloco A (5 unidades)
    { type: 'APARTMENT', block: 'Bloco A', number: '101' },
    { type: 'APARTMENT', block: 'Bloco A', number: '102' },
    { type: 'APARTMENT', block: 'Bloco A', number: '201' },
    { type: 'APARTMENT', block: 'Bloco A', number: '202' },
    { type: 'APARTMENT', block: 'Bloco A', number: '301' },
    // Bloco B (5 unidades)
    { type: 'APARTMENT', block: 'Bloco B', number: '101' },
    { type: 'APARTMENT', block: 'Bloco B', number: '102' },
    { type: 'APARTMENT', block: 'Bloco B', number: '201' },
    { type: 'APARTMENT', block: 'Bloco B', number: '202' },
    { type: 'APARTMENT', block: 'Bloco B', number: '301' },
];

const staffData = [
    { name: 'Carlos Porteiro (Dia)', email: 'carlos.portaria@domus.com', cpf: fakeCpf('140000001'), phone: '(62) 98888-3301', role: 'FUNCIONARIO' },
    { name: 'Ana Zeladora', email: 'ana.zeladoria@domus.com', cpf: fakeCpf('140000002'), phone: '(62) 98888-3302', role: 'FUNCIONARIO' },
];

const residentsData = [
    // Síndica (Bloco A · 101)
    { name: 'Maria Silva (Síndica)', email: 'maria.sindica@email.com', cpf: fakeCpf('250000001'), phone: '(62) 99101-1001', role: 'MORADOR', isSyndic: true, unitIndex: 0 },
    // Conselho (Bloco B · 101 e Bloco A · 102)
    { name: 'João Pereira (Conselho)', email: 'joao.conselho@email.com', cpf: fakeCpf('250000002'), phone: '(62) 99102-1002', role: 'MORADOR', isCouncilMember: true, unitIndex: 5 },
    { name: 'Beatriz Souza (Conselho)', email: 'beatriz.conselho@email.com', cpf: fakeCpf('250000003'), phone: '(62) 99103-1003', role: 'MORADOR', isCouncilMember: true, unitIndex: 1 },
    // Moradores comuns
    { name: 'Fernando Costa', email: 'fernando@email.com', cpf: fakeCpf('250000004'), phone: '(62) 99104-1004', role: 'MORADOR', unitIndex: 2 },
    { name: 'Camila Rocha', email: 'camila@email.com', cpf: fakeCpf('250000005'), phone: '(62) 99105-1005', role: 'MORADOR', unitIndex: 3 },
    { name: 'Ricardo Almeida', email: 'ricardo@email.com', cpf: fakeCpf('250000006'), phone: '(62) 99106-1006', role: 'MORADOR', unitIndex: 6 },
    { name: 'Patrícia Lima', email: 'patricia@email.com', cpf: fakeCpf('250000007'), phone: '(62) 99107-1007', role: 'MORADOR', unitIndex: 7 },
    { name: 'Eduardo Mendes', email: 'eduardo@email.com', cpf: fakeCpf('250000008'), phone: '(62) 99108-1008', role: 'MORADOR', unitIndex: 8 },
];

export async function seed() {
    const now = new Date();
    const dayMs = 86_400_000;
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(now).map(part => [part.type, part.value]));
    const today = new Date(`${parts.year}-${parts.month}-${parts.day}T00:00:00Z`);
    // Dias civis seguem o armazenamento de reservas/faturas; eventos são instantes de Brasília.
    const civilDate = (days: number) => new Date(today.getTime() + days * dayMs);
    const at = (days: number, time = '12:00') =>
        new Date(`${civilDate(days).toISOString().slice(0, 10)}T${time}:00-03:00`);
    const defaultPassword = await bcrypt.hash('123456', 10);
    const adminPassword = await bcrypt.hash('admin123', 10);

    console.log('Preparando dados fictícios de demonstração...');
    const result = await prisma.$transaction(async tx => {
        // Verificar antes de qualquer escrita evita duplicar registros em execuções repetidas.
        const existing = await Promise.all([
            tx.user.count(), tx.unit.count(), tx.commonArea.count(), tx.parkingSpot.count(),
            tx.supplier.count(), tx.paymentOperation.count(), tx.paymentWebhook.count(),
        ]);
        if (existing.some(count => count > 0)) return null;

        const units: Unit[] = [];
        for (const data of unitsData) {
            units.push(await tx.unit.create({ data: { ...data, createdAt: at(-120), updatedAt: at(-120) } }));
        }
        const admin = await tx.user.create({ data: {
            name: 'Administrador DomusApp', email: 'admin@domusapp.com', cpf: fakeCpf('130000001'),
            phone: '(62) 99999-0000', password: adminPassword, role: 'ADMIN', status: 'ACTIVE',
            createdAt: at(-110), updatedAt: at(-110),
        } });
        for (const staff of staffData) {
            await tx.user.create({ data: {
                ...staff, password: defaultPassword, status: 'ACTIVE', createdAt: at(-100), updatedAt: at(-100),
            } });
        }
        const residents: User[] = [];
        for (const resident of residentsData) {
            residents.push(await tx.user.create({ data: {
                name: resident.name, email: resident.email, cpf: resident.cpf, phone: resident.phone,
                role: resident.role, password: defaultPassword, status: 'ACTIVE',
                isSyndic: resident.isSyndic || false, isCouncilMember: resident.isCouncilMember || false,
                unitId: units[resident.unitIndex].id, createdAt: at(-100), updatedAt: at(-100),
            } }));
        }
        const syndic = residents[0];
        const joao = residents[1];

        const spots: Prisma.ParkingSpotCreateManyInput[] = units.map((unit, index) => ({
            number: `M-${String(index + 1).padStart(2, '0')}`,
            unitId: unit.id,
            type: ParkingType.RESIDENT,
        }));
        spots.push(
            { number: 'V-01', type: ParkingType.VISITOR },
            { number: 'V-02', type: ParkingType.VISITOR },
            { number: 'PCD-01', type: ParkingType.DISABLED },
            { number: 'PCD-02', type: ParkingType.DISABLED },
        );
        await tx.parkingSpot.createMany({ data: spots });
        for (const unit of units) {
            await tx.unit.update({ where: { id: unit.id }, data: {
                parkingSpots: await tx.parkingSpot.count({ where: { unitId: unit.id } }),
            } });
        }

        await tx.vehicle.createMany({ data: residents.slice(0, 6).map((resident, index) => ({
            plate: `DOM${String(1001 + index)}`,
            model: ['Fiat Argo', 'Honda Civic', 'Toyota Corolla', 'VW Polo', 'Hyundai HB20', 'Jeep Compass'][index],
            color: ['Branco', 'Prata', 'Preto', 'Azul', 'Cinza', 'Vermelho'][index],
            unitId: resident.unitId!,
        })) });

        await tx.pet.createMany({ data: [
            { name: 'Luna', species: 'CACHORRO', size: 'PEQUENO', ownerId: residents[0].id },
            { name: 'Thor', species: 'CACHORRO', size: 'GRANDE', ownerId: residents[1].id },
            { name: 'Mel', species: 'GATO', size: 'PEQUENO', ownerId: residents[3].id },
            { name: 'Pipoca', species: 'PASSARO', size: 'PEQUENO', ownerId: residents[4].id },
        ] });

        const noticesData = [
            { title: 'Dedetização semestral', content: 'A dedetização das áreas comuns ocorrerá na próxima semana, a partir das 08h. Mantenham os pets nos apartamentos.', priority: 'URGENT' },
            { title: 'Manutenção da piscina', content: 'A piscina está temporariamente fechada para manutenção preventiva. Consulte a administração antes de utilizá-la.', priority: 'URGENT' },
            { title: 'Regras de descarte de lixo', content: 'Deposite os recicláveis nas lixeiras azuis e desmonte as caixas de papelão antes do descarte.' },
            { title: 'Assembleia geral ordinária', content: 'Consulte a programação da assembleia para data, horário e pauta completa de prestação de contas.' },
            { title: 'Vistoria da garagem B-101', content: 'A equipe de manutenção irá conferir a impermeabilização da vaga vinculada à unidade B-101.', targetUnitId: joao.unitId! },
        ];
        const notices: Notice[] = [];
        for (const [index, data] of noticesData.entries()) {
            const createdAt = at(-10 + index);
            notices.push(await tx.notice.create({ data: {
                ...data, targetType: data.targetUnitId ? 'UNIT' : 'ALL', status: 'PUBLISHED',
                priority: data.priority ?? 'NORMAL', authorId: index % 2 ? syndic.id : admin.id,
                createdAt, updatedAt: createdAt,
            } }));
        }

        const eventsData: Prisma.EventCreateManyInput[] = [
            { title: 'Manutenção dos portões', content: 'Utilize o acesso de pedestres durante os ajustes programados.', eventDate: at(3, '09:00'), location: 'Entrada principal', category: 'MANUTENCAO', authorId: admin.id },
            { title: 'Assembleia geral ordinária', content: 'Prestação de contas e votação das melhorias do próximo semestre.', eventDate: at(7, '19:30'), location: 'Salão de festas', category: 'ASSEMBLEIA', capacity: 60, authorId: admin.id },
            { title: 'Encontro dos moradores', content: 'Confraternização para integração das famílias do condomínio.', eventDate: at(12, '16:00'), location: 'Churrasqueira', category: 'CONFRATERNIZACAO', capacity: 30, authorId: syndic.id },
        ];
        const events: Event[] = [];
        for (const [index, data] of eventsData.entries()) {
            const createdAt = at(-6 + index);
            events.push(await tx.event.create({ data: { ...data, createdAt, updatedAt: createdAt } }));
        }

        // Leituras apenas de conteúdo publicado e destinado a quem leu.
        for (const [noticeIndex, residentIndex] of [[0, 0], [2, 3]]) {
            await tx.noticeRead.create({ data: {
                noticeId: notices[noticeIndex].id, userId: residents[residentIndex].id, readAt: at(-1),
            } });
            await tx.notificationRead.create({ data: {
                type: 'NOTICE', sourceId: notices[noticeIndex].id, userId: residents[residentIndex].id, readAt: at(-1),
            } });
        }
        await tx.notificationRead.create({ data: {
            type: 'EVENT', sourceId: events[1].id, userId: syndic.id, readAt: at(-1),
        } });

        const votingsData = [
            { title: 'Nova cor da fachada do condomínio', description: 'Escolha a cor da próxima pintura externa.', startDate: at(-2), endDate: at(7), options: ['Branco gelo', 'Cinza claro', 'Bege areia'], voters: [residents[0], residents[2], residents[3]], authorId: admin.id },
            { title: 'Horário limite do salão de festas', description: 'Definição do horário de encerramento aos finais de semana.', startDate: at(-25), endDate: at(-5), options: ['Até 22h', 'Até 00h', 'Até 02h'], voters: residents.slice(0, 6), authorId: syndic.id },
        ];
        let totalVotes = 0;
        for (const data of votingsData) {
            const voting = await tx.voting.create({ data: {
                title: data.title, description: data.description, startDate: data.startDate, endDate: data.endDate,
                authorId: data.authorId, createdAt: new Date(data.startDate.getTime() - dayMs),
                options: { create: data.options.map(text => ({ text, createdAt: new Date(data.startDate.getTime() - dayMs) })) },
            }, include: { options: true } });
            for (const [index, resident] of data.voters.entries()) {
                const option = voting.options[index % voting.options.length];
                await tx.votingVote.create({ data: {
                    votingId: voting.id, optionId: option.id, unitId: resident.unitId!, userId: resident.id,
                    createdAt: new Date(data.startDate.getTime() + 3_600_000),
                } });
                await tx.votingOption.update({ where: { id: option.id }, data: { votes: { increment: 1 } } });
                totalVotes++;
            }
        }

        const areas: CommonArea[] = [];
        for (const data of [
            { name: 'Salão de festas', description: 'Espaço com mesas, cadeiras e cozinha de apoio.', capacity: 60, rules: 'Respeitar o horário reservado e devolver o espaço limpo.' },
            { name: 'Churrasqueira', description: 'Área coberta para confraternizações.', capacity: 30, rules: 'Não utilizar som em volume excessivo e recolher o lixo.' },
            { name: 'Quadra poliesportiva', description: 'Quadra para atividades esportivas.', capacity: 20, rules: 'Usar calçados adequados. Não levar recipientes de vidro.' },
            { name: 'Sala de reuniões', description: 'Sala para reuniões e pequenos encontros.', capacity: 10, rules: 'Manter as portas fechadas e respeitar o limite de pessoas.' },
            { name: 'Piscina', description: 'Temporariamente fechada para manutenção.', capacity: 25, rules: 'Uso suspenso até nova comunicação.', isActive: false },
        ]) areas.push(await tx.commonArea.create({ data: { ...data, createdAt: at(-100) } }));

        const reservations = [
            { area: 0, resident: 1, day: 7, status: ReservationStatus.PENDING },
            { area: 1, resident: 0, day: 8, status: ReservationStatus.PENDING },
            { area: 0, resident: 3, day: 10, status: ReservationStatus.APPROVED },
            { area: 1, resident: 4, day: -4, status: ReservationStatus.APPROVED },
            { area: 2, resident: 5, day: -6, status: ReservationStatus.REJECTED },
            { area: 3, resident: 6, day: 9, status: ReservationStatus.CANCELLED },
        ];
        await tx.reservation.createMany({ data: reservations.map(data => ({
            commonAreaId: areas[data.area].id, userId: residents[data.resident].id, date: civilDate(data.day),
            startTime: '14:00', endTime: '17:00', status: data.status,
            rejectionReason: data.status === 'REJECTED' ? 'Horário indisponível por manutenção preventiva.' : null,
            createdAt: at(Math.min(data.day - 7, -2)), updatedAt: at(Math.min(data.day - 5, -1)),
        })) });

        const incidentsData = [
            {
                title: 'Iluminação fraca na garagem do Bloco B',
                description: 'Duas luminárias próximas à vaga do Bloco B estão piscando à noite. Solicito verificação.',
                category: IncidentCategory.MANUTENCAO,
                status: IncidentStatus.OPEN,
                resident: joao,
                day: -1,
                response: null,
            },
            {
                title: 'Som alto após o horário permitido',
                description: 'Relato de volume acima do combinado após as 22h no último fim de semana.',
                category: IncidentCategory.BARULHO,
                status: IncidentStatus.IN_PROGRESS,
                resident: residents[3],
                day: -4,
                response: 'Recebemos a ocorrência e a portaria já registrou orientação à unidade.',
            },
            {
                title: 'Limpeza do hall do Bloco A',
                description: 'Necessário reforço na limpeza próximo ao elevador de serviço do Bloco A.',
                category: IncidentCategory.LIMPEZA,
                status: IncidentStatus.RESOLVED,
                resident: residents[4],
                day: -8,
                response: 'Equipe de zeladoria realizou a limpeza e normalizou o acesso.',
            },
        ];
        await tx.incident.createMany({ data: incidentsData.map(item => {
            const createdAt = at(item.day);
            const respondedAt = item.response ? at(item.day + 1) : null;
            return {
                title: item.title, description: item.description, category: item.category,
                status: item.status, authorId: item.resident.id, unitId: item.resident.unitId,
                response: item.response, createdAt, respondedAt, updatedAt: respondedAt ?? createdAt,
            };
        }) });

        const suppliersData = [
            // Domínios example.com são reservados para exemplos (RFC 2606): nenhum e-mail real.
    { name: 'Luz & Força Serviços Elétricos', category: 'Elétrica', phone: '(62) 99123-4501', email: 'contato@luzeforca.example.com', notes: 'Atendimento emergencial 24h para quadros e bombas.', isActive: true },
            { name: 'HidroMaster Encanamentos', category: 'Hidráulica', phone: '(62) 99234-5602', email: 'orcamentos@hidromaster.example.com', notes: 'Reparos de colunas, registros e caixas d’água.', isActive: true },
            { name: 'Verde Vida Paisagismo', category: 'Jardinagem', phone: '(62) 99345-6703', email: 'atendimento@verdevida.example.com', notes: 'Poda semanal e manutenção dos canteiros.', isActive: true },
            { name: 'BioShield Controle de Pragas', category: 'Dedetização', phone: '(62) 99456-7804', email: 'agenda@bioshield.example.com', notes: 'Dedetização semestral com laudo técnico.', isActive: true },
            { name: 'ElevaTech Manutenção', category: 'Elevadores', phone: '(62) 99567-8905', email: null, notes: 'Contrato anterior encerrado; mantido apenas para consulta.', isActive: false },
        ];
        await tx.supplier.createMany({ data: suppliersData.map(supplier => ({
            ...supplier, createdAt: at(-60), updatedAt: at(-60),
        })) });

        const invoicePlan = [
            { resident: 0, status: 'PAID', day: -38, amount: '420.00', type: 'MONTHLY_FEE' },
            { resident: 1, status: 'PAID', day: -35, amount: '420.00', type: 'MONTHLY_FEE' },
            { resident: 2, status: 'PAID', day: -12, amount: '420.00', type: 'MONTHLY_FEE' },
            { resident: 3, status: 'PAID', day: -8, amount: '450.00', type: 'MONTHLY_FEE' },
            { resident: 1, status: 'PENDING', day: 6, amount: '420.00', type: 'MONTHLY_FEE' },
            { resident: 4, status: 'PENDING', day: 8, amount: '420.00', type: 'MONTHLY_FEE' },
            { resident: 5, status: 'PENDING', day: 12, amount: '120.00', type: 'EXTRAORDINARY' },
            { resident: 6, status: 'OVERDUE', day: -10, amount: '420.00', type: 'MONTHLY_FEE' },
            { resident: 7, status: 'OVERDUE', day: -6, amount: '420.00', type: 'MONTHLY_FEE' },
            { resident: 2, status: 'OVERDUE', day: -3, amount: '150.00', type: 'EXTRAORDINARY' },
        ];
        for (const item of invoicePlan) {
            const resident = residents[item.resident];
            const dueDate = civilDate(item.day);
            const referenceMonth = new Date(Date.UTC(dueDate.getUTCFullYear(), dueDate.getUTCMonth(), 1));
            const paidAt = item.status === 'PAID' ? new Date(dueDate.getTime() - 2 * dayMs) : null;
            const createdAt = new Date(dueDate.getTime() - 10 * dayMs);
            const decimalAmount = new Prisma.Decimal(item.amount);
            await tx.invoice.create({ data: {
                description: `${item.type === 'EXTRAORDINARY' ? 'Taxa extraordinária' : 'Taxa condominial'} — demonstração ${referenceMonth.toISOString().slice(0, 7)}`,
                amount: decimalAmount, dueDate, referenceMonth, status: item.status, type: item.type,
                userId: resident.id, unitId: resident.unitId!, paymentSource: 'SEED', paidAt,
                createdAt, updatedAt: paidAt ?? createdAt,
                audits: { create: {
                    actorId: admin.id, source: 'SYSTEM', action: 'SEED',
                    reason: 'Dado fictício de demonstração, sem emissão no provedor.',
                    fromStatus: 'PENDING', toStatus: item.status, amount: decimalAmount,
                    createdAt: paidAt ?? createdAt,
                } },
            } });
        }

        return {
            unidades: units.length,
            usuarios: 1 + staffData.length + residents.length,
            vagas: spots.length,
            veiculos: 6,
            pets: 4,
            comunicados: notices.length,
            eventos: events.length,
            votacoes: votingsData.length,
            votos: totalVotes,
            areasComuns: areas.length,
            reservas: reservations.length,
            ocorrencias: incidentsData.length,
            fornecedores: suppliersData.length,
            faturas: invoicePlan.length,
        };
    }, { maxWait: 10_000, timeout: 60_000 });

    if (!result) {
        console.log('Banco já populado. Seed ignorado; nenhum registro foi alterado.');
        return null;
    }
    console.table(result);
    console.log('Seed concluído. Dados financeiros são fictícios e não emitem pagamentos.');
    return result;
}

const isEntrypoint = process.argv[1]?.replace(/\\/g, '/').endsWith('/seed.ts') ?? false;
if (isEntrypoint) {
    seed()
        .catch(error => {
            console.error('Erro ao executar seed:', error);
            process.exitCode = 1;
        })
        .finally(async () => { await prisma.$disconnect(); });
}

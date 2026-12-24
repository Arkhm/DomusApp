import test from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../src/lib/prisma';
import { isValidCpf } from '../src/lib/cpf';
import { authService } from '../src/services/authService';
import { reportRepository } from '../src/repositories/reportRepository';
import { seed } from '../src/seed';

async function clearSeedTables() {
  await prisma.$transaction([
    prisma.invoiceAudit.deleteMany(),
    prisma.invoice.deleteMany(),
    prisma.incident.deleteMany(),
    prisma.reservation.deleteMany(),
    prisma.commonArea.deleteMany(),
    prisma.supplier.deleteMany(),
    prisma.votingVote.deleteMany(),
    prisma.votingOption.deleteMany(),
    prisma.voting.deleteMany(),
    prisma.notificationRead.deleteMany(),
    prisma.noticeRead.deleteMany(),
    prisma.notice.deleteMany(),
    prisma.event.deleteMany(),
    prisma.pet.deleteMany(),
    prisma.vehicle.deleteMany(),
    prisma.parkingSpot.deleteMany(),
    prisma.user.deleteMany(),
    prisma.unit.deleteMany(),
  ]);
}

test('seed realista: contagens, idempotência, login das contas do roteiro e gráficos', { skip: process.env.RUN_DB_INTEGRATION !== 'true' }, async t => {
  assert.match(process.env.DATABASE_NAME ?? '', /_test$/, 'Integração exige banco terminado em _test.');
  t.after(async () => {
    try {
      await clearSeedTables();
    } finally {
      await prisma.$disconnect();
    }
  });

  await clearSeedTables();
  const first = await seed();
  assert.ok(first, 'Primeira execução do seed deve popular o banco.');
  const second = await seed();
  assert.equal(second, null, 'Segunda execução do seed deve ser idempotente.');

  const [units, users, events, notices, reservations, incidents, suppliers, invoices, spots] = await Promise.all([
    prisma.unit.findMany(),
    prisma.user.findMany(),
    prisma.event.findMany(),
    prisma.notice.findMany(),
    prisma.reservation.findMany({ include: { user: true } }),
    prisma.incident.findMany({ include: { author: true } }),
    prisma.supplier.findMany(),
    prisma.invoice.findMany(),
    prisma.parkingSpot.findMany(),
  ]);

  assert.equal(units.length, 10);
  assert.deepEqual([...new Set(units.map(u => u.block))].sort(), ['Bloco A', 'Bloco B']);
  assert.equal(units.filter(u => u.block === 'Bloco A').length, 5);
  assert.equal(units.filter(u => u.block === 'Bloco B').length, 5);

  const residents = users.filter(u => u.role === 'MORADOR');
  assert.equal(residents.length, 8);
  assert.ok(users.every(u => isValidCpf(u.cpf)), 'Todos os usuários devem ter CPF válido.');

  const admin = users.find(u => u.email === 'admin@domusapp.com');
  const carlos = users.find(u => u.email === 'carlos.portaria@domus.com');
  const joao = users.find(u => u.email === 'joao.conselho@email.com');
  const maria = users.find(u => u.email === 'maria.sindica@email.com');
  assert.equal(admin?.role, 'ADMIN');
  assert.equal(carlos?.role, 'FUNCIONARIO');
  assert.equal(joao?.role, 'MORADOR');
  assert.equal(joao?.isCouncilMember, true);
  assert.equal(maria?.isSyndic, true);

  assert.equal(events.length, 3);
  assert.equal(notices.length, 5);
  assert.ok(notices.every(n => n.status === 'PUBLISHED'));
  assert.ok(notices.some(n => n.targetType === 'UNIT' && n.targetUnitId === joao?.unitId));

  const pendingReservations = reservations.filter(r => r.status === 'PENDING');
  assert.equal(pendingReservations.length, 2);
  assert.ok(pendingReservations.some(r => r.userId === joao?.id && r.date.getTime() > Date.now()));

  const openIncidents = incidents.filter(i => i.status === 'OPEN');
  assert.equal(openIncidents.length, 1);
  assert.equal(openIncidents[0]?.authorId, joao?.id);
  assert.equal(openIncidents[0]?.response, null);
  assert.ok(incidents.filter(i => i.authorId !== joao?.id && i.response !== null).length >= 1);

  assert.ok(suppliers.length >= 4);
  for (const cat of ['Elétrica', 'Hidráulica', 'Jardinagem', 'Dedetização']) {
    assert.ok(suppliers.some(s => s.category === cat));
  }
  assert.ok(suppliers.some(s => !s.isActive));

  assert.ok(invoices.some(i => i.status === 'PENDING'));
  assert.ok(invoices.some(i => i.status === 'PAID'));
  assert.ok(invoices.some(i => i.status === 'OVERDUE'));
  assert.ok(invoices.some(i => i.unitId === joao?.unitId));

  assert.ok(spots.some(s => s.type === 'RESIDENT' && s.unitId !== null));
  assert.ok(spots.some(s => s.type === 'VISITOR'));
  assert.ok(spots.some(s => s.type === 'DISABLED'));

  const now = new Date();
  const startDate = new Date(now.getTime() - 60 * 86_400_000).toISOString().slice(0, 10);
  const endDate = new Date(now.getTime() + 30 * 86_400_000).toISOString().slice(0, 10);
  const [occ, charges, repIncidents, repRes] = await Promise.all([
    reportRepository.occupancy(),
    reportRepository.charges({ startDate, endDate }, now),
    reportRepository.incidents({ startDate, endDate }),
    reportRepository.reservations({ startDate, endDate }),
  ]);
  assert.ok(occ.length === 2);
  assert.ok(charges.length > 0);
  assert.ok(repIncidents.byCategory.length > 0);
  assert.ok(repRes.length > 0);

  for (const [email, secret] of [
    ['admin@domusapp.com', 'admin123'],
    ['carlos.portaria@domus.com', '123456'],
    ['joao.conselho@email.com', '123456'],
  ] as const) {
    const login = await authService.login(email, secret);
    assert.equal(login.user.email, email);
    assert.ok(login.token.length > 0);
  }
});

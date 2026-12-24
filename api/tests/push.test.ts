import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import request from 'supertest';
import app from '../src/app';
import { createAuthTokens } from '../src/lib/authTokens';
import { prisma } from '../src/lib/prisma';
import { pushTokenRepository } from '../src/repositories/pushTokenRepository';
import { incidentService } from '../src/services/incidentService';
import { invoiceService } from '../src/services/invoiceService';
import { noticeService } from '../src/services/noticeService';
import { pushService } from '../src/services/pushService';
import { reservationService } from '../src/services/reservationService';
import { paymentRepository } from '../src/repositories/paymentRepository';
import { unitRepository } from '../src/repositories/unitRepository';
import { userRepository } from '../src/repositories/userRepository';

const route = '/notifications/push-token';
const enabled = process.env.RUN_DB_INTEGRATION === 'true';
const exampleToken = () => `ExpoPushToken[${randomUUID()}]`;
const message = {
  title: 'Teste de notificação', body: 'Mensagem de teste',
  data: { type: 'NOTICE' as const, sourceId: 'comunicado-de-teste' },
};
type Sent = typeof message & { to: string };

test('push: registro e remoção exigem autenticação', async () => {
  await request(app).post(route).send({ token: exampleToken(), platform: 'ios' }).expect(401);
  await request(app).delete(route).send({ token: exampleToken() }).expect(401);
});

test('push: usa lotes de até 100, configuração opt-in e tolera falha de rede', async t => {
  const previous = process.env.PUSH_ENABLED;
  const access = process.env.EXPO_ACCESS_TOKEN;
  t.after(() => {
    if (previous === undefined) delete process.env.PUSH_ENABLED;
    else process.env.PUSH_ENABLED = previous;
    if (access === undefined) delete process.env.EXPO_ACCESS_TOKEN;
    else process.env.EXPO_ACCESS_TOKEN = access;
  });
  const records = Array.from({ length: 101 }, () => ({
    id: randomUUID(), userId: 'morador', token: exampleToken(), updatedAt: new Date(),
  }));
  const find = t.mock.method(pushTokenRepository, 'findActiveTokens', async () => records);
  const sizes: number[] = [];
  const headers: (string | null)[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(url, 'https://exp.host/--/api/v2/push/send');
    assert.equal(options.method, 'POST');
    const sent: Sent[] = JSON.parse(String(options.body));
    sizes.push(sent.length);
    headers.push(new Headers(options.headers).get('Authorization'));
    if (sent.length === 100) throw new Error('Falha de rede simulada.');
    return Response.json({ data: sent.map(() => ({ status: 'ok' })) });
  });

  delete process.env.PUSH_ENABLED;
  await pushService.notifyUsers(['morador'], message);
  assert.equal(find.mock.callCount(), 0);

  process.env.PUSH_ENABLED = 'true';
  delete process.env.EXPO_ACCESS_TOKEN;
  await pushService.notifyUsers(['morador'], message);
  assert.deepEqual(sizes, [100, 1]);
  assert.deepEqual(headers, [null, null]);

  const fictitiousAccess = randomUUID();
  process.env.EXPO_ACCESS_TOKEN = fictitiousAccess;
  await pushService.notifyUsers(['morador'], message);
  assert.deepEqual(sizes, [100, 1, 100, 1]);
  assert.deepEqual(headers.slice(2), Array(2).fill(`Bearer ${fictitiousAccess}`));
});

test('push: registro, destinatários e gatilhos com MySQL isolado', { skip: !enabled }, async t => {
  assert.match(process.env.DATABASE_NAME ?? '', /_test$/, 'Integração exige um banco de teste.');
  const suffix = randomUUID();
  const units = [randomUUID(), randomUUID()];
  const areaId = randomUUID();
  const credentials = [
    { role: 'ADMIN', status: 'ACTIVE', unitId: units[0] },
    { role: 'MORADOR', status: 'ACTIVE', unitId: units[0] },
    { role: 'MORADOR', status: 'ACTIVE', unitId: units[1] },
    { role: 'MORADOR', status: 'INACTIVE', unitId: units[0] },
  ];
  const users = credentials.map((user, i) => ({
    ...user, id: randomUUID(), name: `Pessoa push ${i}`, password: 'hash-teste',
    email: `push-${i}-${suffix}@example.com`, cpf: `push-${i}-${suffix}`,
  }));
  const [admin, resident, other] = [users[0]!, users[1]!, users[2]!];
  const tokens = users.map(() => exampleToken());
  const authorization = (user: typeof admin) =>
    `Bearer ${createAuthTokens({ id: user.id, role: user.role, isSyndic: false, tokenVersion: 0 }).token}`;
  const oldEnabled = process.env.PUSH_ENABLED;
  t.after(async () => {
    if (oldEnabled === undefined) delete process.env.PUSH_ENABLED;
    else process.env.PUSH_ENABLED = oldEnabled;
    try {
      const ids = users.map(user => user.id);
      await prisma.notice.deleteMany({ where: { authorId: admin.id } });
      await prisma.commonArea.deleteMany({ where: { id: areaId } });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
      await prisma.unit.deleteMany({ where: { id: { in: units } } });
    } finally {
      await prisma.$disconnect();
    }
  });
  process.env.PUSH_ENABLED = 'true';
  const messages: Sent[] = [];
  const pending: Promise<void>[] = [];
  const notifyNotice = pushService.notifyNotice;
  const notifyUsers = pushService.notifyUsers;
  t.mock.method(pushService, 'notifyNotice', (notice: Parameters<typeof notifyNotice>[0]) => {
    const delivery = notifyNotice(notice);
    pending.push(delivery);
    return delivery;
  });
  t.mock.method(pushService, 'notifyUsers', (ids: string[], payload: Parameters<typeof notifyUsers>[1]) => {
    const delivery = notifyUsers(ids, payload);
    pending.push(delivery);
    return delivery;
  });
  let expired: string | undefined;
  t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    const batch: Sent[] = JSON.parse(String(options.body));
    messages.push(...batch);
    return Response.json({ data: batch.map(({ to }) => to === expired
      ? { status: 'error', details: { error: 'DeviceNotRegistered' } } : { status: 'ok' }) });
  });
  async function sent() {
    for (let i = 0; i < pending.length; i++) await pending[i];
    pending.length = 0;
    return messages.splice(0);
  }

  await prisma.unit.createMany({ data: units.map((id, i) => ({ id, number: String(i + 1), block: suffix })) });
  await prisma.user.createMany({ data: users });

  await t.test('valida, reatribui e só exclui o token da própria conta', async () => {
    const token = exampleToken();
    const register = (user: typeof admin, body: object) => request(app).post(route)
      .set('Authorization', authorization(user)).send(body);
    const remove = (user: typeof admin, body: object) => request(app).delete(route)
      .set('Authorization', authorization(user)).send(body);
    await register(resident, { token: 'formato-inválido', platform: 'ios' }).expect(400);
    await register(resident, { token, platform: 'web' }).expect(400);
    await remove(resident, { token: 'inválido' }).expect(400);
    await register(resident, { token, platform: 'ios', userId: other.id }).expect(204);
    assert.equal((await prisma.pushToken.findUnique({ where: { token } }))?.userId, resident.id);
    await register(other, { token, platform: 'android' }).expect(204);
    await remove(resident, { token }).expect(204);
    const record = await prisma.pushToken.findUnique({ where: { token } });
    assert.equal(record?.userId, other.id);
    assert.equal(record?.platform, 'android');
    await remove(other, { token }).expect(204);
    await remove(other, { token }).expect(204);
    assert.equal(await prisma.pushToken.count({ where: { token } }), 0);
  });

  await prisma.pushToken.createMany({ data: users.map((user, i) => ({ userId: user.id, token: tokens[i]!, platform: 'android' })) });

  await t.test('comunicado ALL exclui autor e inativos; UNIT só envia à unidade ao publicar', async () => {
    const all = await noticeService.create({ title: 'Comunicado geral', content: 'Conteúdo', authorId: admin.id });
    const general = await sent();
    assert.deepEqual(general.map(item => item.to).sort(), [tokens[1], tokens[2]].sort());
    assert.ok(general.every(item => item.data.type === 'NOTICE' && item.data.sourceId === all.id
      && item.title === 'Novo comunicado' && item.body === all.title));

    const draft = await noticeService.create({
      title: 'Comunicado da unidade', content: 'Conteúdo', authorId: admin.id,
      targetType: 'UNIT', targetUnitId: units[0], status: 'DRAFT',
    });
    assert.deepEqual(await sent(), []);
    const published = await noticeService.update(draft.id, { status: 'PUBLISHED' }, admin);
    assert.deepEqual(await sent(), [{
      to: tokens[1], data: { type: 'NOTICE', sourceId: published.id },
      title: 'Novo comunicado', body: published.title,
    }]);
    await noticeService.update(draft.id, { status: 'PUBLISHED' }, admin);
    assert.deepEqual(await sent(), []);
  });

  await t.test('aprovação e rejeição de reserva enviam ao dono após a gravação', async () => {
    const area = await prisma.commonArea.create({ data: { id: areaId, name: 'Salão de festas' } });
    const date = new Date('2099-02-04T00:00:00.000Z');
    for (const [action, title] of [['approve', 'Reserva aprovada'], ['reject', 'Reserva rejeitada']] as const) {
      const reservation = await prisma.reservation.create({ data: {
        userId: resident.id, commonAreaId: area.id, date, startTime: '13:00', endTime: '14:00',
      } });
      await reservationService.changeStatus(reservation.id, admin, action);
      assert.deepEqual(await sent(), [{
        to: tokens[1], data: { type: 'RESERVATION', sourceId: reservation.id },
        title, body: 'Salão de festas — 04/02',
      }]);
    }
  });

  await t.test('só responde por push quando o texto da ocorrência muda', async () => {
    const incident = await prisma.incident.create({ data: {
      title: 'Falha na iluminação', description: 'Lâmpada apagada.', category: 'MANUTENCAO',
      authorId: resident.id, unitId: units[0],
    } });
    const expected = [{
      to: tokens[1], data: { type: 'INCIDENT', sourceId: incident.id },
      title: 'Sua ocorrência foi respondida', body: incident.title,
    }];
    await incidentService.update(incident.id, { response: 'Equipe avisada.' }, admin);
    assert.deepEqual(await sent(), expected);
    await incidentService.update(incident.id, { response: 'Equipe avisada.' }, admin);
    await incidentService.update(incident.id, { response: '' }, admin);
    assert.deepEqual(await sent(), []);
    await incidentService.update(incident.id, { response: 'Reparo concluído.' }, admin);
    assert.deepEqual(await sent(), expected);
  });

  await t.test('DeviceNotRegistered remove só o dispositivo recusado', async () => {
    expired = tokens[1];
    await pushService.notifyUsers([resident.id, other.id, users[3]!.id], message);
    assert.deepEqual((await sent()).map(item => item.to).sort(), [tokens[1], tokens[2]].sort());
    assert.equal(await prisma.pushToken.count({ where: { token: expired } }), 0);
    assert.equal(await prisma.pushToken.count({ where: { token: tokens[2] } }), 1);
  });
});

test('push: criação de cobrança envia notificação INVOICE ao usuário alvo e ignora repetição idempotente', async t => {
  const prevEnv = {
    MERCADO_PAGO_ACCESS_TOKEN: process.env.MERCADO_PAGO_ACCESS_TOKEN,
    MERCADO_PAGO_SELLER_ID: process.env.MERCADO_PAGO_SELLER_ID,
    MERCADO_PAGO_SANDBOX: process.env.MERCADO_PAGO_SANDBOX,
  };
  t.after(() => {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
  process.env.MERCADO_PAGO_ACCESS_TOKEN = 'token-teste';
  process.env.MERCADO_PAGO_SELLER_ID = '123';
  process.env.MERCADO_PAGO_SANDBOX = 'true';

  const unitId = randomUUID();
  const userId = randomUUID();
  let existingOp: Awaited<ReturnType<typeof paymentRepository.createOperation>> | null = null;

  t.mock.method(userRepository, 'findById', async () => ({
    id: userId, name: 'Fernando', email: 'fernando@example.com', cpf: '12345678901',
    status: 'ACTIVE', unitId, role: 'MORADOR', isSyndic: false,
  }) as unknown as Awaited<ReturnType<typeof userRepository.findById>>);
  t.mock.method(unitRepository, 'findById', async () => ({ id: unitId }) as Awaited<ReturnType<typeof unitRepository.findById>>);
  t.mock.method(paymentRepository, 'findOperation', async () => existingOp);
  t.mock.method(paymentRepository, 'createOperation', async (data: Parameters<typeof paymentRepository.createOperation>[0]) => {
    const inv = (data.invoices?.create as Array<{ id: string; userId: string; description: string }>)[0]!;
    existingOp = {
      id: randomUUID(),
      requestHash: data.requestHash,
      invoices: [{ id: inv.id, userId: inv.userId, description: inv.description, paymentAttempt: null }],
    } as unknown as Awaited<ReturnType<typeof paymentRepository.createOperation>>;
    return existingOp;
  });

  const calls: Array<{ userIds: string[]; message: unknown }> = [];
  t.mock.method(pushService, 'notifyUsers', async (userIds: string[], msg: unknown) => {
    calls.push({ userIds, message: msg });
  });

  const actor = { id: randomUUID(), role: 'ADMIN', isSyndic: false };
  const payload = { userId, unitId, description: 'Taxa condominial Dezembro', amount: 450, dueDate: '2099-12-10', type: 'MONTHLY_FEE' };
  const created = await invoiceService.createOperation(payload, 'chave-idempotencia-push-1', actor, false);
  const createdInvoiceId = created.invoices[0]!.id;

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], {
    userIds: [userId],
    message: {
      title: 'Nova cobrança disponível',
      body: 'Taxa condominial Dezembro',
      data: { type: 'INVOICE', sourceId: createdInvoiceId },
    },
  });

  // Segunda chamada com mesma Idempotency-Key retorna operação existente sem reenviar push
  await invoiceService.createOperation(payload, 'chave-idempotencia-push-1', actor, false);
  assert.equal(calls.length, 1);
});

import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import request from 'supertest';
import app from '../src/app';
import { createAuthTokens } from '../src/lib/authTokens';
import { prisma } from '../src/lib/prisma';
import { userRepository } from '../src/repositories/userRepository';
import { reportService } from '../src/services/reportService';

const route = '/reports/user-counts';
const account = (role: string, isSyndic = false) => ({
  id: randomUUID(), role, isSyndic, status: 'ACTIVE', tokenVersion: 0,
});
const bearer = (actor: ReturnType<typeof account>) =>
  'Bearer ' + createAuthTokens({ ...actor, role: 'ADMIN' }).token;

type Group = { role: string; status: string; _count: { _all: number } };

function mockGroups(t: TestContext, rows: Group[] = []) {
  const original = prisma.user.groupBy;
  const groupBy = t.mock.fn(async (_args: Prisma.UserGroupByArgs) => rows);
  prisma.user.groupBy = groupBy as unknown as typeof original;
  t.after(() => { prisma.user.groupBy = original; });
  return groupBy;
}

test('contagens: agrega todos os estados e retorna somente os cinco totais', async t => {
  const admin = account('ADMIN');
  const employee = account('FUNCIONARIO');
  t.mock.method(userRepository, 'findAuthState', async (id: string) =>
    [admin, employee].find(actor => actor.id === id) ?? null);

  const groupBy = mockGroups(t, [
    { role: 'MORADOR', status: 'ACTIVE', _count: { _all: 4 } },
    { role: 'MORADOR', status: 'INACTIVE', _count: { _all: 3 } },
    { role: 'FUNCIONARIO', status: 'INACTIVE', _count: { _all: 2 } },
    { role: 'ADMIN', status: 'ACTIVE', _count: { _all: 1 } },
    { role: 'ADMIN', status: 'INACTIVE', _count: { _all: 3 } },
    { role: 'VISITANTE', status: 'ACTIVE', _count: { _all: 2 } },
    { role: 'VISITANTE', status: 'PENDING', _count: { _all: 1 } },
  ]);
  const response = await request(app).get(route).set('Authorization', bearer(admin)).expect(200);
  assert.deepEqual(response.body, { totalUsers: 16, activeUsers: 7, residents: 7, employees: 2, adminUsers: 4 });
  assert.equal(groupBy.mock.callCount(), 1);
  assert.deepEqual(groupBy.mock.calls[0]?.arguments, [{ by: ['role', 'status'], _count: { _all: true } }]);

  groupBy.mock.mockImplementation(async () => []);
  const empty = await request(app).get(route).set('Authorization', bearer(employee)).expect(200);
  assert.deepEqual(empty.body, { totalUsers: 0, activeUsers: 0, residents: 0, employees: 0, adminUsers: 0 });
  assert.equal(groupBy.mock.callCount(), 2);
});

test('contagens: bloqueia acesso sem sessão, de morador e de síndico', async t => {
  const denied = [account('MORADOR'), account('MORADOR', true), account('SYNDIC')];
  t.mock.method(userRepository, 'findAuthState', async (id: string) =>
    denied.find(actor => actor.id === id) ?? null);

  const groupBy = mockGroups(t);

  await request(app).get(route).expect(401);
  for (const actor of denied) {
    await request(app).get(route).set('Authorization', bearer(actor)).expect(403);
    await assert.rejects(() => reportService.userCounts(actor), { statusCode: 403 });
  }
  assert.equal(groupBy.mock.callCount(), 0);
});

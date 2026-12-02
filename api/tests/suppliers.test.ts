import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import request from 'supertest';
import app from '../src/app';
import { createAuthTokens } from '../src/lib/authTokens';
import { prisma } from '../src/lib/prisma';
import { SupplierInput } from '../src/schemas/supplierSchema';

const url = '/suppliers';
const enabled = process.env.RUN_DB_INTEGRATION === 'true';
const profile = [
  { role: 'ADMIN', isSyndic: false },
  { role: 'FUNCIONARIO', isSyndic: false },
  { role: 'MORADOR', isSyndic: false },
  { role: 'MORADOR', isSyndic: true },
] as const;

test('fornecedores: todas as rotas exigem autenticação', async () => {
  const target = `${url}/${randomUUID()}`;
  await request(app).get(url).expect(401);
  await request(app).post(url).send({}).expect(401);
  await request(app).put(target).send({}).expect(401);
  await request(app).delete(target).expect(401);
});

test('fornecedores: HTTP e repositório com MySQL isolado', { skip: !enabled }, async t => {
  assert.match(process.env.DATABASE_NAME ?? '', /_test$/, 'Integração exige um banco de teste.');
  const suffix = randomUUID();
  const users = profile.map((actor, i) => ({
    ...actor, id: randomUUID(), name: `Pessoa RF-017 ${i}`,
    email: `rf017-${i}-${suffix}@example.com`, cpf: `rf017-${i}-${suffix}`, password: 'hash-teste',
  }));
  const supplierIds: string[] = [];
  t.after(async () => {
    try {
      await prisma.supplier.deleteMany({ where: { id: { in: supplierIds } } });
      await prisma.user.deleteMany({ where: { id: { in: users.map(user => user.id) } } });
    } finally {
      await prisma.$disconnect();
    }
  });
  await prisma.user.createMany({ data: users });
  const headers = (user: typeof users[number]) => `Bearer ${createAuthTokens({ ...user, tokenVersion: 0 }).token}`;
  const admin = headers(users[0]!);
  const employee = headers(users[1]!);
  const resident = headers(users[2]!);
  const syndic = headers(users[3]!);
  const data = { name: ` Zeta ${suffix} `, category: ` Manutenção ${suffix} `, phone: ' +55 (11) 1234-5678 ' };
  const create = async (auth: string, patch: Partial<SupplierInput> = {}) => {
    const { body } = await request(app).post(url).set('Authorization', auth).send({ ...data, ...patch }).expect(201);
    supplierIds.push(body.id);
    return body;
  };

  await t.test('morador comum e síndico só podem consultar', async () => {
    const target = `${url}/${randomUUID()}`;
    for (const auth of [resident, syndic]) {
      await request(app).post(url).set('Authorization', auth).send(data).expect(403);
      await request(app).put(target).set('Authorization', auth).send({ name: 'Novo nome' }).expect(403);
      await request(app).delete(target).set('Authorization', auth).expect(403);
    }
  });

  await t.test('valida entradas, alterações vazias e IDs', async () => {
    const target = `${url}/${randomUUID()}`;
    for (const patch of [{ name: ' ' }, { phone: '1234567a' }, { email: 'inválido' }]) {
      await request(app).post(url).set('Authorization', admin).send({ ...data, ...patch }).expect(400);
    }
    await request(app).put(target).set('Authorization', admin).send({}).expect(400);
    await request(app).put(`${url}/inválido`).set('Authorization', admin).send({ name: 'Novo nome' }).expect(400);
    await request(app).delete(`${url}/inválido`).set('Authorization', admin).expect(400);
    await request(app).put(target).set('Authorization', admin).send({ name: 'Novo nome' }).expect(404);
    await request(app).delete(target).set('Authorization', admin).expect(404);
  });

  await t.test('ADMIN e FUNCIONARIO editam e removem; somente o painel recebe inativos', async () => {
    const active = await create(admin);
    assert.deepEqual(active, {
      id: active.id,
      name: data.name.trim(),
      category: data.category.trim(),
      phone: data.phone.trim(),
      email: null,
      notes: null,
      isActive: true,
      createdAt: new Date(active.createdAt).toISOString(),
      updatedAt: new Date(active.updatedAt).toISOString(),
    });
    const inactive = await create(employee, { name: `Alfa ${suffix}`, isActive: false, notes: ' Nota ' });
    assert.equal(inactive.notes, 'Nota');
    const earlier = await create(admin, { name: `Zulu ${suffix}`, category: `Eletricidade ${suffix}` });
    for (const [auth, expected] of [
      [resident, [earlier.id, active.id]],
      [admin, [earlier.id, inactive.id, active.id]],
      [employee, [earlier.id, inactive.id, active.id]],
      [syndic, [earlier.id, inactive.id, active.id]],
    ] as const) {
      const { body } = await request(app).get(url).set('Authorization', auth).expect(200);
      assert.deepEqual(body.map((item: { id: string }) => item.id).filter((id: string) => supplierIds.includes(id)), expected);
    }
    for (const [supplier, auth] of [[active, admin], [inactive, employee]] as const) {
      const target = `${url}/${supplier.id}`;
      const updated = await request(app).put(target).set('Authorization', auth)
        .send({ email: 'contato@example.com', notes: null }).expect(200);
      assert.equal(updated.body.email, 'contato@example.com');
      assert.equal(updated.body.notes, null);
      assert.equal(updated.body.name, supplier.name);
      await request(app).delete(target).set('Authorization', auth)
        .expect(200, { message: 'Fornecedor removido com sucesso.' });
      await request(app).delete(target).set('Authorization', auth).expect(404);
    }
  });
});

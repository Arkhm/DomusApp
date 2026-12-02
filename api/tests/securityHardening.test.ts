import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { METHODS } from 'node:http';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import { parse } from 'dotenv';
import { Router, type Express } from 'express';
import request from 'supertest';
import { createAuthTokens, validateAuthSecrets } from '../src/lib/authTokens';
import { prisma } from '../src/lib/prisma';
import { authMiddleware } from '../src/middlewares/authMiddleware';
import { userRepository } from '../src/repositories/userRepository';

type Handler = {
  name: string;
  stack?: Layer[];
  validationTarget?: 'body' | 'params' | 'query';
  allowedRoles?: readonly string[];
};
type Layer = {
  handle: Handler;
  method?: string;
  route?: { path: string | string[]; methods: Record<string, boolean>; stack: Layer[] };
  match: (path: string) => boolean;
};
type ExpressRouter = { stack: Layer[]; use(...args: unknown[]): ExpressRouter };
type Route = { method: string; path: string; middleware: Handler[] };

const mountPaths = new WeakMap<Layer, string[]>();
function loadApp(): Express {
  // Express 5 retém o caminho de .use() numa função de comparação privada.
  // Registra o argumento no carregamento para inspecionar a pilha real sem copiar rotas.
  const prototype = (Router as unknown as { prototype: ExpressRouter }).prototype;
  const use = prototype.use;
  prototype.use = function (...args: unknown[]) {
    const start = this.stack.length;
    const result = use.apply(this, args);
    const path = args[0];
    const paths = typeof path === 'string' ? [path] : Array.isArray(path) && typeof path[0] === 'string' ? path : ['/'];
    assert.ok(!(path instanceof RegExp) && paths.every(item => typeof item === 'string'),
      'A auditoria precisa reconhecer todos os caminhos de montagem.');
    for (const layer of this.stack.slice(start)) mountPaths.set(layer, paths);
    return result;
  };
  try {
    return (require('../src/app') as typeof import('../src/app')).default;
  } finally {
    prototype.use = use;
  }
}

const app = loadApp();
const testId = randomUUID();
const sample = (path: string) => path.replace(/:[A-Za-z_]\w*/g, testId);
const join = (base: string, path: string) => (base + path).replace(/\/+$/, '') || '/';

function listRoutes(stack: Layer[], base = '', parents: { layer: Layer; base: string }[] = []): Route[] {
  const routes: Route[] = [];
  const previous = [...parents];
  for (const layer of stack) {
    if (layer.route) {
      const { path, methods, stack: handlers } = layer.route;
      for (const pathname of [path].flat()) {
        assert.equal(typeof pathname, 'string', 'A auditoria precisa reconhecer todos os caminhos de rota.');
        const fullPath = join(base, pathname);
        const requestPath = sample(fullPath);
        const inherited = previous.filter(entry => entry.layer.match(requestPath.slice(entry.base.length) || '/'));
        for (const method of METHODS.map(method => method.toLowerCase())) {
          if (!methods[method] && !methods._all) continue;
          const local = handlers.filter(handler => !handler.method || handler.method === method).slice(0, -1);
          routes.push({ method, path: fullPath, middleware: [
            ...inherited.map(entry => entry.layer.handle), ...local.map(handler => handler.handle),
          ] });
        }
      }
    } else if (layer.handle.stack) {
      const paths = mountPaths.get(layer);
      assert.ok(paths?.length, 'Caminho de roteador não registrado.');
      for (const path of paths) {
        const prefix = join(base, path);
        routes.push(...listRoutes(layer.handle.stack, prefix === '/' ? '' : prefix, previous));
      }
    } else {
      previous.push({ layer, base: sample(base) });
    }
  }
  return routes;
}

const router = (app.router ?? app._router) as unknown as ExpressRouter;
const routes = listRoutes(router.stack);
const key = (route: Route) => route.method.toUpperCase() + ' ' + route.path;
const publicRoutes = new Map([
  ['GET /api/status', 'Verificação de disponibilidade.'],
  ['GET /api/docs/openapi.yaml', 'Contrato público da API.'],
  ['POST /auth/login', 'Troca credenciais válidas por uma sessão.'],
  ['POST /auth/logout', 'Limpa cookies inclusive quando a sessão venceu.'],
  ['POST /auth/refresh', 'Valida o token de renovação próprio.'],
  ['POST /auth/forgot-password', 'Inicia recuperação com limite de tentativas.'],
  ['POST /auth/reset-password', 'Valida um token de recuperação de uso único.'],
  ['POST /invoices/webhook', 'O provedor usa assinatura em vez de sessão.'],
]);

test('segurança: toda rota fora da lista pública exige authMiddleware', t => {
  assert.ok(routes.length > publicRoutes.size, 'A API precisa ter rotas protegidas na pilha auditada.');
  const protectedRoutes = routes.filter(route => !publicRoutes.has(key(route)));
  assert.deepEqual(protectedRoutes.filter(route => !route.middleware.includes(authMiddleware)).map(key), []);
  assert.deepEqual([...publicRoutes.keys()].filter(path => !routes.some(route => key(route) === path)), []);
  t.diagnostic('Rotas auditadas: ' + routes.length);
});

test('segurança: documentação é pública e webhook sem assinatura é recusado', async () => {
  await request(app).get('/api/docs/').expect(200);
  await request(app).get('/api/docs/openapi.yaml').expect(200);
  await request(app).post('/invoices/webhook').send({ type: 'order' }).expect(401);
});

test('segurança: morador recebe 403 em cada rota cujo papel não o inclui', async t => {
  const user = { id: testId, role: 'MORADOR', isSyndic: false, tokenVersion: 0 };
  t.mock.method(userRepository, 'findAuthState', async () => ({ ...user, status: 'ACTIVE' }));
  const token = 'Bearer ' + createAuthTokens(user).token;
  const restricted = routes.filter(route => route.middleware.some(handler =>
    handler.allowedRoles && !handler.allowedRoles.includes('MORADOR')));
  assert.ok(restricted.length > 0, 'Nenhum controle de papel foi identificado.');
  const failures: string[] = [];
  for (const route of restricted) {
    const client = request(app);
    const method = route.method as 'get' | 'post' | 'put' | 'patch' | 'delete' | 'head' | 'options';
    const response = await client[method](sample(route.path)).set('Authorization', token);
    if (response.status !== 403) failures.push(key(route) + ' respondeu ' + response.status);
  }
  assert.deepEqual(failures, []);
  t.diagnostic('Rotas com papel testadas: ' + restricted.length);
});

test('segurança: POST, PUT e PATCH validam corpo; :id tem validação de parâmetros', () => {
  assert.ok(routes.some(route => route.middleware.some(handler => handler.validationTarget)));
  const missing = routes.flatMap(route => {
    const failures: string[] = [];
    if (['post', 'put', 'patch'].includes(route.method) && !route.middleware.some(handler => handler.validationTarget === 'body')) {
      failures.push(key(route) + ' (body)');
    }
    if (/(?:^|\/):id(?=\/|$)/.test(route.path) && !route.middleware.some(handler => handler.validationTarget === 'params')) {
      failures.push(key(route) + ' (params)');
    }
    return failures;
  });
  assert.deepEqual(missing, []);
});

test('segurança: rotas sem campos de corpo aceitam chamada vazia e rejeitam lista JSON', async () => {
  await request(app).post('/auth/logout').expect(200);
  await request(app).post('/auth/logout').send([]).expect(400);
});

test('segurança: acesso e renovação em produção exigem chaves com pelo menos 32 caracteres', () => {
  const names = ['NODE_ENV', 'JWT_SECRET', 'JWT_REFRESH_SECRET'] as const;
  const previous = names.map(name => process.env[name]);
  const example = parse(readFileSync('../.env.example'));
  try {
    process.env.NODE_ENV = 'production';
    const [access, refresh] = [randomUUID(), randomUUID()];
    process.env.JWT_SECRET = access;
    process.env.JWT_REFRESH_SECRET = refresh;
    assert.doesNotThrow(validateAuthSecrets);

    for (const name of ['JWT_SECRET', 'JWT_REFRESH_SECRET'] as const) {
      const valid = process.env[name]!;
      for (const invalid of [example[name] ?? '', valid.slice(0, 31), ' '.repeat(32)]) {
        process.env[name] = invalid;
        assert.throws(validateAuthSecrets, /JWT_SECRET e JWT_REFRESH_SECRET/);
      }
      process.env[name] = valid;
    }
    process.env.JWT_REFRESH_SECRET = access;
    assert.throws(validateAuthSecrets, /JWT_SECRET e JWT_REFRESH_SECRET/);
  } finally {
    names.forEach((name, index) => {
      const old = previous[index];
      if (old === undefined) delete process.env[name];
      else process.env[name] = old;
    });
  }
});

function assertUserKeysHidden(value: unknown, path = '$') {
  if (!value || typeof value !== 'object') return;
  for (const [name, child] of Object.entries(value)) {
    assert.ok(!['password', 'resetToken', 'resetTokenExpiry'].includes(name), 'Campo privado na resposta: ' + path + '.' + name);
    assertUserKeysHidden(child, path + '.' + name);
  }
}

test('segurança: respostas de usuário não expõem senha nem dados de redefinição', {
  skip: process.env.RUN_DB_INTEGRATION !== 'true',
}, async t => {
  assert.match(process.env.DATABASE_NAME ?? '', /_test$/, 'Integração exige banco de teste.');
  const id = randomUUID();
  const email = id + '@example.com';
  const newEmail = 'novo-' + email;
  const password = randomUUID();
  t.after(async () => {
    try {
      await prisma.user.deleteMany({ where: { email: { in: [email, newEmail] } } });
    } finally {
      await prisma.$disconnect();
    }
  });
  await prisma.user.create({ data: {
    id, email, name: 'Administrador de teste', cpf: id, role: 'ADMIN',
    password: await bcrypt.hash(password, 4), resetToken: randomUUID(), resetTokenExpiry: new Date(),
  } });
  const login = await request(app).post('/auth/login').send({ email, password }).expect(200);
  const me = (login.body.user as { id?: string }).id;
  assert.equal(me, id);
  assertUserKeysHidden(login.body);
  const token = 'Bearer ' + createAuthTokens({ id, role: 'ADMIN', isSyndic: false, tokenVersion: 0 }).token;
  for (const path of ['/auth/me', '/users/me', '/users', '/users?search=' + email, '/users/' + id]) {
    const { body } = await request(app).get(path).set('Authorization', token).expect(200);
    assertUserKeysHidden(body);
  }
  const created = await request(app).post('/users').set('Authorization', token).send({
    name: 'Funcionário de teste', email: newEmail, cpf: '52998224725', password, role: 'FUNCIONARIO',
  }).expect(201);
  assertUserKeysHidden(created.body);
  const updated = await request(app).put('/users/' + id).set('Authorization', token).send({
    name: 'Admin com nome novo',
  }).expect(200);
  assertUserKeysHidden(updated.body);
});

test('segurança: décima primeira falha de login do mesmo IP é limitada', async t => {
  const lookup = t.mock.method(userRepository, 'findByEmail', async () => null);
  const statuses: number[] = [];
  for (let attempt = 0; attempt < 12; attempt++) {
    const response = await request(app).post('/auth/login').send({
      email: 'login-rate-limit@example.com', password: 'senha-ficticia',
    });
    statuses.push(response.status);
    if (attempt >= 10) assert.ok(response.headers['ratelimit-policy']);
  }
  assert.deepEqual(statuses, [...Array(10).fill(401), 429, 429]);
  assert.equal(lookup.mock.callCount(), 10);
});

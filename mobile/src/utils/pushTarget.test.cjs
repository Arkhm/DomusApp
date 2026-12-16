const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const exportsObject = {};
const source = readFileSync(join(__dirname, 'pushTarget.ts'), 'utf8');
runInNewContext(
  ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText,
  { exports: exportsObject },
);

const { parsePushData } = exportsObject;

test('parsePushData aceita os quatro tipos válidos e descarta campos extras', () => {
  const validId = '550e8400-e29b-41d4-a716-446655440000';
  for (const type of ['NOTICE', 'RESERVATION', 'INCIDENT', 'INVOICE']) {
    const input = { type, sourceId: validId, extra: 'ignorar', nested: { a: 1 } };
    const result = parsePushData(input);
    assert.deepEqual({ ...result }, { type, sourceId: validId });
    assert.deepEqual([...Object.keys(result)], ['type', 'sourceId']);
    assert.notEqual(result, input);
  }
});

test('parsePushData rejeita tipos desconhecidos ou fora do padrão', () => {
  const validId = '550e8400-e29b-41d4-a716-446655440000';
  for (const type of ['EVENT', 'VOTING', 'FOO', 'notice', '', null, undefined, 123]) {
    assert.equal(parsePushData({ type, sourceId: validId }), null);
  }
});

test('parsePushData rejeita dados que não são objetos simples ou com sourceId inválido', () => {
  const invalidPayloads = [
    null,
    undefined,
    'NOTICE',
    42,
    [],
    ['NOTICE', 'abc'],
    new Date(),
    {},
    { type: 'NOTICE' },
    { type: 'NOTICE', sourceId: '' },
    { type: 'NOTICE', sourceId: 12345 },
    { type: 'NOTICE', sourceId: 'abc/def' },
    { type: 'NOTICE', sourceId: '..' },
    { type: 'NOTICE', sourceId: 'a'.repeat(65) },
  ];

  for (const payload of invalidPayloads) {
    assert.equal(parsePushData(payload), null);
  }
});

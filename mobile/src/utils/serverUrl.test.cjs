const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const exportsObject = {};
const source = readFileSync(join(__dirname, 'serverUrl.ts'), 'utf8');
runInNewContext(
  ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText,
  { exports: exportsObject },
);

const { normalizeServerUrl } = exportsObject;

test('aceita IP puro, host com porta e URLs http/https removendo barra final', () => {
  assert.equal(normalizeServerUrl('192.168.0.10'), 'http://192.168.0.10:3333');
  assert.equal(normalizeServerUrl('  192.168.0.10:3333/  '), 'http://192.168.0.10:3333');
  assert.equal(normalizeServerUrl('http://192.168.0.10:3333'), 'http://192.168.0.10:3333');
  assert.equal(normalizeServerUrl('http://192.168.0.10:3333/'), 'http://192.168.0.10:3333');
  assert.equal(normalizeServerUrl('https://api.x.com'), 'https://api.x.com');
  assert.equal(normalizeServerUrl('https://api.x.com/'), 'https://api.x.com');
  assert.equal(normalizeServerUrl('meu-pc.local'), 'http://meu-pc.local:3333');
  assert.equal(normalizeServerUrl('192.168.0.10:4000'), 'http://192.168.0.10:4000');
  assert.equal(normalizeServerUrl('192.168.0.10:80'), 'http://192.168.0.10:80');
  assert.equal(normalizeServerUrl('HTTP://MEU-PC'), 'http://meu-pc');
});

test('rejeita esquemas inválidos, caminhos, query, fragmentos e credenciais', () => {
  for (const invalid of [
    '',
    '   ',
    'ftp://192.168.0.10:3333',
    'javascript:alert(1)',
    'http://192.168.0.10:3333/api',
    '192.168.0.10/api',
    'http://192.168.0.10:3333?foo=bar',
    '192.168.0.10?',
    'http://192.168.0.10:3333#hash',
    'http://user:pass@192.168.0.10:3333',
    'http://192.168.0.10:3333//',
    'http://192.168.0.10:3333/./',
    'http://192.168.0.10:3333\\',
    'http://192.168.0.10 3333',
    'http://192.168.0.999',
    'http://192.168.0.010',
    'http://127.1',
    'http://0x7f000001',
    'http://meu-pc:65536',
    'meu-pc:0',
    'meu-pc:',
    'meu-pc..local',
  ]) {
    assert.equal(normalizeServerUrl(invalid), null, `Esperava null para: ${invalid}`);
  }
});

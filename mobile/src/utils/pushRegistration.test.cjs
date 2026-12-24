const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const exportsObject = {};
const source = readFileSync(join(__dirname, 'pushRegistration.ts'), 'utf8');
runInNewContext(
  ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText,
  { exports: exportsObject },
);

const { resolvePushProjectId, getPushSkipReason, isPushPermissionGranted } = exportsObject;

test('resolvePushProjectId prioriza extra.eas.projectId, depois easConfig.projectId e ignora vazios', () => {
  assert.equal(resolvePushProjectId('  proj-1  ', 'proj-2'), 'proj-1');
  assert.equal(resolvePushProjectId('', 'proj-2'), 'proj-2');
  assert.equal(resolvePushProjectId(undefined, null), null);
  assert.equal(resolvePushProjectId('   ', ''), null);
});

test('getPushSkipReason pula web, emulador e ausência de projectId, e libera device físico configurado', () => {
  assert.equal(getPushSkipReason({ isDevice: true, platform: 'web', projectId: 'proj-1' }), 'unsupported-platform');
  assert.equal(getPushSkipReason({ isDevice: false, platform: 'android', projectId: 'proj-1' }), 'not-physical-device');
  assert.equal(getPushSkipReason({ isDevice: true, platform: 'ios', projectId: null }), 'missing-project-id');
  assert.equal(getPushSkipReason({ isDevice: true, platform: 'android', projectId: 'proj-1' }), null);
  assert.equal(getPushSkipReason({ isDevice: true, platform: 'ios', projectId: 'proj-1' }), null);
});

test('isPushPermissionGranted aceita apenas status granted', () => {
  assert.equal(isPushPermissionGranted('granted'), true);
  assert.equal(isPushPermissionGranted('denied'), false);
  assert.equal(isPushPermissionGranted('undetermined'), false);
  assert.equal(isPushPermissionGranted(undefined), false);
});

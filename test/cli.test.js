import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RELEASES } from '../fixtures/render.js';
import { beamed, empty, tied } from '../fixtures/scores.js';

const CLI = fileURLToPath(new URL('../bin/vexflow-engraving-check.js', import.meta.url));
const { VF } = RELEASES[0];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'engraving-check-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

const save = (name, svg) => { const f = path.join(dir, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, svg); return f; };
const good = save('good/1.svg', tied(VF, ['a/4']));
const bad = save('bad/1.svg', tied(VF, ['a/4'], { spacing: 12 }));
const warned = save('warned/1.svg', beamed(VF, ['g/4', 'a/4']));
const blank = save('blank/1.svg', empty(VF));

const run = (...args) => { const r = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' }); return { code: r.status, out: r.stdout, err: r.stderr }; };

test('- checks piped SVG in input order alongside files', () => {
  const input = fs.readFileSync(bad);
  const r = spawnSync(process.execPath, [CLI, good, '-', '--json'], { input, encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.equal(r.stderr, '');
  const report = JSON.parse(r.stdout);
  assert.deepEqual(report.files.map((f) => f.file), [good, '-']);
  assert.equal(report.total.filesChecked, 2);
  const fromDisk = JSON.parse(run(bad, '--json').out).files[0];
  assert.deepEqual(report.files[1], { ...fromDisk, file: '-' });
});

test('empty standard input checks nothing, even with --no-fail', () => {
  const r = spawnSync(process.execPath, [CLI, '-', '--no-fail'], { input: '', encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stdout, /NOTHING CHECKED/);
  assert.equal(r.stderr, '');
});

test('a clean page passes and says what was looked at', () => {
  const r = run(good);
  assert.equal(r.code, 0);
  assert.match(r.out, /1 stave, 1 tie, 0 beams, 0 slurs/);
  assert.match(r.out, /PASSED: 0 errors/);
});

test('a fault exits 1; --list says where; --no-fail exits 0', () => {
  const r = run(path.dirname(bad), '--list');
  assert.equal(r.code, 1);
  assert.match(r.out, /error at [\d.]+,[\d.]+: a tie's tips lie on a staff line/);
  assert.match(r.out, /FAILED: 1 error,/);
  assert.equal(run(bad, '--no-fail').code, 0);
});

test('a warning is reported and does not fail, unless --strict', () => {
  const r = run(warned);
  assert.equal(r.code, 0);
  assert.match(r.out, /beam-end-seat 1/);
  assert.match(r.out, /PASSED/);
  const strict = run(warned, '--strict');
  assert.equal(strict.code, 1);
  assert.match(strict.out, /FAILED: 0 errors, 1 warning/);
  assert.equal(run(good, '--strict').code, 0);
  assert.equal(run(warned, '--strict', '--no-fail').code, 0);
  const json = run(warned, '--strict', '--json');
  assert.equal(json.code, 1);
  assert.equal(JSON.parse(json.out).status, 'failed');
});

test('no staves anywhere is never a pass, even with --no-fail', () => {
  for (const r of [run(blank), run(blank, '--no-fail')]) {
    assert.equal(r.code, 2);
    assert.match(r.out, /NOTHING CHECKED/);
    assert.doesNotMatch(r.out, /PASSED/);
  }
  const mixed = run(good, blank);
  assert.equal(mixed.code, 0);
  assert.match(mixed.out, /1 file not checked/);
});

test('--json', () => {
  const r = run(bad, '--json'), j = JSON.parse(r.out);
  assert.equal(r.code, 1);
  assert.equal(j.status, 'failed');
  assert.equal(j.files[0].faults[0].check, 'tie-tip-on-line');
});

test('--help prints usage and does nothing else, whatever comes with it', () => {
  const r = run('--help', bad, '--nonsense');
  assert.equal(r.code, 0);
  assert.match(r.out, /<files or folder>/);
  assert.doesNotMatch(r.out, /FAILED/);
});

test('usage mistakes exit 2', () => {
  assert.equal(run().code, 2);
  assert.match(run('-', '-').err, /only be given once/);
  assert.match(run('--strickt', good).err, /unknown option/);
  assert.match(run(path.join(dir, 'missing.svg')).err, /no such file/);
  assert.match(run(dir).err, /no \.svg files/);
});

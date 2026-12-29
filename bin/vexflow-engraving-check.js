#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { text } from 'node:stream/consumers';

const USAGE = `vexflow-engraving-check: engraving faults in the SVG that VexFlow draws.

  vexflow-engraving-check <files or folder> [--json] [--list] [--strict] [--no-fail]

Give SVG files, or a folder (every .svg directly in it), or several of either.
Use - once to read one SVG page from standard input.

Options:
  --list       name every fault, with its place on the page
  --json       the whole result as JSON
  --strict     warnings fail the run too, not only errors
  --no-fail    exit 0 even when there are faults
  -h, --help   this text, and nothing else
  --version

Errors (they fail the run):  a tie's tips on a staff line, a staff line touching a tie's middle,
  a level beam inside a staff that touches no line, a slur that cuts through a beam.
Warnings (only with --strict): a tie through an augmentation dot, two ties a second apart curving
  the same way, a badly seated end of a sloped beam.

Exit codes: 0 no errors (and no warnings with --strict), 1 at least one error
(or a warning with --strict), 2 usage, a file that cannot be read,
or no staves in any file (nothing was checked; --no-fail does not change this).`;

const argv = process.argv.slice(2);
if (argv.includes('-h') || argv.includes('--help')) { console.log(USAGE); process.exit(0); }
if (argv.includes('--version')) {
  console.log(JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
  process.exit(0);
}

const die = (msg) => { console.error(`vexflow-engraving-check: ${msg}`); process.exit(2); };

const flags = new Set(), inputs = [];
for (const a of argv) {
  if (['--json', '--list', '--strict', '--no-fail'].includes(a)) flags.add(a);
  else if (a !== '-' && a.startsWith('-')) die(`unknown option ${a} (--help)`);
  else inputs.push(a);
}
if (!inputs.length) { console.error(USAGE); process.exit(2); }

const files = [];
for (const input of inputs) {
  if (input === '-') {
    if (files.includes('-')) die('standard input (-) can only be given once');
    files.push(input);
    continue;
  }
  let stat;
  try { stat = fs.statSync(input); } catch { die(`no such file or folder: ${input}`); }
  if (!stat.isDirectory()) { files.push(input); continue; }
  const found = fs.readdirSync(input).filter((f) => /\.svg$/i.test(f)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  if (!found.length) die(`no .svg files in ${input}`);
  files.push(...found.map((f) => path.join(input, f)));
}

const { checkPage } = await import('../index.js');

const results = [];
for (const file of files) {
  let svg;
  try {
    svg = file === '-' ? await text(process.stdin) : fs.readFileSync(file, 'utf8');
  } catch (e) { die(`cannot read ${file}: ${e.message}`); }
  results.push({ file, ...checkPage(svg) });
}

const checked = results.filter((r) => r.checked), skipped = results.length - checked.length;
const sum = (f) => results.reduce((n, r) => n + f(r), 0);
const of = (r, severity) => r.faults.filter((f) => f.severity === severity).length;
const total = {
  files: results.length, filesChecked: checked.length,
  staves: sum((r) => r.counts.staves), ties: sum((r) => r.counts.ties), beams: sum((r) => r.counts.beams), slurs: sum((r) => r.counts.slurs),
  errors: sum((r) => of(r, 'error')), warnings: sum((r) => of(r, 'warning')),
};
const status = !checked.length ? 'nothing-checked' : total.errors || (flags.has('--strict') && total.warnings) ? 'failed' : 'passed';
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

if (flags.has('--json')) console.log(JSON.stringify({ status, total, files: results }, null, 2));
else {
  for (const r of results) {
    if (!r.checked) { console.log(`?    ${r.file}: no staves found, not checked`); continue; }
    const c = r.counts, by = {};
    for (const f of r.faults) by[f.check] = (by[f.check] || 0) + 1;
    const mark = of(r, 'error') ? 'FAIL' : r.faults.length ? 'warn' : 'ok  ';
    const found = Object.entries(by).map(([k, n]) => `${k} ${n}`).join(', ');
    console.log(`${mark} ${r.file}: ${plural(c.staves, 'stave')}, ${plural(c.ties, 'tie')}, ${plural(c.beams, 'beam')}, ${plural(c.slurs, 'slur')}${found ? `: ${found}` : ''}`);
    if (flags.has('--list')) for (const f of r.faults) console.log(`       ${f.severity} at ${f.x},${f.y}: ${f.message}`);
  }
  const notChecked = skipped ? `, ${plural(skipped, 'file')} not checked` : '';
  if (status === 'nothing-checked') console.log('\nNOTHING CHECKED: no staves were found. Is this SVG drawn by VexFlow 4 or 5, and not rewritten by a minifier?');
  else console.log(`\n${status.toUpperCase()}: ${plural(total.errors, 'error')}, ${plural(total.warnings, 'warning')} in ${plural(checked.length, 'file')}${notChecked}`);
}
process.exitCode = status === 'nothing-checked' ? 2 : status === 'failed' && !flags.has('--no-fail') ? 1 : 0;

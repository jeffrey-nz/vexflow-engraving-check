import test from 'node:test';
import assert from 'node:assert/strict';
import { RELEASES } from '../fixtures/render.js';
import { beamed, empty, tablature, tied } from '../fixtures/scores.js';
import { checkPage, measureBeams, measureSlurs, measureTies, readPage } from '../index.js';

const found = (svg) => [...new Set(checkPage(svg).faults.map((f) => f.check))].sort();
// How far below the note a tie starts, in place of the default 7px.
const shift = (px) => ({ y_shift: px, yShift: px });

for (const { version, VF } of RELEASES) {
  const it = (name, fn) => test(`VexFlow ${version}: ${name}`, fn);

  it('finds the staff, ties, beams, slurs and dots', () => {
    const tie = readPage(tied(VF, ['f/4', 'a/4', 'c/5'], { dotted: true }));
    assert.equal(tie.staves.length, 1);
    assert.equal(tie.staves[0].lines.length, 5);
    assert.equal(tie.space, 10);
    assert.equal(tie.ties.length, 3, 'one StaveTie draws every tie of the chord');
    assert.equal(tie.dots.length, 3);
    assert.ok(tie.dots.every((d) => Math.abs(d.r - 2) < 0.1), 'a dot is 0.4 of a space wide');
    assert.equal(tie.slurs.length, 0, 'a tie is not a slur');
    const beam = readPage(beamed(VF, ['f/4', 'g/4', 'a/4', 'g/4'], { duration: '16', slur: {} }));
    assert.equal(beam.beams.length, 1, 'the main beam only');
    assert.equal(beam.slurs.length, 1, 'stroked and filled, but one slur');
    assert.equal(beam.ties.length, 0);
  });

  it('a tie clear of the lines is clean', () => {
    assert.deepEqual(found(tied(VF, ['a/4'], { dotted: true })), []);
    assert.deepEqual(measureTies(tied(VF, ['a/4'])).map((t) => [t.inStaff, t.side]), [[true, 'under']]);
  });
  it('tie tips on a staff line', () => {
    assert.deepEqual(found(tied(VF, ['a/4'], { options: shift(5) })), ['tie-tip-on-line']);
  });
  it('a staff line along the middle of a tie', () => {
    assert.deepEqual(found(tied(VF, ['b/4'], { spacing: 12 })), ['tie-middle-on-line']);
  });
  it('the fixed tie offset lands on lines when the staff is 12px a space', () => {
    assert.deepEqual(found(tied(VF, ['a/4'], { spacing: 12 })), ['tie-tip-on-line']);
  });
  it('a tie through an augmentation dot', () => {
    assert.ok(found(tied(VF, ['a/4'], { dotted: true, options: shift(0) })).includes('tie-through-dot'));
    assert.ok(!found(tied(VF, ['a/4'], { options: shift(0) })).includes('tie-through-dot'), 'no dot, no fault');
  });
  it('two ties a second apart curving the same way, but not a third', () => {
    assert.ok(found(tied(VF, ['g/4', 'a/4'])).includes('tie-second-same-side'));
    assert.deepEqual(found(tied(VF, ['f/4', 'a/4'])), []);
  });

  it('a level beam that hangs or sits is clean; one adrift is not', () => {
    assert.deepEqual(measureBeams(beamed(VF, ['f/4', 'f/4']))[0].ends.map((e) => e.touch), ['hang', 'hang']);
    assert.deepEqual(measureBeams(beamed(VF, ['g/4', 'g/4']))[0].ends.map((e) => e.touch), ['sit', 'sit']);
    assert.deepEqual(found(beamed(VF, ['f/4', 'f/4'])), []);
    // A wider staff, with the stems and the beam still 35px and 5px.
    assert.deepEqual(found(beamed(VF, ['f/4', 'f/4'], { spacing: 16 })), ['beam-floating']);
  });
  it('a sloped beam: seated, and not', () => {
    assert.deepEqual(measureBeams(beamed(VF, ['f/4', 'g/4']))[0].ends.map((e) => e.seat), ['good', 'good']);
    const bad = checkPage(beamed(VF, ['g/4', 'a/4']));
    assert.deepEqual(bad.faults.map((f) => f.check), ['beam-end-seat']);
    assert.equal(bad.ok, true, 'a warning does not fail the page');
  });
  it('a slur over the beam is clean; one from the notehead through the beam is not', () => {
    const notes = ['f/4', 'g/4', 'a/4', 'g/4'];
    assert.deepEqual(measureSlurs(beamed(VF, notes, { slur: {} }))[0].crossings, []);
    const bad = beamed(VF, notes, { slur: { invert: true, cps: [{ x: 0, y: 80 }, { x: 0, y: 80 }] } });
    assert.equal(measureSlurs(bad)[0].crossings[0].part, 'start');
    assert.ok(found(bad).includes('slur-through-beam'));
    assert.equal(checkPage(bad).ok, false);
  });

  it('tablature is counted, not judged; an empty page is not a pass', () => {
    const tab = checkPage(tablature(VF));
    assert.deepEqual([tab.counts.staves, tab.counts.stavesNotJudged], [1, 1]);
    const none = checkPage(empty(VF));
    assert.deepEqual([none.checked, none.ok, none.faults.length], [false, false, 0]);
  });
}

// ---- Drawn by hand, where the exact seat matters. Lines at 100, 110, 120, 130, 140; a beam 5 thick. ----

const staff = `<g class="vf-stave">${[100, 110, 120, 130, 140].map((y) => `<path d="M0 ${y}L400 ${y}"/>`).join('')}</g>`;
const beam = (left, right) => `<g class="vf-beam"><path d="M50 ${left}L50 ${left + 5}L150 ${right + 5}L150 ${right}Z"/></g>`;
const seats = (left, right) => measureBeams(`<svg>${staff}${beam(left, right)}</svg>`)[0].ends.map((e) => e.seat);

test('sloped seats: the higher end sits, the lower end hangs, or either straddles', () => {
  assert.deepEqual(seats(115, 110), ['wedge', 'wedge'], 'low end sits, high end hangs: both on the wrong side');
  assert.deepEqual(seats(110, 105), ['good', 'good'], 'low end hangs, high end sits');
  assert.deepEqual(seats(117.5, 107.5), ['good', 'good'], 'both straddle');
  assert.deepEqual(seats(112.5, 107.5), ['float', 'good'], 'mid-space');
  assert.deepEqual(seats(118.75, 107.5), ['sliver', 'good'], 'between straddling and hanging');
});

test('a transform, single quotes, comments and other attribute orders are read', () => {
  const page = readPage(`<svg><!-- <g class="vf-stave"> --><g transform='translate(0 5) scale(2)'>${staff.replace(/<path d="([^"]*)"\/>/g, "<path stroke='black' d='$1' fill='none'></path>")}</g></svg>`);
  assert.deepEqual(page.staves[0].lines, [205, 225, 245, 265, 285]);
  assert.equal(page.space, 20);
});

test('checkPage wants text', () => assert.throws(() => checkPage(null), TypeError));

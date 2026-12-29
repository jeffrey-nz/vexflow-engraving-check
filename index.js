// vexflow-engraving-check: engraving faults in the SVG that VexFlow draws.
import { isJudged, readPage, toPage } from './lib/page.js';
import { measureTies } from './lib/ties.js';
import { measureBeams } from './lib/beams.js';
import { measureSlurs } from './lib/slurs.js';

export { readPage, measureTies, measureBeams, measureSlurs };

/** Every check, with its severity and the sentence a fault is reported with. Only an error makes `ok` false. */
export const CHECKS = Object.freeze({
  'tie-tip-on-line': { severity: 'error', message: "a tie's tips lie on a staff line" },
  'tie-middle-on-line': { severity: 'error', message: "a staff line touches the middle of a tie" },
  'tie-through-dot': { severity: 'warning', message: 'a tie passes through an augmentation dot' },
  'tie-second-same-side': { severity: 'warning', message: 'two ties a second apart curve the same way' },
  'beam-floating': { severity: 'error', message: 'a level beam inside a staff touches no staff line' },
  'beam-end-seat': { severity: 'warning', message: 'an end of a sloped beam is badly seated' },
  'slur-through-beam': { severity: 'error', message: 'a slur cuts through a beam' },
});

const round = (n) => Math.round(n * 10) / 10;

/**
 * Check one page of SVG text. Returns { ok, checked, counts, faults }.
 * `checked` is false when no stave was found: then nothing was judged and `ok` is false too.
 */
export function checkPage(svg) {
  const page = toPage(svg), faults = [];
  const add = (check, x, y, detail) => faults.push({ check, severity: CHECKS[check].severity, x: round(x), y: round(y), message: CHECKS[check].message + (detail ? ` (${detail})` : '') });

  const ties = measureTies(page), beams = measureBeams(page), slurs = measureSlurs(page);
  for (const t of ties) {
    if (t.tip) add('tie-tip-on-line', t.x1, t.y);
    if (t.middle) add('tie-middle-on-line', t.x1, t.y);
    if (t.dot) add('tie-through-dot', t.x1, t.y);
    if (t.second) add('tie-second-same-side', t.x1, t.y, `both ${t.side}`);
  }
  for (const b of beams) {
    if (b.level && b.ends.some((e) => e.touch === 'none')) add('beam-floating', b.x1, b.ends[0].y);
    for (const e of b.ends) if (e.seat && e.seat !== 'good') add('beam-end-seat', e.x, e.y, e.seat);
  }
  for (const s of slurs) for (const c of s.crossings) add('slur-through-beam', c.x, c.y, `near the slur's ${c.part}`);

  const checked = page.staves.length > 0;
  return {
    ok: checked && !faults.some((f) => f.severity === 'error'),
    checked,
    counts: { staves: page.staves.length, stavesNotJudged: page.staves.filter((s) => !isJudged(s)).length, ties: ties.length, beams: beams.length, slurs: slurs.length, dots: page.dots.length },
    faults,
  };
}

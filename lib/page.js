// What is on a page: staves, ties, beams, slurs and augmentation dots, found in VexFlow's SVG.
import { commands, enlargement, place, readElements } from './svg.js';

const AUGMENTATION_DOT = '\uE1E7';        // SMuFL; VexFlow 5 draws the dot as this character
const DOT_RADIUS = 0.2;                   // of a staff space, in the music fonts
const DEFAULT_SPACE = 10;                 // VexFlow's own, used only when no stave gives one
// Glyph outlines (VexFlow 4) live in these groups. A slur never does.
const GLYPHS = new Set(['vf-stavenote', 'vf-tabnote', 'vf-clef', 'vf-keysignature', 'vf-timesignature']);

const shape = (path) => path.map((c) => c[0]).join('');
const inside = (el, cls) => el.groups.some((g) => g.classes.includes(cls));

/** A filled arc, drawn out along one curve and back along another: its two edges, both left to right as drawn. */
function lens(path, matrix) {
  const kind = shape(path).replace(/Z$/, '');
  if (kind !== 'MQQ' && kind !== 'MCC') return null;
  const [start, out, back] = path.map((c) => {
    const pts = [];
    for (let i = 1; i + 1 < c.length; i += 2) pts.push(place(matrix, c[i], c[i + 1]));
    return pts;
  });
  const size = kind === 'MQQ' ? 2 : 3;
  if (start.length !== 1 || out.length !== size || back.length !== size) return null;
  const end = out[size - 1], home = back[size - 1];
  if (Math.hypot(home[0] - start[0][0], home[1] - start[0][1]) > 0.05) return null;       // not closed: some other shape
  return { start: start[0], end, edges: [[start[0], ...out], [start[0], ...back.slice(0, -1).reverse(), end]] };
}

/** The point at t (0 to 1) of a quadratic or cubic curve. */
export function curveAt(points, t) {
  let p = points;
  while (p.length > 1) p = p.slice(1).map((q, i) => [p[i][0] + (q[0] - p[i][0]) * t, p[i][1] + (q[1] - p[i][1]) * t]);
  return p[0];
}

const median = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

/**
 * Read a page. Returns
 *   space   the distance between two staff lines (the median, when staves differ)
 *   staves  { x1, x2, lines: [y, ...], space }
 *   ties    { x1, x2, y, edges }
 *   beams   { x1, x2, left: [top, bottom], right: [top, bottom] }    main beams, not the second beam of semiquavers
 *   slurs   { x1, y1, x2, y2, edges }
 *   dots    { x, y, r }
 */
export function readPage(svg) {
  if (typeof svg !== 'string') throw new TypeError('expected the text of an SVG');
  const lines = new Map(), beamGroups = new Set();
  const ties = [], beams = [], slurs = [], dots = [], drawn = new Set();

  for (const el of readElements(svg)) {
    const group = el.groups[el.groups.length - 1];
    if (el.tag === 'text') {
      if (el.text === AUGMENTATION_DOT && inside(el, 'vf-stavenote')) {
        const r = (el.fontSize / 4) * DOT_RADIUS;                      // a music font's em is four staff spaces
        const [x, y] = place(el.matrix, el.x + r, el.y);
        dots.push({ x, y, r: r * enlargement(el.matrix) });
      }
      continue;
    }
    const path = commands(el.d), kind = shape(path);

    if (group?.classes.includes('vf-stave')) {
      if (kind !== 'ML') continue;
      const [x1, y1] = place(el.matrix, path[0][1], path[0][2]), [x2, y2] = place(el.matrix, path[1][1], path[1][2]);
      if (Math.abs(y1 - y2) > 0.01) continue;
      if (!lines.has(group.key)) lines.set(group.key, []);
      lines.get(group.key).push({ x1: Math.min(x1, x2), x2: Math.max(x1, x2), y: y1 });
    } else if (group?.classes.includes('vf-beam')) {
      // The group's first bar is the main beam. VexFlow 5 also puts the stems in here, in groups of their own.
      if (kind !== 'MLLLZ' || beamGroups.has(group.key)) continue;
      beamGroups.add(group.key);
      const [a, b, c, d] = path.slice(0, 4).map((q) => place(el.matrix, q[1], q[2]));
      const ends = [{ x: a[0], ys: [a[1], b[1]] }, { x: d[0], ys: [d[1], c[1]] }].sort((p, q) => p.x - q.x);
      for (const e of ends) e.ys.sort((p, q) => p - q);
      beams.push({ x1: ends[0].x, x2: ends[1].x, left: ends[0].ys, right: ends[1].ys });
    } else if (/^MAAZ?$/.test(kind) && inside(el, 'vf-stavenote')) {
      const [x, y] = place(el.matrix, (path[0][1] + path[1][6]) / 2, (path[0][2] + path[1][7]) / 2);
      dots.push({ x, y, r: path[1][1] * enlargement(el.matrix) });     // VexFlow 4 draws the dot as two arcs
    } else {
      const arc = lens(path, el.matrix);
      if (!arc || el.groups.some((g) => g.classes.some((c) => GLYPHS.has(c)))) continue;
      const [x1, y1] = arc.start, [x2, y2] = arc.end;
      if (inside(el, 'vf-stavetie') && Math.abs(y1 - y2) <= 0.5) { ties.push({ x1, x2, y: y1, edges: arc.edges }); continue; }
      const key = [...arc.edges[0], ...arc.edges[1]].map((p) => p.map((n) => n.toFixed(2))).join();
      if (drawn.has(key)) continue;                                    // VexFlow strokes a slur, then fills it
      drawn.add(key);
      slurs.push({ x1, y1, x2, y2, edges: arc.edges });
    }
  }

  const staves = [...lines.values()].map((ls) => {
    const ys = [...new Set(ls.map((l) => l.y))].sort((a, b) => a - b);
    const gaps = ys.slice(1).map((y, i) => y - ys[i]);
    return { x1: Math.min(...ls.map((l) => l.x1)), x2: Math.max(...ls.map((l) => l.x2)), lines: ys, space: gaps.length ? Math.min(...gaps) : null };
  });
  const spaces = staves.map((s) => s.space).filter(Boolean);
  const page = { space: spaces.length ? median(spaces) : DEFAULT_SPACE, staves, ties, beams, slurs, dots };
  page.dots = dots.filter((d) => d.r <= 0.35 * page.space);            // a larger circle is a string number
  return page;
}

/** Staff-line rules hold on staves of 2 to 5 lines: one line has no spaces, and six are guitar tablature. */
export const isJudged = (stave) => stave.lines.length >= 2 && stave.lines.length <= 5;

/** Read SVG text; a page that is already read passes through. */
export const toPage = (input) => (input && typeof input === 'object' && Array.isArray(input.staves) ? input : readPage(input));

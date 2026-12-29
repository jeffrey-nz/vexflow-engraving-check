// Slurs against beams.
//
// A slur on the beam's side of the notes arches over the beam. One that starts at the notehead
// instead comes out through its own beam. A slur crosses a beam when its middle line passes from
// one side of the beam to the other.
import { curveAt, toPage } from './page.js';

const CLEAR = 0.04;         // staff spaces past the beam's edge before a point counts as on that side
const STUB = 1.17;          // a shorter beam is a partial one
const STEPS = 40;

/** Every slur: { x1, y1, x2, y2, crossings: [{ x, y, part: 'start' | 'middle' | 'end' }] }. */
export function measureSlurs(input) {
  const page = toPage(input), S = page.space;
  const beams = page.beams.filter((b) => b.x2 - b.x1 >= STUB * S);
  return page.slurs.map(({ x1, y1, x2, y2, edges }) => {
    const middle = edges[0].map((p, i) => [(p[0] + edges[1][i][0]) / 2, (p[1] + edges[1][i][1]) / 2]);
    const points = Array.from({ length: STEPS + 1 }, (_, i) => curveAt(middle, i / STEPS));
    const crossings = [];
    for (const b of beams) {
      let side = 0;
      for (let i = 0; i <= STEPS; i++) {
        const [x, y] = points[i];
        if (x < b.x1 || x > b.x2) continue;
        const t = (x - b.x1) / (b.x2 - b.x1);
        const top = b.left[0] + (b.right[0] - b.left[0]) * t, bottom = b.left[1] + (b.right[1] - b.left[1]) * t;
        const now = y < top - CLEAR * S ? -1 : y > bottom + CLEAR * S ? 1 : 0;
        if (now && side && now !== side) {
          crossings.push({ x, y, part: i <= STEPS / 3 ? 'start' : i >= (2 * STEPS) / 3 ? 'end' : 'middle' });
          break;
        }
        if (now) side = now;
      }
    }
    return { x1, y1, x2, y2, crossings };
  });
}

// Ties against the staff lines, the augmentation dots and each other.
//
// A tie is a thin arc and a staff line is a thin line. A tie that starts on a line, or whose flat
// middle runs along one, disappears into it, so engravers keep both clear.
import { curveAt, isJudged, toPage } from './page.js';

// All in staff spaces.
const TIP = 0.125;          // a tip this close to a line reads as part of it
const MIDDLE = 0.0625;      // clearance wanted beyond the arc's two edges at its middle
const DOT = 0.034;          // clearance wanted round a dot
const SAME_END = 1.17;      // two ties of one chord start, and end, within this of each other
const SECOND = [0.33, 0.67];  // ties of notes a second apart are this far apart

/** Every tie: { x1, x2, y, side: 'over' | 'under', inStaff, tip, middle, dot, second }. The last four are faults. */
export function measureTies(input) {
  const page = toPage(input), S = page.space;
  const out = page.ties.map((tie) => {
    const { x1, x2, y, edges } = tie, xm = (x1 + x2) / 2;
    const mids = edges.map((e) => curveAt(e, 0.5)[1]), lo = Math.min(...mids), hi = Math.max(...mids);
    const t = { x1, x2, y, side: mids[1] < y ? 'over' : 'under', inStaff: false, tip: false, middle: false, dot: false, second: false };

    let stave = null, nearest = Infinity;
    for (const s of page.staves) {
      if (xm < s.x1 - 0.2 * S || xm > s.x2 + 0.2 * S) continue;
      const away = Math.max(s.lines[0] - y, y - s.lines[s.lines.length - 1], 0);
      if (away < nearest) { stave = s; nearest = away; }
    }
    if (stave && isJudged(stave)) {
      const { lines, space } = stave, edge = TIP * space;              // just off the outer line still blurs into it
      t.inStaff = Math.max(y, hi) > lines[0] - edge && Math.min(y, lo) < lines[lines.length - 1] + edge;
      t.tip = t.inStaff && lines.some((l) => Math.abs(l - y) <= TIP * space);
      t.middle = t.inStaff && lines.some((l) => l >= lo - MIDDLE * space && l <= hi + MIDDLE * space);
    }
    if (!stave || isJudged(stave)) {
      t.dot = edges.some((e) => {
        for (let k = 0; k <= 40; k++) {
          const [x, ey] = curveAt(e, k / 40);
          if (page.dots.some((d) => Math.hypot(d.x - x, d.y - ey) < d.r + DOT * S)) return true;
        }
        return false;
      });
    }
    return t;
  });
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
    const a = out[i], b = out[j], apart = Math.abs(a.y - b.y) / S;
    if (a.side !== b.side || Math.abs(a.x1 - b.x1) >= SAME_END * S || Math.abs(a.x2 - b.x2) >= SAME_END * S) continue;
    if (apart >= SECOND[0] && apart <= SECOND[1]) a.second = b.second = true;
  }
  return out;
}

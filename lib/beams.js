// Beams against the staff lines.
//
// A beam is half a space thick. Inside the staff it hangs from a line (top edge on it), sits on
// one (bottom edge on it) or straddles one (the line through its middle). A level beam that does
// none of these leaves a sliver of white beside the line.
//
// A sloped beam is judged end by end: an end straddles a line, or the higher end sits on one and
// the lower end hangs from one, so the beam crosses the line it starts at. On the wrong side of
// its line it opens a thin white wedge; in the middle of a space it floats.
import { isJudged, toPage } from './page.js';

// All in staff spaces.
const TOUCH = 1 / 12;       // an edge or the middle this close to a line touches it
const STUB = 1.17;          // a shorter beam is a partial one, placed by its group
const LEVEL = 0.025;        // a beam that climbs less than this is level

/** Where a sloped end whose middle is at y sits. `sliver`: nearest a right place, but not on it. */
function seatOf(y, high, { lines, space }) {
  const quarter = space / 4, c = ((((y - lines[0]) / quarter) % 4) + 4) % 4;               // quarter spaces below a line
  const from = (k) => Math.min(Math.abs(c - k), 4 - Math.abs(c - k)) * quarter;
  const right = Math.min(from(0), from(high ? 3 : 1)), wrong = from(high ? 1 : 3), middle = from(2);
  if (right <= TOUCH * space) return 'good';
  return middle <= Math.min(right, wrong) ? 'float' : wrong < right ? 'wedge' : 'sliver';
}

/**
 * Every main beam: { x1, x2, level, ends: [left, right] }, each end { x, y, inStaff, touch, seat }.
 * touch: 'hang' | 'sit' | 'straddle' | 'none'. seat, on a sloped beam: 'good' | 'float' | 'wedge' | 'sliver'.
 * Both are null for an end outside every staff.
 */
export function measureBeams(input) {
  const page = toPage(input);
  return page.beams.filter((b) => b.x2 - b.x1 >= STUB * page.space).map((b) => {
    const level = Math.abs(b.left[0] - b.right[0]) < LEVEL * page.space;
    const ends = [[b.x1, b.left, b.left[0] < b.right[0]], [b.x2, b.right, b.right[0] < b.left[0]]].map(([x, [top, bottom], high]) => {
      const end = { x, y: (top + bottom) / 2, inStaff: false, touch: null, seat: null };
      const stave = page.staves.find((s) => {
        if (!isJudged(s) || x < s.x1 - 0.2 * s.space || x > s.x2 + 0.2 * s.space) return false;
        // A sloped end just off the outer line is judged too, until a clear half space parts them.
        const reach = level ? s.space / 12 : s.space / 2 - s.space / 24 - (bottom - top) / 2;
        return bottom > s.lines[0] - reach && top < s.lines[s.lines.length - 1] + reach;
      });
      if (!stave) return end;
      const on = (y) => stave.lines.some((l) => Math.abs(l - y) <= TOUCH * stave.space);
      end.inStaff = true;
      end.touch = on(top) ? 'hang' : on(bottom) ? 'sit' : on(end.y) ? 'straddle' : 'none';
      if (!level) end.seat = seatOf(end.y, high, stave);
      return end;
    });
    return { x1: b.x1, x2: b.x2, level, ends };
  });
}

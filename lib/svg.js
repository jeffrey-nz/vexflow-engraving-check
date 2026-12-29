// A small reader for the SVG VexFlow writes: elements in document order, each with the classes of
// the groups it sits in, its inherited font size, and its coordinates after any `transform`.
// It is not a general SVG parser. It reads text and touches no DOM.

const TOKEN = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<[!?][^>]*>|<(\/?)([A-Za-z][\w:.-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
const ATTR = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const NUMBER = /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
const NOT_DRAWN = new Set(['defs', 'symbol', 'clippath', 'mask', 'pattern', 'style', 'script']);

const numbers = (s) => (s.match(NUMBER) || []).map(Number);

const decode = (s) => s.replace(/&#(x?)([0-9a-f]+);/gi, (_, hex, n) => String.fromCodePoint(parseInt(n, hex ? 16 : 10)));

// Matrices are SVG's [a b c d e f].
const IDENTITY = [1, 0, 0, 1, 0, 0];
const multiply = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

function matrixOf(transform) {
  let m = IDENTITY;
  for (const [, name, args] of transform.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = numbers(args);
    if (name === 'matrix' && v.length === 6) m = multiply(m, v);
    else if (name === 'translate') m = multiply(m, [1, 0, 0, 1, v[0], v[1] ?? 0]);
    else if (name === 'scale') m = multiply(m, [v[0], 0, 0, v[1] ?? v[0], 0, 0]);
    else if (name === 'rotate') {
      const a = (v[0] * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a), [x = 0, y = 0] = v.slice(1);
      m = multiply(multiply(multiply(m, [1, 0, 0, 1, x, y]), [cos, sin, -sin, cos, 0, 0]), [1, 0, 0, 1, -x, -y]);
    }
  }
  return m;
}

/** A length in px: VexFlow writes font sizes as "30pt". */
function pixels(size) {
  const n = parseFloat(size);
  return /pt\s*$/.test(size) ? (n * 4) / 3 : n;
}

/**
 * Every drawn <path> and <text>, in document order:
 *   { tag, d, text, x, y, fontSize, matrix, groups: [{ key, classes }] }   (groups from the outermost in)
 */
export function readElements(svg) {
  const out = [];
  const stack = [];                       // open elements
  let text = null;                        // the <text> being read, and where its content starts
  let key = 0;
  for (const m of svg.matchAll(TOKEN)) {
    if (!m[2]) continue;                  // a comment, a doctype, CDATA
    const tag = m[2].replace(/^.*:/, '').toLowerCase();
    if (m[1]) {
      if (tag === 'text' && text) { text.element.text = decode(svg.slice(text.from, m.index).replace(/<[^>]*>/g, '')); text = null; }
      for (let i = stack.length - 1; i >= 0; i--) if (stack[i].tag === tag) { stack.length = i; break; }
      continue;
    }
    const a = {};
    for (const q of m[3].matchAll(ATTR)) a[q[1]] = q[2] ?? q[3];
    const up = stack[stack.length - 1];
    const node = {
      tag,
      hidden: Boolean(up?.hidden) || NOT_DRAWN.has(tag),
      matrix: a.transform ? multiply(up?.matrix || IDENTITY, matrixOf(a.transform)) : up?.matrix || IDENTITY,
      fontSize: a['font-size'] ? pixels(a['font-size']) : up?.fontSize,
      groups: a.class && tag === 'g' ? [...(up?.groups || []), { key: ++key, classes: a.class.split(/\s+/) }] : up?.groups || [],
    };
    const selfClosed = /\/\s*$/.test(m[3]);
    if (!node.hidden && (tag === 'path' || tag === 'text')) {
      const element = { tag, d: a.d || '', text: '', x: Number(a.x || 0), y: Number(a.y || 0), fontSize: node.fontSize, matrix: node.matrix, groups: node.groups };
      out.push(element);
      if (tag === 'text' && !selfClosed) text = { element, from: m.index + m[0].length };
    }
    if (!selfClosed) stack.push(node);
  }
  return out;
}

/** The point (x, y) of an element's own coordinates, on the page. */
export const place = ([a, b, c, d, e, f], x, y) => [a * x + c * y + e, b * x + d * y + f];

/** How much an element's transform enlarges it. */
export const enlargement = ([a, b, c, d]) => Math.sqrt(Math.abs(a * d - b * c));

/** A path's data as [[letter, ...numbers], ...]. VexFlow only writes absolute M, L, Q, C, A and Z. */
export const commands = (d) => [...d.matchAll(/([A-DF-Za-df-z])([^A-DF-Za-df-z]*)/g)].map((m) => [m[1], ...numbers(m[2])]);

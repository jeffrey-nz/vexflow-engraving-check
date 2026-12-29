export type CheckId =
  | 'tie-tip-on-line' | 'tie-middle-on-line' | 'tie-through-dot' | 'tie-second-same-side'
  | 'beam-floating' | 'beam-end-seat' | 'slur-through-beam';

export type Severity = 'error' | 'warning';
export type Point = [x: number, y: number];

export interface Fault {
  check: CheckId;
  severity: Severity;
  /** Where on the page, in the SVG's own units. */
  x: number;
  y: number;
  message: string;
}

export interface PageResult {
  /** True when staves were found and no error was. Warnings leave it true. */
  ok: boolean;
  /** False when no stave was found: nothing was judged. */
  checked: boolean;
  counts: { staves: number; stavesNotJudged: number; ties: number; beams: number; slurs: number; dots: number };
  faults: Fault[];
}

export interface Stave { x1: number; x2: number; lines: number[]; space: number | null }

/** What was found on a page. Every measuring function takes this or the SVG text. */
export interface Page {
  /** The distance between two staff lines (the median when staves differ). */
  space: number;
  staves: Stave[];
  /** `edges` are the control points of the arc's two edges. */
  ties: { x1: number; x2: number; y: number; edges: [Point[], Point[]] }[];
  /** `left` and `right` are the top and bottom of the beam at each end. */
  beams: { x1: number; x2: number; left: [number, number]; right: [number, number] }[];
  slurs: { x1: number; y1: number; x2: number; y2: number; edges: [Point[], Point[]] }[];
  dots: { x: number; y: number; r: number }[];
}

export interface TieMeasure {
  x1: number; x2: number; y: number;
  side: 'over' | 'under';
  inStaff: boolean;
  tip: boolean; middle: boolean; dot: boolean; second: boolean;
}

export interface BeamEnd {
  x: number;
  /** The middle of the beam's thickness. */
  y: number;
  inStaff: boolean;
  touch: 'hang' | 'sit' | 'straddle' | 'none' | null;
  /** On sloped beams only. */
  seat: 'good' | 'float' | 'wedge' | 'sliver' | null;
}

export interface BeamMeasure { x1: number; x2: number; level: boolean; ends: [BeamEnd, BeamEnd] }

export interface SlurMeasure {
  x1: number; y1: number; x2: number; y2: number;
  crossings: { x: number; y: number; part: 'start' | 'middle' | 'end' }[];
}

export const CHECKS: Readonly<Record<CheckId, { severity: Severity; message: string }>>;

/** Check one page of SVG text. */
export function checkPage(svg: string | Page): PageResult;
export function readPage(svg: string): Page;
export function measureTies(svg: string | Page): TieMeasure[];
export function measureBeams(svg: string | Page): BeamMeasure[];
export function measureSlurs(svg: string | Page): SlurMeasure[];

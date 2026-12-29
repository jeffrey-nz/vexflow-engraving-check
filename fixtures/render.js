// Draws real scores with real VexFlow releases, in Node, for the tests.
//
// jsdom gives VexFlow a document to draw into. VexFlow 5 places things by measuring glyphs on a
// canvas in its own music font, so it also gets a real canvas (@napi-rs/canvas) with that font
// loaded: without it every glyph measures as 0 wide and the drawing is not what a browser makes.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const require = createRequire(import.meta.url);
const dom = new JSDOM('<!DOCTYPE html><body></body>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;

// VexFlow 5 hands its fonts (data: URLs) to the browser's FontFace. Hand them to the canvas instead.
globalThis.FontFace = class {
  constructor(family, source) {
    const data = /base64,([^)"']+)/.exec(source);
    if (data) GlobalFonts.register(Buffer.from(data[1], 'base64'), family);
  }
  load() { return Promise.resolve(this); }
};
dom.window.document.fonts = { add() {}, addEventListener() {}, check: () => true, status: 'loaded', ready: Promise.resolve() };

/** The releases under test: package.json aliases. */
export const RELEASES = ['vexflow', 'vexflow50', 'vexflow4'].map((name) => {
  const { version } = JSON.parse(fs.readFileSync(new URL(`../node_modules/${name}/package.json`, import.meta.url), 'utf8'));
  const VF = require(name);
  if (VF.Element.setTextMeasurementCanvas) VF.Element.setTextMeasurementCanvas(createCanvas(300, 150));
  return { version, VF: VF.Flow && !VF.Stave ? VF.Flow : VF };
});

/** draw(context) on a fresh page; returns the page's SVG text as the browser would give it. */
export function render(VF, draw, width = 700, height = 300) {
  const div = document.createElement('div');
  const renderer = new VF.Renderer(div, VF.Renderer.Backends.SVG);
  renderer.resize(width, height);
  draw(renderer.getContext());
  return div.innerHTML;
}

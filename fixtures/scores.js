// Small scores, drawn with VexFlow's own classes. VexFlow 4 and 5 spell some options differently,
// so both spellings are passed.
import { render } from './render.js';

function setUp(VF, ctx, { spacing = 10, tab = false } = {}) {
  const options = { spacing_between_lines_px: spacing, spacingBetweenLinesPx: spacing };
  const stave = tab ? new VF.TabStave(10, 40, 500, options) : new VF.Stave(10, 40, 500, options);
  stave.setContext(ctx).draw();
  return stave;
}

function drawVoice(VF, ctx, stave, notes) {
  const voice = new VF.Voice({ num_beats: 4, beat_value: 4, numBeats: 4, beatValue: 4 }).setMode(2).addTickables(notes);
  new VF.Formatter().joinVoices([voice]).format([voice], 400);
  voice.draw(ctx, stave);
}

const note = (VF, keys, duration, stem = 1) => new VF.StaveNote({ keys, duration, stem_direction: stem, stemDirection: stem });

/** Two tied notes or chords. */
export const tied = (VF, keys, { spacing, dotted = false, options = {} } = {}) => render(VF, (ctx) => {
  const stave = setUp(VF, ctx, { spacing });
  const notes = [note(VF, keys, 'h'), note(VF, keys, 'h')];
  if (dotted) VF.Dot.buildAndAttach([notes[0]], { all: true });
  drawVoice(VF, ctx, stave, notes);
  const all = keys.map((_, i) => i);
  const tie = new VF.StaveTie({ first_note: notes[0], last_note: notes[1], first_indices: all, last_indices: all, firstNote: notes[0], lastNote: notes[1], firstIndexes: all, lastIndexes: all });
  Object.assign(tie.render_options || tie.renderOptions, options);
  tie.setContext(ctx).draw();
});

/** A beamed group, with a slur from its first note to its last when `slur` gives the Curve's options. */
export const beamed = (VF, keys, { stem = 1, duration = '8', flat = false, slur = null, spacing } = {}) => render(VF, (ctx) => {
  const stave = setUp(VF, ctx, { spacing });
  const notes = keys.map((k) => note(VF, [k], duration, stem));
  const beam = new VF.Beam(notes);
  if (flat) Object.assign(beam.render_options || beam.renderOptions, { flat_beams: true, flatBeams: true });
  drawVoice(VF, ctx, stave, notes);
  beam.setContext(ctx).draw();
  if (slur) new VF.Curve(notes[0], notes[notes.length - 1], slur).setContext(ctx).draw();
});

export const tablature = (VF) => render(VF, (ctx) => { setUp(VF, ctx, { tab: true }); });
export const empty = (VF) => render(VF, () => {});

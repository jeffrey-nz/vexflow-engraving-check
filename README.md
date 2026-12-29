# vexflow-engraving-check

**Finds engraving faults in the SVG that VexFlow draws.**

VexFlow puts a tie a fixed number of pixels from its note and gives a beam the height its
stems ask for. Neither looks at where the staff lines are. So a tie can start on a staff
line, or run along one, and disappear into it. A beam can hang between two lines and leave
a thin strip of white. A slur can come out through the beam it should arch over. Every
note is right and the page still looks wrong, and nobody notices until it is printed.

`vexflow-engraving-check` reads the finished SVG, finds the staves, ties, beams, slurs and
augmentation dots in it, and measures them against each other. Run it over your rendered
pages in a test, or by hand after you change a spacing or a stem length.

It needs no browser and does not load VexFlow: it reads text. No dependencies. Node 18+.
Tested on SVG from VexFlow 5.12.0, 5.0.0 and 4.2.5.

## Quick start

```
npm install --save-dev github:jeffrey-nz/vexflow-engraving-check
```

Save your pages as `.svg` files, then:

```
$ npx vexflow-engraving-check pages --list
ok   pages/1.svg: 1 stave, 1 tie, 0 beams, 0 slurs
FAIL pages/2.svg: 1 stave, 2 ties, 0 beams, 0 slurs: tie-middle-on-line 1, tie-second-same-side 2
       error at 50.6,117: a staff line touches the middle of a tie
       warning at 50.6,117: two ties a second apart curve the same way (both under)
       warning at 50.6,112: two ties a second apart curve the same way (both under)
FAIL pages/3.svg: 1 stave, 0 ties, 1 beam, 1 slur: slur-through-beam 1
       error at 74.3,73.7: a slur cuts through a beam (near the slur's start)

FAILED: 2 errors, 2 warnings in 3 files
```

Or in a test of your own, with the SVG that VexFlow has just drawn into an element:

```js
import { checkPage } from 'vexflow-engraving-check';

const result = checkPage(div.innerHTML);
assert.ok(result.ok, JSON.stringify(result.faults, null, 2));
```

## What each check means

An **error** fails the run. A **warning** is reported and does not.

| Check | Severity | What is wrong |
|---|---|---|
| `tie-tip-on-line` | error | The tie's two ends lie on a staff line, so the tie seems to grow out of the line. |
| `tie-middle-on-line` | error | A staff line touches the flat middle of the tie. The two read as one thick line. |
| `tie-through-dot` | warning | The tie passes through an augmentation dot. |
| `tie-second-same-side` | warning | Two ties of one chord, a second apart, curve the same way and crowd each other. Reported once for each tie. |
| `beam-floating` | error | A level beam inside the staff touches no staff line. It should hang from one, sit on one or straddle one. |
| `beam-end-seat` | warning | An end of a sloped beam is badly seated. |
| `slur-through-beam` | error | The slur passes from one side of a beam to the other. |

A sloped beam is judged end by end. A good end straddles a line, or, at the higher end of
the beam, sits on one, or, at the lower end, hangs from one: then the beam covers the line
it starts at. The message names what is wrong instead:

- `wedge`: the end is on the wrong side of its line, and a thin white triangle opens
  between beam and line;
- `float`: the end is in the middle of a space;
- `sliver`: the end is nearest a good place but has not reached it.

Every distance is a fraction of the staff space measured on the page, so a staff drawn at
another size is judged the same way.

### What to expect from stock VexFlow

With default settings, VexFlow 5 draws the staff lines half a pixel lower than VexFlow 4
did. A tie under a note that is on a staff line then touches the next line down, and is
reported as `tie-middle-on-line`. VexFlow 4 leaves half a pixel there and passes.

The tie's offset (`yShift`, 7px) does not grow with the staff. On a staff with
`spacingBetweenLinesPx: 12`, most ties inside the staff are reported, in both versions.
`yShift`, `cp1` and `cp2` in the tie's `renderOptions` (`y_shift` and `render_options` in
VexFlow 4) are the values to change.

VexFlow does not seat sloped beams on the staff lines, so expect `beam-end-seat` warnings.
That is why they are warnings.

## The command line

```
vexflow-engraving-check <files or folder> [--json] [--list] [--strict] [--no-fail]
```

A folder means every `.svg` file directly in it. You can give several files and folders.
Use `-` once to read one SVG page from standard input, for example
`node draw.js | vexflow-engraving-check - --json`. The report names that page `-`.

| Option | Meaning |
|---|---|
| `--list` | Name every fault, with its place on the page in the SVG's units. |
| `--json` | The whole result as JSON: `{ status, total, files }`. |
| `--strict` | Warnings fail the run too, not only errors. |
| `--no-fail` | Exit 0 even when there are errors (or, with `--strict`, warnings). |
| `--help` | Print the usage and do nothing else. |
| `--version` | Print the version. |

Exit codes: 0 no errors (and no warnings with `--strict`), 1 at least one error
(or a warning with `--strict`), 2 a usage mistake, a file that cannot be
read, or no staves in any of the files.

A file in which no stave is found is never counted as passed. It is named as `not
checked`, and if that is every file the run says `NOTHING CHECKED` and exits 2, with
`--no-fail` as well. The counts on each line are there for the same reason: if your page
has ties and the line says `0 ties`, the check has not seen them.

## The API

`checkPage(svg)` takes the text of one SVG and returns:

```json
{
  "ok": false,
  "checked": true,
  "counts": { "staves": 1, "stavesNotJudged": 0, "ties": 1, "beams": 0, "slurs": 0, "dots": 0 },
  "faults": [
    {
      "check": "tie-middle-on-line",
      "severity": "error",
      "x": 38.8,
      "y": 107,
      "message": "a staff line touches the middle of a tie"
    }
  ]
}
```

`checked` is false when no stave was found, and then `ok` is false too. VexFlow draws a
stave for each measure, so `staves` counts measures, not systems. `beams` counts beamed
groups: the second beam of semiquavers is not counted again.

For rules of your own, the measurements are exported as well. Each takes the SVG text, or
a page already read by `readPage`.

| Function | Returns |
|---|---|
| `readPage(svg)` | What is on the page: `{ space, staves, ties, beams, slurs, dots }`, with coordinates. |
| `measureTies(svg)` | Every tie, with `side`, `inStaff` and the four faults as booleans. |
| `measureBeams(svg)` | Every beam, with `level` and for each end `touch` (`hang`, `sit`, `straddle`, `none`) and `seat`. |
| `measureSlurs(svg)` | Every slur, with its `crossings`. |
| `CHECKS` | The table above: severity and message by check. |

Types are included.

## Limits

- **VexFlow 4 and 5 only.** The checks rely on the groups those versions write
  (`vf-stave`, `vf-stavetie`, `vf-beam`, `vf-stavenote`). VexFlow 3 and earlier draw bare
  staff lines, so no stave is found. Libraries built on an old or changed VexFlow have not
  been tried.
- **The SVG must be as VexFlow wrote it.** A minifier that drops classes, merges paths or
  uses relative path commands hides things from the check. Canvas output cannot be read.
- **Only staves of 2 to 5 lines are judged.** Six lines are taken for guitar tablature and
  one line has no spaces. Such staves are counted in `stavesNotJudged`. Tablature of four
  or five strings looks like an ordinary staff and is judged as one.
- **Dashed ties and slurs are not read.** They are drawn as open strokes, not filled arcs.
- **Ledger lines are ignored.** A tie or beam outside the staff is not judged against them.
- **Only the main beam of a group is judged,** and a beam shorter than about a staff space
  is skipped.
- **A `StaveTie` whose ends are at different heights is treated as a slur.** It is checked
  against beams, not against staff lines.
- **Slurs are checked against beams and nothing else:** not noteheads, stems, accidentals
  or staff lines.
- **It is a set of rules about distances, not an eye.** The thresholds are fixed, and a
  page with no faults can still be badly spaced or have colliding text.

## Tests

```
npm ci --ignore-scripts
npm test
```

The tests draw small scores with three real VexFlow releases (5.12.0, 5.0.0 and 4.2.5) in
Node and check them: for every check, a score that is clean and one that has the fault.
VexFlow, jsdom and a canvas are needed only for this.

## Licence

MIT

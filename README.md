# PixelReplay — 16×16 pixel art studio with time-lapse replay

**Live demo:** _deployed URL_
**Built for:** Script Wars 2026 (GeekHaven × OpenCode) — 24-hour solo vanilla web challenge.
**Tier:** Easy · 100 points

![Pixel art on the 16×16 grid](screenshot-1.png)

## What it does

A 16×16 pixel art editor made of 256 DOM cells, not a canvas. Click or drag to paint with a
palette colour or a custom picker; the eraser paints "empty". Every stroke is one entry on an
undo stack with a real redo branch, and Replay redraws the whole artwork from a blank board at
1×, 2× or 4× speed while editing is locked.

## Acceptance criteria

| # | Criterion | Status |
|---|---|---|
| 1 | 16×16 grid from CSS Grid + DOM cells | Done |
| 2 | One delegated pointer listener on the container, not 256 listeners | Done — `pointerdown`/`pointermove` on the grid, cell resolved from the pointer position |
| 3 | Click and click-and-drag painting, including fast drags | Done — `paintLine()` fills the cells a fast drag skips |
| 4 | Palette, custom colour input, eraser | Done |
| 5 | Undo / Redo buttons plus Ctrl+Z and Ctrl+Y | Done |
| 6 | A drag is one undo step; redo branch clears on a new edit | Done |
| 7 | Replay from a blank board at 1× / 2× / 4× | Done |
| 8 | Editing disabled during replay | Done — `pointer-events: none` and every control disabled |
| 9 | Clear board | Done |
| 10 | Artwork and history persist in localStorage | Done — verified across a reload |
| 11 | Zero console errors | Done — verified in headless Chrome |
| 12 | Optional: export PNG | Done — Export PNG renders the grid to a 16×16 canvas and downloads it |

## The two README questions

**Q1 — What exactly goes on the undo stack for a five-cell drag, and what happens if the pointer re-enters a cell?**

Each stroke pushes an array of changes: `{ index, from, to }`. `applyCell()` records `from` only
the first time this stroke touches a cell (`if (!current.some((c) => c.index === index))`), so when
the pointer crosses a cell it already painted, only that change's `to` is updated — the original
colour recorded at first contact is what Undo restores. The whole array is pushed as one stroke, so
one Undo reverts all five cells.

**Q2 — Does replay read the undo stack or a separate log, and what happens if I change speed or hit Clear Board mid-replay?**

Replay reads `strokes` — the same accepted-edit history Undo pops from — flattened into a list of
single-cell actions. That means an undone stroke is never replayed: the replay reconstructs the
artwork that currently exists, in the order it was painted. Changing the speed selector while a
replay is running calls `stopReplay()` and then `startReplay()`, which restarts from the first action
at the new pace rather than half-applying the old one. Clear Board stops the replay, blanks the grid
and empties both stacks.

## How to run

```bash
python3 -m http.server 5173     # then open http://localhost:5173
```

## How it is built

The deployed build is three files: `index.html`, `styles.css` (design tokens, components and mission
styles) and `app.js` (the mission logic and its helpers, in one ES module). No frameworks, no
libraries, no build step, no network requests at runtime.


## Known limitations

History is capped at the last 400 strokes so localStorage cannot grow without bound; older strokes
still affect the artwork, they just cannot be undone after the cap is passed.

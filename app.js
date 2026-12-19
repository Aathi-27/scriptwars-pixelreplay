/* Bundled build of the mission sources. No libraries, no network requests. */

/* ==== assets/js/lib/dom.js ==== */
/** Tiny DOM helpers. No innerHTML anywhere: text goes in as text. */

/** @returns {Element|null} */
const $ = (sel, root = document) => root.querySelector(sel);

/** @returns {Element[]} */
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/**
 * Create an element.
 * @param {string} tag
 * @param {Record<string, any>} [props] attributes; `class`, `text`, `html` are special-cased
 *   (html only for trusted static markup, never for user input)
 * @param {(Node|string|number|false|null|undefined)[]} [children]
 */
function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = String(value);
    else if (key === 'html') node.innerHTML = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key === 'style' && typeof value === 'object') Object.assign(node.style, value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, String(value));
  }
  for (const child of children) {
    if (child === false || child === null || child === undefined) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

/** Event delegation: one listener on a container for many children. */
function on(root, type, selector, handler, options) {
  const listener = (event) => {
    const match = event.target instanceof Element ? event.target.closest(selector) : null;
    if (match && root.contains(match)) handler(event, match);
  };
  root.addEventListener(type, listener, options);
  return () => root.removeEventListener(type, listener, options);
}

function setText(node, value) {
  const next = String(value ?? '');
  if (node && node.textContent !== next) node.textContent = next;
}

function clear(node) {
  while (node && node.firstChild) node.removeChild(node.firstChild);
}

function show(node, visible = true) {
  if (node) node.hidden = !visible;
}


/* ==== assets/js/lib/a11y.js ==== */
/** Accessibility helpers: focus trap, roving tabindex, live announcements. */

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/** Trap Tab focus inside a dialog. Returns a release function. */
function trapFocus(container) {
  const selector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const previouslyFocused = document.activeElement;

  const onKeydown = (event) => {
    if (event.key !== 'Tab') return;
    const items = Array.from(container.querySelectorAll(selector)).filter((node) => node.offsetParent !== null);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };

  container.addEventListener('keydown', onKeydown);
  const firstFocusable = container.querySelector(selector);
  (firstFocusable ?? container).focus?.();

  return () => {
    container.removeEventListener('keydown', onKeydown);
    if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
  };
}

/** Arrow-key navigation across a group (tabs, menus, grids). */
function rovingTabIndex(items, { orientation = 'horizontal', onSelect } = {}) {
  const list = Array.from(items);
  const nextKey = orientation === 'vertical' ? 'ArrowDown' : 'ArrowRight';
  const prevKey = orientation === 'vertical' ? 'ArrowUp' : 'ArrowLeft';

  const focusAt = (index) => {
    const target = list[(index + list.length) % list.length];
    list.forEach((node) => node.setAttribute('tabindex', node === target ? '0' : '-1'));
    target.focus();
    onSelect?.(target);
  };

  const handlers = list.map((node, index) => {
    const handler = (event) => {
      if (event.key === nextKey || event.key === prevKey || event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        if (event.key === 'Home') focusAt(0);
        else if (event.key === 'End') focusAt(list.length - 1);
        else focusAt(index + (event.key === nextKey ? 1 : -1));
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onSelect?.(node);
      }
    };
    node.addEventListener('keydown', handler);
    node.setAttribute('tabindex', index === 0 ? '0' : '-1');
    return handler;
  });

  return {
    focusAt,
    destroy() {
      list.forEach((node, i) => node.removeEventListener('keydown', handlers[i]));
    },
  };
}

/** Announce to screen readers without stealing focus. */
function announce(message, { politeness = 'polite' } = {}) {
  let region = document.getElementById('live-region');
  if (!region) {
    region = document.createElement('div');
    region.id = 'live-region';
    region.className = 'visually-hidden';
    document.body.append(region);
  }
  region.setAttribute('aria-live', politeness);
  region.textContent = '';
  setTimeout(() => { region.textContent = String(message); }, 30);
}

/** Wire the standard ARIA tabs pattern. */
function initTabs(root) {
  const tabs = Array.from(root.querySelectorAll('[role="tab"]'));
  const panels = tabs.map((tab) => document.getElementById(tab.getAttribute('aria-controls'))).filter(Boolean);

  const activate = (tab) => {
    tabs.forEach((node) => {
      const selected = node === tab;
      node.setAttribute('aria-selected', String(selected));
      node.setAttribute('tabindex', selected ? '0' : '-1');
    });
    panels.forEach((panel) => {
      panel.hidden = panel.id !== tab.getAttribute('aria-controls');
    });
  };

  const onClick = (event) => {
    const tab = event.target.closest?.('[role="tab"]');
    if (tab && root.contains(tab)) activate(tab);
  };

  const onKeydown = (event) => {
    const tab = event.target.closest?.('[role="tab"]');
    if (!tab) return;
    const index = tabs.indexOf(tab);
    const keys = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 };
    if (!(event.key in keys)) return;
    event.preventDefault();
    const next = tabs[(keys[event.key] + tabs.length) % tabs.length];
    next.focus();
    activate(next);
  };

  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKeydown);

  if (tabs[0]) activate(tabs[0]);
  return {
    destroy() {
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onKeydown);
    },
  };
}


/* ==== assets/js/lib/storage.js ==== */
/** JSON storage that never throws (private mode, quota, corrupt data). */

const memory = new Map();

function backend(kind) {
  try {
    const store = kind === 'session' ? window.sessionStorage : window.localStorage;
    const probe = '__probe__';
    store.setItem(probe, '1');
    store.removeItem(probe);
    return store;
  } catch {
    return null;
  }
}

function createStorage(kind = 'local', prefix = 'sw:') {
  const store = backend(kind);
  return {
    get(key, fallback = null) {
      const full = prefix + key;
      try {
        const raw = store ? store.getItem(full) : memory.get(full);
        if (raw === null || raw === undefined) return fallback;
        return JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      const full = prefix + key;
      const raw = JSON.stringify(value);
      try {
        if (store) store.setItem(full, raw);
        else memory.set(full, raw);
        return true;
      } catch {
        return false;
      }
    },
    remove(key) {
      const full = prefix + key;
      try {
        if (store) store.removeItem(full);
        else memory.delete(full);
      } catch { /* ignore */ }
    },
  };
}


/* ==== assets/js/mission.js ==== */
/**
 * PixelReplay — 16x16 pixel art studio with branching undo/redo and a time-lapse replay.
 *
 * Contract from the brief:
 *  - 16x16 grid of DOM cells, painted with one delegated pointer listener on the container
 *  - click and click-and-drag painting, palette, custom colour picker, eraser
 *  - Undo / Redo with Ctrl+Z / Ctrl+Y; a new edit after undo clears the redo branch
 *  - Time-lapse replay from a blank board at 1x / 2x / 4x, with editing disabled while it runs
 *  - Clear board, and the artwork plus its history persist in localStorage
 *
 * Data model:
 *   grid    : Array(256) of colour strings or null
 *   strokes : the accepted edit history, oldest first. Each stroke is an array of
 *             { index, from, to } changes. This stack IS the chronological action log:
 *             replay walks it in order, so an undone stroke simply is not replayed.
 *   redo    : strokes popped by Undo, cleared as soon as a new stroke is committed.
 */


const SIZE = 16;
const CELLS = SIZE * SIZE;
const STORAGE_KEY = 'pixelreplay';
const MAX_STROKES = 400;
const SPEEDS = [
  { label: '1x', ms: 45 },
  { label: '2x', ms: 22 },
  { label: '4x', ms: 10 },
];
const PALETTE = [
  '#000000', '#ffffff', '#ef4444', '#f97316', '#f59e0b', '#84cc16',
  '#22c55e', '#14b8a6', '#06b6d4', '#3b82f6', '#6366f1', '#a855f7',
  '#ec4899', '#78716c', '#1f2937', '#fde68a',
];

function mount(root, ctx) {
  const storage = createStorage('local', 'sw:');

  const saved = storage.get(STORAGE_KEY, null);
  const grid = new Array(CELLS).fill(null);
  let strokes = [];
  let redo = [];
  let current = null;          // the stroke being painted right now
  let colour = PALETTE[0];
  let eraser = false;
  let speed = SPEEDS[0];
  let playing = false;
  let replayTimer = 0;

  if (saved && Array.isArray(saved.grid) && saved.grid.length === CELLS) {
    for (let i = 0; i < CELLS; i += 1) grid[i] = typeof saved.grid[i] === 'string' ? saved.grid[i] : null;
    if (Array.isArray(saved.strokes)) strokes = saved.strokes.slice(-MAX_STROKES);
  }

  /* ---------------- markup ---------------- */
  const cells = new Array(CELLS);
  const gridEl = el('div', { class: 'pixel-grid', role: 'grid', 'aria-label': '16 by 16 pixel canvas', tabindex: '0' });
  for (let i = 0; i < CELLS; i += 1) {
    const cell = el('div', {
      class: 'pixel', role: 'gridcell', 'data-index': String(i),
      'aria-label': `Row ${Math.floor(i / SIZE) + 1}, column ${(i % SIZE) + 1}`,
    });
    cells[i] = cell;
    gridEl.append(cell);
  }

  const swatches = PALETTE.map((hex) =>
    el('button', {
      class: 'swatch', type: 'button', 'data-colour': hex, 'aria-label': `Colour ${hex}`,
      'aria-pressed': String(hex === colour), style: `--swatch:${hex}`,
    }),
  );
  const customColour = el('input', { type: 'color', class: 'input', id: 'custom-colour', value: '#ff00aa', 'aria-label': 'Custom colour' });
  const eraserBtn = el('button', { class: 'swatch swatch--eraser', type: 'button', 'aria-pressed': 'false', 'aria-label': 'Eraser' }, ['⌫']);

  const undoBtn = el('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, ['Undo']);
  const redoBtn = el('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, ['Redo']);
  const clearBtn = el('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, ['Clear board']);
  const replayBtn = el('button', { class: 'btn btn--sm', type: 'button' }, ['Replay']);
  const stopBtn = el('button', { class: 'btn btn--ghost btn--sm', type: 'button', hidden: true }, ['Stop']);
  const exportBtn = el('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, ['Export PNG']);
  const speedSelect = el('select', { class: 'input', id: 'speed', 'aria-label': 'Replay speed' });
  for (const s of SPEEDS) {
    const opt = el('option', { value: s.label, text: s.label });
    if (s === speed) opt.selected = true;
    speedSelect.append(opt);
  }

  const fill = el('div', { class: 'replay-fill' });
  const progress = el('div', { class: 'replay-track', role: 'progressbar', 'aria-label': 'Replay progress', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' }, [fill]);
  const progressText = el('span', { text: 'idle' });
  const replayBar = el('div', { class: 'replay-bar' }, [
    progress,
    el('div', { class: 'replay-meta' }, [el('span', { text: 'replay' }), progressText]),
  ]);

  const undoCount = el('b', { text: '0' });
  const redoCount = el('b', { text: '0' });
  const strokeCount = el('b', { text: '0' });
  const side = el('div', { class: 'side' }, [
    el('p', { class: 'hint', text: 'Paint with a click or a drag. Undo and redo are a stack: undo a stroke, then paint something new and the redo branch is dropped.' }),
    el('p', { class: 'hint stack-badge' }, [el('span', { text: 'undo stack ' }), undoCount, el('span', { text: ' · redo stack ' }), redoCount, el('span', { text: ' · strokes ' }), strokeCount]),
  ]);

  const toolbar = el('div', { class: 'toolbar' }, [
    el('div', { class: 'tool-group' }, [el('span', { class: 'tool-label', text: 'Palette' }), ...swatches]),
    el('div', { class: 'tool-group' }, [customColour, eraserBtn]),
    el('div', { class: 'tool-group' }, [undoBtn, redoBtn, clearBtn]),
    el('div', { class: 'tool-group' }, [replayBtn, stopBtn, speedSelect, exportBtn]),
  ]);

  const panel = el('section', { class: 'panel', 'aria-labelledby': 'studio-heading' }, [
    el('div', { class: 'panel__bar' }, [
      el('h2', { id: 'studio-heading', text: 'Studio' }),
      el('span', { class: 'badge', text: '16 × 16' }),
    ]),
    el('div', { class: 'panel__body stack' }, [toolbar, el('div', { class: 'studio' }, [el('div', { class: 'stack' }, [gridEl, replayBar]), side])]),
  ]);

  root.append(panel);

  /* ---------------- rendering ---------------- */
  const paintCell = (index) => {
    const cell = cells[index];
    const value = grid[index];
    cell.style.background = value ?? '#ffffff';
    cell.dataset.painted = String(Boolean(value));
  };

  const renderAll = () => {
    for (let i = 0; i < CELLS; i += 1) paintCell(i);
    setText(undoCount, String(strokes.length));
    setText(redoCount, String(redo.length));
    setText(strokeCount, String(strokes.length));
    undoBtn.disabled = strokes.length === 0 || playing;
    redoBtn.disabled = redo.length === 0 || playing;
    clearBtn.disabled = playing;
    replayBtn.disabled = playing || strokes.length === 0;
    stopBtn.hidden = !playing;
    gridEl.dataset.playing = String(playing);
    gridEl.style.pointerEvents = playing ? 'none' : '';
  };

  const save = () => {
    try {
      storage.set(STORAGE_KEY, { grid, strokes: strokes.slice(-MAX_STROKES) });
    } catch { /* quota or private mode */ }
  };

  /* ---------------- painting ---------------- */
  const target = () => (eraser ? null : colour);

  const applyCell = (index, value) => {
    if (grid[index] === value) return false;
    if (!current) current = [];
    /* record the original colour the first time this stroke touches the cell */
    if (!current.some((change) => change.index === index)) {
      current.push({ index, from: grid[index], to: value });
    } else {
      const change = current.find((c) => c.index === index);
      change.to = value;
    }
    grid[index] = value;
    paintCell(index);
    return true;
  };

  const commitStroke = () => {
    if (!current) return;
    const stroke = current.filter((change) => change.from !== change.to);
    current = null;
    if (!stroke.length) return;
    strokes = [...strokes, stroke].slice(-MAX_STROKES);
    redo = [];
    save();
    renderAll();
  };

  /* Geometry rather than event.target: with a fast drag the pointer skips cells, and the
     target can be the grid itself. Mapping the pointer position to a cell keeps the line
     continuous, which is what "click-and-drag painting" has to feel like. */
  const cellFromPoint = (x, y) => {
    const rect = gridEl.getBoundingClientRect();
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return -1;
    const col = Math.min(SIZE - 1, Math.max(0, Math.floor(((x - rect.left) / rect.width) * SIZE)));
    const row = Math.min(SIZE - 1, Math.max(0, Math.floor(((y - rect.top) / rect.height) * SIZE)));
    return row * SIZE + col;
  };

  const paintLine = (from, to) => {
    if (from < 0) { applyCell(to, target()); return; }
    if (from === to) return;
    const fromRow = Math.floor(from / SIZE);
    const toRow = Math.floor(to / SIZE);
    const fromCol = from % SIZE;
    const toCol = to % SIZE;
    if (fromRow === toRow) {
      const step = toCol > fromCol ? 1 : -1;
      for (let col = fromCol + step; col !== toCol + step; col += step) applyCell(fromRow * SIZE + col, target());
      return;
    }
    if (fromCol === toCol) {
      const step = toRow > fromRow ? 1 : -1;
      for (let row = fromRow + step; row !== toRow + step; row += step) applyCell(row * SIZE + toCol, target());
      return;
    }
    applyCell(to, target());
  };

  let drawing = false;
  let lastCell = -1;

  gridEl.addEventListener('pointerdown', (event) => {
    if (playing) return;
    const index = cellFromPoint(event.clientX, event.clientY);
    if (index < 0) return;
    drawing = true;
    lastCell = index;
    applyCell(index, target());
  });

  gridEl.addEventListener('pointermove', (event) => {
    if (!drawing || playing) return;
    const index = cellFromPoint(event.clientX, event.clientY);
    if (index < 0 || index === lastCell) return;
    paintLine(lastCell, index);
    lastCell = index;
  });

  const endStroke = () => {
    if (!drawing) return;
    drawing = false;
    lastCell = -1;
    commitStroke();
  };
  window.addEventListener('pointerup', endStroke);
  window.addEventListener('pointercancel', endStroke);

  /* keyboard painting for accessibility: arrows move a cursor, space paints */
  let cursor = 0;
  const moveCursor = (delta) => {
    cursor = Math.max(0, Math.min(CELLS - 1, cursor + delta));
    cells[cursor].focus?.();
    cells[cursor].setAttribute('data-cursor', 'true');
    for (const cell of cells) if (cell !== cells[cursor]) cell.removeAttribute('data-cursor');
  };
  gridEl.addEventListener('keydown', (event) => {
    const moves = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: SIZE, ArrowUp: -SIZE };
    if (moves[event.key]) { event.preventDefault(); moveCursor(moves[event.key]); return; }
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      applyCell(cursor, target());
      commitStroke();
    }
  });

  /* ---------------- undo / redo ---------------- */
  const undo = () => {
    if (playing || !strokes.length) return;
    const stroke = strokes[strokes.length - 1];
    strokes = strokes.slice(0, -1);
    redo = [...redo, stroke];
    for (let i = stroke.length - 1; i >= 0; i -= 1) {
      grid[stroke[i].index] = stroke[i].from;
      paintCell(stroke[i].index);
    }
    save();
    renderAll();
    ctx?.announce?.('Undone');
  };

  const redoLast = () => {
    if (playing || !redo.length) return;
    const stroke = redo[redo.length - 1];
    redo = redo.slice(0, -1);
    strokes = [...strokes, stroke];
    for (const change of stroke) {
      grid[change.index] = change.to;
      paintCell(change.index);
    }
    save();
    renderAll();
    ctx?.announce?.('Redone');
  };

  undoBtn.addEventListener('click', undo);
  redoBtn.addEventListener('click', redoLast);

  window.addEventListener('keydown', (event) => {
    const mod = event.metaKey || event.ctrlKey;
    if (!mod) return;
    const key = event.key.toLowerCase();
    if (key === 'z' && !event.shiftKey) { event.preventDefault(); undo(); }
    if (key === 'y' || (key === 'z' && event.shiftKey)) { event.preventDefault(); redoLast(); }
  });

  /* ---------------- clear, export ---------------- */
  clearBtn.addEventListener('click', () => {
    if (playing) return;
    stopReplay();
    for (let i = 0; i < CELLS; i += 1) { grid[i] = null; paintCell(i); }
    strokes = [];
    redo = [];
    save();
    renderAll();
    ctx?.announce?.('Board cleared.');
  });

  exportBtn.addEventListener('click', () => {
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx2d = canvas.getContext('2d');
    for (let i = 0; i < CELLS; i += 1) {
      ctx2d.fillStyle = grid[i] ?? '#ffffff';
      ctx2d.fillRect(i % SIZE, Math.floor(i / SIZE), 1, 1);
    }
    const link = el('a', { href: canvas.toDataURL('image/png'), download: `pixelreplay-${Date.now()}.png` });
    link.click();
    ctx?.announce?.('PNG exported.');
  });

  /* ---------------- replay ---------------- */
  const flatActions = () => {
    const actions = [];
    for (const stroke of strokes) for (const change of stroke) actions.push(change);
    return actions;
  };

  const stopReplay = () => {
    clearTimeout(replayTimer);
    replayTimer = 0;
    if (!playing) return;
    playing = false;
    progress.style.width = '0%';
    progress.setAttribute('aria-valuenow', '0');
    setText(progressText, 'idle');
    for (let i = 0; i < CELLS; i += 1) paintCell(i);
    renderAll();
  };

  const startReplay = () => {
    if (playing || !strokes.length) return;
    const actions = flatActions();
    playing = true;
    renderAll();
    for (let i = 0; i < CELLS; i += 1) { cells[i].style.background = '#ffffff'; cells[i].dataset.painted = 'false'; }
    setText(progressText, `0 / ${actions.length}`);
    let position = 0;

    const step = () => {
      if (!playing) return;
      const action = actions[position];
      if (action) {
        cells[action.index].style.background = action.to ?? '#ffffff';
        cells[action.index].dataset.painted = String(Boolean(action.to));
        position += 1;
        const pct = (position / actions.length) * 100;
        progress.style.width = `${pct}%`;
        progress.setAttribute('aria-valuenow', String(Math.round(pct)));
        setText(progressText, `${position} / ${actions.length}`);
      }
      if (position >= actions.length) {
        clearTimeout(replayTimer);
        replayTimer = 0;
        playing = false;
        renderAll();
        ctx?.announce?.('Replay finished.');
        return;
      }
      replayTimer = setTimeout(step, speed.ms);
    };
    step();
    ctx?.announce?.(`Replaying ${actions.length} paint actions.`);
  };

  replayBtn.addEventListener('click', startReplay);
  stopBtn.addEventListener('click', stopReplay);
  speedSelect.addEventListener('change', () => {
    const next = SPEEDS.find((s) => s.label === speedSelect.value) ?? SPEEDS[0];
    speed = next;
    if (playing) {
      /* restart from the first action at the new speed so the pacing stays honest */
      stopReplay();
      startReplay();
    }
  });

  /* ---------------- tools ---------------- */
  for (const btn of swatches) {
    btn.addEventListener('click', () => {
      colour = btn.dataset.colour;
      eraser = false;
      eraserBtn.setAttribute('aria-pressed', 'false');
      for (const other of swatches) other.setAttribute('aria-pressed', String(other === btn));
    });
  }
  customColour.addEventListener('input', () => {
    colour = customColour.value;
    eraser = false;
    eraserBtn.setAttribute('aria-pressed', 'false');
    for (const other of swatches) other.setAttribute('aria-pressed', 'false');
  });
  eraserBtn.addEventListener('click', () => {
    eraser = !eraser;
    eraserBtn.setAttribute('aria-pressed', String(eraser));
  });

  renderAll();

  return {
    destroy() {
      clearTimeout(replayTimer);
      root.replaceChildren();
    },
  };
}


/* ==== assets/js/main.js ==== */
/**
 * Boot file. Keep mission logic out of here: write it in mission.js.
 * This file owns the error banner, the theme switch, toasts and the live region.
 */




const storage = createStorage('local', 'sw:');

/* ---------- error banner: any uncaught error becomes visible, not just console noise ---------- */
const errorBox = document.getElementById('app-error');

function showError(message) {
  if (!errorBox) return;
  errorBox.hidden = false;
  errorBox.textContent = `Runtime error: ${message}`;
}

window.addEventListener('error', (event) => {
  // Browsers emit a benign "ResizeObserver loop" event when a resize handler changes layout.
  // It is not an application error, so keep it out of the banner and the console.
  if (String(event.message || '').includes('ResizeObserver loop')) {
    event.preventDefault();
    return;
  }
  showError(event.message);
});
window.addEventListener('unhandledrejection', (event) => {
  showError(event.reason?.message ?? String(event.reason));
});

/* ---------- theme ---------- */
const THEMES = ['auto', 'light', 'dark', 'brutal'];
const themeToggle = document.getElementById('theme-toggle');

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  storage.set('theme', theme);
  if (themeToggle) themeToggle.setAttribute('aria-label', `Theme: ${theme}. Switch theme`);
  announce(`Theme ${theme}`);
}

applyTheme(storage.get('theme', 'auto'));

themeToggle?.addEventListener('click', () => {
  const current = document.documentElement.dataset.theme || 'auto';
  const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];
  applyTheme(next);
});

/* ---------- toasts ---------- */
let toastHost = document.querySelector('.toast-host');
if (!toastHost) {
  toastHost = el('div', { class: 'toast-host', 'aria-live': 'off' });
  document.body.append(toastHost);
}

function toast(message, { timeout = 2200 } = {}) {
  const node = el('div', { class: 'toast', role: 'status', text: message });
  toastHost.append(node);
  setTimeout(() => node.remove(), timeout);
}

/* ---------- mount the mission ---------- */
const target = document.querySelector('[data-mission-root]');
if (target) {
  const app = mount(target, { toast, announce, storage });
  // Handy while debugging in the console; remove before submitting if you prefer.
  window.__mission = app;
}

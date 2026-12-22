// Pure functions for the tracker. Shared by the app (browser) and the AI
// endpoints (server), and covered by tests/logic.test.js.

export const today = (d = new Date()) => d.toISOString().slice(0, 10);
export const monthKey = (d = new Date()) => today(d).slice(0, 7);

/** Total components in one finished piece. */
export function partsPerPiece(product) {
  return product.parts.reduce((sum, p) => sum + p.qty, 0);
}

/** How many finished pieces the current stock allows, and which part runs out first. */
export function bottleneck(product, inventory) {
  let best = { pieces: Infinity, part: null };
  for (const part of product.parts) {
    const can = Math.floor((inventory[part.id] || 0) / part.qty);
    if (can < best.pieces) best = { pieces: can, part };
  }
  return best.part ? best : { pieces: 0, part: null };
}

// Counts whole calendar days, so the time of day never drops the last day.
function weekdaysBetween(start, end) {
  let n = 0;
  const last = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  for (let d = new Date(start.getFullYear(), start.getMonth(), start.getDate()); d <= last; d.setDate(d.getDate() + 1)) {
    const day = d.getDay();
    if (day !== 0 && day !== 6) n++;
  }
  return n;
}

/** Working days (Mon-Fri) left in the month, counting today. Never less than 1. */
export function workingDaysLeft(now = new Date()) {
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return Math.max(1, weekdaysBetween(now, end));
}

export function workingDaysInMonth(now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return weekdaysBetween(start, end);
}

/** Pieces made this month so far. */
export function monthPieces(logs, now = new Date()) {
  const m = monthKey(now);
  return logs.filter((l) => l.date.startsWith(m)).reduce((s, l) => s + l.pieces, 0);
}

/** What it takes to earn a pay target this month. */
export function payPlan({ ratePerPiece, target, piecesPerBox, product }, now = new Date()) {
  if (!ratePerPiece || ratePerPiece <= 0) return null;
  const pieces = Math.ceil(target / ratePerPiece);
  const days = workingDaysInMonth(now);
  return {
    pieces,
    perDay: days ? Math.ceil(pieces / days) : pieces,
    boxes: Math.ceil(pieces / piecesPerBox),
    components: pieces * partsPerPiece(product),
  };
}

/** Pieces per working day needed for the rest of the month to reach the goal. */
export function dailyNeed(goal, logs, now = new Date()) {
  return Math.max(0, Math.ceil((goal - monthPieces(logs, now)) / workingDaysLeft(now)));
}

/** Average pieces per working day over the last `days` days that had any production. */
export function averageDaily(logs, now = new Date(), days = 14) {
  const from = new Date(now);
  from.setDate(from.getDate() - days);
  const recent = logs.filter((l) => l.pieces > 0 && new Date(l.date) >= from);
  if (!recent.length) return 0;
  return recent.reduce((s, l) => s + l.pieces, 0) / recent.length;
}

/** Working days until each part runs out at the current pace, soonest first. */
export function stockForecast(product, inventory, logs, now = new Date()) {
  const pace = averageDaily(logs, now);
  return product.parts
    .map((part) => {
      const perDay = pace * part.qty;
      const stock = inventory[part.id] || 0;
      return {
        id: part.id,
        code: part.code,
        name: part.name,
        stock,
        daysLeft: perDay > 0 ? Math.floor(stock / perDay) : null,
      };
    })
    .sort((a, b) => (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity));
}

// ---- State changes (return a new state, never mutate) ----

export function logProduction(state, pieces, date = today()) {
  const logs = [...state.dailyLogs];
  const i = logs.findIndex((l) => l.date === date);
  if (i >= 0) logs[i] = { ...logs[i], pieces: logs[i].pieces + pieces };
  else logs.push({ date, pieces });
  const inventory = { ...state.inventory };
  for (const part of state.product.parts) {
    inventory[part.id] = Math.max(0, (inventory[part.id] || 0) - part.qty * pieces);
  }
  return { ...state, dailyLogs: logs, inventory };
}

/** Add stock. `items` maps part id to quantity; unknown ids and non-positive numbers are ignored. */
export function addStock(state, items) {
  const known = new Set(state.product.parts.map((p) => p.id));
  const inventory = { ...state.inventory };
  for (const [id, qty] of Object.entries(items)) {
    const n = Math.floor(Number(qty));
    if (known.has(id) && n > 0) inventory[id] = (inventory[id] || 0) + n;
  }
  return { ...state, inventory };
}

export function unboxedPieces(state, now = new Date()) {
  const m = monthKey(now);
  const boxed = state.boxes.filter((b) => b.date.startsWith(m)).reduce((s, b) => s + b.pieces, 0);
  return monthPieces(state.dailyLogs, now) - boxed;
}

export function packBoxes(state, date = today(), now = new Date()) {
  const per = state.settings.piecesPerBox;
  const n = Math.floor(unboxedPieces(state, now) / per);
  if (n <= 0) return state;
  const boxes = [...state.boxes];
  for (let i = 0; i < n; i++) boxes.push({ date, pieces: per, boxNum: boxes.length + 1 });
  return { ...state, boxes };
}

/** Match a code read from a photo to a part: exact code first, then ignoring spaces and dashes. */
export function matchPart(product, code) {
  if (!code) return null;
  const norm = (s) => s.toUpperCase().replace(/[\s\-_.]/g, "");
  return (
    product.parts.find((p) => p.code === code) ||
    product.parts.find((p) => norm(p.code) === norm(code)) ||
    null
  );
}

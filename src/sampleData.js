// Made-up product and parts. Replace them in Settings with your own kit.
export const SAMPLE_PRODUCT = {
  name: "Widget-250",
  parts: [
    { id: "p1", code: "P-101", name: "Base frame", qty: 1 },
    { id: "p2", code: "P-102", name: "Top frame", qty: 1 },
    { id: "p3", code: "P-110", name: "Spacer ring", qty: 4 },
    { id: "p4", code: "P-120", name: "Spring clip", qty: 2 },
    { id: "p5", code: "P-130", name: "Contact pin", qty: 4 },
    { id: "p6", code: "P-140", name: "Cover plate", qty: 1 },
    { id: "p7", code: "S-M3", name: "M3 screw", qty: 4 },
    { id: "p8", code: "S-M4", name: "M4 screw", qty: 2 },
  ],
};

export function emptyState() {
  const inventory = Object.fromEntries(SAMPLE_PRODUCT.parts.map((p) => [p.id, 0]));
  return {
    version: 1,
    product: SAMPLE_PRODUCT,
    settings: { ratePerPiece: 0, monthlyGoal: 2000, payTarget: 1500, piecesPerBox: 20 },
    inventory,
    dailyLogs: [],
    boxes: [],
    deliveries: [],
  };
}

/** A filled-in demo month, for screenshots and trying the AI features. */
export function demoState(now = new Date()) {
  const s = emptyState();
  s.settings.ratePerPiece = 0.6;
  const pace = [110, 95, 120, 105, 0, 0, 115, 100, 125, 90, 0, 0, 108, 112];
  pace.forEach((pieces, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (pace.length - i));
    if (pieces) s.dailyLogs.push({ date: d.toISOString().slice(0, 10), pieces });
  });
  s.inventory = { p1: 2600, p2: 2500, p3: 9800, p4: 700, p5: 10400, p6: 2700, p7: 11000, p8: 5200 };
  return s;
}

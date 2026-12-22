import { describe, expect, it } from "vitest";
import {
  addStock, bottleneck, dailyNeed, logProduction, matchPart, packBoxes, payPlan,
  stockForecast, unboxedPieces, workingDaysInMonth, workingDaysLeft,
} from "../src/logic.js";
import { SAMPLE_PRODUCT, demoState, emptyState } from "../src/sampleData.js";

const NOW = new Date("2027-01-13T12:00:00"); // a Wednesday

describe("bottleneck", () => {
  it("finds the part that runs out first", () => {
    const inv = { p1: 100, p2: 100, p3: 400, p4: 60, p5: 400, p6: 100, p7: 400, p8: 200 };
    const b = bottleneck(SAMPLE_PRODUCT, inv);
    expect(b.pieces).toBe(30); // 60 spring clips / 2 per piece
    expect(b.part.code).toBe("P-120");
  });
  it("is zero with empty stock", () => {
    expect(bottleneck(SAMPLE_PRODUCT, {}).pieces).toBe(0);
  });
});

describe("working days", () => {
  it("counts Mon-Fri in January 2027", () => {
    expect(workingDaysInMonth(NOW)).toBe(21);
    expect(workingDaysLeft(NOW)).toBe(13); // Wed 13th to Fri 29th
  });
  it("is never zero on the last weekend", () => {
    expect(workingDaysLeft(new Date("2027-01-31T12:00:00"))).toBe(1);
  });
});

describe("pay plan", () => {
  it("works out pieces, per day, boxes and components", () => {
    const plan = payPlan({ ratePerPiece: 0.5, target: 1050, piecesPerBox: 20, product: SAMPLE_PRODUCT }, NOW);
    expect(plan).toEqual({ pieces: 2100, perDay: 100, boxes: 105, components: 2100 * 19 });
  });
  it("needs a rate", () => {
    expect(payPlan({ ratePerPiece: 0, target: 100, piecesPerBox: 20, product: SAMPLE_PRODUCT })).toBeNull();
  });
});

describe("state changes", () => {
  it("logging production uses up parts and adds to today", () => {
    let s = addStock(emptyState(), { p1: 10, p4: 10 });
    s = logProduction(s, 3, "2027-01-13");
    s = logProduction(s, 2, "2027-01-13");
    expect(s.dailyLogs).toEqual([{ date: "2027-01-13", pieces: 5 }]);
    expect(s.inventory.p1).toBe(5);
    expect(s.inventory.p4).toBe(0); // never negative
  });
  it("addStock ignores unknown parts and bad numbers", () => {
    const s = addStock(emptyState(), { p1: "12", nope: 5, p2: -3, p3: "abc" });
    expect(s.inventory.p1).toBe(12);
    expect(s.inventory.p2).toBe(0);
    expect(s.inventory.nope).toBeUndefined();
  });
  it("packs only full boxes", () => {
    let s = logProduction(emptyState(), 45, "2027-01-13");
    s = packBoxes(s, "2027-01-13", NOW);
    expect(s.boxes).toHaveLength(2);
    expect(unboxedPieces(s, NOW)).toBe(5);
  });
  it("daily need spreads the rest of the goal over days left", () => {
    const s = logProduction(emptyState(), 600, "2027-01-05");
    expect(dailyNeed(2000, s.dailyLogs, NOW)).toBe(108); // 1400 / 13, rounded up
  });
});

describe("forecast and matching", () => {
  it("puts the soonest stock-out first", () => {
    const s = demoState(NOW);
    const f = stockForecast(s.product, s.inventory, s.dailyLogs, NOW);
    expect(f[0].code).toBe("P-120"); // 260 clips at 2 per piece
    expect(f[0].daysLeft).toBeGreaterThan(0);
  });
  it("matches codes read from a photo loosely", () => {
    expect(matchPart(SAMPLE_PRODUCT, "P-101").id).toBe("p1");
    expect(matchPart(SAMPLE_PRODUCT, "p 101").id).toBe("p1");
    expect(matchPart(SAMPLE_PRODUCT, "X-999")).toBeNull();
  });
});

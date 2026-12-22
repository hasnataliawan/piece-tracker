// Tools Claude can call when you ask the tracker a question.
// Each tool runs the app's own calculations on your data, so the numbers in
// the answer come from the code, not from the model guessing.
import {
  averageDaily, bottleneck, dailyNeed, monthPieces, partsPerPiece, payPlan,
  stockForecast, unboxedPieces, workingDaysLeft,
} from "./logic.js";

export const TOOLS = [
  {
    name: "get_stock_status",
    description:
      "Current stock of every part, how many finished pieces the stock allows, and which part limits production.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "get_stock_forecast",
    description:
      "For each part, how many working days the stock lasts at the recent production pace, soonest to run out first.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "get_production_summary",
    description:
      "This month's production: pieces made, monthly goal, pieces per day needed for the rest of the month, recent daily average, unboxed pieces.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "get_pay_plan",
    description:
      "Pieces, pieces per working day, boxes and components needed to earn a pay target this month. Uses the saved target if none is given.",
    input_schema: {
      type: "object",
      properties: { target_eur: { type: "number", description: "Pay target in euros for the month" } },
      additionalProperties: false,
    },
  },
];

export function executeTool(name, input, state, now = new Date()) {
  const { product, inventory, dailyLogs, settings } = state;
  switch (name) {
    case "get_stock_status": {
      const b = bottleneck(product, inventory);
      return {
        product: product.name,
        components_per_piece: partsPerPiece(product),
        pieces_possible_with_current_stock: b.pieces,
        limiting_part: b.part && { code: b.part.code, name: b.part.name },
        parts: product.parts.map((p) => ({
          code: p.code, name: p.name, per_piece: p.qty, in_stock: inventory[p.id] || 0,
        })),
      };
    }
    case "get_stock_forecast":
      return {
        recent_pieces_per_working_day: Math.round(averageDaily(dailyLogs, now)),
        parts: stockForecast(product, inventory, dailyLogs, now).map((f) => ({
          code: f.code, name: f.name, in_stock: f.stock, working_days_left: f.daysLeft,
        })),
      };
    case "get_production_summary":
      return {
        pieces_this_month: monthPieces(dailyLogs, now),
        monthly_goal: settings.monthlyGoal,
        working_days_left_including_today: workingDaysLeft(now),
        pieces_per_day_needed: dailyNeed(settings.monthlyGoal, dailyLogs, now),
        recent_pieces_per_working_day: Math.round(averageDaily(dailyLogs, now)),
        unboxed_pieces: unboxedPieces(state, now),
        pieces_per_box: settings.piecesPerBox,
      };
    case "get_pay_plan": {
      const target = input?.target_eur ?? settings.payTarget;
      const plan = payPlan(
        { ratePerPiece: settings.ratePerPiece, target, piecesPerBox: settings.piecesPerBox, product },
        now,
      );
      if (!plan) return { error: "No rate per piece is set. Add it in Settings first." };
      return {
        target_eur: target, rate_per_piece_eur: settings.ratePerPiece,
        pieces_needed: plan.pieces, pieces_per_working_day: plan.perDay,
        boxes: plan.boxes, components: plan.components,
      };
    }
    default:
      return { error: `Unknown tool: ${name}` };
  }
}

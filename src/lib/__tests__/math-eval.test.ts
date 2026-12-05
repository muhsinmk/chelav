import { describe, expect, it } from "vitest";
import {
  evaluateAmountExpression,
  formatEvaluatedAmount,
  isMathExpression,
} from "@/lib/math-eval";

describe("Safe arithmetic amount evaluator", () => {
  it("adds multiple expenses cleanly", () => {
    expect(evaluateAmountExpression("140 + 85 + 60")).toBe(285);
    expect(evaluateAmountExpression("120.50+30.25")).toBe(150.75);
    expect(evaluateAmountExpression("250×2÷5")).toBe(100);
  });

  it("handles precedence, parentheses, percentages, and rounding", () => {
    expect(evaluateAmountExpression("(1200 + 300) / 2")).toBe(750);
    expect(evaluateAmountExpression("500 + 500 * 18%")).toBe(590);
    expect(evaluateAmountExpression("100 / 3")).toBe(33.33);
    expect(formatEvaluatedAmount(100 / 3)).toBe("33.33");
  });

  it("rejects incomplete, invalid, or division-by-zero expressions", () => {
    expect(evaluateAmountExpression("")).toBeNull();
    expect(evaluateAmountExpression("120+")).toBeNull();
    expect(evaluateAmountExpression("100/0")).toBeNull();
    expect(evaluateAmountExpression("alert(1)")).toBeNull();
    expect(isMathExpression("250")).toBe(false);
    expect(isMathExpression("250+40")).toBe(true);
  });
});

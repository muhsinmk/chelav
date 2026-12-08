import { describe, expect, it } from "vitest";
import {
  hasValidAuthSecret,
  isAuthorizedEmail,
  sanitizeFormulaCell,
} from "@/lib/auth-utils";

describe("security helpers", () => {
  it("enforces optional comma-separated ALLOWED_EMAILS whitelist and multi-user open mode", () => {
    // Open multi-user mode when ALLOWED_EMAILS is unset or empty
    expect(isAuthorizedEmail("anyone@gmail.com", undefined)).toBe(true);
    expect(isAuthorizedEmail("anyone@gmail.com", "   ")).toBe(true);
    expect(isAuthorizedEmail("", undefined)).toBe(false);
    expect(isAuthorizedEmail(null, undefined)).toBe(false);

    // Whitelist mode when ALLOWED_EMAILS is configured
    const list = "owner@gmail.com, partner@gmail.com ";
    expect(isAuthorizedEmail("owner@gmail.com", list)).toBe(true);
    expect(isAuthorizedEmail("  PARTNER@Gmail.com ", list)).toBe(true);
    expect(isAuthorizedEmail("attacker@gmail.com", list)).toBe(false);
    expect(isAuthorizedEmail("owner@gmail.com.evil.com", list)).toBe(false);
    expect(isAuthorizedEmail("", list)).toBe(false);
    expect(isAuthorizedEmail(null, list)).toBe(false);
  });

  it("rejects missing or weak auth secrets", () => {
    expect(hasValidAuthSecret(undefined)).toBe(false);
    expect(hasValidAuthSecret("")).toBe(false);
    expect(hasValidAuthSecret("short-secret")).toBe(false);
    expect(hasValidAuthSecret("a".repeat(32))).toBe(true);
  });

  it("neutralizes spreadsheet formula injection (CWE-1236)", () => {
    expect(sanitizeFormulaCell('=IMPORTXML("https://evil.com")')).toBe(
      '\'=IMPORTXML("https://evil.com")'
    );
    expect(sanitizeFormulaCell("+1+1")).toBe("'+1+1");
    expect(sanitizeFormulaCell("-1+cmd")).toBe("'-1+cmd");
    expect(sanitizeFormulaCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
    expect(sanitizeFormulaCell("\t=cmd")).toBe("'\t=cmd");
    expect(sanitizeFormulaCell("  =cmd")).toBe("'  =cmd");

    expect(sanitizeFormulaCell("2026-04-12")).toBe("2026-04-12");
    expect(sanitizeFormulaCell("Food & Dining")).toBe("Food & Dining");
  });
});

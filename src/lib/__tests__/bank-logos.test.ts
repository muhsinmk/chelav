import { describe, expect, it } from "vitest";
import { BANK_PRESETS, resolveBankPreset } from "@/lib/bank-logos";
import { resolveCardNetwork } from "@/components/ui/card-network-logo";

describe("Kerala & Indian bank logo resolution", () => {
  it("prioritizes explicit logo_key over text hints", () => {
    const resolved = resolveBankPreset("federal", "HDFC Infinia");
    expect(resolved?.id).toBe("federal");
    expect(resolved?.name).toBe("Federal Bank");
  });

  it("auto-matches popular Kerala and Indian bank names & card aliases", () => {
    expect(resolveBankPreset("", "South Indian Bank")?.id).toBe("sib");
    expect(resolveBankPreset(undefined, "SIB Salary")?.id).toBe("sib");
    expect(resolveBankPreset("", "Catholic Syrian Bank")?.id).toBe("csb");
    expect(resolveBankPreset("", "Dhanlaxmi Bank")?.id).toBe("dhanlaxmi");
    expect(resolveBankPreset("", "Kerala Gramin Bank")?.id).toBe("kgb");
    expect(resolveBankPreset("", "Kerala Bank Co-op")?.id).toBe("kerala-bank");
    expect(resolveBankPreset("", "ESAF Bank")?.id).toBe("esaf");
    expect(resolveBankPreset("", "Canara Bank")?.id).toBe("canara");
    expect(resolveBankPreset("", "State Bank of India")?.id).toBe("sbi");
    expect(resolveBankPreset("", "HDFC Millennia")?.id).toBe("hdfc");
  });

  it("keeps unique preset IDs with valid metadata", () => {
    const ids = new Set(BANK_PRESETS.map((b) => b.id));
    expect(ids.size).toBe(BANK_PRESETS.length);
  });

  it("resolves explicit and hint-based card networks", () => {
    expect(resolveCardNetwork("RUPAY", "HDFC Visa")).toBe("RUPAY");
    expect(resolveCardNetwork("visa", "")).toBe("VISA");
    expect(resolveCardNetwork("", "Federal Bank RuPay Platinum")).toBe("RUPAY");
    expect(resolveCardNetwork(undefined, "HDFC Millennia Mastercard")).toBe(
      "MASTERCARD"
    );
    expect(resolveCardNetwork(undefined, "Amex MRCC")).toBe("AMEX");
  });
});

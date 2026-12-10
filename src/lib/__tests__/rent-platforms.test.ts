import { describe, expect, it } from "vitest";
import {
  RENT_PLATFORM_PRESETS,
  formatRentPlatformLabel,
  getRentPlatformPreset,
} from "@/lib/rent-platforms";

describe("Rent platform presets", () => {
  it("includes CRED, CheQ, and super.money presets with unique IDs", () => {
    const ids = new Set(RENT_PLATFORM_PRESETS.map((p) => p.id));
    expect(ids.size).toBe(RENT_PLATFORM_PRESETS.length);
    expect(ids.has("cred")).toBe(true);
    expect(ids.has("cheq")).toBe(true);
    expect(ids.has("supermoney")).toBe(true);
  });

  it("resolves aliases and formats human-readable platform labels", () => {
    expect(getRentPlatformPreset("cred")?.name).toBe("CRED");
    expect(getRentPlatformPreset("CheQ App")?.id).toBe("cheq");
    expect(getRentPlatformPreset("super money")?.id).toBe("supermoney");
    expect(formatRentPlatformLabel("supermoney")).toBe("super.money");
    expect(formatRentPlatformLabel("cheq")).toBe("CheQ");
    expect(formatRentPlatformLabel("")).toBe("");
  });
});

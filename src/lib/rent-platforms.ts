export interface RentPlatformPreset {
  id: string;
  name: string;
  aliases: string[];
  bgHex: string;
  accentHex: string;
  fgHex: string;
}

export const RENT_PLATFORM_PRESETS: RentPlatformPreset[] = [
  {
    id: "cred",
    name: "CRED",
    aliases: ["cred"],
    bgHex: "#0F0F0F",
    accentHex: "#F8F8F8",
    fgHex: "#FFFFFF",
  },
  {
    id: "cheq",
    name: "CheQ",
    aliases: ["cheq", "cheq app"],
    bgHex: "#163B44",
    accentHex: "#38D67B",
    fgHex: "#FFFFFF",
  },
  {
    id: "supermoney",
    name: "super.money",
    aliases: ["super.money", "supermoney", "super money", "flipkart super"],
    bgHex: "#4D43FE",
    accentHex: "#FFFFFF",
    fgHex: "#FFFFFF",
  },
  {
    id: "nobroker",
    name: "NoBroker",
    aliases: ["nobroker", "no broker", "nobroker pay"],
    bgHex: "#FD3752",
    accentHex: "#FFFFFF",
    fgHex: "#FFFFFF",
  },
  {
    id: "phonepe",
    name: "PhonePe",
    aliases: ["phonepe", "phone pe"],
    bgHex: "#5F259F",
    accentHex: "#FFFFFF",
    fgHex: "#FFFFFF",
  },
  {
    id: "paytm",
    name: "Paytm",
    aliases: ["paytm"],
    bgHex: "#002970",
    accentHex: "#00BAF2",
    fgHex: "#FFFFFF",
  },
  {
    id: "other",
    name: "Other",
    aliases: ["other"],
    bgHex: "#3F3F46",
    accentHex: "#A1A1AA",
    fgHex: "#FFFFFF",
  },
];

const PLATFORM_BY_ID = new Map(RENT_PLATFORM_PRESETS.map((p) => [p.id, p]));

export function getRentPlatformPreset(
  value?: string | null
): RentPlatformPreset | undefined {
  if (!value) return undefined;
  const key = value.trim().toLowerCase();
  if (!key) return undefined;

  const exact = PLATFORM_BY_ID.get(key);
  if (exact) return exact;

  for (const preset of RENT_PLATFORM_PRESETS) {
    if (preset.name.toLowerCase() === key) return preset;
    for (const alias of preset.aliases) {
      if (key.includes(alias)) return preset;
    }
  }
  return undefined;
}

export function formatRentPlatformLabel(value?: string | null): string {
  if (!value) return "";
  return getRentPlatformPreset(value)?.name ?? value.trim();
}

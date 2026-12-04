export interface BankPreset {
  id: string;
  name: string;
  shortName: string;
  aliases: string[];
  keralaPopular?: boolean;
  bgHex: string;
  accentHex: string;
  fgHex: string;
}

export const BANK_PRESETS: BankPreset[] = [
  // Kerala's most popular banks first
  {
    id: "federal",
    name: "Federal Bank",
    shortName: "FED",
    aliases: ["federal", "fed bank", "fedbook", "fi money", "jupiter"],
    keralaPopular: true,
    bgHex: "#004C8F",
    accentHex: "#FDB813",
    fgHex: "#FFFFFF",
  },
  {
    id: "sib",
    name: "South Indian Bank",
    shortName: "SIB",
    aliases: ["south indian", "sib", "sib mirror"],
    keralaPopular: true,
    bgHex: "#9F1D2C",
    accentHex: "#EAB308",
    fgHex: "#FFFFFF",
  },
  {
    id: "sbi",
    name: "State Bank of India",
    shortName: "SBI",
    aliases: ["state bank", "sbi", "yono", "sbi card"],
    keralaPopular: true,
    bgHex: "#0066B3",
    accentHex: "#38BDF8",
    fgHex: "#FFFFFF",
  },
  {
    id: "canara",
    name: "Canara Bank",
    shortName: "CNB",
    aliases: ["canara", "syndicate"],
    keralaPopular: true,
    bgHex: "#008ECF",
    accentHex: "#FFD100",
    fgHex: "#FFFFFF",
  },
  {
    id: "kerala-bank",
    name: "Kerala Bank",
    shortName: "KB",
    aliases: ["kerala bank", "kscb", "co-operative", "cooperative"],
    keralaPopular: true,
    bgHex: "#047857",
    accentHex: "#FACC15",
    fgHex: "#FFFFFF",
  },
  {
    id: "kgb",
    name: "Kerala Gramin Bank",
    shortName: "KGB",
    aliases: ["kerala gramin", "kgb", "gramin"],
    keralaPopular: true,
    bgHex: "#15803D",
    accentHex: "#F59E0B",
    fgHex: "#FFFFFF",
  },
  {
    id: "csb",
    name: "CSB Bank",
    shortName: "CSB",
    aliases: ["csb", "catholic syrian"],
    keralaPopular: true,
    bgHex: "#00529B",
    accentHex: "#F36F21",
    fgHex: "#FFFFFF",
  },
  {
    id: "dhanlaxmi",
    name: "Dhanlaxmi Bank",
    shortName: "DLB",
    aliases: ["dhanlaxmi", "dhanalakshmi", "dlb"],
    keralaPopular: true,
    bgHex: "#0F4C5C",
    accentHex: "#F4A261",
    fgHex: "#FFFFFF",
  },
  {
    id: "esaf",
    name: "ESAF Small Finance Bank",
    shortName: "ESAF",
    aliases: ["esaf"],
    keralaPopular: true,
    bgHex: "#1D4ED8",
    accentHex: "#F97316",
    fgHex: "#FFFFFF",
  },
  {
    id: "hdfc",
    name: "HDFC Bank",
    shortName: "HDFC",
    aliases: [
      "hdfc",
      "infinia",
      "regalia",
      "millennia",
      "swiggy hdfc",
      "tata neu",
    ],
    keralaPopular: true,
    bgHex: "#004C8F",
    accentHex: "#ED232A",
    fgHex: "#FFFFFF",
  },
  {
    id: "icici",
    name: "ICICI Bank",
    shortName: "ICICI",
    aliases: ["icici", "amazon pay icici", "sapphiro", "coral", "rubyx"],
    keralaPopular: true,
    bgHex: "#9E2A2B",
    accentHex: "#F37E20",
    fgHex: "#FFFFFF",
  },
  {
    id: "axis",
    name: "Axis Bank",
    shortName: "AXIS",
    aliases: ["axis", "flipkart axis", "ace", "atlas", "magnus"],
    keralaPopular: true,
    bgHex: "#97144D",
    accentHex: "#EC4899",
    fgHex: "#FFFFFF",
  },
  {
    id: "union",
    name: "Union Bank of India",
    shortName: "UBI",
    aliases: ["union bank", "ubi", "corporation bank", "andhra bank"],
    keralaPopular: true,
    bgHex: "#D71920",
    accentHex: "#003B73",
    fgHex: "#FFFFFF",
  },
  {
    id: "bob",
    name: "Bank of Baroda",
    shortName: "BOB",
    aliases: ["bank of baroda", "baroda", "bob", "bobcard", "vijaya", "dena"],
    keralaPopular: true,
    bgHex: "#F26522",
    accentHex: "#FDBA74",
    fgHex: "#FFFFFF",
  },
  // Other major Indian banks, issuers & wallets
  {
    id: "kotak",
    name: "Kotak Mahindra Bank",
    shortName: "KOTAK",
    aliases: ["kotak", "811"],
    bgHex: "#B91C1C",
    accentHex: "#1E3A8A",
    fgHex: "#FFFFFF",
  },
  {
    id: "indian-bank",
    name: "Indian Bank",
    shortName: "IB",
    aliases: ["indian bank", "allahabad"],
    bgHex: "#1E3A8A",
    accentHex: "#F59E0B",
    fgHex: "#FFFFFF",
  },
  {
    id: "iob",
    name: "Indian Overseas Bank",
    shortName: "IOB",
    aliases: ["indian overseas", "iob"],
    bgHex: "#004B87",
    accentHex: "#38BDF8",
    fgHex: "#FFFFFF",
  },
  {
    id: "pnb",
    name: "Punjab National Bank",
    shortName: "PNB",
    aliases: ["punjab national", "pnb"],
    bgHex: "#9F1239",
    accentHex: "#FBBF24",
    fgHex: "#FFFFFF",
  },
  {
    id: "idfc",
    name: "IDFC FIRST Bank",
    shortName: "IDFC",
    aliases: ["idfc"],
    bgHex: "#9E1C37",
    accentHex: "#FCA5A5",
    fgHex: "#FFFFFF",
  },
  {
    id: "indusind",
    name: "IndusInd Bank",
    shortName: "INDUS",
    aliases: ["indusind", "indus"],
    bgHex: "#881337",
    accentHex: "#D97706",
    fgHex: "#FFFFFF",
  },
  {
    id: "boi",
    name: "Bank of India",
    shortName: "BOI",
    aliases: ["bank of india", "boi"],
    bgHex: "#0369A1",
    accentHex: "#FB923C",
    fgHex: "#FFFFFF",
  },
  {
    id: "yes",
    name: "Yes Bank",
    shortName: "YES",
    aliases: ["yes bank", "kiwi yes"],
    bgHex: "#1D4ED8",
    accentHex: "#EF4444",
    fgHex: "#FFFFFF",
  },
  {
    id: "rbl",
    name: "RBL Bank",
    shortName: "RBL",
    aliases: ["rbl"],
    bgHex: "#1E3A8A",
    accentHex: "#DC2626",
    fgHex: "#FFFFFF",
  },
  {
    id: "amex",
    name: "American Express",
    shortName: "AMEX",
    aliases: ["american express", "amex", "mrcc", "platinum"],
    bgHex: "#006FCF",
    accentHex: "#BAE6FD",
    fgHex: "#FFFFFF",
  },
  {
    id: "onecard",
    name: "OneCard / FinTech",
    shortName: "ONE",
    aliases: ["onecard", "one card", "slice", "uni"],
    bgHex: "#18181B",
    accentHex: "#A855F7",
    fgHex: "#FFFFFF",
  },
  {
    id: "upi-wallet",
    name: "UPI / Digital Wallet",
    shortName: "UPI",
    aliases: [
      "upi",
      "gpay",
      "google pay",
      "phonepe",
      "paytm",
      "amazon pay",
      "wallet",
      "cash",
    ],
    bgHex: "#4F46E5",
    accentHex: "#10B981",
    fgHex: "#FFFFFF",
  },
];

const PRESET_BY_ID = new Map(BANK_PRESETS.map((b) => [b.id, b]));

export function getBankPresetById(id?: string | null): BankPreset | undefined {
  if (!id) return undefined;
  return PRESET_BY_ID.get(id.trim().toLowerCase());
}

/**
 * Resolves a bank logo preset from an explicit logo_key first, then falls back
 * to fuzzy alias matching on bank/issuer/card/account names.
 */
export function resolveBankPreset(
  logoKey?: string | null,
  ...hints: Array<string | undefined | null>
): BankPreset | undefined {
  const explicit = getBankPresetById(logoKey);
  if (explicit) return explicit;

  const combined = hints.filter(Boolean).join(" ").toLowerCase().trim();
  if (!combined) return undefined;

  for (const preset of BANK_PRESETS) {
    for (const alias of preset.aliases) {
      if (combined.includes(alias)) {
        return preset;
      }
    }
  }
  return undefined;
}

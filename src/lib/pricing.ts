export interface PricingInput {
  categorySlug: string;
  basePrice: number;
  pricingRules: Record<string, unknown>;
  brand: string;
  model: string;
  condition: "like_new" | "good" | "fair" | "poor";
  invoiceAvailable: boolean;
  ownershipDeclared: boolean;
  attributes: Record<string, unknown>;
}

export interface ValuationResult {
  estimatedValue: number;
  eligible: boolean;
  ineligibilityReasons: string[];
  fraudRiskScore: number;
  fraudRiskLevel: "low" | "medium" | "high";
  fraudNotes: string;
  breakdown: Array<{ label: string; amount: number }>;
}

const BRAND_MULTIPLIERS: Record<string, number> = {
  apple: 1.55,
  samsung: 1.18,
  google: 1.15,
  oneplus: 1.05,
  dell: 1.25,
  hp: 1.12,
  lenovo: 1.1,
  asus: 1.08,
  lg: 1.05,
  sony: 1.2,
  xiaomi: 0.88,
  realme: 0.82,
  vivo: 0.85,
  oppo: 0.85,
};

const CONDITION_MULTIPLIERS: Record<string, number> = {
  like_new: 1.0,
  good: 0.82,
  fair: 0.62,
  poor: 0.38,
};

export function evaluateDeviceValuationAndEligibility(input: PricingInput): ValuationResult {
  const breakdown: Array<{ label: string; amount: number }> = [];
  const ineligibilityReasons: string[] = [];

  if (!input.ownershipDeclared) {
    ineligibilityReasons.push("Ownership declaration is required before collection.");
  }

  const functionalStatus = String(input.attributes.functional_status ?? "Working").toLowerCase();
  if (functionalStatus.includes("dead") || functionalStatus.includes("not powering")) {
    ineligibilityReasons.push("Non-powering devices require separate scrap evaluation.");
  }

  const brandKey = input.brand.trim().toLowerCase();
  const brandMultiplier = BRAND_MULTIPLIERS[brandKey] ?? 0.95;
  const condMultiplier = CONDITION_MULTIPLIERS[input.condition] ?? 0.7;

  let value = Math.round(input.basePrice * brandMultiplier * condMultiplier);
  breakdown.push({
    label: `Base (${input.brand} · ${input.condition.replace("_", " ")})`,
    amount: value,
  });

  // Model tier bump (Pro / Ultra / Max / MacBook / ThinkPad / OLED)
  const modelLower = input.model.toLowerCase();
  if (/pro|ultra|max|macbook|thinkpad|xps|oled|qled|fold/.test(modelLower)) {
    const tierBonus = Math.round(value * 0.22);
    value += tierBonus;
    breakdown.push({ label: "Premium model tier", amount: tierBonus });
  }

  // Storage bonus
  const storageStr = String(input.attributes.storage ?? "");
  if (/1tb|1024/i.test(storageStr)) {
    const bonus = Math.round(input.basePrice * 0.25);
    value += bonus;
    breakdown.push({ label: "High storage (1TB)", amount: bonus });
  } else if (/512/i.test(storageStr)) {
    const bonus = Math.round(input.basePrice * 0.16);
    value += bonus;
    breakdown.push({ label: "Storage upgrade (512GB)", amount: bonus });
  } else if (/256/i.test(storageStr)) {
    const bonus = Math.round(input.basePrice * 0.08);
    value += bonus;
    breakdown.push({ label: "Storage upgrade (256GB)", amount: bonus });
  }

  // Screen & battery deductions
  const screenCond = String(
    input.attributes.screen_condition ?? input.attributes.display_condition ?? input.attributes.panel_condition ?? ""
  ).toLowerCase();
  if (screenCond.includes("crack") || screenCond.includes("broken")) {
    const deduction = -Math.round(value * 0.25);
    value += deduction;
    breakdown.push({ label: "Screen crack deduction", amount: deduction });
  } else if (screenCond.includes("scratch")) {
    const deduction = -Math.round(value * 0.08);
    value += deduction;
    breakdown.push({ label: "Minor screen wear", amount: deduction });
  }

  const batteryCond = String(input.attributes.battery_condition ?? input.attributes.battery_health ?? "").toLowerCase();
  if (batteryCond.includes("service") || batteryCond.includes("poor") || batteryCond.includes("<75")) {
    const deduction = -Math.round(value * 0.12);
    value += deduction;
    breakdown.push({ label: "Battery replacement allowance", amount: deduction });
  }

  // Age adjustment
  const purchaseYear = Number(input.attributes.purchase_year ?? 0);
  const currentYear = new Date().getFullYear();
  if (purchaseYear > 2010 && currentYear - purchaseYear >= 4) {
    const ageCut = -Math.round(value * 0.12);
    value += ageCut;
    breakdown.push({ label: `Device age (${currentYear - purchaseYear}y)`, amount: ageCut });
  }

  // Invoice bonus
  if (input.invoiceAvailable) {
    const invBonus = Math.round(value * 0.04);
    value += invBonus;
    breakdown.push({ label: "Verified purchase invoice", amount: invBonus });
  }

  value = Math.max(500, Math.round(value / 50) * 50);

  // Illustrative Risk-Review Scoring (never claims conclusive stolen status)
  let riskScore = 10;
  const riskNotes: string[] = [];
  if (!input.invoiceAvailable) {
    riskScore += 20;
    riskNotes.push("No purchase invoice uploaded");
  }
  if (input.categorySlug === "smartphones" && !input.attributes.imei_1) {
    riskScore += 35;
    riskNotes.push("Missing primary IMEI identifier");
    ineligibilityReasons.push("Smartphone IMEI 1 is required for validation.");
  }
  if (value > 45000 && !input.invoiceAvailable) {
    riskScore += 25;
    riskNotes.push("High-value device without invoice — manual agent check advised");
  }
  if (input.condition === "poor" && screenCond.includes("broken")) {
    riskScore += 10;
    riskNotes.push("Severe physical wear");
  }

  const fraudRiskLevel: "low" | "medium" | "high" =
    riskScore >= 60 ? "high" : riskScore >= 35 ? "medium" : "low";

  const minThresholdVal = Number(input.pricingRules.min_device_value ?? 1000);
  if (value < minThresholdVal) {
    ineligibilityReasons.push(`Indicative value ₹${value} is below category minimum ₹${minThresholdVal}.`);
  }

  return {
    estimatedValue: value,
    eligible: ineligibilityReasons.length === 0,
    ineligibilityReasons,
    fraudRiskScore: Math.min(100, riskScore),
    fraudRiskLevel,
    fraudNotes:
      riskNotes.length > 0
        ? `${riskNotes.join("; ")}. (Illustrative internal risk score — external IMEI registry integration pending.)`
        : "Low internal risk profile. Standard agent physical inspection required.",
    breakdown,
  };
}

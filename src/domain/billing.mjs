export const BILLING_CYCLES = Object.freeze(["week", "month", "year"]);

const MONTHS_PER_YEAR = 12;
const WEEKS_PER_YEAR = 52;

export function assertValidPrice(price) {
  if (typeof price !== "number" && !(typeof price === "string" && price.trim() !== "")) {
    throw new RangeError("Subscription price must be a finite number greater than zero.");
  }
  const value = Number(price);
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError("Subscription price must be a finite number greater than zero.");
  }
  return value;
}

export function assertValidCycle(cycle) {
  if (!BILLING_CYCLES.includes(cycle)) {
    throw new RangeError("Billing cycle must be week, month, or year.");
  }
  return cycle;
}

export function monthlyEquivalent(price, cycle) {
  const amount = assertValidPrice(price);
  const billingCycle = assertValidCycle(cycle);

  switch (billingCycle) {
    case "week":
      return (amount * WEEKS_PER_YEAR) / MONTHS_PER_YEAR;
    case "year":
      return amount / MONTHS_PER_YEAR;
    default:
      return amount;
  }
}

export function annualEquivalent(price, cycle) {
  return monthlyEquivalent(price, cycle) * MONTHS_PER_YEAR;
}

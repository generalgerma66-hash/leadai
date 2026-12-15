/**
 * Indian mobile number normalisation.
 *
 * Accepts formats such as `+91 98765 43210`, `098765-43210` or `919876543210`
 * and returns the canonical 10-digit number, or null when invalid. Valid Indian
 * mobiles start with 6-9 and have exactly 10 digits.
 */

const INDIAN_MOBILE = /^[6-9]\d{9}$/;

export function normalizeIndianMobile(input: string): string | null {
  const digits = input.replace(/\D/g, "");

  let local = digits;
  if (local.length === 14 && local.startsWith("0091")) local = local.slice(4);
  else if (local.length === 13 && local.startsWith("091")) local = local.slice(3);
  else if (local.length === 12 && local.startsWith("91")) local = local.slice(2);
  else if (local.length === 11 && local.startsWith("0")) local = local.slice(1);

  return INDIAN_MOBILE.test(local) ? local : null;
}

export function isValidIndianMobile(input: string): boolean {
  return normalizeIndianMobile(input) !== null;
}

export function formatIndianMobile(mobile: string): string {
  const normalised = normalizeIndianMobile(mobile);
  if (!normalised) return mobile;
  return `+91 ${normalised.slice(0, 5)} ${normalised.slice(5)}`;
}

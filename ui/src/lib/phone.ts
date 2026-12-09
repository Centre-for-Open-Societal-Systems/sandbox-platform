import { DIAL_CODES } from "@/lib/config";

/**
 * Digits a national mobile number has, per country (without the dialling code
 * or a leading 0). Mirrors ``msisdn_length`` in backend/app/utils/validators.py.
 */
export const MOBILE_LENGTHS: Record<string, number> = {
  ET: 9,
  KE: 9,
  RW: 9,
  GH: 9,
  NG: 10,
};

/** A valid national number per country, quoted in the message (backend ``examples["mobile"]``). */
const MOBILE_EXAMPLES: Record<string, string> = {
  ET: "911234567",
  KE: "712345678",
  RW: "781234567",
  GH: "241234567",
  NG: "8031234567",
};

/**
 * What the sign-up field keeps of what was typed or pasted: digits only, without
 * the country's dialling code or a leading 0, cut to the country's length.
 */
export function mobileDigits(value: string, countryCode: string): string {
  const length = MOBILE_LENGTHS[countryCode] ?? 15;
  const dial = DIAL_CODES[countryCode];
  let digits = value.replace(/\D/g, "");
  if (dial && digits.length > length && digits.startsWith(dial)) digits = digits.slice(dial.length);
  return digits.replace(/^0+/, "").slice(0, length);
}

/**
 * The problem with a mobile number for a country, or null when it is fine.
 * Accepts the same forms the API does: national (911234567), local (0911234567)
 * and international (+251911234567), with spaces or dashes.
 */
export function mobileNumberError(value: string, countryCode: string): string | null {
  if (!value.trim()) return "Mobile number is required.";
  if (/[^\d\s+\-()]/.test(value)) return "Mobile number can contain digits only.";
  let digits = value.replace(/[^\d+]/g, "");

  const dial = DIAL_CODES[countryCode];
  const length = MOBILE_LENGTHS[countryCode];
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (!dial || !length) {
    return digits.length >= 6 && digits.length <= 15
      ? null
      : "Mobile number is not valid. Use 6-15 digits with the country code, e.g. +12025550123.";
  }

  const national = digits.startsWith(dial) ? digits.slice(dial.length) : digits.replace(/^0+/, "");
  if (national.length === length) return null;
  const example = MOBILE_EXAMPLES[countryCode];
  return (
    `Mobile number must be ${length} digits after the country code (+${dial})` +
    (example ? `, e.g. +${dial}${example} or 0${example}.` : ".")
  );
}

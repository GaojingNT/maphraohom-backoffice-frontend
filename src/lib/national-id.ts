// Thai national ID: 13 digits, the last a check digit over the first
// twelve. Same rule as the backend's models.ValidNationalID — the backend
// is the real check; this catches typos before the round-trip.

export function normalizeNationalId(value: string): string {
  return value.replace(/\D/g, "");
}

export function isValidNationalId(digits: string): boolean {
  if (!/^\d{13}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(digits[i]) * (13 - i);
  return (11 - (sum % 11)) % 10 === Number(digits[12]);
}

// "1-2345-67890-12-1" for display.
export function formatNationalId(digits: string): string {
  if (!/^\d{13}$/.test(digits)) return digits;
  return `${digits[0]}-${digits.slice(1, 5)}-${digits.slice(5, 10)}-${digits.slice(10, 12)}-${digits[12]}`;
}

// Loose phone check, same as the backend: digits and the usual separators.
export function isValidPhone(value: string): boolean {
  return /^[0-9+\-\s()]{0,30}$/.test(value.trim());
}

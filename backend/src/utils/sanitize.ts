/**
 * Strips HTML angle brackets / control characters to mitigate stored XSS
 * and masks personal identifiers for privacy-safe donor discovery.
 */
export function sanitizeText(value: string): string {
  return value
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim();
}

export function maskDonorDisplayName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Verified Donor';
  if (parts.length === 1) {
    const first = parts[0]!;
    return `${first.slice(0, 1)}***`;
  }
  const first = parts[0]!;
  const last = parts[parts.length - 1]!;
  return `${first} ${last.slice(0, 1)}.`;
}

export function maskPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '****';
  return `******${digits.slice(-4)}`;
}

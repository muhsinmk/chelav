export function isAuthorizedEmail(
  email?: string | null,
  allowedEmailEnv = process.env.ALLOWED_USER_EMAIL
): boolean {
  const allowed = allowedEmailEnv?.trim().toLowerCase();
  const candidate = email?.trim().toLowerCase();
  if (!allowed || !candidate) return false;
  return candidate === allowed;
}

export function hasValidAuthSecret(
  secret = process.env.NEXTAUTH_SECRET
): boolean {
  return Boolean(secret && secret.trim().length >= 32);
}

/**
 * Neutralizes spreadsheet formula injection (CWE-1236) for string cells
 * written to Google Sheets or exported to CSV.
 */
export function sanitizeFormulaCell(value: string): string {
  if (/^[\s]*[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

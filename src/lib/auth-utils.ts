export function isAuthorizedEmail(
  email?: string | null,
  allowedEmailsEnv = process.env.ALLOWED_EMAILS
): boolean {
  const candidate = email?.trim().toLowerCase();
  if (!candidate) return false;

  const rawList = allowedEmailsEnv?.trim();
  if (!rawList) {
    // Multi-user mode: allow any authenticated Google user with a verified email
    return true;
  }

  const allowedSet = new Set(
    rawList
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean)
  );
  if (allowedSet.size === 0) return true;
  return allowedSet.has(candidate);
}

export function hasValidAuthSecret(
  secret = process.env.NEXTAUTH_SECRET
): boolean {
  return Boolean(secret && secret.trim().length >= 32);
}

/**
 * Neutralizes spreadsheet formula injection (CWE-1236) for string cells
 * exported to CSV.
 */
export function sanitizeFormulaCell(value: string): string {
  if (/^[\s]*[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

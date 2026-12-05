/**
 * Safe recursive-descent arithmetic evaluator for expense/amount expressions.
 * Supports +, -, *, /, parentheses (), and suffix % (/100) without eval or Function.
 */
export function normalizeMathInput(raw: string): string {
  return raw
    .replaceAll("×", "*")
    .replaceAll("÷", "/")
    .replaceAll("−", "-")
    .replaceAll(",", "")
    .replace(/\s+/g, "");
}

export function isMathExpression(raw: string): boolean {
  const s = normalizeMathInput(raw);
  if (!s) return false;
  // Leading negative is not considered a multi-term expression
  const body = s.startsWith("-") ? s.slice(1) : s;
  return /[+\-*/%()]/.test(body);
}

export function evaluateAmountExpression(raw: string): number | null {
  const s = normalizeMathInput(raw);
  if (!s) return null;
  if (!/^[0-9+\-*/%().]+$/.test(s)) return null;

  let pos = 0;

  const parseExpression = (): number | null => {
    let left = parseTerm();
    if (left === null) return null;

    while (pos < s.length && (s[pos] === "+" || s[pos] === "-")) {
      const op = s[pos++];
      const right = parseTerm();
      if (right === null) return null;
      left = op === "+" ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number | null => {
    let left = parseFactor();
    if (left === null) return null;

    while (pos < s.length && (s[pos] === "*" || s[pos] === "/")) {
      const op = s[pos++];
      const right = parseFactor();
      if (right === null) return null;
      if (op === "/") {
        if (right === 0) return null;
        left = left / right;
      } else {
        left = left * right;
      }
    }
    return left;
  };

  const parseFactor = (): number | null => {
    if (pos >= s.length) return null;

    let value: number | null = null;
    if (s[pos] === "+" || s[pos] === "-") {
      const sign = s[pos++] === "-" ? -1 : 1;
      const inner = parseFactor();
      if (inner === null) return null;
      value = sign * inner;
    } else if (s[pos] === "(") {
      pos++;
      value = parseExpression();
      if (value === null || s[pos] !== ")") return null;
      pos++;
    } else {
      const start = pos;
      let dots = 0;
      while (
        pos < s.length &&
        ((s[pos] >= "0" && s[pos] <= "9") || s[pos] === ".")
      ) {
        if (s[pos] === ".") dots++;
        if (dots > 1) return null;
        pos++;
      }
      const token = s.slice(start, pos);
      if (!token || token === ".") return null;
      value = Number(token);
    }

    while (pos < s.length && s[pos] === "%") {
      pos++;
      value = value / 100;
    }

    return value;
  };

  const result = parseExpression();
  if (result === null || pos !== s.length || !Number.isFinite(result)) {
    return null;
  }

  return Math.round(result * 100) / 100;
}

export function formatEvaluatedAmount(num: number): string {
  const rounded = Math.round(num * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

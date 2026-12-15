export function evaluatePasswordStrength(password = '') {
  const checks = {
    minLength: password.length >= 8,
    hasLower: /[a-z]/.test(password),
    hasUpper: /[A-Z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSymbol: /[^a-zA-Z0-9]/.test(password),
  };

  const passedCount = Object.values(checks).filter(Boolean).length;

  let level = 'DEBIL';
  if (password.length >= 6 && passedCount >= 3) {
    level = 'INTERMEDIO';
  }
  if (
    (password.length >= 8 && passedCount === 5) ||
    (password.length >= 10 && passedCount >= 4)
  ) {
    level = 'FUERTE';
  }

  const score = Math.min(100, Math.round((passedCount / 5) * 100));
  const labels = {
    DEBIL: 'Débil',
    INTERMEDIO: 'Intermedio',
    FUERTE: 'Fuerte',
  };

  return {
    level,
    label: labels[level],
    score,
    checks,
  };
}

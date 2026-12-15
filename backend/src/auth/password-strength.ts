export type PasswordStrengthLevel = 'DEBIL' | 'INTERMEDIO' | 'FUERTE';

export interface PasswordStrengthResult {
  level: PasswordStrengthLevel;
  score: number;
  checks: {
    minLength: boolean;
    hasLower: boolean;
    hasUpper: boolean;
    hasNumber: boolean;
    hasSymbol: boolean;
  };
  message: string;
}

export function evaluatePasswordStrength(
  password: string,
): PasswordStrengthResult {
  const checks = {
    minLength: password.length >= 8,
    hasLower: /[a-z]/.test(password),
    hasUpper: /[A-Z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSymbol: /[^a-zA-Z0-9]/.test(password),
  };

  const passedCount = Object.values(checks).filter(Boolean).length;

  let level: PasswordStrengthLevel = 'DEBIL';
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
  const messages: Record<PasswordStrengthLevel, string> = {
    DEBIL:
      'Contraseña débil: usa al menos 6 caracteres combinando mayúsculas, minúsculas y números.',
    INTERMEDIO:
      'Contraseña intermedia: válida para registro. Agrega un símbolo especial para hacerla fuerte.',
    FUERTE: 'Contraseña fuerte: excelente nivel de seguridad.',
  };

  return {
    level,
    score,
    checks,
    message: messages[level],
  };
}

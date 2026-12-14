
export function getPasswordStrength(password) {
  if (typeof password !== 'string' || password.length < 8) {
    return 'débil';
  }

  let score = 0;

  if (password.length >= 12) score++;
  if (/[a-z]/.test(password)) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 2) return 'débil';
  if (score <= 4) return 'intermedia';

  return 'fuerte';
}

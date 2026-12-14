
import api from './api';

export function forgotPassword(email, captchaId, captchaAnswer) {
  return api.post('/auth/forgot-password', { email, captchaId, captchaAnswer });
}

export function resetPassword(email, code, newPassword, captchaId, captchaAnswer) {
  return api.post('/auth/reset-password', {
    email, code, newPassword, captchaId, captchaAnswer,
  });
}

export async function login(email, password, captchaId, captchaAnswer) {
  const response = await api.post('/auth/login', {
    email,
    password,
    captchaId,
    captchaAnswer,
  });

  return response.data;
}

export async function register(name, email, password, captchaId, captchaAnswer) {
  const response = await api.post('/auth/register', {
    name,
    email,
    password,
    captchaId,
    captchaAnswer,
  });

  return response.data;
}

export async function getCurrentUser() {
  const response = await api.get('/auth/me');
  return response.data.user;
}

export async function logout() {
  await api.post('/auth/logout');
}

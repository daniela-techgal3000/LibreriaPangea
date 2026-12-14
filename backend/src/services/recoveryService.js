import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { recoveryDiagnostic } from './emailService.js';

const TTL = 10 * 60_000;
const COOLDOWN = 5 * 60_000;
const MAX_ATTEMPTS = 5;

function digest(secret, id, nonce, code) {
  return createHmac('sha256', secret)
    .update(`reset:${id}:${nonce}:${code}`)
    .digest();
}

export async function issueCode({ users, sendEmail }, email, secret) {
  const user = await users.findUnique({
    where: { email },
    select: { id: true, isActive: true },
  });
  if (!user?.isActive) return;

  const code = randomInt(1_000_000).toString().padStart(6, '0');
  const nonce = randomBytes(16).toString('hex');
  const resetTokenHash = nonce + ':' + digest(secret, user.id, nonce, code).toString('hex');
  const now = Date.now();

  // Claim the resend window in the same write that issues the code.
  const issued = await users.updateMany({
    where: {
      id: user.id, email, isActive: true,
      OR: [
        { resetTokenExpires: null },
        { resetTokenExpires: { lte: new Date(now + TTL - COOLDOWN) } },
      ],
    },
    data: {
      resetTokenHash,
      resetTokenExpires: new Date(now + TTL),
      resetAttempts: 0,
    },
  });
  if (!issued.count) return;

  try {
    await sendEmail(email, code);
  } catch (error) {
    console.error(recoveryDiagnostic(error));
    // Keep the cooldown, and never clear a newer code on a late delivery failure.
    await users.updateMany({
      where: { id: user.id, resetTokenHash },
      data: { resetTokenHash: null },
    });
  }
}

export async function resetPassword({ users }, email, code, newPassword, secret) {
  const user = await users.findUnique({
    where: { email },
    select: {
      id: true, isActive: true, resetTokenHash: true,
      resetTokenExpires: true, resetAttempts: true,
    },
  });
  if (!user?.isActive || !user.resetTokenHash || !user.resetTokenExpires ||
      user.resetTokenExpires.getTime() <= Date.now() || user.resetAttempts >= MAX_ATTEMPTS) {
    return false;
  }

  const [nonce, hash] = user.resetTokenHash.split(':');
  if (!nonce || !hash || !/^[a-f0-9]{64}$/.test(hash)) return false;
  const matches = timingSafeEqual(digest(secret, user.id, nonce, code), Buffer.from(hash, 'hex'));
  const passwordHash = matches ? await bcrypt.hash(newPassword, 12) : null;

  // Recheck eligibility after bcrypt. Concurrent updates compete on the same row.
  const result = await users.updateMany({
    where: {
      id: user.id, email, isActive: true,
      resetTokenHash: user.resetTokenHash,
      resetTokenExpires: { gt: new Date() },
      resetAttempts: { lt: MAX_ATTEMPTS },
    },
    data: matches ? {
      passwordHash,
      resetTokenHash: null,
      resetTokenExpires: null,
      resetAttempts: 0,
      failedAttempts: 0,
      lockedUntil: null,
    } : { resetAttempts: { increment: 1 } },
  });
  return matches && result.count === 1;
}

import bcrypt from 'bcryptjs';
import prisma from '../src/db.js';
import { getPasswordStrength } from '../src/utils/passwordValidator.js';

async function createAdmin() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (process.env.NODE_ENV !== 'production' || !process.env.DATABASE_URL ||
      !email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !password || password.length < 16 || Buffer.byteLength(password) > 72 ||
      getPasswordStrength(password) !== 'fuerte') {
    throw new Error('Invalid bootstrap configuration');
  }
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.$transaction(async tx => {
    const existing = await tx.user.findUnique({ where: { email }, include: { role: true } });
    if (existing) {
      if (existing.role.name === 'ADMIN' && existing.isActive &&
          await bcrypt.compare(password, existing.passwordHash)) return;
      throw new Error('Email already in use');
    }
    if (await tx.user.count({ where: { role: { name: 'ADMIN' } } })) {
      throw new Error('Administrator already exists');
    }
    await tx.user.create({ data: {
      email, passwordHash, name: 'Administrador',
      role: { connectOrCreate: { where: { name: 'ADMIN' }, create: { name: 'ADMIN' } } },
    } });
  }, { isolationLevel: 'Serializable' });
  console.log('Administrator ready');
}

try {
  await createAdmin();
} catch {
  console.error('Admin bootstrap failed. Check configuration, migrations and existing accounts.');
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}

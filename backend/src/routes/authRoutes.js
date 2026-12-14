//All these security decisions will happen in Node.js. React will display the results, but it will not control the security rules.
import {
  authenticateToken,
  authorizeRoles
} from '../middleware/authMiddleware.js';
import express from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../db.js';
import jwt from 'jsonwebtoken';
import { getPasswordStrength } from '../utils/passwordValidator.js';
import { validateCaptcha } from '../middleware/captchaMiddleware.js';
import { loginLimiter, registerLimiter } from '../middleware/rateLimitMiddleware.js';
import { sendPasswordResetEmail } from '../services/emailService.js';
import { createRecoveryRouter } from './recoveryRoutes.js';

const router = express.Router();

router.use(createRecoveryRouter({
  users: prisma.user,
  sendEmail: sendPasswordResetEmail,
  getSecret: () => process.env.RESET_CODE_SECRET,
}));

// POST /api/auth/register
/**
 * @openapi
 * /api/auth/register:
 *   post:
 *     summary: Registrar un usuario
 *     description: Endpoint público. Crea una cuenta con el rol USER.
 *     tags:
 *       - Autenticación
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - email
 *               - password
 *               - captchaId
 *               - captchaAnswer
 *             properties:
 *               name:
 *                 type: string
 *                 minLength: 1
 *                 maxLength: 100
 *                 description: Nombre no vacío tras quitar los espacios de los extremos.
 *               email:
 *                 type: string
 *                 format: email
 *                 maxLength: 254
 *                 description: Se quitan los espacios de los extremos y se convierte a minúsculas antes de validar.
 *               password:
 *                 type: string
 *                 format: password
 *                 minLength: 12
 *                 description: Máximo de 72 bytes en UTF-8. Debe alcanzar una fortaleza intermedia o fuerte.
 *               captchaId:
 *                 type: string
 *                 format: uuid
 *                 description: Identificador obtenido mediante GET /api/captcha.
 *               captchaAnswer:
 *                 type: string
 *                 description: Texto de la imagen CAPTCHA. Se ignoran las mayúsculas y minúsculas.
 *     responses:
 *       201:
 *         description: Usuario registrado. Devuelve message, strength y user
 *       400:
 *         description: Campos faltantes, correo inválido, longitud inválida, contraseña débil o CAPTCHA inválido o expirado
 *       409:
 *         description: El correo ya está registrado
 *       429:
 *         description: Límite de 10 solicitudes de registro por IP en 15 minutos excedido
 *       500:
 *         description: Error interno del servidor
 */
router.post('/register', registerLimiter, validateCaptcha, async (req, res) => {
  try {
    const { name, email, password } = req.body ?? {};

    // 1. Validate required fields
    if (
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !name.trim() ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: 'Todos los campos son obligatorios.'
      });
    }

    // Normalize and validate email
    const normalizedEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({
        message: 'Correo electrónico inválido.'
      });
    }

    // Validate input lengths
    if (
      name.trim().length > 100 ||
      normalizedEmail.length > 254 ||
      password.length < 12 ||
      Buffer.byteLength(password, 'utf8') > 72
    ) {
      return res.status(400).json({
        message: 'Longitud de los campos inválida.'
      });
    }

    // Validate password strength
    const strength = getPasswordStrength(password);

    if (strength === 'débil') {
      return res.status(400).json({
        message: 'La contraseña es demasiado débil.',
        strength
      });
    }

    // Check whether the email already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail }
    });

    if (existingUser) {
      return res.status(409).json({
        message: 'El correo ya está registrado.'
      });
    }

    // Assign a non-administrative role
    const role = await prisma.role.upsert({ //upsert searches for the role and creates it if it doesn't exist.
      where: { name: 'USER' },
      update: {},
      create: { name: 'USER' }
    });

    // Hash the password
    const passwordHash = await bcrypt.hash(password, 12); //bcrypt's cost factor. It deliberately makes password hashing computationally expensive to make password guessing more difficult.

    // Create the user
    const user = await prisma.user.create({
      data: {
        name: name.trim(),
        email: normalizedEmail,
        passwordHash,
        roleId: role.id
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: {
          select: { name: true }
        },
        createdAt: true
      }
    });

    // Return the result
    return res.status(201).json({
      message: 'Usuario registrado correctamente.',
      strength,
      user
    });

  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({
        message: 'El correo ya está registrado.'
      });
    }

    console.error('Registration error:', error);

    return res.status(500).json({
      message: 'Error al registrar el usuario.'
    });
  }
});


// POST /api/auth/login
/**
 * @openapi
 * /api/auth/login:
 *   post:
 *     summary: Iniciar sesión
 *     description: Endpoint público. Devuelve un token JWT. La cuenta se bloquea durante cinco minutos al tercer intento fallido.
 *     tags:
 *       - Autenticación
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - password
 *               - captchaId
 *               - captchaAnswer
 *             properties:
 *               email:
 *                 type: string
 *                 maxLength: 254
 *                 description: Correo de la cuenta. Se quitan los espacios de los extremos y se convierte a minúsculas para la búsqueda.
 *               password:
 *                 type: string
 *                 format: password
 *                 minLength: 1
 *                 description: Máximo de 72 bytes en UTF-8.
 *               captchaId:
 *                 type: string
 *                 format: uuid
 *                 description: Identificador obtenido mediante GET /api/captcha.
 *               captchaAnswer:
 *                 type: string
 *                 description: Texto de la imagen CAPTCHA. Se ignoran las mayúsculas y minúsculas.
 *     responses:
 *       200:
 *         description: Inicio de sesión exitoso. Devuelve message, token y user
 *       400:
 *         description: Correo o contraseña inválidos, o CAPTCHA inválido o expirado
 *       401:
 *         description: Credenciales incorrectas o cuenta inactiva
 *       429:
 *         description: Cuenta temporalmente bloqueada o límite de 20 solicitudes de inicio de sesión por IP en 15 minutos excedido
 *       500:
 *         description: Error interno del servidor
 */
router.post('/login', loginLimiter, validateCaptcha, async (req, res) => {
  try {
    const { email, password } = req.body ?? {};

    // 1. Validate input
    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !email.trim() ||
      !password ||
      email.length > 254 ||
      Buffer.byteLength(password, 'utf8') > 72
    ) {
      return res.status(400).json({
        message: 'Correo y contraseña inválidos.'
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // 2. Find the user
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { role: true }
    });

    // Helper function for access history
    const logAccess = async (event) => {
      await prisma.accessLog.create({
        data: {
          userId: user?.id ?? null,
          event,
          ipAddress: req.ip,
          browser: req.get('user-agent') || 'Desconocido'
        }
      });
    };

    // Check whether the account exists and is active
    if (!user || !user.isActive) {
      await logAccess('LOGIN_FAILED');

      return res.status(401).json({
        message: 'Credenciales incorrectas.'
      });
    }

    // Check temporary blocking
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await logAccess('LOGIN_FAILED');

      return res.status(429).json({
        message: 'Cuenta bloqueada temporalmente.'
      });
    }

    //  Reset expired blocking
    if (user.lockedUntil) {
      await prisma.user.updateMany({
        where: {
          id: user.id,
          lockedUntil: { lte: new Date() }
        },
        data: {
          failedAttempts: 0,
          lockedUntil: null
        }
      });
    }

    // Verify the password
    const validPassword = await bcrypt.compare(
      password,
      user.passwordHash
    );

    // Handle incorrect password
    if (!validPassword) {
      const result = await prisma.$transaction(async (tx) => {
        const updatedUser = await tx.user.update({
          where: { id: user.id },
          data: {
            failedAttempts: { increment: 1 }
          }
        });

        if (updatedUser.failedAttempts >= 3) {
          await tx.user.update({
            where: { id: user.id },
            data: {
              lockedUntil: new Date(Date.now() + 5 * 60 * 1000)
            }
          });
        }

        return updatedUser.failedAttempts;
      });

      await logAccess('LOGIN_FAILED');

      if (result >= 3) {
        return res.status(429).json({
          message: 'Cuenta bloqueada durante 5 minutos.'
        });
      }

      return res.status(401).json({
        message: 'Credenciales incorrectas.'
      });
    }

    // Generate authentication token
    const token = jwt.sign(
      { userId: user.id },
      process.env.JWT_SECRET,
      {
        algorithm: 'HS256',
        expiresIn: process.env.JWT_EXPIRES_IN || '1h'
      }
    );

    // Reset failed attempts
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedAttempts: 0,
        lockedUntil: null
      }
    });

    // Register successful login
    await logAccess('LOGIN_SUCCESS');

    // Return authentication information
    return res.json({
      message: 'Inicio de sesión exitoso.',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role.name
      }
    });

  } catch (error) {
    console.error('Login error:', error);

    return res.status(500).json({
      message: 'Error al iniciar sesión.'
    });
  }
});


// GET /api/auth/me
/**
 * @openapi
 * /api/auth/me:
 *   get:
 *     summary: Consultar el usuario autenticado
 *     description: Requiere un token JWT válido de un usuario activo.
 *     tags:
 *       - Autenticación
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Devuelve el usuario autenticado con id, name, email, isActive y role.name
 *       401:
 *         description: Autenticación requerida, token inválido o usuario inactivo
 *       500:
 *         description: Error interno del servidor
 */
router.get('/me', authenticateToken, (req, res) => {
  return res.json({
    user: req.user
  });
});

// GET /api/auth/admin-test
//OpenAPI specification data that can be read by Swagger, Saclar or other OpenAPI tools. 
/**
 * @openapi
 * /api/auth/admin-test:
 *   get:
 *     summary: Verificar permisos de administrador
 *     description: Acceso exclusivo para usuarios con el rol ADMIN.
 *     tags:
 *       - Autenticación
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Acceso administrativo autorizado
 *       401:
 *         description: Autenticación requerida, token inválido o usuario inactivo
 *       403:
 *         description: Se requiere el rol ADMIN
 *       500:
 *         description: Error interno del servidor
 */
router.get(
  '/admin-test',
  authenticateToken,
  authorizeRoles('ADMIN'),
  (req, res) => {
    return res.json({
      message: 'Acceso administrativo autorizado.'
    });
  }
);

// POST /api/auth/logout
/**
 * @openapi
 * /api/auth/logout:
 *   post:
 *     summary: Cerrar sesión
 *     description: Requiere un token JWT válido de un usuario activo. Registra el cierre de sesión y el token conserva su vigencia hasta que expire.
 *     tags:
 *       - Autenticación
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Cierre de sesión registrado correctamente
 *       401:
 *         description: Autenticación requerida, token inválido o usuario inactivo
 *       500:
 *         description: Error interno del servidor
 */
router.post('/logout', authenticateToken, async (req, res) => {
  try {
    await prisma.accessLog.create({
      data: {
        userId: req.user.id,
        event: 'LOGOUT',
        ipAddress: req.ip,
        browser: req.get('user-agent') || 'Desconocido'
      }
    });

    return res.json({
      message: 'Sesión cerrada correctamente.'
    });

  } catch (error) {
    console.error('Logout error:', error);

    return res.status(500).json({
      message: 'Error al cerrar sesión.'
    });
  }
});

export default router;

//Middleware is a function that executes between receiving an HTTP request and executing the final endpoint.

import jwt from 'jsonwebtoken';
import prisma from '../db.js';

// Authentication middleware
export async function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      message: 'Autenticación requerida.'
    });
  }

  const token = authHeader.split(' ')[1];

  let decoded;

  try {
    decoded = jwt.verify(
      token,
      process.env.JWT_SECRET,
      { algorithms: ['HS256'] }
    );
  } catch {
    return res.status(401).json({
      message: 'Token inválido o expirado.'
    });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        role: {
          select: { name: true }
        }
      }
    });

    if (!user || !user.isActive) {
      return res.status(401).json({
        message: 'Usuario no autorizado.'
      });
    }

    req.user = user;

    next();

  } catch (error) {
    console.error('Authentication error:', error);

    return res.status(500).json({
      message: 'Error de autenticación.'
    });
  }
}

// Authorization middleware
export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (
      !req.user ||
      !allowedRoles.includes(req.user.role.name)
    ) {
      return res.status(403).json({
        message: 'No tienes permisos para esta acción.'
      });
    }

    next();
  };
}

import swaggerUi from 'swagger-ui-express';
import swaggerSpec from './config/swagger.js';
import express from 'express';
import cors from 'cors';
import 'dotenv/config';
import prisma from './db.js';
import { catalogJsonError } from './utils/catalogInput.js';
import bookRoutes from './routes/bookRoutes.js';
import categoryRoutes from './routes/categoryRoutes.js';
import authorRoutes from './routes/authorRoutes.js';
import authRoutes from './routes/authRoutes.js';
import captchaRoutes from './routes/captchaRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import statisticsRoutes from './routes/statisticsRoutes.js';

const app = express();
const PORT = process.env.PORT || 3000;

if (process.env.NODE_ENV === 'production') {
  const origin = new URL(process.env.FRONTEND_URL);
  if (origin.protocol !== 'https:' || origin.origin !== process.env.FRONTEND_URL) {
    throw new Error('Set FRONTEND_URL to the exact HTTPS origin without a trailing slash');
  }
  // Only the immediate Render proxy may supply the client address.
  app.set('trust proxy', 1);
  app.use(cors({ origin: [origin.origin] }));
} else {
  app.use(cors());
}
app.get('/healthz', (_req, res) => res.sendStatus(200));
app.use(express.json());
app.use(['/api/books', '/api/authors', '/api/categories'], catalogJsonError);
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.use('/api/books', bookRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/authors', authorRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/captcha', captchaRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/statistics', statisticsRoutes);

// Test backend and database connection
app.get('/api/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.json({
      success: true,
      message: 'Backend and PostgreSQL connected successfully!'
    });
  } catch (error) {
    console.error('Database health check failed', error.code);

    res.status(500).json({
      success: false,
      message: 'Database connection failed.'
    });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Backend listening on port ${PORT}`);
});


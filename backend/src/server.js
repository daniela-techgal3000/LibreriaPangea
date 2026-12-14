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

app.use(cors());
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
    await prisma.$connect();

    res.json({
      success: true,
      message: 'Backend and PostgreSQL connected successfully!'
    });
  } catch (error) {
    console.error('Database connection error:', error);

    res.status(500).json({
      success: false,
      message: 'Database connection failed.'
    });
  }
});

app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
});


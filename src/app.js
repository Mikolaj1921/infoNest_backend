// this file sets up the Express app, including middleware and routes.

// ua: імпорт Express та інших необхідних бібліотек
const express = require('express'); // use Express

// ua: cors - для обробки крос-доменних запитів, helmet - для безпеки HTTP заголовків
const cors = require('cors'); // use CORS for cross-origin requests
const helmet = require('helmet'); // use Helmet for security headers
const cookieParser = require('cookie-parser'); // parse cookie headers
const rateLimit = require('express-rate-limit'); // limit repeated requests
const { redisStore } = require('./config/redis'); // ua: Redis store для лімітеру
const morgan = require('morgan'); // ua: імпорт Morgan для логування HTTP-запитів
const logger = require('./utils/logger'); // logger
const config = require('./config/index'); // ua: імпорт конфігурації

// IMPORTS routes
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./config/swagger');

const healthRoutes = require('./routes/health.routes');
const authRoutes = require('./routes/auth.routes');
const workspaceRoutes = require('./routes/workspace.routes');
const invitationRoutes = require('./routes/invitation.routes');
const categoryRouter = require('./routes/category.routes');
const documentRouter = require('./routes/document.routes');
const fileRouter = require('./routes/file.routes');
const searchRoutes = require('./routes/search.routes');
const notificationRoutes = require('./routes/notification.routes');
const boardTaskRoutes = require('./routes/boardTask.routes');
const taskCategoryRoutes = require('./routes/taskCategory.routes');
const whiteboardRoutes = require('./routes/whiteboard.routes');
const userRoutes = require('./routes/user.routes');

// error handling middleware
const errorMiddleware = require('./middlewares/error.middleware');

// create Express app
const app = express();

// ua: налаштування логування HTTP-запитів через Morgan та Winston
const stream = {
  write: (message) => logger.info(message.trim()),
};

// Limiter
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
  store: redisStore || undefined,
  skip: (req) => req.method === 'OPTIONS',
});

// ua: проксі - для деплою
app.set('trust proxy', 1);

// ua: базовий захист заголовків
app.use(helmet());

// ua: налаштування CORS
app.use(
  cors({
    origin: config.CLIENT_URL,
    credentials: true,
  }),
);

// ua: логування та лімітер
if (config.NODE_ENV !== 'test') {
  app.use(
    morgan(config.NODE_ENV === 'production' ? 'combined' : 'dev', { stream }),
  );

  app.use('/api', limiter);
}

// ua: обмеження розміру JSON payload та cookie parser
app.use(express.json({ limit: '20mb' }));
app.use(cookieParser(config.COOKIE_SECRET));

// Route for API documentation
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// Routes
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/workspaces', workspaceRoutes);
app.use('/api/invitations', invitationRoutes);
app.use('/api/categories', categoryRouter);
app.use('/api/documents', documentRouter);
app.use('/api/files', fileRouter);
app.use('/api/search', searchRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/users', userRoutes);
app.use('/api/board-tasks', boardTaskRoutes);
app.use('/api/whiteboards', whiteboardRoutes);
app.use('/api/task-categories', taskCategoryRoutes);

// ua: глобальний обробник помилок
app.use(errorMiddleware);

module.exports = app;

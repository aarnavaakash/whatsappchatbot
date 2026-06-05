require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const logger = require('./utils/logger');
const { connectDB } = require('./services/db');
const styleService = require('./services/styleService');
const whatsappClient = require('./whatsapp/client');
const basicAuth = require('./middleware/auth');
const apiRoutes = require('./routes/api');

const app = express();
const PORT = process.env.PORT || 3000;

// Setup Middlewares
app.use(cors());
app.use(express.json());

// Bootstrapping function
const bootstrap = async () => {
  try {
    // 1. Connect to Database
    await connectDB();

    // 2. Seed style examples if the database is empty
    await styleService.seedStylesIfEmpty();

    // 3. Initialize WhatsApp automation listener
    whatsappClient.initializeWhatsApp();

    // 4. Mount API and Static Routes with Basic Authentication security
    app.use('/api', basicAuth, apiRoutes);
    app.use('/', basicAuth, express.static(path.join(__dirname, 'dashboard/public')));

    // 5. Start listening
    app.listen(PORT, () => {
      logger.info(`Web Server and Admin Dashboard successfully running on port ${PORT}`);
    });
  } catch (error) {
    logger.error('Error during application bootstrap:', error);
    process.exit(1);
  }
};

bootstrap();

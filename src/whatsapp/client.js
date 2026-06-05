const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcodeTerminal = require('qrcode-terminal');
const path = require('path');
const EventEmitter = require('events');
const logger = require('../utils/logger');
const blacklistService = require('../services/blacklistService');
const gemini = require('../ai/gemini');
const ChatLog = require('../models/chatLog');

// Client state variables & Event Emitter
const statusEmitter = new EventEmitter();
let clientStatus = 'DISCONNECTED'; // INITIALIZING, QR_RECEIVED, CONNECTED, DISCONNECTED
let activeQrCode = null;
let clientInstance = null;
let manualDisconnectInProgress = false;

// In-memory rate limiting map (contactId -> lastResponseTimestamp)
const lastResponseTimestamps = new Map();
const COOLDOWN_PERIOD_MS = 15000; // 15 seconds cooldown between replies to the same contact to avoid loops/spam

const getClientStatus = () => ({
  status: clientStatus,
  qrCode: activeQrCode
});

const initializeWhatsApp = () => {
  logger.info('Initializing WhatsApp client...');
  clientStatus = 'INITIALIZING';
  activeQrCode = null;
  statusEmitter.emit('status_change', { status: clientStatus, qrCode: null });

  const puppeteerOptions = {
    headless: true,
    protocolTimeout: 300000, // 5 minutes protocol timeout
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--no-first-run',
      '--no-zygote',
      '--user-agent=Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
    ]
  };

  // If running in Docker, we will pass the chromium executable path via env
  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    logger.info(`Using system chromium from path: ${process.env.PUPPETEER_EXECUTABLE_PATH}`);
    puppeteerOptions.executablePath = process.env.PUPPETEER_EXECUTABLE_PATH;
  }

  const client = new Client({
    authStrategy: new LocalAuth({
      dataPath: path.join(__dirname, '../../.wwebjs_auth')
    }),
    webVersionCache: {
      type: 'local',
      path: path.join(__dirname, '../../.wwebjs_cache')
    },
    puppeteer: puppeteerOptions
  });

  client.on('qr', (qr) => {
    logger.info('WhatsApp QR Code generated. Scan to authenticate.');
    activeQrCode = qr;
    clientStatus = 'QR_RECEIVED';
    statusEmitter.emit('status_change', { status: clientStatus, qrCode: qr });
    
    // Print QR code in terminal for CLI users
    qrcodeTerminal.generate(qr, { small: true });
  });

  client.on('ready', () => {
    logger.info('WhatsApp Client is authenticated and ready!');
    clientStatus = 'CONNECTED';
    activeQrCode = null;
    statusEmitter.emit('status_change', { status: clientStatus, qrCode: null });
  });

  client.on('authenticated', () => {
    logger.info('WhatsApp authenticated successfully.');
  });

  client.on('auth_failure', (msg) => {
    logger.error('WhatsApp authentication failed:', msg);
    clientStatus = 'DISCONNECTED';
    activeQrCode = null;
    statusEmitter.emit('status_change', { status: clientStatus, qrCode: null });
  });

  client.on('disconnected', (reason) => {
    logger.warn(`WhatsApp client disconnected: ${reason}`);
    clientStatus = 'DISCONNECTED';
    activeQrCode = null;
    statusEmitter.emit('status_change', { status: clientStatus, qrCode: null });
    
    // Skip auto-reconnect if this was triggered by a manual disconnect (button click)
    if (manualDisconnectInProgress) {
      logger.info('Skipping auto-reconnect (manual disconnect in progress).');
      return;
    }

    // Destroy old client and create a fresh one to avoid stale Puppeteer context crashes
    logger.info('Destroying old client and creating a fresh WhatsApp session in 5 seconds...');
    client.destroy().catch(() => {});
    clientInstance = null;
    setTimeout(() => {
      initializeWhatsApp();
    }, 5000);
  });

  // Main message listener
  client.on('message', async (msg) => {
    try {
      // 1. Basic safety checks
      if (msg.fromMe) return;

      // 2. Load the chat settings
      const botEnabled = await blacklistService.isBotEnabled();
      if (!botEnabled) {
        logger.debug('Bot is globally disabled. Skipping reply.');
        return;
      }

      // 3. Ignore group chats, broadcast lists, communities, newsletters and status updates
      const isGroup = msg.from.endsWith('@g.us');
      const isBroadcast = msg.from.endsWith('@broadcast') || msg.broadcast;
      const isStatus = msg.from === 'status@broadcast' || msg.isStatus;
      const isNewsletter = msg.from.endsWith('@newsletter');

      if (isGroup || isBroadcast || isStatus || isNewsletter) {
        logger.debug(`Filtered message from ${msg.from} because it is a group/broadcast/status/newsletter.`);
        return;
      }

      // Check if it's a direct 1-to-1 chat
      const chat = await msg.getChat();
      if (chat.isGroup || chat.isReadOnly) {
        logger.debug(`Filtered message from ${msg.from} because the Chat object is a group or read-only.`);
        return;
      }

      // 4. Blacklist Check
      const blacklisted = await blacklistService.isBlacklisted(msg.from);
      if (blacklisted) {
        logger.info(`Message ignored because sender ${msg.from} is blacklisted.`);
        return;
      }

      // 5. Blocked Contact Check (WhatsApp native block)
      const contact = await msg.getContact();
      if (contact.isBlocked) {
        logger.info(`Message ignored because sender ${msg.from} is blocked on WhatsApp.`);
        return;
      }

      // 6. Anti-Spam Rate Limit Cooldown (Prevent reply loops)
      const now = Date.now();
      const lastReplied = lastResponseTimestamps.get(msg.from) || 0;
      if (now - lastReplied < COOLDOWN_PERIOD_MS) {
        logger.warn(`Rate limit triggered for ${msg.from}. Time since last reply: ${Math.round((now - lastReplied) / 1000)}s. Skipping reply.`);
        return;
      }

      // 7. Process message and generate reply
      const incomingText = msg.body;
      if (!incomingText || incomingText.trim() === '') {
        logger.debug(`Empty message received from ${msg.from}. Skipping reply.`);
        return;
      }

      logger.info(`Received personal message from ${contact.pushname || contact.name} (${msg.from}): "${incomingText}"`);

      // Set cooldown timestamp immediately to prevent race condition responses
      lastResponseTimestamps.set(msg.from, now);

      // Generate AI response
      const contactName = contact.pushname || contact.name || 'Friend';
      const generatedReply = await gemini.generateReply(msg.from, incomingText, contactName);

      // Send response
      await msg.reply(generatedReply);
      logger.info(`Sent reply to ${msg.from}: "${generatedReply.replace(/\n/g, ' ')}"`);

      // Log transaction in database for dashboard statistics and conversation tracking
      const chatLog = await ChatLog.create({
        contactId: msg.from,
        contactName: contact.pushname || contact.name || contact.number || 'Unknown Contact',
        incomingMessage: incomingText,
        generatedReply: generatedReply
      });

      // Emit event for real-time SSE updates
      statusEmitter.emit('chat_logged', chatLog);

    } catch (error) {
      logger.error(`Error processing message from ${msg.from}:`, error);
    }
  });

  client.initialize().catch(err => {
    logger.error('Failed to initialize WhatsApp client:', err);
    clientStatus = 'DISCONNECTED';
    statusEmitter.emit('status_change', { status: clientStatus, qrCode: null });
  });

  clientInstance = client;
  return client;
};

const getClientInstance = () => clientInstance;

const disconnectWhatsApp = async () => {
  logger.info('Request received to disconnect/logout WhatsApp client...');
  manualDisconnectInProgress = true;
  clientStatus = 'INITIALIZING';
  activeQrCode = null;
  statusEmitter.emit('status_change', { status: clientStatus, qrCode: null });

  if (clientInstance) {
    const instance = clientInstance;
    clientInstance = null;

    // Try logout with a 10-second timeout so it doesn't hang forever
    try {
      logger.info('Logging out active client instance (10s timeout)...');
      await Promise.race([
        instance.logout(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Logout timed out after 10s')), 10000))
      ]);
      logger.info('Logout completed successfully.');
    } catch (err) {
      logger.warn('Logout failed or timed out, force-destroying client:', err.message);
    }

    // Always destroy the Puppeteer browser to free resources
    try {
      await instance.destroy();
    } catch (e) {
      logger.warn('Error during client.destroy() (non-fatal):', e.message);
    }
  }

  // Clear session auth data so a fresh QR is generated
  const fs = require('fs');
  const sessionPath = path.join(process.cwd(), '.wwebjs_auth', 'session');
  try {
    fs.rmSync(sessionPath, { recursive: true, force: true });
    logger.info('Cleared old session auth data.');
  } catch (e) {
    logger.warn('Could not clear session data (non-fatal):', e.message);
  }

  // Set state back to disconnected
  clientStatus = 'DISCONNECTED';
  statusEmitter.emit('status_change', { status: clientStatus, qrCode: null });

  // Re-initialize a fresh client to generate a new QR code
  logger.info('Re-initializing fresh WhatsApp client for new QR code generation...');
  manualDisconnectInProgress = false;
  setTimeout(() => {
    initializeWhatsApp();
  }, 2000);

  return true;
};

module.exports = {
  initializeWhatsApp,
  getClientStatus,
  getClientInstance,
  disconnectWhatsApp,
  statusEmitter
};


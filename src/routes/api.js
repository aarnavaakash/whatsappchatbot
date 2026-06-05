const express = require('express');
const router = express.Router();
const whatsappClient = require('../whatsapp/client');
const blacklistService = require('../services/blacklistService');
const styleService = require('../services/styleService');
const statsService = require('../services/statsService');
const ragService = require('../services/ragService');
const Setting = require('../models/setting');
const logger = require('../utils/logger');

// 1. WhatsApp status endpoint
router.get('/status', (req, res) => {
  try {
    const statusData = whatsappClient.getClientStatus();
    res.json(statusData);
  } catch (error) {
    logger.error('Error fetching client status:', error);
    res.status(500).json({ error: 'Failed to fetch WhatsApp client status' });
  }
});

// 2. Dashboard metrics statistics
router.get('/stats', async (req, res) => {
  try {
    const stats = await statsService.getStats();
    res.json(stats);
  } catch (error) {
    logger.error('Error fetching dashboard statistics:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard metrics' });
  }
});

// 3. Toggle Assistant and RAG settings
router.post('/settings', async (req, res) => {
  try {
    const { botEnabled, ragEnabled, ragThreshold } = req.body;
    const settings = await Setting.getSettings();
    
    if (typeof botEnabled === 'boolean') {
      settings.botEnabled = botEnabled;
    }
    if (typeof ragEnabled === 'boolean') {
      settings.ragEnabled = ragEnabled;
    }
    if (typeof ragThreshold === 'number') {
      settings.ragThreshold = ragThreshold;
    }
    
    await settings.save();
    
    // Trigger SSE metrics update
    try {
      const stats = await statsService.getStats();
      whatsappClient.statusEmitter.emit('chat_logged', {});
    } catch (e) {
      logger.error('SSE trigger failed on settings change:', e);
    }
    
    res.json({ 
      success: true, 
      botEnabled: settings.botEnabled,
      ragEnabled: settings.ragEnabled,
      ragThreshold: settings.ragThreshold 
    });
  } catch (error) {
    logger.error('Error updating settings:', error);
    res.status(500).json({ error: 'Failed to update settings' });
  }
});

// 4. Blacklist - Read
router.get('/blacklist', async (req, res) => {
  try {
    const blacklist = await blacklistService.getBlacklist();
    res.json({ blacklist });
  } catch (error) {
    logger.error('Error fetching blacklist:', error);
    res.status(500).json({ error: 'Failed to fetch blacklist' });
  }
});

// 5. Blacklist - Add
router.post('/blacklist/add', async (req, res) => {
  try {
    const { contactNumber } = req.body;
    if (!contactNumber || typeof contactNumber !== 'string') {
      return res.status(400).json({ error: 'contactNumber must be a valid string' });
    }
    const added = await blacklistService.addToBlacklist(contactNumber);
    res.json({ success: true, added });
  } catch (error) {
    logger.error('Error adding to blacklist:', error);
    res.status(500).json({ error: 'Failed to add contact to blacklist' });
  }
});

// 6. Blacklist - Remove
router.post('/blacklist/remove', async (req, res) => {
  try {
    const { contactNumber } = req.body;
    if (!contactNumber || typeof contactNumber !== 'string') {
      return res.status(400).json({ error: 'contactNumber must be a valid string' });
    }
    const removed = await blacklistService.removeFromBlacklist(contactNumber);
    res.json({ success: true, removed });
  } catch (error) {
    logger.error('Error removing from blacklist:', error);
    res.status(500).json({ error: 'Failed to remove contact from blacklist' });
  }
});

// 7. Style examples - Get All
router.get('/style', async (req, res) => {
  try {
    const styles = await styleService.getAllStyles();
    res.json({ styles });
  } catch (error) {
    logger.error('Error fetching style examples:', error);
    res.status(500).json({ error: 'Failed to fetch style examples' });
  }
});

// 8. Style examples - Create
router.post('/style', async (req, res) => {
  try {
    const { contact, incoming_message, akash_reply } = req.body;
    if (!incoming_message || !akash_reply) {
      return res.status(400).json({ error: 'incoming_message and akash_reply are required fields' });
    }
    const newStyle = await styleService.addStyleExample({ contact, incoming_message, akash_reply });
    res.json({ success: true, style: newStyle });
  } catch (error) {
    logger.error('Error adding style example:', error);
    res.status(500).json({ error: 'Failed to add style example' });
  }
});

// 9. Style examples - Delete
router.delete('/style/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await styleService.deleteStyleExample(id);
    if (deleted) {
      res.json({ success: true });
    } else {
      res.status(404).json({ error: 'Style example not found' });
    }
  } catch (error) {
    logger.error('Error deleting style example:', error);
    res.status(500).json({ error: 'Failed to delete style example' });
  }
});

// 10. Chat logs - Get recent
router.get('/chats', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const chats = await statsService.getRecentChats(limit);
    res.json({ chats });
  } catch (error) {
    logger.error('Error fetching chat history logs:', error);
    res.status(500).json({ error: 'Failed to fetch chat logs' });
  }
});

// 11. Real-time updates endpoint using Server-Sent Events (SSE)
router.get('/updates', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const onStatusChange = (statusData) => {
    res.write(`event: status\ndata: ${JSON.stringify(statusData)}\n\n`);
  };

  const onChatLogged = async (chatData) => {
    res.write(`event: chat\ndata: ${JSON.stringify(chatData)}\n\n`);
    try {
      const stats = await statsService.getStats();
      res.write(`event: stats\ndata: ${JSON.stringify(stats)}\n\n`);
    } catch (err) {
      logger.error('Error fetching stats for SSE push:', err);
    }
  };

  whatsappClient.statusEmitter.on('status_change', onStatusChange);
  whatsappClient.statusEmitter.on('chat_logged', onChatLogged);

  // Immediately send initial status data
  const currentStatus = whatsappClient.getClientStatus();
  res.write(`event: status\ndata: ${JSON.stringify(currentStatus)}\n\n`);

  // Heartbeat interval to keep connection open (every 20s)
  const heartbeatInterval = setInterval(() => {
    res.write(': heartbeat\n\n');
  }, 20000);

  req.on('close', () => {
    clearInterval(heartbeatInterval);
    whatsappClient.statusEmitter.off('status_change', onStatusChange);
    whatsappClient.statusEmitter.off('chat_logged', onChatLogged);
    res.end();
  });
});

// 12. Knowledge base - Get all
router.get('/knowledge', async (req, res) => {
  try {
    const knowledgeList = await ragService.getKnowledgeList();
    res.json({ knowledge: knowledgeList });
  } catch (error) {
    logger.error('Error fetching knowledge list:', error);
    res.status(500).json({ error: 'Failed to fetch knowledge list' });
  }
});

// 13. Knowledge base - Add item
router.post('/knowledge', async (req, res) => {
  try {
    const { title, content } = req.body;
    if (!title || !content) {
      return res.status(400).json({ error: 'title and content are required fields' });
    }
    const newItem = await ragService.addKnowledge(title.trim(), content.trim());
    res.json({ success: true, knowledge: { _id: newItem._id, title: newItem.title, content: newItem.content, createdAt: newItem.createdAt } });
  } catch (error) {
    logger.error('Error adding knowledge item:', error);
    res.status(500).json({ error: 'Failed to add knowledge item' });
  }
});

// 14. Knowledge base - Delete item
router.delete('/knowledge/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await ragService.deleteKnowledge(id);
    if (deleted) {
      res.json({ success: true });
    } else {
      res.status(404).json({ error: 'Knowledge item not found' });
    }
  } catch (error) {
    logger.error('Error deleting knowledge item:', error);
    res.status(500).json({ error: 'Failed to delete knowledge item' });
  }
});

// 15. Disconnect/Logout WhatsApp client
router.post('/disconnect', async (req, res) => {
  try {
    logger.info('API call: Disconnecting WhatsApp client...');
    await whatsappClient.disconnectWhatsApp();
    res.json({ success: true, message: 'WhatsApp client disconnect initiated.' });
  } catch (error) {
    logger.error('Error in disconnect endpoint:', error);
    res.status(500).json({ error: 'Failed to initiate WhatsApp disconnect' });
  }
});

module.exports = router;

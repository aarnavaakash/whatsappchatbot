const ChatLog = require('../models/chatLog');
const Setting = require('../models/setting');

const getStats = async () => {
  const settings = await Setting.getSettings();
  
  // Get count of total messages processed
  const totalMessagesProcessed = await ChatLog.countDocuments();
  
  // Get count of unique contacts who sent messages
  const uniqueContacts = await ChatLog.distinct('contactId');
  const totalContacts = uniqueContacts.length;

  return {
    botEnabled: settings.botEnabled,
    blacklistCount: settings.blacklist.length,
    ragEnabled: settings.ragEnabled || false,
    ragThreshold: settings.ragThreshold || 0.7,
    totalMessagesProcessed,
    totalContacts
  };
};

const getRecentChats = async (limit = 50) => {
  return ChatLog.find()
    .sort({ timestamp: -1 })
    .limit(limit);
};

module.exports = {
  getStats,
  getRecentChats
};

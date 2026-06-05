const Setting = require('../models/setting');
const logger = require('../utils/logger');

const getBlacklist = async () => {
  const settings = await Setting.getSettings();
  return settings.blacklist;
};

const isBlacklisted = async (contactId) => {
  const settings = await Setting.getSettings();
  const cleanedContactId = contactId.replace('@c.us', '').trim();
  return settings.blacklist.some(num => {
    const cleanedNum = num.replace('@c.us', '').trim();
    return cleanedContactId === cleanedNum || cleanedContactId.includes(cleanedNum) || cleanedNum.includes(cleanedContactId);
  });
};

const addToBlacklist = async (contactNumber) => {
  const settings = await Setting.getSettings();
  const cleaned = contactNumber.trim();
  if (!settings.blacklist.includes(cleaned)) {
    settings.blacklist.push(cleaned);
    await settings.save();
    logger.info(`Added contact ${cleaned} to blacklist.`);
    return true;
  }
  return false;
};

const removeFromBlacklist = async (contactNumber) => {
  const settings = await Setting.getSettings();
  const cleaned = contactNumber.trim();
  const index = settings.blacklist.indexOf(cleaned);
  if (index > -1) {
    settings.blacklist.splice(index, 1);
    await settings.save();
    logger.info(`Removed contact ${cleaned} from blacklist.`);
    return true;
  }
  return false;
};

const isBotEnabled = async () => {
  const settings = await Setting.getSettings();
  return settings.botEnabled;
};

const setBotEnabledStatus = async (enabled) => {
  const settings = await Setting.getSettings();
  settings.botEnabled = !!enabled;
  await settings.save();
  logger.info(`Bot status updated: Enabled = ${settings.botEnabled}`);
  return settings.botEnabled;
};

module.exports = {
  getBlacklist,
  isBlacklisted,
  addToBlacklist,
  removeFromBlacklist,
  isBotEnabled,
  setBotEnabledStatus
};

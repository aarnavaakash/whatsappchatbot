const fs = require('fs');
const path = require('path');
const StyleExample = require('../models/styleExample');
const logger = require('../utils/logger');

const getRelevantStyles = async (contactId) => {
  try {
    // 1. Fetch contact-specific style matches if they exist
    const contactStyles = await StyleExample.find({ contact: contactId }).limit(5);
    
    // 2. Fetch general style matches
    const defaultStyles = await StyleExample.find({ contact: 'default' }).limit(5);

    // Combine them, putting specific ones first
    const combined = [...contactStyles];
    
    // Supplement with defaults up to 7 items total
    for (const style of defaultStyles) {
      if (combined.length >= 7) break;
      if (!combined.some(s => s._id.toString() === style._id.toString())) {
        combined.push(style);
      }
    }
    
    return combined;
  } catch (error) {
    logger.error('Error fetching style examples:', error);
    return [];
  }
};

const getAllStyles = async () => {
  return StyleExample.find().sort({ createdAt: -1 });
};

const addStyleExample = async (styleData) => {
  const newStyle = new StyleExample({
    contact: styleData.contact || 'default',
    incoming_message: styleData.incoming_message,
    akash_reply: styleData.akash_reply
  });
  await newStyle.save();
  logger.info(`Added style training example for ${newStyle.contact}`);
  return newStyle;
};

const deleteStyleExample = async (id) => {
  const result = await StyleExample.findByIdAndDelete(id);
  if (result) {
    logger.info(`Deleted style training example with ID: ${id}`);
    return true;
  }
  return false;
};

const seedStylesIfEmpty = async () => {
  try {
    const count = await StyleExample.countDocuments();
    if (count === 0) {
      logger.info('Style collection empty. Bootstrapping with seed training data...');
      const seedPath = path.join(__dirname, '../../training-data/seed.json');
      if (fs.existsSync(seedPath)) {
        const fileContent = fs.readFileSync(seedPath, 'utf-8');
        const seedData = JSON.parse(fileContent);
        await StyleExample.insertMany(seedData);
        logger.info(`Successfully seeded ${seedData.length} style examples.`);
      } else {
        logger.warn('Seed training data file not found at ' + seedPath);
      }
    }
  } catch (error) {
    logger.error('Error seeding style examples:', error);
  }
};

module.exports = {
  getRelevantStyles,
  getAllStyles,
  addStyleExample,
  deleteStyleExample,
  seedStylesIfEmpty
};

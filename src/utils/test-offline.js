require('dotenv').config();
const { connectDB } = require('../services/db');
const mongoose = require('mongoose');
const styleService = require('../services/styleService');
const gemini = require('../ai/gemini');
const logger = require('./logger');

const runTest = async () => {
  logger.info('Starting offline integration test...');
  
  // Connect to DB
  await connectDB();
  
  // Seed styles
  await styleService.seedStylesIfEmpty();
  
  // Fetch style examples to verify seed
  const styles = await styleService.getAllStyles();
  logger.info(`Database contains ${styles.length} style examples.`);
  
  // Test Gemini integration (if key is provided)
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'YOUR_GEMINI_API_KEY') {
    logger.warn('Skipping Gemini API test because GEMINI_API_KEY is not configured.');
  } else {
    logger.info('Testing Gemini integration...');
    const promptMessage = "kya haal hai bhai?";
    logger.info(`Sending test message: "${promptMessage}"`);
    const reply = await gemini.generateReply('test-contact-123', promptMessage);
    console.log('\n--- Generated Reply Start ---');
    console.log(reply);
    console.log('--- Generated Reply End ---\n');
  }

  // Close MongoDB connection
  await mongoose.connection.close();
  logger.info('Offline test complete. Connection closed.');
};

runTest().catch(err => {
  logger.error('Test script failed:', err);
  mongoose.connection.close();
});

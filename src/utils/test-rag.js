require('dotenv').config();
const { connectDB } = require('../services/db');
const mongoose = require('mongoose');
const Setting = require('../models/setting');
const Knowledge = require('../models/knowledge');
const ragService = require('../services/ragService');
const gemini = require('../ai/gemini');
const logger = require('./logger');

const run = async () => {
  logger.info('Starting offline RAG chatbot integration test...');
  
  // 1. Connect to MongoDB
  await connectDB();
  
  // 2. Enable RAG globally in settings
  const settings = await Setting.getSettings();
  settings.ragEnabled = true;
  settings.ragThreshold = 0.6; // slightly lower threshold for test match stability
  await settings.save();
  logger.info('RAG mode enabled in settings.');

  // 3. Clear existing test knowledge chunk
  await Knowledge.deleteMany({ title: 'Akash Project Submission Info' });
  
  // 4. Add a specific knowledge chunk
  const title = 'Akash Project Submission Info';
  const content = 'Akash is submitting his college final year ML project on Monday morning at 10 AM to Prof. Sen in Room 402. The project uses Gemini and WhatsApp-web API.';
  
  logger.info(`Adding test knowledge chunk: "${title}"`);
  await ragService.addKnowledge(title, content);

  // 5. Test semantic search retrieval
  const query = 'when and where is the project submission of akash?';
  logger.info(`Running retrieval test for query: "${query}"`);
  
  const retrieval = await ragService.retrieveContext(query);
  console.log('\n--- Semantic Vector Search Results ---');
  console.log(`Matching Chunks Found: ${retrieval.matches.length}`);
  retrieval.matches.forEach((m, idx) => {
    console.log(`Match ${idx+1}: "${m.title}" (Score: ${m.score.toFixed(4)})`);
    console.log(`Content: "${m.content}"`);
  });
  console.log('-------------------------------------\n');

  // 6. Test Gemini RAG-augmented reply generation
  if (retrieval.matches.length > 0) {
    logger.info('Testing Gemini response generation with context...');
    const userMessage = 'kya scene h project submission ka? kis room me aur kab krna h?';
    logger.info(`Incoming WhatsApp message: "${userMessage}"`);
    
    const reply = await gemini.generateReply('test-wa-id', userMessage, 'Rohan');
    console.log('\n--- Generated RAG Reply Start ---');
    console.log(reply);
    console.log('--- Generated RAG Reply End ---\n');
  } else {
    logger.warn('No matching context retrieved. Skipping Gemini response generation test.');
  }

  // 7. Cleanup test knowledge
  await Knowledge.deleteMany({ title: 'Akash Project Submission Info' });
  logger.info('Cleaned up test knowledge chunks.');

  // 8. Close connection
  await mongoose.connection.close();
  logger.info('Offline RAG test complete. DB Connection closed.');
};

run().catch(err => {
  logger.error('RAG test failed:', err);
  mongoose.connection.close();
});

const fs = require('fs');
const path = require('path');
const { GoogleGenAI } = require('@google/genai');
const styleService = require('../services/styleService');
const ChatLog = require('../models/chatLog');
const ragService = require('../services/ragService');
const logger = require('../utils/logger');

// Initialize Google Gen AI client
let ai;
const apiKey = process.env.GEMINI_API_KEY;
const modelName = process.env.MODEL_NAME || 'gemini-2.5-flash';

if (apiKey && apiKey !== 'YOUR_GEMINI_API_KEY') {
  ai = new GoogleGenAI({ apiKey });
} else {
  logger.warn('GEMINI_API_KEY is not set or has the placeholder value in .env. AI replies will fail.');
}

const generateReply = async (contactId, incomingMessage, contactName = 'Friend') => {
  try {
    if (!ai) {
      throw new Error('Gemini API client not initialized. Check your GEMINI_API_KEY.');
    }

    // 1. Fetch style examples for context
    const styles = await styleService.getRelevantStyles(contactId);
    let stylesText = '';
    
    if (styles && styles.length > 0) {
      stylesText = styles.map((s, idx) => {
        return `Example ${idx + 1}:\nUser: ${s.incoming_message}\nAkash: ${s.akash_reply}`;
      }).join('\n\n');
    } else {
      stylesText = 'No specific style examples available. Reply in short, friendly casual Hinglish.';
    }

    // 2. Fetch recent chat history (last 6 logs) for conversation memory context
    let historyText = '';
    try {
      const recentLogs = await ChatLog.find({ contactId })
        .sort({ timestamp: -1 })
        .limit(6);
      
      if (recentLogs && recentLogs.length > 0) {
        // Sort chronologically (oldest first)
        recentLogs.reverse();
        historyText = recentLogs.map(log => {
          // Clean the disclosure from history to prevent repetitive prompts
          const cleanReply = log.generatedReply
            .replace("This is an automated assistant responding on Akash's behalf.", "")
            .trim();
          return `User: ${log.incomingMessage}\nAkash: ${cleanReply}`;
        }).join('\n\n');
      }
    } catch (err) {
      logger.error('Error fetching chat history logs for Gemini prompt:', err);
    }

    // 3. Construct contact memory string
    const contactMemory = `Contact Name: ${contactName}\nContact ID: ${contactId}`;

    // 4. Load system prompt template and perform substitutions
    const systemPromptPath = path.join(__dirname, '../../prompts/system_prompt.txt');
    if (!fs.existsSync(systemPromptPath)) {
      throw new Error(`System prompt template not found at: ${systemPromptPath}`);
    }
    
    // 3b. Fetch RAG context if enabled
    let knowledgeContext = 'No relevant knowledge base content available.';
    try {
      const ragResult = await ragService.retrieveContext(incomingMessage);
      if (ragResult && ragResult.ragEnabled && ragResult.contextText) {
        knowledgeContext = ragResult.contextText;
      }
    } catch (err) {
      logger.error('Error fetching RAG context in gemini.js:', err);
    }

    let systemPrompt = fs.readFileSync(systemPromptPath, 'utf-8');
    systemPrompt = systemPrompt.replace('{{STYLE_EXAMPLES}}', stylesText);
    systemPrompt = systemPrompt.replace('{{CONTACT_MEMORY}}', contactMemory);
    systemPrompt = systemPrompt.replace('{{CHAT_HISTORY}}', historyText || 'No previous chat history.');
    systemPrompt = systemPrompt.replace('{{KNOWLEDGE_CONTEXT}}', knowledgeContext);
    systemPrompt = systemPrompt.replace('{{USER_MESSAGE}}', incomingMessage);

    // 5. Request reply generation from Gemini
    logger.info(`Sending generation request to Gemini for contact: ${contactId} using model: ${modelName}`);
    
    const response = await ai.models.generateContent({
      model: modelName,
      contents: incomingMessage,
      config: {
        systemInstruction: systemPrompt,
        temperature: 0.7
      }
    });

    let generatedText = response.text ? response.text.trim() : '';

    if (!generatedText) {
      throw new Error('Gemini API returned an empty response.');
    }

    // 6. Safety validation: Every reply MUST contain the mandatory disclosure
    const disclosure = "This is an automated assistant responding on Akash's behalf.";
    if (!generatedText.includes(disclosure)) {
      logger.warn('AI generated response missing mandatory disclosure. Appending it manually.');
      generatedText = `${disclosure}\n\n${generatedText}`;
    }

    return generatedText;
  } catch (error) {
    logger.error('Error generating reply from Gemini:', error);
    return `This is an automated assistant responding on Akash's behalf.\n\nHan bhai, thoda busy hoon, baad me text karta hoon!`;
  }
};

module.exports = {
  generateReply
};


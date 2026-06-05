const { GoogleGenAI } = require('@google/genai');
const Knowledge = require('../models/knowledge');
const Setting = require('../models/setting');
const logger = require('../utils/logger');

// Initialize Google Gen AI client
let ai;
const apiKey = process.env.GEMINI_API_KEY;

if (apiKey && apiKey !== 'YOUR_GEMINI_API_KEY') {
  ai = new GoogleGenAI({ apiKey });
} else {
  logger.warn('GEMINI_API_KEY is not set in ragService. Embedding functions will fail.');
}

/**
 * Generate a vector embedding for a given text using gemini-embedding-001
 */
const generateEmbedding = async (text) => {
  if (!ai) {
    throw new Error('Google Gen AI client is not initialized. Please configure GEMINI_API_KEY.');
  }
  
  try {
    const response = await ai.models.embedContent({
      model: 'gemini-embedding-001',
      contents: text,
    });
    
    if (response && response.embeddings && response.embeddings.length > 0 && response.embeddings[0].values) {
      return response.embeddings[0].values;
    } else if (response && response.embedding && response.embedding.values) {
      return response.embedding.values;
    } else {
      throw new Error('Unexpected response format from embedding API.');
    }
  } catch (error) {
    logger.error('Error generating vector embedding:', error);
    throw error;
  }
};

/**
 * Calculate cosine similarity between two vector arrays
 */
const cosineSimilarity = (vecA, vecB) => {
  if (vecA.length !== vecB.length) return 0;
  
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
};

/**
 * Add a knowledge base item (creates embedding and stores in DB)
 */
const addKnowledge = async (title, content) => {
  try {
    // We combine title and content for better context semantic retrieval
    const combinedText = `${title}: ${content}`;
    logger.info(`Generating embedding for knowledge: "${title}"`);
    const embedding = await generateEmbedding(combinedText);
    
    const newKnowledge = new Knowledge({
      title,
      content,
      embedding
    });
    
    await newKnowledge.save();
    logger.info(`Successfully added knowledge item: "${title}" to database.`);
    return newKnowledge;
  } catch (error) {
    logger.error(`Failed to add knowledge item "${title}":`, error);
    throw error;
  }
};

/**
 * Retrieve list of all knowledge items (excluding high-dimension embedding field for speed)
 */
const getKnowledgeList = async () => {
  return Knowledge.find().select('-embedding').sort({ createdAt: -1 });
};

/**
 * Delete knowledge item by ID
 */
const deleteKnowledge = async (id) => {
  const result = await Knowledge.findByIdAndDelete(id);
  if (result) {
    logger.info(`Deleted knowledge item with ID: ${id}`);
    return true;
  }
  return false;
};

/**
 * Retrieve matching context chunks based on cosine similarity vector search
 */
const retrieveContext = async (query, thresholdOverride = null) => {
  try {
    const settings = await Setting.getSettings();
    if (!settings.ragEnabled) {
      return { matches: [], contextText: '', ragEnabled: false };
    }
    
    const threshold = thresholdOverride !== null ? thresholdOverride : (settings.ragThreshold || 0.7);
    
    logger.info(`Running semantic vector search for query: "${query}" (Threshold: ${threshold})`);
    const queryEmbedding = await generateEmbedding(query);
    
    // Fetch all records from DB
    const allKnowledge = await Knowledge.find();
    if (allKnowledge.length === 0) {
      return { matches: [], contextText: '', ragEnabled: true };
    }
    
    // Calculate similarities in memory
    const scored = allKnowledge.map(item => {
      const score = cosineSimilarity(queryEmbedding, item.embedding);
      return {
        id: item._id,
        title: item.title,
        content: item.content,
        score
      };
    });
    
    // Filter by similarity threshold & sort descending
    const filteredMatches = scored
      .filter(item => item.score >= threshold)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3); // Take top 3 matching chunks
    
    logger.info(`Semantic search found ${filteredMatches.length} matching chunks.`);
    
    // Construct context text
    const contextText = filteredMatches.map((m, idx) => {
      return `[Source Document ${idx + 1}: ${m.title}]\n${m.content}`;
    }).join('\n\n');
    
    return {
      matches: filteredMatches,
      contextText,
      ragEnabled: true
    };
  } catch (error) {
    logger.error('Error retrieving context from knowledge base:', error);
    return { matches: [], contextText: '', error: error.message, ragEnabled: true };
  }
};

module.exports = {
  generateEmbedding,
  addKnowledge,
  getKnowledgeList,
  deleteKnowledge,
  retrieveContext
};

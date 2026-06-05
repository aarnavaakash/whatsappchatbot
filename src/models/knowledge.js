const mongoose = require('mongoose');

const KnowledgeSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true
  },
  content: {
    type: String,
    required: true
  },
  embedding: {
    type: [Number],
    required: true
  }
}, { timestamps: true });

module.exports = mongoose.model('Knowledge', KnowledgeSchema);

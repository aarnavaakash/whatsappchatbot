const mongoose = require('mongoose');

const ChatLogSchema = new mongoose.Schema({
  contactId: {
    type: String,
    required: true,
    index: true
  },
  contactName: {
    type: String,
    default: 'Unknown Contact'
  },
  incomingMessage: {
    type: String,
    required: true
  },
  generatedReply: {
    type: String,
    required: true
  },
  timestamp: {
    type: Date,
    default: Date.now,
    index: true
  }
}, { timestamps: true });

module.exports = mongoose.model('ChatLog', ChatLogSchema);

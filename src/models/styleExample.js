const mongoose = require('mongoose');

const StyleExampleSchema = new mongoose.Schema({
  contact: {
    type: String,
    required: true,
    index: true
  },
  incoming_message: {
    type: String,
    required: true
  },
  akash_reply: {
    type: String,
    required: true
  }
}, { timestamps: true });

module.exports = mongoose.model('StyleExample', StyleExampleSchema);

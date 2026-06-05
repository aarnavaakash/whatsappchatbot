const mongoose = require('mongoose');

const SettingSchema = new mongoose.Schema({
  botEnabled: {
    type: Boolean,
    default: true
  },
  blacklist: {
    type: [String],
    default: []
  },
  ragEnabled: {
    type: Boolean,
    default: false
  },
  ragThreshold: {
    type: Number,
    default: 0.7
  }
}, { timestamps: true });

// Ensure we only have one settings document
SettingSchema.statics.getSettings = async function() {
  let settings = await this.findOne();
  if (!settings) {
    settings = await this.create({ botEnabled: true, blacklist: [], ragEnabled: false, ragThreshold: 0.7 });
  }
  return settings;
};

module.exports = mongoose.model('Setting', SettingSchema);

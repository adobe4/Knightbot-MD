require('dotenv').config();

const settings = {
  packname: process.env.PACKNAME || 'Knight Bot',
  author: process.env.AUTHOR || '‎',
  botName: process.env.BOT_NAME || 'Knight Bot',
  botOwner: process.env.OWNER_NAME || 'Owner', // Your name
  ownerNumber: (process.env.OWNER_NUMBER || '919876543210').replace(/[^0-9]/g, ''), // country code + number, no + or spaces
  giphyApiKey: process.env.GIPHY_API_KEY || 'qnl7ssQChTdPjsKta2Ax2LMaGXz303tq',
  commandMode: process.env.MODE || 'public',
  maxStoreMessages: 20,
  storeWriteInterval: 10000,
  description: 'WhatsApp business bot with AI auto-replies, MCP control and group tools.',
  version: '3.0.0',
  updateZipUrl: 'https://github.com/mruniquehacker/Knightbot-MD/archive/refs/heads/main.zip',
};

module.exports = settings;

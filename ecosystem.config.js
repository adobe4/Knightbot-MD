// pm2 config for a VPS:  npm i -g pm2 && pm2 start ecosystem.config.js && pm2 save && pm2 startup
module.exports = {
  apps: [{
    name: 'whatsapp-business-bot',
    script: 'index.js',
    node_args: '--max-old-space-size=450',
    autorestart: true,
    max_restarts: 50,
    restart_delay: 5000,
    env: { NODE_ENV: 'production' }
  }]
};

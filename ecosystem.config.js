module.exports = {
  apps: [
    {
      name: 'whatsapp-baileys',
      script: './index.js',
      cwd: '/home/ubuntu/whatsapp-baileys-bot',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      env: {
        NODE_ENV: 'production',
        OPENROUTER_API_KEY: 'sk-or-v1-ඔයාගේ_KEY_එක_මෙතනට'
      }
    }
  ]
};

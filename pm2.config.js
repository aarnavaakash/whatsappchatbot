module.exports = {
  apps: [
    {
      name: 'akash-whatsapp-assistant',
      script: 'src/server.js',
      // Note: Must run as exactly 1 instance.
      // Running multiple clustered instances will corrupt the whatsapp-web.js local session authentication state.
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '800M',
      env: {
        NODE_ENV: 'development'
      },
      env_production: {
        NODE_ENV: 'production'
      },
      error_file: 'logs/pm2-error.log',
      out_file: 'logs/pm2-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss'
    }
  ]
};

const path = require('node:path');

module.exports = {
  apps: [
    {
      name: 'vhb-iris-production',
      cwd: path.resolve(__dirname, '..'),
      script: './backend/src/server.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '750M',
      env: {
        NODE_ENV: 'production',
        PORT: 3005,
        HOST: '0.0.0.0',
        SYSTEM_NAME: 'VHB IRIS',
        PUBLIC_DOMAIN: 'vhbiris.io.vn',
        PUBLIC_BASE_URL: 'https://vhbiris.io.vn',
        CLIENT_URL: 'https://vhbiris.io.vn,https://www.vhbiris.io.vn',
        SERVE_STATIC: 'true',
        COOKIE_SECURE: 'auto',
        BACKUP_CRON_ENABLED: 'true',
        BACKUP_TIMEZONE: 'Asia/Ho_Chi_Minh',
        BACKUP_MAX_FILES: '5',
      },
    },
  ],
};

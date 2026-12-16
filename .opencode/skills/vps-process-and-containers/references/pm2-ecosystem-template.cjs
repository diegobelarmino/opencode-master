// /srv/app/ecosystem.config.cjs
// Run as the deploy user (never root unless explicitly required).
// No secrets in this file: use env vars loaded by the app or
// environment variables already present in the process environment.

module.exports = {
  apps: [
    {
      name: "app",
      script: "./dist/server.js",
      cwd: "/srv/app/current",
      // Cluster mode requires a cluster-capable app; use "fork" otherwise.
      exec_mode: "cluster",
      instances: "max",
      // exec_mode: "fork",
      // instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: "512M",
      restart_delay: 3000,
      kill_timeout: 5000,
      listen_timeout: 5000,
      // wait_ready: true,       // if the app calls process.send('ready')
      env: {
        NODE_ENV: "production",
        PORT: "3000"
      },
      env_production: {
        NODE_ENV: "production",
        PORT: "3000"
      },
      out_file: "/var/log/app/out.log",
      error_file: "/var/log/app/error.log",
      merge_logs: true,
      time: true,
      // Optional log rotation without pm2-logrotate:
      // log_date_format: "YYYY-MM-DD HH:mm:ss Z"
    }
  ]
};

/*
Usage (as deploy):
  node -e "require('./ecosystem.config.cjs')"           # validate syntax
  pm2 startOrReload ecosystem.config.cjs --env production
  pm2 save
  pm2 status
  pm2 logs app --lines 50
  pm2 startup systemd -u deploy --hp /home/deploy       # run printed command with sudo once
  pm2 save

Log directory must exist and be owned by deploy:
  install -d -m 750 -o deploy -g deploy /var/log/app
*/

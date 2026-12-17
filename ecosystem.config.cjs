// PM2 na VPS: `pm2 start ecosystem.config.cjs` (primeira vez) ou `pm2 reload ecosystem.config.cjs --update-env`.
// A porta vem do .env (PORT); o resto do .env é lido pelo próprio Next e pelo Prisma.
require("dotenv").config({ path: __dirname + "/.env", quiet: true });

module.exports = {
  apps: [
    {
      name: "aelon-med",
      cwd: __dirname,
      script: "npm",
      args: "run start:prod",
      env: {
        NODE_ENV: "production",
        PORT: process.env.PORT || "3001",
      },
      max_memory_restart: "1G",
      time: true,
    },
  ],
};

#!/usr/bin/env bash
# Deploy na VPS: atualiza o código, dependências, banco e build, e recarrega o PM2.
# Idempotente: pode rodar quantas vezes quiser. Rode como o usuário do site (não como root).
set -euo pipefail
cd "$(dirname "$0")/.."

# No CloudPanel o Node (e o pm2 global) vêm do nvm do usuário do site, que não carrega fora do shell interativo.
if ! command -v pm2 >/dev/null 2>&1 && [ -s "$HOME/.nvm/nvm.sh" ]; then
  export NVM_DIR="$HOME/.nvm"
  . "$NVM_DIR/nvm.sh"
fi

if [ ! -f .env ]; then
  echo "Falta o .env (veja .env.production.example)." >&2
  exit 1
fi

echo "==> git pull"
git pull --ff-only

echo "==> npm ci"
# --include=dev: prisma, tsx e tailwind são devDependencies e são usados na migração e no build.
npm ci --include=dev --no-audit --no-fund

echo "==> prisma migrate deploy"
npx prisma migrate deploy

echo "==> build"
npm run build

echo "==> pm2"
if pm2 describe aelon-med >/dev/null 2>&1; then
  pm2 reload ecosystem.config.cjs --update-env
else
  pm2 start ecosystem.config.cjs
fi
pm2 save

echo "Deploy concluído."

#!/usr/bin/env bash
# Backup diário do banco (cron do usuário do site). Guarda os últimos 7 dias.
# Uso: scripts/backup-db.sh [pasta]   (padrão: ~/backups/db)
set -euo pipefail
cd "$(dirname "$0")/.."
DEST="${1:-$HOME/backups/db}"
mkdir -p "$DEST"
chmod 700 "$DEST"

# Lê só o DATABASE_URL do .env, sem executar o arquivo.
URL="$(grep -E '^DATABASE_URL=' .env | head -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//')"
[ -n "$URL" ] || { echo "DATABASE_URL não encontrado no .env" >&2; exit 1; }

FILE="$DEST/aelonmed-$(date +%Y-%m-%d_%H%M).dump"
pg_dump -Fc --no-owner -f "$FILE.tmp" "$URL"
mv "$FILE.tmp" "$FILE"
chmod 600 "$FILE"

# Mantém os 7 dias mais recentes.
find "$DEST" -maxdepth 1 -name 'aelonmed-*.dump' -mtime +6 -delete
echo "Backup: $FILE"

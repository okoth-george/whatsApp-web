#!/bin/sh
set -e

echo "⏳ Waiting for Postgres..."
until pg_isready -h "${POSTGRES_HOST:-postgres}" -U "${POSTGRES_USER:-chatuser}" > /dev/null 2>&1; do
  sleep 1
done
echo "✅ Postgres ready"

echo "🔄 Running migrations..."
node src/db/migrate.js

echo "🚀 Starting server..."
exec "$@"

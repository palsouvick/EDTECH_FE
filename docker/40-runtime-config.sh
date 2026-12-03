#!/bin/sh
set -eu

: "${API_HOST:?Set API_HOST to the Dokploy backend service name}"
: "${API_PORT:?Set API_PORT to the backend container port}"
: "${PUBLIC_API_BASE_URL:?Set PUBLIC_API_BASE_URL to /api/v1}"
: "${DAILY_GOAL:?Set DAILY_GOAL}"
: "${USE_FIXTURES:?Set USE_FIXTURES}"

if ! printf '%s' "$PUBLIC_API_BASE_URL" | grep -Eq '^/api/[A-Za-z0-9/_-]+$'; then
    echo 'PUBLIC_API_BASE_URL must be a same-origin /api/ path' >&2
    exit 1
fi
if ! printf '%s' "$DAILY_GOAL" | grep -Eq '^[1-9][0-9]*$'; then
    echo 'DAILY_GOAL must be a positive integer' >&2
    exit 1
fi
case "$USE_FIXTURES" in
    true|false) ;;
    *) echo 'USE_FIXTURES must be true or false' >&2; exit 1 ;;
esac

cat > /usr/share/nginx/html/runtime-config.js <<EOF
window.__EDTECH_CONFIG__ = {
  apiBaseUrl: "$PUBLIC_API_BASE_URL",
  dailyGoal: $DAILY_GOAL,
  useFixtures: $USE_FIXTURES
};
EOF

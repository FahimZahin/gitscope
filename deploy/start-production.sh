#!/bin/sh
set -eu

fail() {
    printf '%s\n' "$1" >&2
    exit 1
}

# All secrets are supplied by the hosting platform at runtime.
: "${GITSCOPE_DATABASE_HOST:?Set the managed PostgreSQL hostname}"
: "${GITSCOPE_DATABASE_NAME:?Set the managed PostgreSQL database name}"
: "${GITSCOPE_DATABASE_USER:?Set the managed PostgreSQL username}"
: "${GITSCOPE_DATABASE_PASSWORD:?Set the managed PostgreSQL password}"
: "${GITSCOPE_GITHUB_CLIENT_ID:?Set the production OAuth client ID}"
: "${GITSCOPE_GITHUB_CLIENT_SECRET:?Set the production OAuth client secret}"
: "${GITSCOPE_GITHUB_CALLBACK_URL:?Set the production HTTPS OAuth callback URL}"
GITSCOPE_DATABASE_PORT=${GITSCOPE_DATABASE_PORT:-5432}
PORT=${PORT:-8080}

# Construct the JDBC URL instead of accepting arbitrary URL parameters or credentials.
case "$GITSCOPE_DATABASE_HOST" in
    *[!a-zA-Z0-9.-]*|.*|*.) fail "Invalid managed PostgreSQL hostname." ;;
esac
case "$GITSCOPE_DATABASE_NAME" in
    *[!a-zA-Z0-9_-]*) fail "Invalid managed PostgreSQL database name." ;;
esac
case "$GITSCOPE_DATABASE_PORT" in
    *[!0-9]*|'') fail "Invalid PostgreSQL port." ;;
esac
case "$PORT" in
    *[!0-9]*|'') fail "Invalid HTTP port." ;;
esac
if [ "${#GITSCOPE_DATABASE_PORT}" -gt 5 ] || [ "$GITSCOPE_DATABASE_PORT" -lt 1 ] || [ "$GITSCOPE_DATABASE_PORT" -gt 65535 ]; then
    fail "Invalid PostgreSQL port."
fi
if [ "${#PORT}" -gt 5 ] || [ "$PORT" -lt 1 ] || [ "$PORT" -gt 65535 ]; then
    fail "Invalid HTTP port."
fi
if ! printf '%s\n' "$GITSCOPE_GITHUB_CALLBACK_URL" | grep -Eq '^https://[A-Za-z0-9.-]+(:[0-9]+)?/api/auth/github/callback$'; then
    fail "Production OAuth callback must use HTTPS and /api/auth/github/callback."
fi

# Require both encrypted transport and server identity verification.
export GITSCOPE_DATABASE_URL="jdbc:postgresql://$GITSCOPE_DATABASE_HOST:$GITSCOPE_DATABASE_PORT/$GITSCOPE_DATABASE_NAME?sslmode=verify-full&sslfactory=org.postgresql.ssl.DefaultJavaSSLFactory"
export SPRING_PROFILES_ACTIVE=production
export SERVER_PORT="$PORT"
export SERVER_ADDRESS=0.0.0.0
export GITSCOPE_COOKIE_SECURE=true
export SERVER_SERVLET_SESSION_COOKIE_SECURE=true
# Never expose a developer's CLI token to anonymous users.
unset GITSCOPE_GITHUB_TOKEN
exec java -jar /app/app.jar

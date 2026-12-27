#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT HUP INT TERM
cat > "$tmp/java" <<'MOCK'
#!/bin/sh
set -eu
touch "$JAVA_CALLED_FILE"
[ "$*" = "-jar /app/app.jar" ]
[ "$SPRING_PROFILES_ACTIVE" = production ]
[ "$SERVER_ADDRESS" = 0.0.0.0 ]
[ "$SERVER_PORT" = 10000 ]
[ "$SERVER_SERVLET_SESSION_COOKIE_SECURE" = true ]
[ "$GITSCOPE_COOKIE_SECURE" = true ]
[ -z "${GITSCOPE_GITHUB_TOKEN:-}" ]
[ "$GITSCOPE_DATABASE_URL" = 'jdbc:postgresql://db.example.com:5432/gitscope?sslmode=verify-full&sslfactory=org.postgresql.ssl.DefaultJavaSSLFactory' ]
MOCK
chmod +x "$tmp/java"
export PATH="$tmp:$PATH"
export JAVA_CALLED_FILE="$tmp/java-called"
export PORT=10000 GITSCOPE_DATABASE_HOST=db.example.com GITSCOPE_DATABASE_NAME=gitscope
export GITSCOPE_DATABASE_USER=test GITSCOPE_DATABASE_PASSWORD=test GITSCOPE_DATABASE_PORT=5432
export GITSCOPE_GITHUB_CLIENT_ID=test GITSCOPE_GITHUB_CLIENT_SECRET=test GITSCOPE_GITHUB_TOKEN=must-not-be-forwarded
export GITSCOPE_GITHUB_CALLBACK_URL=https://app.example.com/api/auth/github/callback
sh deploy/start-production.sh
expect_failure() {
    rm -f "$JAVA_CALLED_FILE"
    if "$@" >/dev/null 2>&1; then
        printf '%s\n' "Expected configuration to be rejected." >&2
        exit 1
    fi
    [ ! -e "$JAVA_CALLED_FILE" ] || { printf "%s\n" "Invalid configuration reached Java." >&2; exit 1; }
}
expect_failure env GITSCOPE_GITHUB_CALLBACK_URL=http://app.example.com/api/auth/github/callback sh deploy/start-production.sh
expect_failure env GITSCOPE_GITHUB_CALLBACK_URL=https://app.example.com/wrong sh deploy/start-production.sh
expect_failure env GITSCOPE_DATABASE_PASSWORD= sh deploy/start-production.sh
expect_failure env GITSCOPE_DATABASE_HOST='db.example.com?sslmode=disable' sh deploy/start-production.sh
expect_failure env GITSCOPE_DATABASE_NAME='gitscope?sslmode=disable' sh deploy/start-production.sh
expect_failure env PORT=65536 sh deploy/start-production.sh
expect_failure env GITSCOPE_DATABASE_PORT=0 sh deploy/start-production.sh
printf '%s\n' 'Production configuration tests passed.'

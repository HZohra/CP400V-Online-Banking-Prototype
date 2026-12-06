#!/usr/bin/env bash
# Usage: ./auth-test.sh [base_url]   (default goes through Nginx)
BASE="${1:-http://localhost:8080/api}"
EMAIL="test$(date +%s)@example.com"
PASS="correct-horse-battery"
JAR=$(mktemp)
trap 'rm -f "$JAR"' EXIT
fail=0

check() { # name expected actual
    if [ "$2" = "$3" ]; then echo "PASS  $1 ($3)"; else echo "FAIL  $1 (expected $2, got $3)"; fail=1; fi
}
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
post() { code -X POST "$BASE$1" -H 'Content-Type: application/json' -d "$2"; }
body="{\"firstName\":\"Test\",\"lastName\":\"User\",\"email\":\"$EMAIL\",\"password\":\"$PASS\"}"

check "register" 201 "$(post /auth/register "$body")"
check "duplicate email rejected" 409 "$(post /auth/register "$body")"
check "short password rejected" 400 "$(post /auth/register '{"email":"a@example.com","password":"short"}')"
check "wrong password rejected" 401 "$(post /auth/login "{\"email\":\"$EMAIL\",\"password\":\"wrong-password-123\"}")"
check "SQL injection attempt rejected" 401 "$(post /auth/login "{\"email\":\"' OR 1=1 --\",\"password\":\"x\"}")"
check "malformed JSON rejected" 400 "$(post /auth/login '{bad')"
CSRF=$(curl -s -c "$JAR" -X POST "$BASE/auth/login" -H 'Content-Type: application/json' -d "$body" | sed -n 's/.*"csrfToken":"\([^"]*\)".*/\1/p')
TOKEN=$(awk '$6=="session"{print $7}' "$JAR")
check "login returns session and CSRF token" yes "$([ -n "$TOKEN" ] && [ -n "$CSRF" ] && echo yes || echo no)"
check "cookie is HttpOnly" yes "$(grep -q '#HttpOnly_' "$JAR" && echo yes || echo no)"
check "no session rejected" 401 "$(code "$BASE/auth/me")"
check "valid session accepted" 200 "$(code "$BASE/auth/me" -H "Cookie: session=$TOKEN")"
check "tampered token rejected" 401 "$(code "$BASE/auth/me" -H "Cookie: session=${TOKEN}x")"
check "logout without CSRF token rejected" 403 "$(code -X POST "$BASE/auth/logout" -H "Cookie: session=$TOKEN")"
check "logout" 204 "$(code -X POST "$BASE/auth/logout" -H "Cookie: session=$TOKEN" -H "X-CSRF-Token: $CSRF")"
check "token revoked after logout" 401 "$(code "$BASE/auth/me" -H "Cookie: session=$TOKEN")"
last=""
for i in $(seq 1 15); do last=$(post /auth/login "{\"email\":\"$EMAIL\",\"password\":\"wrong-password-123\"}"); done
check "brute force rate limited" 429 "$last"
exit $fail

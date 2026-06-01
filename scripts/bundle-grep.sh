#!/usr/bin/env bash
# ============================================================
# bundle-grep.sh — scan the Next.js client bundle for secrets
#
# Usage: bash scripts/bundle-grep.sh
# Run from repo root after `pnpm build` has completed in apps/web/
#
# Exit 0 = clean (no patterns found)
# Exit 1 = potential secret detected in client bundle
# ============================================================

set -euo pipefail

BUNDLE_DIR="apps/web/.next/static"

if [ ! -d "$BUNDLE_DIR" ]; then
  echo "ERROR: Bundle directory not found: $BUNDLE_DIR"
  echo "       Run 'pnpm build' in apps/web/ first."
  exit 2
fi

FOUND=0

# Patterns that must never appear in the client bundle:
declare -a PATTERNS=(
  # Explicit secret keyword patterns (case-insensitive)
  "SECRET_"
  "PRIVATE_KEY"
  "_PASSWORD"
  "_TOKEN[^S]"          # TOKEN but not TOKENS
  "JWT_SECRET"
  "API_SECRET"
  # Known provider key prefixes
  "AKIA[0-9A-Z]{10}"    # AWS access key
  "sk-[A-Za-z0-9]{20}"  # OpenAI-style key
  "xox[baprs]-"          # Slack token
  "ghp_"                 # GitHub PAT
  "glpat-"               # GitLab PAT
)

echo "Scanning: $BUNDLE_DIR"
echo "---"

for pattern in "${PATTERNS[@]}"; do
  matches=$(grep -rE "$pattern" "$BUNDLE_DIR" 2>/dev/null || true)
  if [ -n "$matches" ]; then
    echo "FAIL: Pattern '$pattern' found in client bundle:"
    echo "$matches" | head -5
    echo ""
    FOUND=1
  fi
done

if [ $FOUND -eq 1 ]; then
  echo "============================================="
  echo "SECURITY VIOLATION: Client bundle may contain secrets!"
  echo "A server-only variable may have leaked into the browser bundle."
  echo "Check that no non-NEXT_PUBLIC_ env vars are referenced in client code."
  echo "============================================="
  exit 1
fi

echo "OK: No secret patterns found in client bundle."
exit 0

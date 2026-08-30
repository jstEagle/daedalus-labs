#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTRACT_DIR="$ROOT_DIR/contracts"
DEVNET_RPC_URL="$(node -e "console.log(require('$ROOT_DIR/config/deployment.devnet.json').rpcUrl)")"
export PATH="/Users/justus/.local/share/solana/install/active_release/bin:$PATH"

if ! command -v anchor >/dev/null 2>&1; then
  echo "anchor CLI is required. Install Anchor, then rerun npm run deploy:devnet." >&2
  exit 1
fi

if ! command -v solana >/dev/null 2>&1; then
  echo "solana CLI is required. Install Solana CLI, then rerun npm run deploy:devnet." >&2
  exit 1
fi

cd "$CONTRACT_DIR"
solana config set --url "$DEVNET_RPC_URL"
if [[ ! -f "${HOME}/.config/solana/id.json" ]]; then
  solana-keygen new --no-bip39-passphrase --outfile "${HOME}/.config/solana/id.json"
fi
solana address

read_balance() {
  local attempt output
  for attempt in 1 2 3 4 5; do
    if output="$(solana balance 2>&1)"; then
      printf '%s\n' "$output"
      return 0
    fi
    printf 'balance check attempt %s failed: %s\n' "$attempt" "$output" >&2
    sleep "$((attempt * 2))"
  done
  return 1
}

BALANCE_OUTPUT="$(read_balance)"
printf '%s\n' "$BALANCE_OUTPUT"
BALANCE_SOL="$(printf '%s\n' "$BALANCE_OUTPUT" | awk '{print $1}')"
if ! python3 - "$BALANCE_SOL" <<'PY'
import sys
balance = float(sys.argv[1])
if balance <= 0:
    raise SystemExit(1)
PY
then
  solana airdrop 2 || true
  BALANCE_OUTPUT="$(read_balance)"
  printf '%s\n' "$BALANCE_OUTPUT"
  BALANCE_SOL="$(printf '%s\n' "$BALANCE_OUTPUT" | awk '{print $1}')"
  python3 - "$BALANCE_SOL" <<'PY'
import sys
balance = float(sys.argv[1])
if balance <= 0:
    raise SystemExit("devnet payer has 0 SOL after airdrop attempt; fund the printed address before deploying")
PY
fi
anchor build
anchor keys sync
anchor build
anchor program deploy --program-name blink_intent_router --provider.cluster "$DEVNET_RPC_URL"
anchor keys list

echo "Update src/config/app.config.ts and config/deployment.devnet.json with the deployed program id and signature."

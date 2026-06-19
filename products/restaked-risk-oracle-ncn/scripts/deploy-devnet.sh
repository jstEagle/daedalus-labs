#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONFIG_FILE="$ROOT_DIR/config/sentrynet.config.json"
RPC_URL="$(node -e 'const fs=require("fs"); const config=JSON.parse(fs.readFileSync(process.argv[1],"utf8")); console.log(config.cluster.rpcUrl);' "$CONFIG_FILE")"

export PATH="/Users/justus/.local/share/solana/install/active_release/bin:$PATH"

if ! command -v solana >/dev/null 2>&1; then
  echo "solana CLI is required for devnet deployment." >&2
  exit 1
fi

if ! command -v anchor >/dev/null 2>&1; then
  echo "anchor CLI is required for devnet deployment." >&2
  exit 1
fi

KEYPAIR_PATH="${SENTRYNET_DEPLOYER_KEYPAIR:-$HOME/.config/solana/id.json}"
PROGRAM_KEYPAIR="$ROOT_DIR/contracts/target/deploy/risk_oracle_quorum-keypair.json"

solana config set --url "$RPC_URL"

if [ ! -f "$KEYPAIR_PATH" ]; then
  solana-keygen new --no-bip39-passphrase --outfile "$KEYPAIR_PATH"
fi

solana config set --keypair "$KEYPAIR_PATH"
DEPLOYER_ADDRESS="$(solana address)"
echo "Deployer: $DEPLOYER_ADDRESS"
DEPLOYER_BALANCE=""
for attempt in 1 2 3 4 5; do
  if DEPLOYER_BALANCE="$(solana balance --url "$RPC_URL" "$DEPLOYER_ADDRESS" | awk '{print $1}')"; then
    break
  fi
  echo "Balance check attempt $attempt failed; retrying after devnet RPC backoff." >&2
  sleep 10
done
if [ -z "$DEPLOYER_BALANCE" ]; then
  echo "Unable to verify deployer balance on $RPC_URL." >&2
  exit 1
fi
echo "Deployer balance: $DEPLOYER_BALANCE SOL"
NEEDS_AIRDROP="$(node -e 'const balance=Number(process.argv[1]); process.stdout.write(Number.isFinite(balance) && balance >= 2 ? "false" : "true");' "$DEPLOYER_BALANCE")"
if [ "$NEEDS_AIRDROP" = "true" ]; then
  echo "Deployer balance is below 2 SOL; requesting devnet airdrop."
  solana airdrop 2 --url "$RPC_URL" || true
else
  echo "Deployer is funded; skipping devnet airdrop."
fi

cd "$ROOT_DIR/contracts"
mkdir -p "$(dirname "$PROGRAM_KEYPAIR")"
if [ ! -f "$PROGRAM_KEYPAIR" ]; then
  solana-keygen new --no-bip39-passphrase --silent --outfile "$PROGRAM_KEYPAIR"
fi

anchor keys sync
anchor build
anchor deploy --provider.cluster "$RPC_URL"

PROGRAM_ID="$(anchor keys list | awk -F': ' '/risk_oracle_quorum/ {print $2}')"
node -e 'const fs=require("fs"); const file=process.argv[1]; const programId=process.argv[2]; const deployer=process.argv[3]; const config=JSON.parse(fs.readFileSync(file,"utf8")); config.programs.riskOracleQuorum=programId; config.deployment={...config.deployment,riskOracleQuorumDeployed:true,feedsInitialized:false,lastVerifiedAt:new Date().toISOString(),deployer}; fs.writeFileSync(file, `${JSON.stringify(config,null,2)}\n`);' "$CONFIG_FILE" "$PROGRAM_ID" "$DEPLOYER_ADDRESS"

cd "$ROOT_DIR"
pnpm init:plan

echo "Deployment complete. Initialize feeds from the plan above, then record transactions in $CONFIG_FILE and STATUS.md."

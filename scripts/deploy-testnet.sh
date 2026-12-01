#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTRACTS_DIR="$ROOT_DIR/contracts"
IDENTITY="bomapay-deployer"

echo "==> Building optimized Soroban contracts..."
cd "$CONTRACTS_DIR"
stellar contract build --optimize

if ! stellar keys address "$IDENTITY" >/dev/null 2>&1; then
  echo "==> Generating and funding Testnet identity: $IDENTITY"
  stellar keys generate "$IDENTITY" --network testnet --fund
else
  echo "==> Using existing Testnet identity: $IDENTITY ($(stellar keys address "$IDENTITY"))"
fi

DEPLOYER_ADDR="$(stellar keys address "$IDENTITY")"

echo "==> Deploying Testnet USDC (SEP-41) contract..."
USDC_CONTRACT_ID="$(stellar contract deploy \
  --wasm target/wasm32v1-none/release/test_usdc.wasm \
  --source "$IDENTITY" \
  --network testnet)"
echo "TEST_USDC_CONTRACT_ID=$USDC_CONTRACT_ID"

echo "==> Initializing Testnet USDC token..."
stellar contract invoke \
  --id "$USDC_CONTRACT_ID" \
  --source "$IDENTITY" \
  --network testnet \
  -- initialize \
  --admin "$DEPLOYER_ADDR" \
  --decimal 7 \
  --name "BomaPay Testnet USDC" \
  --symbol "USDC"

echo "==> Deploying BomaPay Pot contract..."
POT_CONTRACT_ID="$(stellar contract deploy \
  --wasm target/wasm32v1-none/release/bomapay_pot.wasm \
  --source "$IDENTITY" \
  --network testnet)"
echo "BOMAPAY_POT_CONTRACT_ID=$POT_CONTRACT_ID"

cat <<EOF

Deployment complete!
Add these values to web/.env.local:

NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE="Test SDF Network ; September 2015"
NEXT_PUBLIC_SOROBAN_RPC_URL="https://soroban-testnet.stellar.org"
NEXT_PUBLIC_HORIZON_URL="https://horizon-testnet.stellar.org"
NEXT_PUBLIC_BOMAPAY_POT_CONTRACT_ID="$POT_CONTRACT_ID"
NEXT_PUBLIC_TEST_USDC_CONTRACT_ID="$USDC_CONTRACT_ID"
EOF

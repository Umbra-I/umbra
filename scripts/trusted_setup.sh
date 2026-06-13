#!/bin/bash
set -e

# Local dev trusted setup using a small ptau file
# For production: use a real Powers of Tau ceremony

CIRCUIT_DIR="$(dirname "$0")/../circuits"
BUILD_DIR="$CIRCUIT_DIR/build"
KEYS_DIR="$CIRCUIT_DIR/keys"

mkdir -p "$KEYS_DIR"

PTAU="$KEYS_DIR/pot20_final.ptau"
ZKEY_0="$KEYS_DIR/transfer_0000.zkey"
ZKEY_FINAL="$KEYS_DIR/transfer_final.zkey"
VK="$KEYS_DIR/verification_key.json"

echo "Step 1: Download Powers of Tau (20) ceremony..."
if [ ! -f "$PTAU" ]; then
  curl -L "https://hermez.s3-eu-west-1.amazonaws.com/powersOfTau28_hez_final_20.ptau" \
    -o "$PTAU"
else
  echo "  ptau file already exists, skipping download"
fi

echo "Step 2: Circuit-specific setup (Phase 2)..."
snarkjs groth16 setup \
  "$BUILD_DIR/transfer.r1cs" \
  "$PTAU" \
  "$ZKEY_0"

echo "Step 3: Contribute randomness (dev only — single contribution)..."
echo "dev_entropy_$(date +%s)" | snarkjs zkey contribute \
  "$ZKEY_0" \
  "$ZKEY_FINAL" \
  --name="Dev contribution" -v

echo "Step 4: Export verification key..."
snarkjs zkey export verificationkey "$ZKEY_FINAL" "$VK"

echo "Step 5: Export Solidity/Rust verifier parameters..."
snarkjs zkey export json "$ZKEY_FINAL" "$KEYS_DIR/proving_key.json"

echo ""
echo "Trusted setup complete:"
echo "  Proving key:      $ZKEY_FINAL"
echo "  Verification key: $VK"
echo ""
echo "IMPORTANT: For mainnet, run a proper multi-party ceremony."
echo "See: https://github.com/iden3/snarkjs#7-prepare-phase-2"

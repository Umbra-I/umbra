#!/bin/bash
set -e

CIRCUIT_DIR="$(dirname "$0")/../circuits"
BUILD_DIR="$CIRCUIT_DIR/build"

mkdir -p "$BUILD_DIR"

echo "Compiling ShieldedTransfer circuit..."
circom "$CIRCUIT_DIR/transfer.circom" \
  --r1cs \
  --wasm \
  --sym \
  --output "$BUILD_DIR"

echo "Circuit compiled:"
echo "  R1CS: $BUILD_DIR/transfer.r1cs"
echo "  WASM: $BUILD_DIR/transfer_js/transfer.wasm"
echo "  SYM:  $BUILD_DIR/transfer.sym"
echo ""
echo "Constraint count:"
snarkjs r1cs info "$BUILD_DIR/transfer.r1cs"

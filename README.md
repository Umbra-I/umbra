<p align="center">
  <img src="frontend/public/logo.svg" alt="Umbra Logo" width="160"/>
</p>

# Umbra

**Zero-Knowledge Private Payments on Stellar**

Umbra is a Zcash-inspired shielded payment protocol built on Stellar/Soroban. It uses zero-knowledge proofs to completely decouple the sender, receiver, and amount from any on-chain record — achieving cryptographic financial privacy on a public blockchain.

The name comes from astronomy: the **umbra** is the darkest core of an eclipse shadow, where no light escapes. That is exactly what Umbra does to transaction data.

---

## How It Works

| Step | What happens |
|------|-------------|
| **Shield** | Deposit USDC into the pool. A cryptographic commitment is stored on-chain — no address, no amount visible. You receive a private note (your receipt). |
| **Transfer** | Generate a ZK proof locally in your browser. The proof asserts ownership without revealing which deposit you own. The pool swaps commitments with zero on-chain link. |
| **Unshield** | Redeem your note for USDC. A nullifier prevents double-spend. The recipient address has no traceable connection to the original depositor. |

---

## Architecture

```
umbra/
├── circuits/          Circom ZK circuits
│   ├── poseidon.circom    ZK-friendly hash (BN254 field)
│   ├── merkle.circom      Merkle inclusion proof
│   ├── commitment.circom  Note + nullifier derivation
│   └── transfer.circom    Main shielded transfer circuit
│
├── contracts/         Soroban smart contracts (Rust → WASM)
│   ├── verifier/          Groth16 proof verifier (BN254)
│   ├── commitment_tree/   Incremental Merkle tree (depth 20)
│   ├── nullifier_set/     Double-spend prevention registry
│   └── shielded_pool/     Main orchestrator contract
│
├── backend/           Node.js off-chain services
│   ├── src/merkle/        Off-chain Merkle tree mirror
│   ├── src/indexer/       Stellar event watcher
│   └── src/api/           REST + WebSocket API
│
├── frontend/          React wallet UI (Vite + TypeScript)
│   ├── src/pages/         Dashboard, Shield, Transfer, Unshield
│   ├── src/hooks/         Wallet, proof generation, Merkle tree
│   ├── src/components/    Logo, NoteCard, WalletButton
│   └── src/utils/         Note creation, encoding, localStorage
│
└── scripts/           Circuit compilation + trusted setup
```

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| ZK Circuits | Circom 2.0 |
| Proof System | Groth16 (BN254 curve) |
| Hash Function | Poseidon (ZK-friendly, ~220 constraints) |
| Smart Contracts | Rust + Soroban (Stellar) |
| Proof Verification | On-chain Groth16 verifier |
| Backend | Node.js + TypeScript + Express |
| Frontend | React + TypeScript + Vite |
| Wallet | Freighter |
| Stablecoin | USDC on Stellar |

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Compile ZK circuits (requires circom CLI)
npm run circuit:compile

# 3. Trusted setup — local dev only
#    (production requires a multi-party ceremony)
npm run circuit:setup

# 4. Build Soroban contracts
npm run contracts:build

# 5. Start backend (Merkle indexer + API on :3001)
npm run backend:dev

# 6. Start frontend (wallet UI on :5173)
npm run frontend:dev
```

---

## Privacy Guarantees

- **Sender unlinkability** — no on-chain connection between depositor and recipient address
- **Amount hiding** — note values are hidden inside ZK commitments
- **Nullifier scheme** — double-spend prevention without revealing which note was spent
- **Local proof generation** — private witness never leaves the user's browser
- **Merkle anonymity set** — sender hides among all pool depositors (up to 2²⁰ ≈ 1 million)

---

## Production Gaps (testnet only)

- `contracts/verifier` — BN254 pairing check is a placeholder; needs `ark-groth16` wired in
- `contracts/commitment_tree` — SHA-256 placeholder must be replaced with on-chain Poseidon matching circuit constants
- Trusted setup requires a multi-party ceremony before mainnet

---

## License

MIT

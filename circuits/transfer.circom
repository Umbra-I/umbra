pragma circom 2.0.0;

include "./poseidon.circom";
include "./merkle.circom";
include "./commitment.circom";

// ============================================================
// MAIN ZK CIRCUIT — ShieldedTransfer
// ============================================================
//
// Proves in zero knowledge:
//   1. Prover owns a valid unspent note in the Merkle tree
//   2. Nullifier is correctly derived (prevents double spend)
//   3. Output commitment is correctly formed for recipient
//   4. Input amount = Output amount + fee (no money creation)
//
// Private inputs (never revealed):
//   - input note: amount, rho, r (randomness)
//   - spending_key
//   - merkle path to input commitment
//   - output: recipient_amount, recipient_rho, recipient_r
//
// Public inputs (visible on-chain):
//   - merkle_root (current tree state)
//   - nullifier (marks input note as spent)
//   - output_commitment (new note for recipient)
//   - fee
// ============================================================

template ShieldedTransfer(levels) {
    // ── Private inputs ──────────────────────────────────────
    signal input in_amount;
    signal input in_rho;
    signal input in_r;
    signal input spending_key;
    signal input path_elements[levels];
    signal input path_indices[levels];

    signal input out_amount;
    signal input out_rho;
    signal input out_r;

    // ── Public inputs ────────────────────────────────────────
    signal input merkle_root;
    signal input nullifier;
    signal input output_commitment;
    signal input fee;

    // ── Step 1: Recompute input commitment ───────────────────
    component in_commit = NoteCommitment();
    in_commit.amount <== in_amount;
    in_commit.rho    <== in_rho;
    in_commit.r      <== in_r;
    // in_commit.commitment is the leaf

    // ── Step 2: Prove commitment exists in Merkle tree ───────
    component merkle = MerkleProof(levels);
    merkle.leaf <== in_commit.commitment;
    merkle.root <== merkle_root;
    for (var i = 0; i < levels; i++) {
        merkle.pathElements[i] <== path_elements[i];
        merkle.pathIndices[i]  <== path_indices[i];
    }

    // ── Step 3: Verify nullifier is correctly derived ────────
    component null_derive = NullifierDerive();
    null_derive.spending_key <== spending_key;
    null_derive.rho          <== in_rho;
    nullifier === null_derive.nullifier;

    // ── Step 4: Verify output commitment is well-formed ──────
    component out_commit = NoteCommitment();
    out_commit.amount <== out_amount;
    out_commit.rho    <== out_rho;
    out_commit.r      <== out_r;
    output_commitment === out_commit.commitment;

    // ── Step 5: Balance check — no money creation ────────────
    // in_amount = out_amount + fee
    in_amount === out_amount + fee;
}

// ── Shield circuit (transparent → shielded) ─────────────────
// Simpler: just proves commitment is correctly formed
template Shield() {
    signal input amount;
    signal input rho;
    signal input r;

    signal output commitment;

    component c = NoteCommitment();
    c.amount <== amount;
    c.rho    <== rho;
    c.r      <== r;

    commitment <== c.commitment;
}

// ── Unshield circuit (shielded → transparent) ───────────────
// Proves note ownership + reveals recipient address
template Unshield(levels) {
    // Private
    signal input amount;
    signal input rho;
    signal input r;
    signal input spending_key;
    signal input path_elements[levels];
    signal input path_indices[levels];

    // Public
    signal input merkle_root;
    signal input nullifier;
    signal input recipient;   // recipient address (revealed)
    signal input pub_amount;  // amount (revealed for unshield)

    // Verify note
    component in_commit = NoteCommitment();
    in_commit.amount <== amount;
    in_commit.rho    <== rho;
    in_commit.r      <== r;

    component merkle = MerkleProof(levels);
    merkle.leaf <== in_commit.commitment;
    merkle.root <== merkle_root;
    for (var i = 0; i < levels; i++) {
        merkle.pathElements[i] <== path_elements[i];
        merkle.pathIndices[i]  <== path_indices[i];
    }

    component null_derive = NullifierDerive();
    null_derive.spending_key <== spending_key;
    null_derive.rho          <== rho;
    nullifier === null_derive.nullifier;

    // Revealed amount must match private amount
    pub_amount === amount;
}

// Entry point — 20 levels = 2^20 = ~1M possible deposits
component main {
    public [merkle_root, nullifier, output_commitment, fee]
} = ShieldedTransfer(20);

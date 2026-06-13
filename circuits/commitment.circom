pragma circom 2.0.0;

include "./poseidon.circom";

// Note commitment scheme
// commitment = Poseidon(amount, rho, r)
// Hiding:  given commitment, cannot learn amount, rho, or r
// Binding: cannot find two different inputs with same commitment

template NoteCommitment() {
    signal input amount;   // payment amount (private)
    signal input rho;      // nullifier seed (private, random)
    signal input r;        // randomness trapdoor (private, random)

    signal output commitment; // published on-chain

    component hasher = Poseidon3();
    hasher.in[0] <== amount;
    hasher.in[1] <== rho;
    hasher.in[2] <== r;

    commitment <== hasher.out;
}

// Nullifier derivation
// nullifier = Poseidon(spending_key, rho)
// Unique per note, cannot be linked back to commitment
// Prevents double-spend without revealing which note was spent

template NullifierDerive() {
    signal input spending_key; // private key (private)
    signal input rho;          // nullifier seed from note (private)

    signal output nullifier;   // published on-chain when spending

    component hasher = Poseidon2();
    hasher.in[0] <== spending_key;
    hasher.in[1] <== rho;

    nullifier <== hasher.out;
}

// Value commitment — hides the amount but allows balance checking
// Uses additive homomorphism: commit(a) + commit(b) = commit(a+b)
template ValueCommitment() {
    signal input amount;
    signal input r; // blinding factor

    signal output commitment;

    // Simplified: in production use Pedersen commitment over Jubjub curve
    component hasher = Poseidon2();
    hasher.in[0] <== amount;
    hasher.in[1] <== r;

    commitment <== hasher.out;
}

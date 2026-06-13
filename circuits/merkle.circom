pragma circom 2.0.0;

include "./poseidon.circom";

// Merkle tree inclusion proof
// Proves a leaf exists at some position in the tree
// WITHOUT revealing which leaf (the position is private)

template MerkleProof(levels) {
    // Private inputs
    signal input leaf;           // the commitment we're proving exists
    signal input pathElements[levels];  // sibling nodes along the path
    signal input pathIndices[levels];   // 0 = left, 1 = right at each level

    // Public input
    signal input root;           // the tree root (publicly known)

    // Internal nodes computed bottom-up
    signal nodes[levels + 1];
    nodes[0] <== leaf;

    component hashers[levels];
    component selectors[levels];

    for (var i = 0; i < levels; i++) {
        // pathIndices[i] must be 0 or 1
        pathIndices[i] * (1 - pathIndices[i]) === 0;

        hashers[i] = Poseidon2();
        selectors[i] = DualMux();

        selectors[i].in[0] <== nodes[i];
        selectors[i].in[1] <== pathElements[i];
        selectors[i].s <== pathIndices[i];

        hashers[i].in[0] <== selectors[i].out[0];
        hashers[i].in[1] <== selectors[i].out[1];

        nodes[i + 1] <== hashers[i].out;
    }

    // The computed root must match the public root
    root === nodes[levels];
}

// Selects between two inputs based on selector bit
// s=0: out = [in[0], in[1]]
// s=1: out = [in[1], in[0]]
template DualMux() {
    signal input in[2];
    signal input s;
    signal output out[2];

    s * (1 - s) === 0; // enforce binary

    out[0] <== (in[1] - in[0]) * s + in[0];
    out[1] <== (in[0] - in[1]) * s + in[1];
}

import { buildPoseidon } from "circomlibjs";

// Off-chain Merkle tree — mirrors the on-chain CommitmentTree contract.
// The backend maintains the full tree so the frontend can request
// Merkle paths for any commitment.

export const TREE_DEPTH = 20;

export interface MerkleProof {
  pathElements: bigint[];
  pathIndices:  number[];
  root:         bigint;
  leaf:         bigint;
}

export class MerkleTree {
  private depth:   number;
  private zeros:   bigint[];
  private layers:  Map<number, Map<number, bigint>>;
  private nextIdx: number;
  private poseidon: any;

  constructor(depth: number = TREE_DEPTH) {
    this.depth   = depth;
    this.zeros   = [];
    this.layers  = new Map();
    this.nextIdx = 0;
    this.poseidon = null;

    for (let i = 0; i <= depth; i++) {
      this.layers.set(i, new Map());
    }
  }

  async init(): Promise<void> {
    this.poseidon = await buildPoseidon();
    this.computeZeros();
  }

  private computeZeros(): void {
    this.zeros.push(0n);
    for (let i = 1; i <= this.depth; i++) {
      const prev = this.zeros[i - 1];
      this.zeros.push(this.hash(prev, prev));
    }
  }

  hash(a: bigint, b: bigint): bigint {
    const result = this.poseidon([a, b]);
    return this.poseidon.F.toObject(result);
  }

  // Insert a new leaf and return the new root
  insert(commitment: bigint): bigint {
    let idx   = this.nextIdx;
    let current = commitment;

    this.layers.get(0)!.set(idx, current);

    for (let level = 0; level < this.depth; level++) {
      const isLeft = idx % 2 === 0;
      const sibling = isLeft
        ? (this.layers.get(level)!.get(idx + 1) ?? this.zeros[level])
        : (this.layers.get(level)!.get(idx - 1) ?? this.zeros[level]);

      const left  = isLeft ? current : sibling;
      const right = isLeft ? sibling : current;

      current = this.hash(left, right);
      idx = Math.floor(idx / 2);
      this.layers.get(level + 1)!.set(idx, current);
    }

    this.nextIdx++;
    return current; // new root
  }

  // Generate Merkle proof for a leaf at given index
  getProof(leafIndex: number): MerkleProof {
    const pathElements: bigint[] = [];
    const pathIndices:  number[] = [];

    let idx = leafIndex;
    for (let level = 0; level < this.depth; level++) {
      const isLeft  = idx % 2 === 0;
      const siblingIdx = isLeft ? idx + 1 : idx - 1;
      const sibling = this.layers.get(level)!.get(siblingIdx) ?? this.zeros[level];

      pathElements.push(sibling);
      pathIndices.push(isLeft ? 0 : 1);
      idx = Math.floor(idx / 2);
    }

    const root = this.getRoot();
    const leaf = this.layers.get(0)!.get(leafIndex)!;

    return { pathElements, pathIndices, root, leaf };
  }

  getRoot(): bigint {
    const rootLayer = this.layers.get(this.depth)!;
    if (rootLayer.size === 0) return this.zeros[this.depth];
    return rootLayer.get(0)!;
  }

  getNextIndex(): number {
    return this.nextIdx;
  }

  // Find the index of a commitment (linear scan — optimize with a map for prod)
  findLeaf(commitment: bigint): number | null {
    const leafLayer = this.layers.get(0)!;
    for (const [idx, val] of leafLayer.entries()) {
      if (val === commitment) return idx;
    }
    return null;
  }

  // Serialize for persistence
  serialize(): object {
    const layersObj: Record<number, Record<number, string>> = {};
    for (const [level, nodes] of this.layers.entries()) {
      layersObj[level] = {};
      for (const [idx, val] of nodes.entries()) {
        layersObj[level][idx] = val.toString();
      }
    }
    return {
      depth:   this.depth,
      nextIdx: this.nextIdx,
      layers:  layersObj,
    };
  }

  // Restore from serialized state
  static async fromSerialized(data: any): Promise<MerkleTree> {
    const tree = new MerkleTree(data.depth);
    await tree.init();
    tree.nextIdx = data.nextIdx;
    for (const [levelStr, nodes] of Object.entries(data.layers)) {
      const level = parseInt(levelStr);
      for (const [idxStr, val] of Object.entries(nodes as any)) {
        tree.layers.get(level)!.set(parseInt(idxStr), BigInt(val as string));
      }
    }
    return tree;
  }
}

import { Router, Request, Response } from "express";
import { MerkleTree } from "../merkle/MerkleTree";
import { NoteIndexer } from "../indexer/NoteIndexer";

export function createRouter(tree: MerkleTree, indexer: NoteIndexer): Router {
  const router = Router();

  // ── GET /api/tree/root ───────────────────────────────────
  // Current Merkle root
  router.get("/tree/root", (_req: Request, res: Response) => {
    res.json({ root: tree.getRoot().toString() });
  });

  // ── GET /api/tree/next-index ─────────────────────────────
  // Next available leaf index
  router.get("/tree/next-index", (_req: Request, res: Response) => {
    res.json({ nextIndex: tree.getNextIndex() });
  });

  // ── GET /api/tree/proof/:commitment ──────────────────────
  // Merkle proof for a commitment (needed to generate ZK proof)
  router.get("/tree/proof/:commitment", (req: Request, res: Response) => {
    const { commitment } = req.params;

    let commitmentBig: bigint;
    try {
      commitmentBig = BigInt(commitment);
    } catch {
      return res.status(400).json({ error: "Invalid commitment format" });
    }

    const leafIndex = tree.findLeaf(commitmentBig);
    if (leafIndex === null) {
      return res.status(404).json({ error: "Commitment not found in tree" });
    }

    const proof = tree.getProof(leafIndex);

    res.json({
      leafIndex,
      root:         proof.root.toString(),
      leaf:         proof.leaf.toString(),
      pathElements: proof.pathElements.map(e => e.toString()),
      pathIndices:  proof.pathIndices,
    });
  });

  // ── GET /api/tree/proof/index/:index ─────────────────────
  // Merkle proof by leaf index directly
  router.get("/tree/proof/index/:index", (req: Request, res: Response) => {
    const index = parseInt(req.params.index);
    if (isNaN(index) || index < 0) {
      return res.status(400).json({ error: "Invalid index" });
    }
    if (index >= tree.getNextIndex()) {
      return res.status(404).json({ error: "Index not yet inserted" });
    }

    const proof = tree.getProof(index);
    res.json({
      leafIndex:    index,
      root:         proof.root.toString(),
      leaf:         proof.leaf.toString(),
      pathElements: proof.pathElements.map(e => e.toString()),
      pathIndices:  proof.pathIndices,
    });
  });

  // ── GET /api/status ──────────────────────────────────────
  // Health check + sync status
  router.get("/status", (_req: Request, res: Response) => {
    res.json({
      status:      "ok",
      lastLedger:  indexer.getLastLedger(),
      leafCount:   tree.getNextIndex(),
      currentRoot: tree.getRoot().toString(),
    });
  });

  return router;
}

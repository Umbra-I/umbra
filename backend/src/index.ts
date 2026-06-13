import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { WebSocketServer } from "ws";
import { createServer } from "http";
import { MerkleTree } from "./merkle/MerkleTree";
import { NoteIndexer } from "./indexer/NoteIndexer";
import { createRouter } from "./api/routes";

dotenv.config();

const PORT             = parseInt(process.env.PORT ?? "3001");
const RPC_URL          = process.env.STELLAR_RPC_URL ?? "https://soroban-testnet.stellar.org";
const POOL_CONTRACT    = process.env.SHIELDED_POOL_CONTRACT_ID ?? "";

async function main() {
  // ── Initialize Merkle tree ───────────────────────────────
  const tree = new MerkleTree(20);
  await tree.init();
  console.log(`[Server] Merkle tree initialized. Empty root: ${tree.getRoot()}`);

  // ── Start chain indexer ──────────────────────────────────
  const indexer = new NoteIndexer(RPC_URL, POOL_CONTRACT, tree);
  if (POOL_CONTRACT) {
    indexer.start();
  } else {
    console.warn("[Server] SHIELDED_POOL_CONTRACT_ID not set — indexer disabled");
  }

  // ── Express app ──────────────────────────────────────────
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use("/api", createRouter(tree, indexer));

  const server = createServer(app);

  // ── WebSocket for real-time tree updates ─────────────────
  const wss = new WebSocketServer({ server });

  wss.on("connection", (ws) => {
    console.log("[WS] Client connected");

    // Send current state immediately on connect
    ws.send(JSON.stringify({
      type: "state",
      root:      tree.getRoot().toString(),
      leafCount: tree.getNextIndex(),
    }));

    // Forward new commitment events to connected clients
    const onShield = (event: any) => {
      ws.send(JSON.stringify({ type: "shield", ...event,
        commitment: event.commitment.toString(),
        newRoot:    event.newRoot.toString(),
        amount:     event.amount.toString(),
      }));
    };

    const onTransfer = (event: any) => {
      ws.send(JSON.stringify({ type: "transfer", ...event,
        commitment: event.commitment.toString(),
      }));
    };

    indexer.on("shield",   onShield);
    indexer.on("transfer", onTransfer);

    ws.on("close", () => {
      indexer.off("shield",   onShield);
      indexer.off("transfer", onTransfer);
      console.log("[WS] Client disconnected");
    });
  });

  server.listen(PORT, () => {
    console.log(`[Server] Running on http://localhost:${PORT}`);
    console.log(`[Server] WebSocket on ws://localhost:${PORT}`);
  });
}

main().catch(console.error);

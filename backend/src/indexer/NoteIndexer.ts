import {
  SorobanRpc,
  xdr,
} from "@stellar/stellar-sdk";
import { MerkleTree } from "../merkle/MerkleTree";
import { EventEmitter } from "events";

// Watches the Stellar network for ShieldedPool events and
// keeps the local Merkle tree in sync.

export interface ShieldEvent {
  commitment:  bigint;
  amount:      bigint;
  newRoot:     bigint;
  ledgerSeq:   number;
  leafIndex:   number;
}

export class NoteIndexer extends EventEmitter {
  private rpc:          SorobanRpc.Server;
  private poolContract: string;
  private tree:         MerkleTree;
  private lastLedger:   number = 0;
  private polling:      NodeJS.Timeout | null = null;

  constructor(rpcUrl: string, poolContractId: string, tree: MerkleTree) {
    super();
    this.rpc          = new SorobanRpc.Server(rpcUrl);
    this.poolContract = poolContractId;
    this.tree         = tree;
  }

  // Start polling for new events every 6 seconds (one Stellar ledger)
  start(): void {
    this.polling = setInterval(() => this.poll(), 6000);
    this.poll(); // immediate first poll
    console.log(`[NoteIndexer] Started watching contract ${this.poolContract}`);
  }

  stop(): void {
    if (this.polling) clearInterval(this.polling);
  }

  private async poll(): Promise<void> {
    try {
      const latestLedger = await this.rpc.getLatestLedger();
      if (latestLedger.sequence <= this.lastLedger) return;

      // Fetch events from last processed ledger
      const response = await this.rpc.getEvents({
        startLedger: this.lastLedger + 1,
        filters: [
          {
            type: "contract",
            contractIds: [this.poolContract],
            topics: [["*"]], // all topics
          },
        ],
        limit: 100,
      });

      for (const event of response.events) {
        await this.processEvent(event, latestLedger.sequence);
      }

      this.lastLedger = latestLedger.sequence;
    } catch (err) {
      console.error("[NoteIndexer] Poll error:", err);
    }
  }

  private async processEvent(event: any, ledgerSeq: number): Promise<void> {
    try {
      const topic = event.topic?.[0]?.value?.();
      if (!topic) return;

      if (topic === "shield") {
        const [commitment, amount, _newRoot] = event.value.value();
        const commitmentBig = BigInt("0x" + commitment.toString("hex"));
        const amountBig     = BigInt(amount);

        const newRoot    = this.tree.insert(commitmentBig);
        const leafIndex  = this.tree.getNextIndex() - 1;

        const shieldEvent: ShieldEvent = {
          commitment: commitmentBig,
          amount:     amountBig,
          newRoot,
          ledgerSeq,
          leafIndex,
        };

        this.emit("shield", shieldEvent);
        console.log(`[NoteIndexer] New commitment at index ${leafIndex}, root: ${newRoot}`);
      }

      if (topic === "transfer") {
        const [_nullifier, outputCommitment, _newRoot] = event.value.value();
        const commitmentBig = BigInt("0x" + outputCommitment.toString("hex"));
        this.tree.insert(commitmentBig);
        this.emit("transfer", { commitment: commitmentBig, ledgerSeq });
      }
    } catch (err) {
      console.error("[NoteIndexer] Event processing error:", err);
    }
  }

  getTree(): MerkleTree {
    return this.tree;
  }

  getLastLedger(): number {
    return this.lastLedger;
  }
}

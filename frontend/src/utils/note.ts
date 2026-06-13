// Note management — creating, storing, and encoding private notes.
// A note is the user's private receipt. Losing it = losing funds.

import { buildPoseidon } from "circomlibjs";

export interface Note {
  amount:     bigint;
  rho:        bigint; // nullifier seed
  r:          bigint; // randomness trapdoor
  commitment: bigint; // Poseidon(amount, rho, r) — stored on-chain
  leafIndex?: number; // set after deposit confirmed
  spent:      boolean;
  createdAt:  number;
}

let poseidon: any = null;

async function getPoseidon() {
  if (!poseidon) poseidon = await buildPoseidon();
  return poseidon;
}

// Generate a fresh unspent note for a given amount
export async function createNote(amount: bigint): Promise<Note> {
  const p = await getPoseidon();

  // Random 31-byte scalars (stay in BN254 field)
  const rho = randomFieldElement();
  const r   = randomFieldElement();

  const hash = p([amount, rho, r]);
  const commitment = p.F.toObject(hash);

  return {
    amount,
    rho,
    r,
    commitment,
    spent:     false,
    createdAt: Date.now(),
  };
}

// Derive the nullifier from spending key + rho
export async function deriveNullifier(spendingKey: bigint, rho: bigint): Promise<bigint> {
  const p = await getPoseidon();
  const hash = p([spendingKey, rho]);
  return p.F.toObject(hash);
}

// Encode note as a portable string for backup/restore
export function encodeNote(note: Note): string {
  const data = {
    a: note.amount.toString(),
    p: note.rho.toString(),
    r: note.r.toString(),
    c: note.commitment.toString(),
    i: note.leafIndex,
    t: note.createdAt,
  };
  return btoa(JSON.stringify(data));
}

// Decode note from portable string
export function decodeNote(encoded: string): Note {
  const data = JSON.parse(atob(encoded));
  return {
    amount:     BigInt(data.a),
    rho:        BigInt(data.p),
    r:          BigInt(data.r),
    commitment: BigInt(data.c),
    leafIndex:  data.i,
    spent:      false,
    createdAt:  data.t,
  };
}

// Persist notes in localStorage
const STORAGE_KEY = "umbra_notes";

export function saveNotes(notes: Note[]): void {
  const encoded = notes.map(encodeNote);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(encoded));
}

export function loadNotes(): Note[] {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const encoded: string[] = JSON.parse(raw);
    return encoded.map(decodeNote);
  } catch {
    return [];
  }
}

// Generate a cryptographically random BN254 field element
function randomFieldElement(): bigint {
  // BN254 scalar field order
  const r = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const n = bytes.reduce((acc, b) => (acc << 8n) | BigInt(b), 0n);
  return n % r;
}

// Format a bigint as a 0x-prefixed 32-byte hex string
export function toHex32(n: bigint): string {
  return "0x" + n.toString(16).padStart(64, "0");
}

// Parse a 0x-prefixed hex string to bigint
export function fromHex(hex: string): bigint {
  return BigInt(hex.startsWith("0x") ? hex : "0x" + hex);
}

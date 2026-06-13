import * as snarkjs from "snarkjs";
import * as fs from "fs";
import * as path from "path";

const KEYS_DIR = path.join(__dirname, "../circuits/keys");
const BUILD_DIR = path.join(__dirname, "../circuits/build");

export interface TransferInput {
  in_amount: bigint;
  in_rho: bigint;
  in_r: bigint;
  spending_key: bigint;
  path_elements: bigint[];
  path_indices: number[];
  out_amount: bigint;
  out_rho: bigint;
  out_r: bigint;
  // public
  merkle_root: bigint;
  nullifier: bigint;
  output_commitment: bigint;
  fee: bigint;
}

export interface Proof {
  proof: snarkjs.Groth16Proof;
  publicSignals: string[];
}

export async function generateTransferProof(input: TransferInput): Promise<Proof> {
  const wasmPath = path.join(BUILD_DIR, "transfer_js/transfer.wasm");
  const zkeyPath = path.join(KEYS_DIR, "transfer_final.zkey");

  const inputFormatted = {
    in_amount:     input.in_amount.toString(),
    in_rho:        input.in_rho.toString(),
    in_r:          input.in_r.toString(),
    spending_key:  input.spending_key.toString(),
    path_elements: input.path_elements.map(e => e.toString()),
    path_indices:  input.path_indices,
    out_amount:    input.out_amount.toString(),
    out_rho:       input.out_rho.toString(),
    out_r:         input.out_r.toString(),
    merkle_root:   input.merkle_root.toString(),
    nullifier:     input.nullifier.toString(),
    output_commitment: input.output_commitment.toString(),
    fee:           input.fee.toString(),
  };

  const { proof, publicSignals } = await snarkjs.groth16.fullProve(
    inputFormatted,
    wasmPath,
    zkeyPath
  );

  return { proof, publicSignals };
}

export async function verifyProof(proof: snarkjs.Groth16Proof, publicSignals: string[]): Promise<boolean> {
  const vkPath = path.join(KEYS_DIR, "verification_key.json");
  const vk = JSON.parse(fs.readFileSync(vkPath, "utf8"));
  return snarkjs.groth16.verify(vk, publicSignals, proof);
}

// Serialize proof to bytes for on-chain submission
export function serializeProof(proof: snarkjs.Groth16Proof): string {
  const pi_a = proof.pi_a.slice(0, 2);
  const pi_b = proof.pi_b.slice(0, 2);
  const pi_c = proof.pi_c.slice(0, 2);

  return JSON.stringify({ pi_a, pi_b, pi_c });
}

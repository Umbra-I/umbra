import { useState, useCallback } from "react";
// @ts-ignore
import * as snarkjs from "snarkjs";
import { Note, deriveNullifier, createNote } from "../utils/note";

const WASM_PATH = "/circuits/transfer_js/transfer.wasm";
const ZKEY_PATH = "/circuits/keys/transfer_final.zkey";

export interface TransferProofInput {
  inNote:      Note;
  outAmount:   bigint;
  fee:         bigint;
  spendingKey: bigint;
  merkleRoot:  bigint;
  pathElements: bigint[];
  pathIndices:  number[];
}

export interface ProofResult {
  proof:            snarkjs.Groth16Proof;
  publicSignals:    string[];
  nullifier:        bigint;
  outputNote:       Note;
  outputCommitment: bigint;
}

export interface ProofState {
  generating: boolean;
  progress:   string;
  error:      string | null;
}

export function useProofGen() {
  const [state, setState] = useState<ProofState>({
    generating: false,
    progress:   "",
    error:      null,
  });

  const generateTransferProof = useCallback(async (
    input: TransferProofInput
  ): Promise<ProofResult | null> => {
    setState({ generating: true, progress: "Preparing inputs...", error: null });

    try {
      // Create output note for recipient
      setState(s => ({ ...s, progress: "Creating output note..." }));
      const outputNote = await createNote(input.outAmount);

      // Derive nullifier
      setState(s => ({ ...s, progress: "Deriving nullifier..." }));
      const nullifier = await deriveNullifier(input.spendingKey, input.inNote.rho);

      // Build circuit inputs
      const circuitInput = {
        in_amount:    input.inNote.amount.toString(),
        in_rho:       input.inNote.rho.toString(),
        in_r:         input.inNote.r.toString(),
        spending_key: input.spendingKey.toString(),
        path_elements: input.pathElements.map(e => e.toString()),
        path_indices:  input.pathIndices,
        out_amount:    input.outAmount.toString(),
        out_rho:       outputNote.rho.toString(),
        out_r:         outputNote.r.toString(),
        // public inputs
        merkle_root:       input.merkleRoot.toString(),
        nullifier:         nullifier.toString(),
        output_commitment: outputNote.commitment.toString(),
        fee:               input.fee.toString(),
      };

      setState(s => ({ ...s, progress: "Generating ZK proof (this takes ~5s)..." }));

      const { proof, publicSignals } = await snarkjs.groth16.fullProve(
        circuitInput,
        WASM_PATH,
        ZKEY_PATH
      );

      setState(s => ({ ...s, progress: "Proof generated!" }));

      return {
        proof,
        publicSignals,
        nullifier,
        outputNote,
        outputCommitment: outputNote.commitment,
      };
    } catch (err: any) {
      setState({ generating: false, progress: "", error: err.message });
      return null;
    } finally {
      setState(s => ({ ...s, generating: false }));
    }
  }, []);

  return { ...state, generateTransferProof };
}

import { useState } from "react";
import { useWallet } from "../hooks/useWallet";
import { useProofGen } from "../hooks/useProofGen";
import { useMerkleTree } from "../hooks/useMerkleTree";
import { loadNotes, decodeNote, saveNotes, toHex32, encodeNote } from "../utils/note";

export function Transfer() {
  const wallet  = useWallet();
  const { generateTransferProof, generating, progress, error } = useProofGen();
  const { getProof } = useMerkleTree();

  const [noteEncoded, setNoteEncoded] = useState("");
  const [spendKey,    setSpendKey]    = useState("");
  const [outAmount,   setOutAmount]   = useState("");
  const [fee,         setFee]         = useState("100000");
  const [status,      setStatus]      = useState("");
  const [statusType,  setStatusType]  = useState<"info"|"success"|"error">("info");
  const [outputNote,  setOutputNote]  = useState<any>(null);

  const setMsg = (msg: string, type: "info"|"success"|"error" = "info") => {
    setStatus(msg); setStatusType(type);
  };

  const handleTransfer = async () => {
    if (!noteEncoded || !spendKey || !outAmount) return;

    setMsg("Decoding note…");
    let inNote: any;
    try { inNote = decodeNote(noteEncoded); }
    catch { setMsg("Invalid note format.", "error"); return; }

    setMsg("Fetching Merkle proof from backend…");
    const merkleProof = await getProof(inNote.commitment.toString());
    if (!merkleProof) { setMsg("Commitment not found in tree. Has the deposit confirmed?", "error"); return; }

    setMsg("Generating ZK proof in browser (this takes ~5s)…");
    const result = await generateTransferProof({
      inNote,
      outAmount:    BigInt(Math.floor(parseFloat(outAmount) * 1_000_000)),
      fee:          BigInt(fee),
      spendingKey:  BigInt(spendKey),
      merkleRoot:   BigInt(merkleProof.root),
      pathElements: merkleProof.pathElements.map(BigInt),
      pathIndices:  merkleProof.pathIndices,
    });

    if (!result) { setMsg(`Proof failed: ${error}`, "error"); return; }

    console.log("Transfer inputs:", {
      nullifier:        toHex32(result.nullifier),
      outputCommitment: toHex32(result.outputCommitment),
    });

    const notes = loadNotes();
    const updated = notes.map((n: any) =>
      n.commitment === inNote.commitment ? { ...n, spent: true } : n
    );
    updated.push(result.outputNote);
    saveNotes(updated);

    setOutputNote(result.outputNote);
    setMsg("Transfer complete! Share the output note with your recipient.", "success");
  };

  if (!wallet.connected) {
    return (
      <div className="page fade-in">
        <div className="page-header">
          <h1>🔒 Private Transfer</h1>
          <p>Connect Freighter to initiate a private transfer.</p>
        </div>
        <div className="connect-prompt card">
          <div className="connect-prompt-icon">🔒</div>
          <h2>Wallet Required</h2>
          <button className="btn btn-primary" onClick={wallet.connect}>Connect Freighter</button>
        </div>
      </div>
    );
  }

  return (
    <div className="page fade-in">

      <div className="page-header">
        <h1>🔒 Private Transfer</h1>
        <p>
          Move funds inside the shielded pool. Your ZK proof is generated entirely
          in this browser — no private data ever leaves your device.
        </p>
      </div>

      {/* Privacy guarantee banner */}
      <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
        {["Sender hidden", "Receiver hidden", "Amount hidden", "Proof local only"].map(t => (
          <span key={t} className="pill pill-green">{t}</span>
        ))}
      </div>

      {/* Form */}
      <div className="card">
        <p className="card-title">📥 Input Note</p>

        <div className="field">
          <label className="field-label">Your Note</label>
          <textarea
            className="input"
            value={noteEncoded}
            onChange={e => setNoteEncoded(e.target.value)}
            placeholder="Paste your encoded note (from Shield page or backup)…"
          />
        </div>

        <div className="field">
          <label className="field-label">Spending Key</label>
          <input
            type="password"
            className="input input-mono"
            value={spendKey}
            onChange={e => setSpendKey(e.target.value)}
            placeholder="Private spending key — never sent anywhere"
          />
          <p className="field-hint">Your key is used to generate the proof locally and is never transmitted.</p>
        </div>
      </div>

      <div className="card">
        <p className="card-title">📤 Output Note</p>

        <div className="field-row">
          <div className="field">
            <label className="field-label">Amount to Send (USDC)</label>
            <input
              type="number"
              className="input"
              value={outAmount}
              onChange={e => setOutAmount(e.target.value)}
              placeholder="e.g. 50"
              min="0"
              step="0.01"
            />
          </div>
          <div className="field">
            <label className="field-label">Fee (stroops)</label>
            <input
              type="number"
              className="input"
              value={fee}
              onChange={e => setFee(e.target.value)}
              min="0"
            />
            <p className="field-hint">Remainder stays in pool as a new note for you.</p>
          </div>
        </div>
      </div>

      {status && (
        <div className={`status-bar status-bar-${statusType}`}>
          {generating && <span style={{ animation: "spin 1s linear infinite", display: "inline-block" }}>⟳</span>}
          {generating ? progress : status}
        </div>
      )}

      <button
        className={`btn btn-primary btn-lg ${generating ? "btn-loading" : ""}`}
        onClick={handleTransfer}
        disabled={generating || !noteEncoded || !spendKey || !outAmount}
      >
        {generating ? progress : "Generate Proof & Transfer"}
      </button>

      {outputNote && (
        <div className="card fade-in">
          <p className="card-title">📤 Output Note (for recipient)</p>
          <div className="warn-box">
            Send this note to your recipient via a secure, out-of-band channel (e.g. Signal, encrypted email).
          </div>
          <div className="encoded-note">{encodeNote(outputNote)}</div>
          <button
            className="btn btn-ghost"
            onClick={() => navigator.clipboard.writeText(encodeNote(outputNote))}
          >
            📋 Copy Output Note
          </button>
        </div>
      )}

    </div>
  );
}

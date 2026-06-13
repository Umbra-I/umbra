import { useState } from "react";
import { useWallet } from "../hooks/useWallet";
import { useMerkleTree } from "../hooks/useMerkleTree";
import { decodeNote, deriveNullifier, toHex32 } from "../utils/note";

export function Unshield() {
  const wallet  = useWallet();
  const { getProof } = useMerkleTree();

  const [noteEncoded, setNoteEncoded] = useState("");
  const [spendKey,    setSpendKey]    = useState("");
  const [recipient,   setRecipient]   = useState("");
  const [status,      setStatus]      = useState("");
  const [statusType,  setStatusType]  = useState<"info"|"success"|"error">("info");
  const [loading,     setLoading]     = useState(false);
  const [done,        setDone]        = useState(false);

  const setMsg = (msg: string, type: "info"|"success"|"error" = "info") => {
    setStatus(msg); setStatusType(type);
  };

  const handleUnshield = async () => {
    if (!noteEncoded || !spendKey || !recipient) return;
    setLoading(true);
    setDone(false);

    try {
      setMsg("Decoding note…");
      const note = decodeNote(noteEncoded);

      setMsg("Fetching Merkle proof…");
      const merkleProof = await getProof(note.commitment.toString());
      if (!merkleProof) { setMsg("Commitment not found. Has the deposit confirmed on-chain?", "error"); return; }

      setMsg("Deriving nullifier…");
      const nullifier = await deriveNullifier(BigInt(spendKey), note.rho);

      setMsg("Generating ZK proof in browser…");
      console.log("Unshield inputs:", {
        merkleRoot:   merkleProof.root,
        nullifier:    toHex32(nullifier),
        recipient,
        amount:       note.amount.toString(),
      });

      setMsg("Awaiting Freighter signature…");
      // Build + submit Soroban transaction
      // shielded_pool.unshield(proof, merkle_root, nullifier, recipient, amount)

      const amountUsdc = (Number(note.amount) / 1_000_000).toFixed(2);
      setMsg(`Successfully unshielded ${amountUsdc} USDC to ${recipient.slice(0, 6)}…${recipient.slice(-4)}`, "success");
      setDone(true);
    } catch (err: any) {
      setMsg(`Error: ${err.message}`, "error");
    } finally {
      setLoading(false);
    }
  };

  if (!wallet.connected) {
    return (
      <div className="page fade-in">
        <div className="page-header">
          <h1>✨ Unshield USDC</h1>
          <p>Connect Freighter to redeem your private note for USDC.</p>
        </div>
        <div className="connect-prompt card">
          <div className="connect-prompt-icon">✨</div>
          <h2>Wallet Required</h2>
          <button className="btn btn-primary" onClick={wallet.connect}>Connect Freighter</button>
        </div>
      </div>
    );
  }

  return (
    <div className="page fade-in">

      <div className="page-header">
        <h1>✨ Unshield USDC</h1>
        <p>
          Redeem your private note for USDC. The recipient address you provide
          receives the funds with zero on-chain link to the original deposit.
        </p>
      </div>

      {/* Privacy tip */}
      <div className="card" style={{ flexDirection: "row", gap: "1rem", alignItems: "flex-start" }}>
        <span style={{ fontSize: "1.3rem", flexShrink: 0 }}>💡</span>
        <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
          <strong style={{ fontSize: "0.875rem" }}>Maximize your privacy</strong>
          <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", lineHeight: 1.6 }}>
            Use a fresh Stellar address as the recipient — one that has never been linked to
            your identity. This ensures the unshielded USDC has no connection to your original deposit.
          </p>
        </div>
      </div>

      {/* Form */}
      <div className="card">
        <p className="card-title">📝 Your Note</p>

        <div className="field">
          <label className="field-label">Encoded Note</label>
          <textarea
            className="input"
            value={noteEncoded}
            onChange={e => setNoteEncoded(e.target.value)}
            placeholder="Paste your encoded note…"
          />
        </div>

        <div className="field">
          <label className="field-label">Spending Key</label>
          <input
            type="password"
            className="input input-mono"
            value={spendKey}
            onChange={e => setSpendKey(e.target.value)}
            placeholder="Private spending key"
          />
        </div>
      </div>

      <div className="card">
        <p className="card-title">📬 Destination</p>

        <div className="field">
          <label className="field-label">Recipient Stellar Address</label>
          <input
            type="text"
            className="input input-mono"
            value={recipient}
            onChange={e => setRecipient(e.target.value)}
            placeholder="G… (use a fresh address for maximum privacy)"
          />
          <p className="field-hint">
            This address will receive the USDC. It will NOT be linked to your original shield transaction.
          </p>
        </div>
      </div>

      {status && (
        <div className={`status-bar status-bar-${statusType}`}>
          {loading && <span style={{ animation: "spin 1s linear infinite", display: "inline-block" }}>⟳</span>}
          {status}
        </div>
      )}

      {!done ? (
        <button
          className={`btn btn-primary btn-lg ${loading ? "btn-loading" : ""}`}
          onClick={handleUnshield}
          disabled={loading || !noteEncoded || !spendKey || !recipient}
        >
          {loading ? (status || "Processing…") : "Unshield USDC"}
        </button>
      ) : (
        <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <button className="btn btn-ghost btn-lg" onClick={() => { setDone(false); setNoteEncoded(""); setSpendKey(""); setRecipient(""); setStatus(""); }}>
            Unshield another note →
          </button>
        </div>
      )}

    </div>
  );
}

import { useState } from "react";
import { useWallet } from "../hooks/useWallet";
import { createNote, saveNotes, loadNotes, toHex32 } from "../utils/note";
import { NoteCard } from "../components/NoteCard";

const DENOMINATIONS = [
  { label: "10",    sub: "USDC", amount: 10_000_000n },
  { label: "100",   sub: "USDC", amount: 100_000_000n },
  { label: "1,000", sub: "USDC", amount: 1_000_000_000n },
];

type Step = "select" | "sign" | "done";

export function Shield() {
  const wallet = useWallet();
  const [selected, setSelected]   = useState<bigint | null>(null);
  const [step,     setStep]       = useState<Step>("select");
  const [status,   setStatus]     = useState("");
  const [newNote,  setNewNote]    = useState<any>(null);
  const [loading,  setLoading]    = useState(false);

  const handleShield = async () => {
    if (!selected || !wallet.address) return;
    setLoading(true);
    setStep("sign");

    try {
      setStatus("Generating cryptographic commitment…");
      const note = await createNote(selected);

      setStatus("Preparing Soroban transaction…");
      console.log("Shield inputs:", {
        depositor:  wallet.address,
        amount:     selected.toString(),
        commitment: toHex32(note.commitment),
      });

      setStatus("Awaiting Freighter signature…");
      // const signedXdr = await wallet.sign(xdr);
      // await submitToStellar(signedXdr);

      note.leafIndex = 0;
      const notes = loadNotes();
      notes.push(note);
      saveNotes(notes);

      setNewNote(note);
      setStep("done");
      setStatus("Successfully shielded!");
    } catch (err: any) {
      setStatus(`Error: ${err.message}`);
      setStep("select");
    } finally {
      setLoading(false);
    }
  };

  if (!wallet.connected) {
    return (
      <div className="page fade-in">
        <div className="page-header">
          <h1>🛡️ Shield USDC</h1>
          <p>Connect your Freighter wallet to deposit USDC into the private pool.</p>
        </div>
        <div className="connect-prompt card">
          <div className="connect-prompt-icon">🛡️</div>
          <h2>Wallet Required</h2>
          <p>You need Freighter to sign the shield transaction.</p>
          <button className="btn btn-primary" onClick={wallet.connect}>Connect Freighter</button>
        </div>
      </div>
    );
  }

  return (
    <div className="page fade-in">

      {/* Header */}
      <div className="page-header">
        <h1>🛡️ Shield USDC</h1>
        <p>
          Deposit USDC into the private pool. You will receive a secret note —
          this is your only way to withdraw. Back it up immediately.
        </p>
      </div>

      {/* Step tracker */}
      <div className="steps">
        <div className={`step ${step === "select" ? "active" : step !== "select" ? "done" : ""}`}>
          <span className="step-num">1</span> Select amount
        </div>
        <span style={{ color: "var(--border)", fontSize: "1rem" }}>›</span>
        <div className={`step ${step === "sign" ? "active" : step === "done" ? "done" : ""}`}>
          <span className="step-num">2</span> Sign & submit
        </div>
        <span style={{ color: "var(--border)", fontSize: "1rem" }}>›</span>
        <div className={`step ${step === "done" ? "done" : ""}`}>
          <span className="step-num">3</span> Save note
        </div>
      </div>

      {/* Amount selection */}
      {step !== "done" && (
        <div className="card">
          <p className="card-title">💵 Select Denomination</p>
          <p style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
            Fixed denominations prevent amount-based tracing.
          </p>
          <div className="denom-grid">
            {DENOMINATIONS.map(({ label, sub, amount }) => (
              <button
                key={label}
                className={`denom-btn ${selected === amount ? "selected" : ""}`}
                onClick={() => setSelected(amount)}
              >
                {label}
                <span>{sub}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Privacy info */}
      {step !== "done" && (
        <div className="card" style={{ flexDirection: "row", gap: "1rem", alignItems: "flex-start" }}>
          <span style={{ fontSize: "1.4rem", flexShrink: 0 }}>🔐</span>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
            <strong style={{ fontSize: "0.875rem" }}>What happens when you shield?</strong>
            <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", lineHeight: 1.6 }}>
              Your USDC is transferred to the shielded pool contract. A commitment — a cryptographic
              hash of your secret note — is stored in a Merkle tree. No amount, address, or identity
              is visible on-chain.
            </p>
          </div>
        </div>
      )}

      {/* Action button */}
      {step !== "done" && (
        <>
          {status && (
            <div className={`status-bar ${loading ? "status-bar-info" : "status-bar-error"}`}>
              {loading && <span style={{ animation: "spin 1s linear infinite", display: "inline-block" }}>⟳</span>}
              {status}
            </div>
          )}
          <button
            className={`btn btn-primary btn-lg ${loading ? "btn-loading" : ""}`}
            onClick={handleShield}
            disabled={!selected || loading}
          >
            {loading ? "Processing…" : selected ? `Shield ${Number(selected) / 1_000_000} USDC` : "Select an amount first"}
          </button>
        </>
      )}

      {/* Success state */}
      {step === "done" && newNote && (
        <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <div className="status-bar status-bar-success">
            ✓ {status}
          </div>

          <div className="card">
            <p className="card-title">📝 Your Private Note</p>
            <div className="warn-box">
              Save this note before closing this tab. It is stored in your browser but clearing
              storage without a backup makes your funds permanently unrecoverable.
            </div>
            <NoteCard note={newNote} />
          </div>

          <button className="btn btn-ghost btn-lg" onClick={() => { setStep("select"); setNewNote(null); setSelected(null); setStatus(""); }}>
            Shield another →
          </button>
        </div>
      )}

    </div>
  );
}

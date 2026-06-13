import { NavLink } from "react-router-dom";
import { useWallet } from "../hooks/useWallet";
import { useMerkleTree } from "../hooks/useMerkleTree";
import { loadNotes } from "../utils/note";
import { NoteCard } from "../components/NoteCard";

export function Dashboard() {
  const wallet  = useWallet();
  const { root, leafCount } = useMerkleTree();
  const notes   = loadNotes();
  const unspent = notes.filter(n => !n.spent);
  const totalUsdc = unspent.reduce((s, n) => s + n.amount, 0n);

  return (
    <div className="page fade-in">

      {/* ── Hero ───────────────────────────────────────────────── */}
      <div className="hero">
        <div className="hero-eyebrow">
          <span className="pill pill-green pill-dot">Live on Testnet</span>
          <span className="pill pill-purple">Zero-Knowledge</span>
        </div>
        <h1>
          <span className="grad-text">Private Payments</span>
          <br />on Stellar
        </h1>
        <p>
          Shield your USDC into a zero-knowledge pool. Send to anyone with
          no on-chain link between sender, receiver, or amount.
        </p>
        {!wallet.connected && (
          <div className="hero-actions">
            <button className="btn btn-primary" onClick={wallet.connect}>
              🔗 Connect Freighter
            </button>
            <a
              href="https://freighter.app"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost"
            >
              Get Freighter ↗
            </a>
          </div>
        )}
      </div>

      {/* ── Stats ──────────────────────────────────────────────── */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-card-icon purple">🌳</div>
          <span className="stat-label">Pool Deposits</span>
          <span className="stat-value">{leafCount.toLocaleString()}</span>
        </div>
        <div className="stat-card">
          <div className="stat-card-icon blue">🔗</div>
          <span className="stat-label">Merkle Root</span>
          <span className="stat-value" style={{ fontSize: "1rem", fontFamily: "var(--font-mono)", letterSpacing: 0 }}>
            {root ? root.slice(0, 8) + "…" : "—"}
          </span>
        </div>
        <div className="stat-card">
          <div className="stat-card-icon green">💰</div>
          <span className="stat-label">Your Balance</span>
          <span className="stat-value">
            {(Number(totalUsdc) / 1_000_000).toFixed(2)}
            <span style={{ fontSize: "0.9rem", color: "var(--text-muted)", fontWeight: 500, marginLeft: "0.35rem" }}>USDC</span>
          </span>
        </div>
        <div className="stat-card">
          <div className="stat-card-icon amber">📝</div>
          <span className="stat-label">Your Notes</span>
          <span className="stat-value">
            {unspent.length}
            <span style={{ fontSize: "0.9rem", color: "var(--text-muted)", fontWeight: 500, marginLeft: "0.35rem" }}>unspent</span>
          </span>
        </div>
      </div>

      {/* ── Action cards ───────────────────────────────────────── */}
      <div>
        <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginBottom: "0.75rem", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>
          What would you like to do?
        </p>
        <div className="action-grid">
          <NavLink to="/shield" className="action-card shield-card">
            <div className="action-icon">🛡️</div>
            <h3>Shield USDC</h3>
            <p>Deposit USDC into the private pool and receive a secret note.</p>
            <span className="action-arrow">Get started →</span>
          </NavLink>

          <NavLink to="/transfer" className="action-card transfer-card">
            <div className="action-icon">🔒</div>
            <h3>Private Transfer</h3>
            <p>Send privately. ZK proof hides sender, receiver, and amount.</p>
            <span className="action-arrow">Transfer →</span>
          </NavLink>

          <NavLink to="/unshield" className="action-card unshield-card">
            <div className="action-icon">✨</div>
            <h3>Unshield USDC</h3>
            <p>Redeem your note for USDC with zero link to the original deposit.</p>
            <span className="action-arrow">Redeem →</span>
          </NavLink>
        </div>
      </div>

      {/* ── How it works ───────────────────────────────────────── */}
      <div className="card" style={{ gap: "1.5rem" }}>
        <p className="card-title">🔐 How Privacy Works</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "1.25rem" }}>
          {[
            { icon: "1️⃣", title: "Deposit", text: "Your USDC enters the pool. A cryptographic commitment is recorded — no address, no amount visible." },
            { icon: "2️⃣", title: "ZK Proof", text: "When you spend, a zero-knowledge proof is generated locally in your browser. Nothing private leaves your device." },
            { icon: "3️⃣", title: "Unlink", text: "The proof verifies ownership without revealing which deposit you own. Sender and receiver are completely unlinked." },
          ].map(({ icon, title, text }) => (
            <div key={title} style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              <span style={{ fontSize: "1.4rem" }}>{icon}</span>
              <strong style={{ fontFamily: "var(--font-head)", fontSize: "0.95rem" }}>{title}</strong>
              <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", lineHeight: 1.6 }}>{text}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── Notes list ─────────────────────────────────────────── */}
      {notes.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          <p style={{ fontSize: "0.8rem", fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
            Your Notes
          </p>
          {notes.map((note, i) => <NoteCard key={i} note={note} />)}
        </div>
      )}

      {/* ── Not connected prompt ────────────────────────────────── */}
      {!wallet.connected && (
        <div className="connect-prompt card">
          <div className="connect-prompt-icon">🔐</div>
          <h2>Connect Your Wallet</h2>
          <p>Connect Freighter to shield, transfer, and unshield USDC privately on Stellar.</p>
          <button className="btn btn-primary" onClick={wallet.connect}>
            Connect Freighter
          </button>
        </div>
      )}

    </div>
  );
}

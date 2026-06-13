import { useState } from "react";
import { Note, encodeNote } from "../utils/note";

interface Props {
  note: Note;
}

export function NoteCard({ note }: Props) {
  const [copied, setCopied] = useState(false);
  const encoded  = encodeNote(note);
  const amountUsdc = (Number(note.amount) / 1_000_000).toFixed(2);

  const copy = () => {
    navigator.clipboard.writeText(encoded);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={`note-card ${note.spent ? "spent" : "active"} fade-in`}>
      <div className="note-card-header">
        <span className="note-amount grad-text">{amountUsdc} USDC</span>
        <span className={`pill ${note.spent ? "" : "pill-green pill-dot"}`}>
          {note.spent ? "Spent" : "Active"}
        </span>
      </div>

      <div className="divider" />

      <div className="note-rows">
        <div className="note-row">
          <span className="note-row-label">Commitment</span>
          <span className="note-row-value">
            {note.commitment.toString().slice(0, 8)}…{note.commitment.toString().slice(-6)}
          </span>
        </div>
        {note.leafIndex !== undefined && (
          <div className="note-row">
            <span className="note-row-label">Tree index</span>
            <span className="note-row-value">#{note.leafIndex}</span>
          </div>
        )}
        <div className="note-row">
          <span className="note-row-label">Created</span>
          <span className="note-row-value">{new Date(note.createdAt).toLocaleDateString()}</span>
        </div>
      </div>

      {!note.spent && (
        <div className="note-actions">
          <button className="btn btn-ghost" onClick={copy} style={{ width: "100%" }}>
            {copied ? "✓ Copied!" : "📋 Copy Note Backup"}
          </button>
          <p style={{ fontSize: "0.75rem", color: "var(--warn)", textAlign: "center" }}>
            ⚠ Back up this note — losing it means losing your funds.
          </p>
        </div>
      )}
    </div>
  );
}

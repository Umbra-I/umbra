import { useWallet } from "../hooks/useWallet";

export function WalletButton() {
  const { connected, address, connecting, error, connect, disconnect } = useWallet();

  if (error) {
    return (
      <div className="wallet-error">
        Freighter not found &mdash;{" "}
        <button className="btn btn-sm btn-ghost" onClick={connect}>Retry</button>
      </div>
    );
  }

  if (connected && address) {
    return (
      <div className="wallet-addr">
        <span className="wallet-addr-dot" />
        <span>{address.slice(0, 4)}…{address.slice(-4)}</span>
        <button
          className="btn btn-sm btn-ghost"
          style={{ padding: "0.2rem 0.6rem", fontSize: "0.72rem", marginLeft: "0.2rem" }}
          onClick={disconnect}
        >
          Disconnect
        </button>
      </div>
    );
  }

  return (
    <button
      className={`btn btn-primary${connecting ? " btn-loading" : ""}`}
      onClick={connect}
      disabled={connecting}
    >
      {!connecting && <span>🔗</span>}
      {connecting ? "Connecting…" : "Connect Freighter"}
    </button>
  );
}

import { useState, useEffect, useCallback } from "react";
// @ts-ignore — freighter-api types vary by version
import freighter from "@stellar/freighter-api";

const { isConnected, getAddress, signTransaction, getNetwork } = freighter;

export interface WalletState {
  connected:   boolean;
  address:     string | null;
  network:     string | null;
  connecting:  boolean;
  error:       string | null;
}

export function useWallet() {
  const [state, setState] = useState<WalletState>({
    connected:  false,
    address:    null,
    network:    null,
    connecting: false,
    error:      null,
  });

  useEffect(() => {
    (async () => {
      try {
        const connected = await isConnected();
        if (connected) {
          const address = await getAddress();
          const network = await getNetwork();
          setState(s => ({
            ...s,
            connected: true,
            address: typeof address === "string" ? address : address?.address ?? null,
            network: typeof network === "string" ? network : network?.network ?? null,
          }));
        }
      } catch {
        // Freighter not installed
      }
    })();
  }, []);

  const connect = useCallback(async () => {
    setState(s => ({ ...s, connecting: true, error: null }));
    try {
      const connected = await isConnected();
      if (!connected) {
        setState(s => ({
          ...s,
          connecting: false,
          error: "Freighter wallet not found. Install it at freighter.app",
        }));
        return;
      }
      const address = await getAddress();
      const network = await getNetwork();
      setState({
        connected: true,
        address: typeof address === "string" ? address : address?.address ?? null,
        network: typeof network === "string" ? network : network?.network ?? null,
        connecting: false,
        error: null,
      });
    } catch (err: any) {
      setState(s => ({ ...s, connecting: false, error: err.message }));
    }
  }, []);

  const disconnect = useCallback(() => {
    setState({ connected: false, address: null, network: null, connecting: false, error: null });
  }, []);

  const sign = useCallback(async (xdr: string): Promise<string> => {
    const result = await signTransaction(xdr, { network: state.network ?? "TESTNET" });
    if (typeof result === "string") return result;
    if (result?.signedTxXdr) return result.signedTxXdr;
    throw new Error(result?.error ?? "Signing failed");
  }, [state.network]);

  return { ...state, connect, disconnect, sign };
}

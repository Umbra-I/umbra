import { useState, useEffect, useCallback } from "react";

const API_BASE = "/api";

export interface MerkleProof {
  leafIndex:    number;
  root:         string;
  leaf:         string;
  pathElements: string[];
  pathIndices:  number[];
}

export function useMerkleTree() {
  const [root,      setRoot]      = useState<string | null>(null);
  const [leafCount, setLeafCount] = useState(0);
  const [loading,   setLoading]   = useState(false);

  const fetchStatus = useCallback(async () => {
    try {
      const res  = await fetch(`${API_BASE}/status`);
      const data = await res.json();
      setRoot(data.currentRoot);
      setLeafCount(data.leafCount);
    } catch {
      // backend not available
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    // WebSocket for real-time updates
    const ws = new WebSocket(`ws://${window.location.hostname}:3001`);
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.type === "state" || msg.type === "shield" || msg.type === "transfer") {
        fetchStatus();
      }
    };
    return () => ws.close();
  }, [fetchStatus]);

  const getProof = useCallback(async (commitment: string): Promise<MerkleProof | null> => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/tree/proof/${commitment}`);
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  return { root, leafCount, loading, getProof, refresh: fetchStatus };
}

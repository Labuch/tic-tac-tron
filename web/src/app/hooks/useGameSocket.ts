import { useEffect, useRef, useState, useCallback } from "react";

export type WsStatus = "connecting" | "waiting" | "ready" | "disconnected";

export interface MovePayload {
  action: "move";
  piece: { id: string; player: 1 | 2; size: 1 | 2 | 3 };
  source: "inventory" | "board";
  fromRow?: number;
  fromCol?: number;
  toRow: number;
  toCol: number;
  state?: unknown;
}

export interface ResetPayload {
  action: "reset";
  state?: unknown;
}

type GamePayload = MovePayload | ResetPayload;

interface RoomConfig {
  gameMode: string;
}

interface Envelope {
  type: "welcome" | "join" | "leave" | "event" | "error";
  clientId: string;
  playerNumber?: number;
  clients?: string[];
  config?: RoomConfig;
  state?: unknown;
  payload?: GamePayload;
  message?: string;
}

const WS_BASE = (import.meta as any).env?.VITE_WS_URL ?? "ws://localhost:8080";

function getOrCreateToken(roomId: string): string {
  const key = `ttt-token-${roomId}`;
  let token = localStorage.getItem(key);
  if (!token) {
    token = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    localStorage.setItem(key, token);
  }
  return token;
}

export function useGameSocket(
  roomId: string,
  gameMode: string,
  enabled: boolean,
  onMove: (payload: MovePayload) => void,
  onReset: (state?: unknown) => void,
) {
  const [status, setStatus] = useState<WsStatus>("connecting");
  const [localPlayer, setLocalPlayer] = useState<1 | 2 | null>(null);
  const [restoredState, setRestoredState] = useState<unknown>(null);

  const wsRef        = useRef<WebSocket | null>(null);
  const retryRef     = useRef(0);
  const destroyedRef = useRef(false);
  const onMoveRef    = useRef(onMove);
  const onResetRef   = useRef(onReset);
  useEffect(() => { onMoveRef.current  = onMove;  }, [onMove]);
  useEffect(() => { onResetRef.current = onReset; }, [onReset]);

  useEffect(() => {
    if (!enabled || !roomId) return;
    destroyedRef.current = false;
    retryRef.current = 0;

    function connect() {
      if (destroyedRef.current) return;

      const token = getOrCreateToken(roomId);
      const url   = `${WS_BASE}/ws/${roomId}?token=${encodeURIComponent(token)}&gamemode=${encodeURIComponent(gameMode)}`;
      const ws    = new WebSocket(url);
      wsRef.current = ws;
      setStatus("connecting");

      ws.onmessage = (e) => {
        const env: Envelope = JSON.parse(e.data);

        if (env.type === "welcome") {
          retryRef.current = 0;
          if (env.playerNumber) setLocalPlayer(env.playerNumber as 1 | 2);
          if (env.state)        setRestoredState(env.state);
          setStatus((env.clients?.length ?? 0) >= 2 ? "ready" : "waiting");
        } else if (env.type === "join") {
          setStatus((env.clients?.length ?? 0) >= 2 ? "ready" : "waiting");
        } else if (env.type === "leave") {
          setStatus("waiting");
        } else if (env.type === "event" && env.payload) {
          if (env.payload.action === "move") {
            onMoveRef.current(env.payload);
          } else if (env.payload.action === "reset") {
            onResetRef.current(env.payload.state);
          }
        }
      };

      ws.onclose = () => {
        if (destroyedRef.current) return;
        setStatus("disconnected");
        const delay = Math.min(1000 * 2 ** retryRef.current, 30000);
        retryRef.current += 1;
        setTimeout(connect, delay);
      };
    }

    connect();

    return () => {
      destroyedRef.current = true;
      wsRef.current?.close();
    };
  }, [roomId, gameMode, enabled]);

  const sendMove = useCallback((payload: MovePayload) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const sendReset = useCallback((state: unknown) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ action: "reset", state }));
    }
  }, []);

  return { status, localPlayer, restoredState, sendMove, sendReset };
}

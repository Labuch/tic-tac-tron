import React, { useState, useCallback, useEffect } from "react";
import { DndProvider, useDrag, useDrop } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";
import { useSearchParams, useNavigate } from "react-router";
import { useGameSocket, type MovePayload, type WsStatus } from "../hooks/useGameSocket";

// ─── Types ────────────────────────────────────────────────────────────────────

type Player = 1 | 2;
type PieceSize = 1 | 2 | 3;

interface Piece {
  id: string;
  player: Player;
  size: PieceSize;
}

interface CellState {
  stack: Piece[];
}

type Board = CellState[][];

interface PlayerInventory {
  pieces: Piece[];
}

interface DragItem {
  piece: Piece;
  source: "inventory" | "board";
  row?: number;
  col?: number;
}

// Full game state snapshot (persisted in the server room).
interface GameState {
  board: Board;
  inventories: Record<Player, PlayerInventory>;
  currentPlayer: Player;
  winner: { winner: Player; line: number[][] } | null;
  scores: Record<Player, number>;
}

const ITEM_TYPE = "PIECE";

const PIECE_SIZES: Record<PieceSize, number>  = { 1: 28, 2: 48, 3: 72 };
const PIECE_BORDER: Record<PieceSize, number> = { 1: 3,  2: 4,  3: 5  };

const PLAYER_COLORS: Record<Player, { border: string; bg: string; glow: string }> = {
  1: { border: "#8ecae6", bg: "rgba(142, 202, 230, 0.08)", glow: "rgba(142, 202, 230, 0.3)" },
  2: { border: "#e6b44c", bg: "rgba(230, 180,  76, 0.08)", glow: "rgba(230, 180,  76, 0.3)" },
};

// ─── Game helpers ─────────────────────────────────────────────────────────────

function createInitialInventory(player: Player): PlayerInventory {
  const pieces: Piece[] = [];
  let id = 0;
  for (const size of [1, 2, 3] as PieceSize[]) {
    for (let i = 0; i < 2; i++) {
      pieces.push({ id: `p${player}-s${size}-${id++}`, player, size });
    }
  }
  return { pieces };
}

function createInitialBoard(): Board {
  return Array.from({ length: 3 }, () =>
    Array.from({ length: 3 }, () => ({ stack: [] })),
  );
}

const WINNING_LINES = [
  [[0,0],[0,1],[0,2]], [[1,0],[1,1],[1,2]], [[2,0],[2,1],[2,2]],
  [[0,0],[1,0],[2,0]], [[0,1],[1,1],[2,1]], [[0,2],[1,2],[2,2]],
  [[0,0],[1,1],[2,2]], [[0,2],[1,1],[2,0]],
];

function checkWinner(board: Board): { winner: Player; line: number[][] } | null {
  for (const line of WINNING_LINES) {
    const tops = line.map(([r, c]) => {
      const stack = board[r][c].stack;
      return stack.length > 0 ? stack[stack.length - 1] : null;
    });
    if (tops[0] && tops[1] && tops[2] &&
        tops[0].player === tops[1].player &&
        tops[1].player === tops[2].player) {
      return { winner: tops[0].player, line };
    }
  }
  return null;
}

// ─── DraggablePiece ───────────────────────────────────────────────────────────

function DraggablePiece({
  piece, source, row, col, canDrag,
}: {
  piece: Piece;
  source: "inventory" | "board";
  row?: number;
  col?: number;
  canDrag: boolean;
}) {
  const colors  = PLAYER_COLORS[piece.player];
  const size    = PIECE_SIZES[piece.size];
  const borderW = PIECE_BORDER[piece.size];

  const [{ isDragging }, dragRef] = useDrag<DragItem, unknown, { isDragging: boolean }>(
    () => ({
      type: ITEM_TYPE,
      item: { piece, source, row, col },
      canDrag: () => canDrag,
      collect: (monitor) => ({ isDragging: monitor.isDragging() }),
    }),
    [piece, source, row, col, canDrag],
  );

  return (
    <div
      ref={dragRef as unknown as React.Ref<HTMLDivElement>}
      className={`flex-shrink-0 transition-all duration-150 ${canDrag ? "cursor-grab active:cursor-grabbing" : "cursor-default"}`}
      style={{
        width: size, height: size, minWidth: size, minHeight: size,
        borderRadius: "50%",
        border: `${borderW}px solid ${colors.border}`,
        backgroundColor: colors.bg,
        boxShadow: `0 0 4px ${colors.glow}`,
        opacity: isDragging ? 0.3 : 1,
        aspectRatio: "1 / 1",
        boxSizing: "border-box",
      }}
    />
  );
}

// ─── BoardCell ────────────────────────────────────────────────────────────────

function BoardCell({
  row, col, cell, isWinning, currentPlayer, winner, localPlayer, onDrop, gameModeFixed,
}: {
  row: number;
  col: number;
  cell: CellState;
  isWinning: boolean;
  currentPlayer: Player;
  winner: boolean;
  localPlayer: Player | null;
  onDrop: (item: DragItem, row: number, col: number) => void;
  gameModeFixed: boolean;
}) {
  const topPiece = cell.stack.length > 0 ? cell.stack[cell.stack.length - 1] : null;

  const [{ isOver, canDrop }, dropRef] = useDrop<DragItem, unknown, { isOver: boolean; canDrop: boolean }>(
    () => ({
      accept: ITEM_TYPE,
      canDrop: (item) => {
        if (item.source === "board" && item.row === row && item.col === col) return false;
        if (topPiece && item.piece.size <= topPiece.size) return false;
        return true;
      },
      drop:    (item) => onDrop(item, row, col),
      collect: (monitor) => ({ isOver: monitor.isOver(), canDrop: monitor.canDrop() }),
    }),
    [row, col, topPiece, onDrop],
  );

  let bgColor = "transparent";
  if (isWinning)              bgColor = "rgba(255, 215,  0, 0.12)";
  else if (isOver && canDrop) bgColor = "rgba(142, 202, 230, 0.12)";
  else if (isOver && !canDrop) bgColor = "rgba(212,  24,  61, 0.10)";

  return (
    <div
      ref={dropRef as unknown as React.Ref<HTMLDivElement>}
      className="w-[100px] h-[100px] sm:w-[120px] sm:h-[120px] flex items-center justify-center transition-colors duration-150 relative"
      style={{
        borderRight:  col < 2 ? "1px solid rgba(142, 202, 230, 0.2)" : undefined,
        borderBottom: row < 2 ? "1px solid rgba(142, 202, 230, 0.2)" : undefined,
        backgroundColor: bgColor,
      }}
    >
      {cell.stack.map((piece, idx) => {
        const isTop     = idx === cell.stack.length - 1;
        const isMyPiece = localPlayer === null || piece.player === localPlayer;
        const canDragThis =
          isTop && piece.player === currentPlayer && !winner && !gameModeFixed && isMyPiece;
        return (
          <div
            key={piece.id}
            className="absolute flex items-center justify-center"
            style={{ opacity: isTop ? 1 : 0.2, zIndex: idx }}
          >
            <DraggablePiece piece={piece} source="board" row={row} col={col} canDrag={canDragThis} />
          </div>
        );
      })}
      {isOver && canDrop && cell.stack.length === 0 && (
        <div
          className="rounded-full animate-pulse"
          style={{ width: 24, height: 24, border: "2px dashed rgba(142, 202, 230, 0.4)" }}
        />
      )}
    </div>
  );
}

// ─── WaitingRoom ──────────────────────────────────────────────────────────────

function WaitingRoom({
  roomId, status, gameMode, onBack,
}: {
  roomId: string;
  status: WsStatus;
  gameMode: string;
  onBack: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const copyLink = () => {
    navigator.clipboard.writeText(window.location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const isConnecting   = status === "connecting";
  const isDisconnected = status === "disconnected";

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center p-6 select-none"
      style={{ backgroundColor: "#2f4a50" }}
    >
      {/* Back */}
      <button
        onClick={onBack}
        className="absolute top-5 left-5 flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all"
        style={{
          border: "1.5px solid rgba(142, 202, 230, 0.2)",
          color: "rgba(142, 202, 230, 0.5)",
          backgroundColor: "transparent",
          fontFamily: "monospace",
          fontSize: 13,
        }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 12H5" /><polyline points="12 19 5 12 12 5" />
        </svg>
        Accueil
      </button>

      {/* Title */}
      <h1
        className="text-[#8ecae6] mb-8"
        style={{ fontFamily: "monospace", letterSpacing: 4, fontSize: 28 }}
      >
        Tic Tac Tron
      </h1>

      {/* Card */}
      <div
        className="flex flex-col items-center gap-6 p-8 rounded-2xl"
        style={{
          border: "1.5px solid rgba(142, 202, 230, 0.2)",
          backgroundColor: "rgba(0,0,0,0.15)",
          minWidth: 300,
          maxWidth: 380,
          width: "100%",
        }}
      >
        {/* Room ID */}
        <div className="flex flex-col items-center gap-2">
          <span style={{ color: "rgba(255,255,255,0.4)", fontFamily: "monospace", fontSize: 11, letterSpacing: 2, textTransform: "uppercase" }}>
            Numéro de room
          </span>
          <span
            style={{
              color: "#8ecae6",
              fontFamily: "monospace",
              fontSize: 32,
              letterSpacing: 6,
              fontWeight: 700,
            }}
          >
            {roomId.toUpperCase()}
          </span>
          <span style={{ color: "rgba(255,255,255,0.3)", fontFamily: "monospace", fontSize: 11 }}>
            variante : {gameMode === "fixed" ? "pièces fixes" : "pièces libres"}
          </span>
        </div>

        {/* Status indicator */}
        <div className="flex items-center gap-2">
          {isDisconnected ? (
            <span style={{ color: "#f87171", fontFamily: "monospace", fontSize: 13 }}>
              Connexion perdue — rechargez
            </span>
          ) : (
            <>
              <div
                className={`w-2 h-2 rounded-full ${isConnecting ? "animate-pulse" : "animate-pulse"}`}
                style={{ backgroundColor: isConnecting ? "rgba(142,202,230,0.5)" : "#4ade80" }}
              />
              <span style={{ color: "rgba(255,255,255,0.5)", fontFamily: "monospace", fontSize: 13 }}>
                {isConnecting ? "Connexion au serveur…" : "En attente de l'adversaire…"}
              </span>
            </>
          )}
        </div>

        {/* Copy button */}
        <button
          onClick={copyLink}
          className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]"
          style={{
            border: `2px solid ${copied ? "rgba(74,222,128,0.6)" : "rgba(142, 202, 230, 0.5)"}`,
            color: copied ? "#4ade80" : "#8ecae6",
            backgroundColor: copied ? "rgba(74,222,128,0.08)" : "rgba(142,202,230,0.06)",
            fontFamily: "monospace",
            fontSize: 14,
            letterSpacing: 1,
            transition: "all 0.2s",
          }}
        >
          {copied ? (
            <>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              Lien copié !
            </>
          ) : (
            <>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
              Copier le lien de la partie
            </>
          )}
        </button>

        <p style={{ color: "rgba(255,255,255,0.25)", fontFamily: "monospace", fontSize: 11, textAlign: "center", lineHeight: 1.6 }}>
          Envoie ce lien à ton adversaire.<br />La partie démarre dès qu'il rejoint.
        </p>
      </div>
    </div>
  );
}

// ─── GobbletGame ──────────────────────────────────────────────────────────────

export default function GobbletGame() {
  const [searchParams] = useSearchParams();
  const navigate       = useNavigate();

  const gameModeFixed = searchParams.get("gamemode") === "fixed";
  const gameMode      = searchParams.get("gamemode") ?? "free";
  const isRemote      = searchParams.get("mode") === "remote";
  const roomId        = searchParams.get("room") ?? "";

  // ── Game state ─────────────────────────────────────────────────────────────
  const [board, setBoard]               = useState<Board>(createInitialBoard);
  const [inventories, setInventories]   = useState<Record<Player, PlayerInventory>>({
    1: createInitialInventory(1),
    2: createInitialInventory(2),
  });
  const [currentPlayer, setCurrentPlayer] = useState<Player>(1);
  const [winner, setWinner]               = useState<{ winner: Player; line: number[][] } | null>(null);
  const [scores, setScores]               = useState<Record<Player, number>>({ 1: 0, 2: 0 });
  const [copied, setCopied]               = useState(false);

  // ── Apply a full state snapshot (used on reconnection) ─────────────────────
  const applyState = useCallback((state: GameState) => {
    setBoard(state.board);
    setInventories(state.inventories);
    setCurrentPlayer(state.currentPlayer);
    setWinner(state.winner);
    setScores(state.scores);
  }, []);

  // ── Core move logic ────────────────────────────────────────────────────────
  // Uses functional updaters so it stays stable and never captures stale state.
  // Called both from handleDrop (local) and handleRemoteMove (incoming WS event).
  const applyMove = useCallback((
    piece: Piece,
    source: "inventory" | "board",
    fromRow: number | undefined,
    fromCol: number | undefined,
    toRow: number,
    toCol: number,
  ) => {
    if (source === "inventory") {
      setInventories((prev) => ({
        ...prev,
        [piece.player]: { pieces: prev[piece.player].pieces.filter((p) => p.id !== piece.id) },
      }));
    }
    setBoard((prev) => {
      const next = prev.map((r) => r.map((c) => ({ stack: [...c.stack] })));
      if (source === "board" && fromRow !== undefined && fromCol !== undefined) {
        next[fromRow][fromCol].stack.pop();
      }
      next[toRow][toCol].stack.push(piece);

      const result = checkWinner(next);
      if (result) {
        setWinner(result);
        setScores((s) => ({ ...s, [result.winner]: s[result.winner] + 1 }));
      } else {
        setCurrentPlayer((p) => (p === 1 ? 2 : 1));
      }
      return next;
    });
  }, []);

  // ── Reset ──────────────────────────────────────────────────────────────────
  const buildResetState = (): GameState => ({
    board:         createInitialBoard(),
    inventories:   { 1: createInitialInventory(1), 2: createInitialInventory(2) },
    currentPlayer: 1,
    winner:        null,
    scores,  // carry over scores across rounds
  });

  const resetLocal = useCallback((state: GameState) => {
    setBoard(state.board);
    setInventories(state.inventories);
    setCurrentPlayer(state.currentPlayer);
    setWinner(state.winner);
    // scores are preserved in the snapshot
    setScores(state.scores);
  }, []);

  // ── Incoming WS events ─────────────────────────────────────────────────────
  const handleRemoteMove = useCallback((payload: MovePayload) => {
    applyMove(
      payload.piece as Piece,
      payload.source,
      payload.fromRow,
      payload.fromCol,
      payload.toRow,
      payload.toCol,
    );
  }, [applyMove]);

  const handleRemoteReset = useCallback((state?: unknown) => {
    if (state) applyState(state as GameState);
  }, [applyState]);

  const { status, localPlayer, restoredState, sendMove, sendReset } = useGameSocket(
    roomId, gameMode, isRemote, handleRemoteMove, handleRemoteReset,
  );

  // ── Restore state on reconnection ──────────────────────────────────────────
  useEffect(() => {
    if (restoredState && isRemote) {
      applyState(restoredState as GameState);
    }
  }, [restoredState, isRemote, applyState]);

  // ── Local drop handler ─────────────────────────────────────────────────────
  const handleDrop = useCallback(
    (item: DragItem, toRow: number, toCol: number) => {
      if (winner) return;
      if (item.piece.player !== currentPlayer) return;
      if (isRemote && localPlayer !== null && item.piece.player !== localPlayer) return;
      if (item.source === "board" && item.row === toRow && item.col === toCol) return;

      const topPiece = board[toRow][toCol].stack.at(-1) ?? null;
      if (topPiece && item.piece.size <= topPiece.size) return;

      // Compute next state synchronously (needed for the WS snapshot).
      const nextBoard = board.map((r) => r.map((c) => ({ stack: [...c.stack] })));
      if (item.source === "board" && item.row !== undefined && item.col !== undefined) {
        nextBoard[item.row][item.col].stack.pop();
      }
      nextBoard[toRow][toCol].stack.push(item.piece);

      const nextInventories =
        item.source === "inventory"
          ? {
              ...inventories,
              [item.piece.player]: {
                pieces: inventories[item.piece.player].pieces.filter((p) => p.id !== item.piece.id),
              },
            }
          : inventories;

      const result           = checkWinner(nextBoard);
      const nextScores       = result ? { ...scores, [result.winner]: scores[result.winner] + 1 } : scores;
      const nextCurrentPlayer: Player = result ? currentPlayer : currentPlayer === 1 ? 2 : 1;

      // Apply locally
      applyMove(item.piece, item.source, item.row, item.col, toRow, toCol);

      // Send to opponent with a full state snapshot for reconnection recovery
      if (isRemote) {
        sendMove({
          action: "move",
          piece:  item.piece,
          source: item.source,
          fromRow: item.row,
          fromCol: item.col,
          toRow,
          toCol,
          state: {
            board:         nextBoard,
            inventories:   nextInventories,
            currentPlayer: nextCurrentPlayer,
            winner:        result,
            scores:        nextScores,
          } satisfies GameState,
        });
      }
    },
    [board, inventories, currentPlayer, winner, scores, localPlayer, isRemote, applyMove, sendMove],
  );

  // ── Reset game ─────────────────────────────────────────────────────────────
  const resetGame = () => {
    const state = buildResetState();
    resetLocal(state);
    if (isRemote) sendReset(state);
  };

  // ── Copy invite link ───────────────────────────────────────────────────────
  // In remote mode the URL is identical for both players —
  // each client gets its slot assigned by the server via its token.
  const copyInviteLink = () => {
    navigator.clipboard.writeText(window.location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const isWinningCell = (row: number, col: number) =>
    !!winner && winner.line.some(([r, c]) => r === row && c === col);

  // Afficher la salle d'attente tant que la partie n'est pas prête
  if (isRemote && status !== "ready") {
    return (
      <WaitingRoom
        roomId={roomId}
        status={status}
        gameMode={gameMode}
        onBack={() => navigate("/")}
      />
    );
  }

  return (
    <DndProvider backend={HTML5Backend}>
      <div
        className="min-h-screen flex flex-col items-center justify-center p-4 select-none relative"
        style={{ backgroundColor: "#2f4a50" }}
      >

        {/* Title */}
        <h1 className="text-[#8ecae6] mb-2" style={{ fontFamily: "monospace", letterSpacing: 4 }}>
          Tic Tac Tron
        </h1>

        {/* Top bar */}
        <div className="flex items-center gap-3 mb-3 flex-wrap justify-center">
          <button
            onClick={() => navigate("/")}
            className="px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all duration-200"
            style={{
              border: "1.5px solid rgba(142, 202, 230, 0.2)",
              color: "rgba(142, 202, 230, 0.5)",
              backgroundColor: "transparent",
              fontFamily: "monospace",
              fontSize: 13,
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 12H5" /><polyline points="12 19 5 12 12 5" />
            </svg>
            Accueil
          </button>

          <button
            onClick={copyInviteLink}
            className="px-4 py-1.5 rounded-lg flex items-center gap-2 transition-all duration-200"
            style={{
              border: "1.5px solid rgba(142, 202, 230, 0.3)",
              color: copied ? "#4ade80" : "rgba(142, 202, 230, 0.7)",
              backgroundColor: copied ? "rgba(74, 222, 128, 0.08)" : "rgba(255,255,255,0.03)",
              fontFamily: "monospace",
              fontSize: 13,
            }}
          >
            {copied ? (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                Lien copié !
              </>
            ) : (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                </svg>
                {isRemote ? "Inviter l'adversaire" : "Inviter un joueur"}
              </>
            )}
          </button>

          {isRemote && roomId && (
            <span
              style={{
                color: "rgba(255,255,255,0.3)",
                fontFamily: "monospace",
                fontSize: 11,
                border: "1px solid rgba(255,255,255,0.1)",
                padding: "2px 8px",
                borderRadius: 6,
              }}
            >
              room·{roomId}
              {localPlayer && (
                <span style={{ color: PLAYER_COLORS[localPlayer].border, marginLeft: 6 }}>
                  J{localPlayer}
                </span>
              )}
            </span>
          )}
        </div>

        {/* Status */}
        <div className="mb-4 text-center" style={{ minHeight: 48 }}>
          {winner ? (
            <div className="flex flex-col items-center gap-2">
              <span style={{ color: PLAYER_COLORS[winner.winner].border }}>
                Joueur {winner.winner} gagne !
              </span>
              <button
                onClick={resetGame}
                className="px-4 py-1.5 rounded-lg transition-colors"
                style={{
                  border: `2px solid ${PLAYER_COLORS[winner.winner].border}`,
                  color: PLAYER_COLORS[winner.winner].border,
                  backgroundColor: "rgba(255,255,255,0.05)",
                }}
              >
                Rejouer
              </button>
            </div>
          ) : (
            <span style={{ color: PLAYER_COLORS[currentPlayer].border, fontFamily: "monospace", fontSize: 13, opacity: 0.8 }}>
              {isRemote
                ? localPlayer && currentPlayer === localPlayer
                  ? "C'est votre tour"
                  : "Tour de l'adversaire…"
                : `Tour du joueur ${currentPlayer}`}
            </span>
          )}
        </div>

        {/* Player 2 inventory (top) */}
        <div className="hidden sm:block">
          <PlayerPanel
            player={2}
            inventory={inventories[2]}
            isActive={currentPlayer === 2 && !winner}
            currentPlayer={currentPlayer}
            localPlayer={isRemote ? localPlayer : null}
            winner={!!winner}
            scores={scores}
          />
        </div>

        {/* Board */}
        <div
          className="grid grid-cols-3 gap-0 my-3"
          style={{ border: "2px solid rgba(142, 202, 230, 0.3)", borderRadius: 8 }}
        >
          {board.map((row, ri) =>
            row.map((cell, ci) => (
              <BoardCell
                key={`${ri}-${ci}`}
                row={ri} col={ci}
                cell={cell}
                isWinning={isWinningCell(ri, ci)}
                currentPlayer={currentPlayer}
                winner={!!winner}
                localPlayer={isRemote ? localPlayer : null}
                onDrop={handleDrop}
                gameModeFixed={gameModeFixed}
              />
            )),
          )}
        </div>

        {/* Player 1 inventory (bottom) */}
        <div className="hidden sm:block">
          <PlayerPanel
            player={1}
            inventory={inventories[1]}
            isActive={currentPlayer === 1 && !winner}
            currentPlayer={currentPlayer}
            localPlayer={isRemote ? localPlayer : null}
            winner={!!winner}
            scores={scores}
          />
        </div>

        {/* Mobile: single panel */}
        <div className="sm:hidden">
          <PlayerPanel
            player={currentPlayer}
            inventory={inventories[currentPlayer]}
            isActive={!winner}
            currentPlayer={currentPlayer}
            localPlayer={isRemote ? localPlayer : null}
            winner={!!winner}
            scores={scores}
            mobile
          />
        </div>
      </div>
    </DndProvider>
  );
}

// ─── PlayerPanel ──────────────────────────────────────────────────────────────

function PlayerPanel({
  player, inventory, isActive, currentPlayer, localPlayer, winner, scores, mobile = false,
}: {
  player: Player;
  inventory: PlayerInventory;
  isActive: boolean;
  currentPlayer: Player;
  localPlayer: Player | null;
  winner: boolean;
  scores: Record<Player, number>;
  mobile?: boolean;
}) {
  const colors  = PLAYER_COLORS[player];
  const bySize: Record<PieceSize, Piece[]> = { 1: [], 2: [], 3: [] };
  inventory.pieces.forEach((p) => bySize[p.size].push(p));

  const topRow    = bySize[3];
  const bottomRow = [...bySize[2], ...bySize[1]];

  const isMyPanel = localPlayer === null || player === localPlayer;

  return (
    <div className={`w-full ${mobile ? "max-w-[380px]" : "max-w-[420px]"}`}>
      <div className="flex items-center gap-2 mb-1 px-1">
        <span style={{ color: colors.border, fontFamily: "monospace", opacity: isActive ? 1 : 0.5 }}>
          Joueur {player}
          {localPlayer !== null && player === localPlayer && (
            <span style={{ color: "rgba(255,255,255,0.3)", fontSize: 11 }}> (vous)</span>
          )}
        </span>
        <div className="flex gap-1">
          {Array.from({ length: scores[player] }).map((_, i) => (
            <div key={i} style={{ width: 4, height: 14, backgroundColor: colors.border, borderRadius: 1 }} />
          ))}
        </div>
        {isActive && (
          <div className="ml-auto w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: colors.border }} />
        )}
      </div>

      <div
        className={`rounded-lg flex items-center justify-center ${mobile ? "p-3" : "p-5"}`}
        style={{
          border: `1.5px solid ${isActive ? colors.border : "rgba(255,255,255,0.1)"}`,
          backgroundColor: isActive ? "rgba(255,255,255,0.03)" : "transparent",
          transition: "all 0.3s",
          minHeight: mobile ? 160 : 90,
          height: mobile ? 160 : undefined,
        }}
      >
        {mobile ? (
          inventory.pieces.length === 0 ? (
            <span style={{ color: "rgba(255,255,255,0.2)", fontFamily: "monospace" }}>Vide</span>
          ) : (
            <div className="flex flex-col items-center justify-center gap-3 w-full h-full">
              <div className="flex items-center justify-center gap-4 min-h-[72px]">
                {topRow.map((piece) => (
                  <DraggablePiece key={piece.id} piece={piece} source="inventory"
                    canDrag={isActive && player === currentPlayer && !winner && isMyPanel} />
                ))}
              </div>
              <div className="flex items-center justify-center gap-4 min-h-[48px]">
                {bottomRow.map((piece) => (
                  <DraggablePiece key={piece.id} piece={piece} source="inventory"
                    canDrag={isActive && player === currentPlayer && !winner && isMyPanel} />
                ))}
              </div>
            </div>
          )
        ) : (
          <>
            <div className="flex items-center justify-center gap-4 min-h-[90px]">
              {([3, 2, 1] as PieceSize[]).map((size) =>
                bySize[size].map((piece) => (
                  <DraggablePiece key={piece.id} piece={piece} source="inventory"
                    canDrag={isActive && player === currentPlayer && !winner && isMyPanel} />
                )),
              )}
            </div>
            {inventory.pieces.length === 0 && (
              <span style={{ color: "rgba(255,255,255,0.2)", fontFamily: "monospace" }}>Vide</span>
            )}
          </>
        )}
      </div>
    </div>
  );
}

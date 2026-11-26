import { useState, useRef } from "react";
import { useNavigate } from "react-router";

const ROOM_ID_LENGTH = 6; // Math.random().toString(36).slice(2, 8)

export default function JoinGame() {
  const navigate = useNavigate();
  const [value, setValue] = useState("");
  const [error, setError]   = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.toLowerCase().replace(/[^a-z0-9]/g, "");
    setValue(raw.slice(0, ROOM_ID_LENGTH));
    setError("");
  };

  const handleJoin = () => {
    const roomId = value.trim();
    if (roomId.length < ROOM_ID_LENGTH) {
      setError(`Le code doit contenir ${ROOM_ID_LENGTH} caractères.`);
      inputRef.current?.focus();
      return;
    }
    // gamemode is stored in the room on the server; use "free" as placeholder
    // (the server's welcome message will contain the real config).
    navigate(`/game?mode=remote&gamemode=free&room=${roomId}`);
  };

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleJoin();
  };

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center p-6 select-none"
      style={{ backgroundColor: "#2f4a50" }}
    >
      {/* Back */}
      <button
        onClick={() => navigate("/")}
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
          border: "1.5px solid rgba(230, 180, 76, 0.25)",
          backgroundColor: "rgba(0,0,0,0.15)",
          width: "100%",
          maxWidth: 360,
        }}
      >
        <div className="flex flex-col items-center gap-1">
          <span style={{ color: "#e6b44c", fontFamily: "monospace", fontSize: 16, letterSpacing: 1 }}>
            Rejoindre une partie
          </span>
          <span style={{ color: "rgba(255,255,255,0.3)", fontFamily: "monospace", fontSize: 12 }}>
            Entre le code de la room
          </span>
        </div>

        {/* Code input — one box per character */}
        <div className="flex gap-2">
          {Array.from({ length: ROOM_ID_LENGTH }).map((_, i) => (
            <div
              key={i}
              style={{
                width: 42,
                height: 52,
                borderRadius: 8,
                border: `2px solid ${
                  i < value.length
                    ? "rgba(230, 180, 76, 0.7)"
                    : i === value.length
                    ? "rgba(230, 180, 76, 0.4)"
                    : "rgba(255,255,255,0.1)"
                }`,
                backgroundColor: i < value.length
                  ? "rgba(230, 180, 76, 0.08)"
                  : "rgba(0,0,0,0.15)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#e6b44c",
                fontFamily: "monospace",
                fontSize: 20,
                fontWeight: 700,
                letterSpacing: 0,
                transition: "all 0.15s",
                cursor: "text",
              }}
              onClick={() => inputRef.current?.focus()}
            >
              {value[i]?.toUpperCase() ?? ""}
            </div>
          ))}
        </div>

        {/* Hidden real input */}
        <input
          ref={inputRef}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKey}
          autoFocus
          style={{ position: "absolute", opacity: 0, pointerEvents: "none", width: 1, height: 1 }}
        />

        {error && (
          <span style={{ color: "#f87171", fontFamily: "monospace", fontSize: 12 }}>
            {error}
          </span>
        )}

        <button
          onClick={handleJoin}
          disabled={value.length < ROOM_ID_LENGTH}
          className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-30 disabled:hover:scale-100 disabled:cursor-default"
          style={{
            border: "2px solid rgba(230, 180, 76, 0.6)",
            color: "#e6b44c",
            backgroundColor: "rgba(230, 180, 76, 0.07)",
            fontFamily: "monospace",
            fontSize: 14,
            letterSpacing: 1,
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
            <polyline points="10 17 15 12 10 7" />
            <line x1="15" y1="12" x2="3" y2="12" />
          </svg>
          Rejoindre
        </button>
      </div>
    </div>
  );
}

import { useState } from "react";
import { useNavigate } from "react-router";


type Step = "home" | "mode" | "gamemode";
type Mode = "local" | "remote";
type GameMode = "fixed" | "free";

export default function HomePage() {
  const [step, setStep] = useState<Step>("home");
  const [mode, setMode] = useState<Mode | null>(null);
  const [, setGameMode] = useState<GameMode | null>(null);
  const navigate = useNavigate();

  const handleCreateGame = () => {
    setStep("mode");
  };

  const handleSelectMode = (m: Mode) => {
    setMode(m);
    setStep("gamemode");
  };

  const handleSelectGameMode = (gm: GameMode) => {
    setGameMode(gm);
    if (mode === "local") {
      navigate(`/game?mode=local&gamemode=${gm}`);
    } else {
      // Le numéro de joueur est assigné par le serveur via le token —
      // on navigue directement avec un roomId aléatoire.
      const roomId = Math.random().toString(36).slice(2, 8);
      navigate(`/game?mode=remote&gamemode=${gm}&room=${roomId}`);
    }
  };

  const goBack = () => {
    if (step === "gamemode") {
      setStep("mode");
      setGameMode(null);
    } else if (step === "mode") {
      setStep("home");
      setMode(null);
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center p-4 select-none"
      style={{ backgroundColor: "#2f4a50" }}
    >
      {/* Title */}
      <h1
        className="text-[#8ecae6] mb-1"
        style={{ fontFamily: "monospace", letterSpacing: 6, fontSize: 40 }}
      >
        Tic Tac Tron
      </h1>

      {/* Step: Home */}
      {step === "home" && (
        <div className="flex flex-col items-center gap-6">
          {/* Decorative pieces */}
          <div className="flex items-center gap-4 mb-4">
            {[3, 2, 1].map((size) => (
              <div
                key={`blue-${size}`}
                style={{
                  width: size * 24,
                  height: size * 24,
                  borderRadius: "50%",
                  border: `${size + 2}px solid #8ecae6`,
                  backgroundColor: "rgba(142, 202, 230, 0.08)",
                  boxShadow: "0 0 8px rgba(142, 202, 230, 0.3)",
                }}
              />
            ))}
            <div
              style={{
                width: 1,
                height: 60,
                backgroundColor: "rgba(255,255,255,0.1)",
                margin: "0 8px",
              }}
            />
            {[3, 2, 1].map((size) => (
              <div
                key={`gold-${size}`}
                style={{
                  width: size * 24,
                  height: size * 24,
                  borderRadius: "50%",
                  border: `${size + 2}px solid #e6b44c`,
                  backgroundColor: "rgba(230, 180, 76, 0.08)",
                  boxShadow: "0 0 8px rgba(230, 180, 76, 0.3)",
                }}
              />
            ))}
          </div>

          <button
            onClick={handleCreateGame}
            className="px-8 py-3 rounded-xl transition-all duration-200 hover:scale-105 active:scale-95"
            style={{
              border: "2px solid #8ecae6",
              color: "#8ecae6",
              backgroundColor: "rgba(142, 202, 230, 0.06)",
              fontFamily: "monospace",
              fontSize: 16,
              letterSpacing: 2,
            }}
          >
            Créer une partie
          </button>

          {/* Join a game */}
          <button
            onClick={() => navigate("/join")}
            className="flex items-center gap-2 transition-all duration-200 hover:opacity-80"
            style={{
              color: "rgba(255,255,255,0.35)",
              fontFamily: "monospace",
              fontSize: 12,
              background: "none",
              border: "none",
              cursor: "pointer",
              marginTop: -8,
            }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
              <polyline points="10 17 15 12 10 7" />
              <line x1="15" y1="12" x2="3" y2="12" />
            </svg>
            Rejoindre une partie
          </button>

          <div
            className="mt-2 max-w-xs text-center"
            style={{
              color: "rgba(255,255,255,0.35)",
              fontFamily: "monospace",
              fontSize: 12,
              lineHeight: 1.6,
            }}
          >
            <p>Alignez 3 de vos cercles sur une grille 3×3.</p>
            <p className="mt-1">
              Un cercle plus grand peut recouvrir un plus petit !
            </p>
          </div>
        </div>
      )}

      {/* Step: Mode selection */}
      {step === "mode" && (
        <div className="flex flex-col items-center gap-6">
          <p
            style={{
              color: "rgba(255,255,255,0.6)",
              fontFamily: "monospace",
              fontSize: 14,
            }}
          >
            Choisissez le mode de jeu
          </p>

          <div className="flex flex-col sm:flex-row gap-5">
            {/* 1 screen mode */}
            <button
              onClick={() => handleSelectMode("local")}
              className="flex flex-col items-center gap-4 p-6 rounded-xl transition-all duration-200 hover:scale-105 active:scale-95"
              style={{
                border: "2px solid rgba(142, 202, 230, 0.3)",
                backgroundColor: "rgba(142, 202, 230, 0.04)",
                minWidth: 180,
              }}
            >
              <div className="relative">
                <svg
                  width="48"
                  height="48"
                  viewBox="0 0 48 48"
                  fill="none"
                  stroke="#8ecae6"
                  strokeWidth="1.5"
                >
                  <rect
                    x="6"
                    y="8"
                    width="36"
                    height="24"
                    rx="3"
                    strokeOpacity="0.7"
                  />
                  <line
                    x1="18"
                    y1="36"
                    x2="30"
                    y2="36"
                    strokeOpacity="0.5"
                  />
                  <line
                    x1="24"
                    y1="32"
                    x2="24"
                    y2="36"
                    strokeOpacity="0.5"
                  />
                  <circle cx="17" cy="20" r="3" fill="#8ecae6" opacity="0.6" />
                  <circle cx="31" cy="20" r="3" fill="#e6b44c" opacity="0.6" />
                </svg>
              </div>
              <span
                style={{
                  color: "#8ecae6",
                  fontFamily: "monospace",
                  fontSize: 14,
                }}
              >
                1 écran
              </span>
              <span
                style={{
                  color: "rgba(255,255,255,0.3)",
                  fontFamily: "monospace",
                  fontSize: 11,
                  textAlign: "center",
                  maxWidth: 140,
                }}
              >
                Les 2 joueurs jouent sur le même appareil
              </span>
            </button>

            {/* 2 screens mode */}
            <button
              onClick={() => handleSelectMode("remote")}
              className="flex flex-col items-center gap-4 p-6 rounded-xl transition-all duration-200 hover:scale-105 active:scale-95"
              style={{
                border: "2px solid rgba(230, 180, 76, 0.3)",
                backgroundColor: "rgba(230, 180, 76, 0.04)",
                minWidth: 180,
              }}
            >
              <div className="relative">
                <svg
                  width="48"
                  height="48"
                  viewBox="0 0 48 48"
                  fill="none"
                  strokeWidth="1.5"
                >
                  <rect
                    x="2"
                    y="10"
                    width="18"
                    height="13"
                    rx="2"
                    stroke="#8ecae6"
                    strokeOpacity="0.7"
                  />
                  <line
                    x1="8"
                    y1="26"
                    x2="16"
                    y2="26"
                    stroke="#8ecae6"
                    strokeOpacity="0.4"
                  />
                  <line
                    x1="11"
                    y1="23"
                    x2="11"
                    y2="26"
                    stroke="#8ecae6"
                    strokeOpacity="0.4"
                  />
                  <circle cx="11" cy="16.5" r="2.5" fill="#8ecae6" opacity="0.6" />
                  <rect
                    x="28"
                    y="10"
                    width="18"
                    height="13"
                    rx="2"
                    stroke="#e6b44c"
                    strokeOpacity="0.7"
                  />
                  <line
                    x1="34"
                    y1="26"
                    x2="42"
                    y2="26"
                    stroke="#e6b44c"
                    strokeOpacity="0.4"
                  />
                  <line
                    x1="37"
                    y1="23"
                    x2="37"
                    y2="26"
                    stroke="#e6b44c"
                    strokeOpacity="0.4"
                  />
                  <circle cx="37" cy="16.5" r="2.5" fill="#e6b44c" opacity="0.6" />
                  <path
                    d="M22 17 L26 17"
                    stroke="rgba(255,255,255,0.2)"
                    strokeDasharray="2 2"
                  />
                </svg>
              </div>
              <span
                style={{
                  color: "#e6b44c",
                  fontFamily: "monospace",
                  fontSize: 14,
                }}
              >
                2 écrans
              </span>
              <span
                style={{
                  color: "rgba(255,255,255,0.3)",
                  fontFamily: "monospace",
                  fontSize: 11,
                  textAlign: "center",
                  maxWidth: 140,
                }}
              >
                Chaque joueur joue sur son propre appareil
              </span>
            </button>
          </div>

          <button
            onClick={goBack}
            className="mt-2 px-5 py-2 rounded-lg transition-all duration-200"
            style={{
              border: "1.5px solid rgba(255,255,255,0.15)",
              color: "rgba(255,255,255,0.4)",
              backgroundColor: "transparent",
              fontFamily: "monospace",
              fontSize: 13,
            }}
          >
            Retour
          </button>
        </div>
      )}

      {/* Step: Game mode selection */}
      {step === "gamemode" && (
        <div className="flex flex-col items-center gap-6">
          <p
            style={{
              color: "rgba(255,255,255,0.6)",
              fontFamily: "monospace",
              fontSize: 14,
            }}
          >
            Choisissez la variante
          </p>

          <div className="flex flex-col sm:flex-row gap-5">
            {/* Fixed mode */}
            <button
              onClick={() => handleSelectGameMode("fixed")}
              className="flex flex-col items-center gap-4 p-6 rounded-xl transition-all duration-200 hover:scale-105 active:scale-95"
              style={{
                border: "2px solid rgba(142, 202, 230, 0.3)",
                backgroundColor: "rgba(142, 202, 230, 0.04)",
                minWidth: 180,
              }}
            >
              <svg width="48" height="48" viewBox="0 0 48 48" fill="none" strokeWidth="1.5">
                {/* Board cell with piece locked */}
                <rect x="10" y="10" width="28" height="28" rx="3" stroke="rgba(142,202,230,0.4)" />
                {/* Circle piece */}
                <circle cx="24" cy="24" r="9" stroke="#8ecae6" strokeOpacity="0.9" />
                {/* Lock icon */}
                <rect x="20" y="23" width="8" height="6" rx="1.5" stroke="#8ecae6" strokeOpacity="0.7" />
                <path d="M21 23v-2a3 3 0 0 1 6 0v2" stroke="#8ecae6" strokeOpacity="0.7" strokeLinecap="round" />
              </svg>
              <span
                style={{
                  color: "#8ecae6",
                  fontFamily: "monospace",
                  fontSize: 14,
                }}
              >
                Pièces fixes
              </span>
              <span
                style={{
                  color: "rgba(255,255,255,0.3)",
                  fontFamily: "monospace",
                  fontSize: 11,
                  textAlign: "center",
                  maxWidth: 150,
                  lineHeight: 1.5,
                }}
              >
                Une pièce posée sur le plateau ne peut plus être déplacée
              </span>
            </button>

            {/* Free mode */}
            <button
              onClick={() => handleSelectGameMode("free")}
              className="flex flex-col items-center gap-4 p-6 rounded-xl transition-all duration-200 hover:scale-105 active:scale-95"
              style={{
                border: "2px solid rgba(230, 180, 76, 0.3)",
                backgroundColor: "rgba(230, 180, 76, 0.04)",
                minWidth: 180,
              }}
            >
              <svg width="48" height="48" viewBox="0 0 48 48" fill="none" strokeWidth="1.5">
                {/* Board cell */}
                <rect x="10" y="10" width="28" height="28" rx="3" stroke="rgba(230,180,76,0.4)" />
                {/* Circle piece */}
                <circle cx="24" cy="24" r="9" stroke="#e6b44c" strokeOpacity="0.9" />
                {/* Move arrows */}
                <path d="M24 14 L24 10 M24 10 L22 12 M24 10 L26 12" stroke="#e6b44c" strokeOpacity="0.7" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M34 24 L38 24 M38 24 L36 22 M38 24 L36 26" stroke="#e6b44c" strokeOpacity="0.7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span
                style={{
                  color: "#e6b44c",
                  fontFamily: "monospace",
                  fontSize: 14,
                }}
              >
                Pièces libres
              </span>
              <span
                style={{
                  color: "rgba(255,255,255,0.3)",
                  fontFamily: "monospace",
                  fontSize: 11,
                  textAlign: "center",
                  maxWidth: 150,
                  lineHeight: 1.5,
                }}
              >
                Les pièces non recouvertes peuvent être reprises du plateau
              </span>
            </button>
          </div>

          <button
            onClick={goBack}
            className="mt-2 px-5 py-2 rounded-lg transition-all duration-200"
            style={{
              border: "1.5px solid rgba(255,255,255,0.15)",
              color: "rgba(255,255,255,0.4)",
              backgroundColor: "transparent",
              fontFamily: "monospace",
              fontSize: 13,
            }}
          >
            Retour
          </button>
        </div>
      )}

    </div>
  );
}
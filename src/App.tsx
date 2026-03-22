import { useEffect, useRef, useState, useCallback } from "react";
import { useFaceLandmarker } from "./hooks/useFaceLandmarker";
import { FaceParamExtractor } from "./lib/face-params";
import type { DebugInfo } from "./lib/face-params";
import { drawEmoji, getGlowColor } from "./lib/emoji-renderer";
import { downloadPng, copyToClipboard } from "./lib/export";
import type { FaceParams } from "./types";

const EMOJI_SIZE = 512;

const DEFAULT_PARAMS: FaceParams = {
  eyeLeftOpen: 1, eyeRightOpen: 1,
  eyeLeftSquint: 0, eyeRightSquint: 0,
  browLeftY: 0.5, browRightY: 0.5, browInnerUp: 0,
  mouthOpen: 0, mouthWidth: 0, mouthSmile: 0,
  mouthPucker: 0, mouthLeft: 0, mouthRight: 0,
  headYaw: 0, headPitch: 0, headRoll: 0,
  cheekPuff: 0, noseSneer: 0, tongueOut: 0,
};

type AppState = "loading" | "error" | "ready";

export default function App() {
  const { getResult, isReady, error, videoRef } = useFaceLandmarker();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const extractorRef = useRef(new FaceParamExtractor());
  const rafRef = useRef<number>(0);
  const paramsRef = useRef<FaceParams>(DEFAULT_PARAMS);

  const [tracking, setTracking] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [showCompare, setShowCompare] = useState(false);
  const [debugInfo, setDebugInfo] = useState<DebugInfo | null>(null);

  const state: AppState = error ? "error" : isReady ? "ready" : "loading";

  // Main render loop
  useEffect(() => {
    if (!isReady) return;

    const loop = () => {
      const result = getResult();
      const blendshapes = result?.faceBlendshapes[0];
      const landmarks = result?.faceLandmarks[0];

      if (blendshapes) {
        const extractor = extractorRef.current;
        const params = extractor.extract(blendshapes, landmarks);
        paramsRef.current = params;
        setTracking(true);
        setDebugInfo({ ...extractor.debugInfo });

        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d");
        if (canvas && ctx) {
          drawEmoji(ctx, params, EMOJI_SIZE);
        }
      } else {
        setTracking(false);
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [isReady, getResult]);

  const handleDownload = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    downloadPng(canvas, "facemoji.png");
  }, []);

  const handleCopy = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      await copyToClipboard(canvas);
      setToast("Copied to clipboard!");
      setTimeout(() => setToast(null), 2000);
    } catch {
      setToast("Copy failed — try downloading instead");
      setTimeout(() => setToast(null), 2000);
    }
  }, []);

  return (
    <div className="app">
      <header className="header">
        <h1>
          <span className="logo-emoji">😎</span> FaceMoji
        </h1>
        <p className="tagline">Your face. Your emoji. Instantly.</p>
      </header>

      {state === "error" && (
        <div className="error-banner">
          <p>⚠️ {error}</p>
        </div>
      )}

      {state === "loading" && (
        <div className="loading">
          <div className="spinner" />
          <p>Loading face detection model…</p>
        </div>
      )}

      <main className="main">
        <div className="content-grid">
          <div className="webcam-container">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="webcam-video"
            />
            {state === "loading" && (
              <div className="webcam-placeholder">
                <span>📷</span>
              </div>
            )}
          </div>

          <div className="emoji-container">
            <canvas
              ref={canvasRef}
              width={EMOJI_SIZE}
              height={EMOJI_SIZE}
              className="emoji-canvas"
              style={{
                boxShadow: `0 0 40px ${getGlowColor(paramsRef.current)}`,
              }}
            />
          </div>
        </div>

        {state === "ready" && (
          <>
            <div className="expression-label">
              {tracking ? "🟢 Tracking active" : "⚪ No face detected"}
            </div>

            <div className="actions">
              <button className="btn btn-primary" onClick={handleDownload}>
                📥 Download PNG
              </button>
              <button className="btn btn-secondary" onClick={handleCopy}>
                📋 Copy
              </button>
              <button
                className={`btn ${showCompare ? "btn-primary" : "btn-secondary"}`}
                onClick={() => setShowCompare((v) => !v)}
              >
                🔍 Compare
              </button>
            </div>

            {showCompare && debugInfo && (
              <div className="compare-panel">
                <h3>👅 Tongue Debug — /compare</h3>
                <div className="compare-grid">
                  <CompareRow label="Blendshape (raw)" value={debugInfo.rawBlendshape} />
                  <CompareRow label="Landmark estimate" value={debugInfo.landmarkEstimate} />
                  <CompareRow label="Combined (max)" value={debugInfo.finalRaw} />
                  <CompareRow label="After EMA smooth" value={debugInfo.smoothedTongueOut} />
                  <CompareRow label="Render threshold" value={0.1} isThreshold />
                </div>
                <div className="compare-status">
                  {debugInfo.rawBlendshape < 0.001
                    ? "⚠️ MediaPipe tongueOut blendshape broken (known issue #4403) — using landmark fallback"
                    : "✅ Blendshape active"}
                  {debugInfo.landmarkEstimate > 0.1
                    ? " | 👅 Landmark: tongue detected!"
                    : " | 👅 Landmark: no tongue"}
                </div>
                {debugInfo.allBlendshapeKeys.length > 0 && (
                  <details className="compare-keys">
                    <summary>
                      Available blendshapes ({debugInfo.allBlendshapeKeys.length})
                      {debugInfo.allBlendshapeKeys.includes("tongueOut") ? " — ✅ tongueOut present" : " — ❌ tongueOut MISSING"}
                    </summary>
                    <pre>{debugInfo.allBlendshapeKeys.sort().join("\n")}</pre>
                  </details>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function CompareRow({ label, value, isThreshold }: { label: string; value: number; isThreshold?: boolean }) {
  const pct = Math.min(100, value * 100);
  const barColor = isThreshold ? "#666" : value > 0.1 ? "#4ade80" : value > 0.01 ? "#facc15" : "#ef4444";
  return (
    <div className="compare-row">
      <span className="compare-label">{label}</span>
      <div className="compare-bar-bg">
        <div
          className="compare-bar-fill"
          style={{ width: `${pct}%`, backgroundColor: barColor }}
        />
        {isThreshold && <div className="compare-threshold-line" />}
      </div>
      <span className="compare-value">{value.toFixed(4)}</span>
    </div>
  );
}

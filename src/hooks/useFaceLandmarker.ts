import { useEffect, useRef, useState, useCallback } from "react";
import {
  FaceLandmarker,
  FilesetResolver,
  type FaceLandmarkerResult,
} from "@mediapipe/tasks-vision";

export interface UseFaceLandmarkerReturn {
  /** Get the latest detection result (call from RAF loop) */
  getResult: () => FaceLandmarkerResult | null;
  isReady: boolean;
  error: string | null;
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

export function useFaceLandmarker(): UseFaceLandmarkerReturn {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const rafRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(-1);
  const resultRef = useRef<FaceLandmarkerResult | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const getResult = useCallback(() => resultRef.current, []);

  const startDetectionLoop = useCallback(() => {
    const detect = () => {
      const video = videoRef.current;
      const landmarker = landmarkerRef.current;
      if (!video || !landmarker || video.readyState < 2) {
        rafRef.current = requestAnimationFrame(detect);
        return;
      }

      const now = performance.now();
      if (now !== lastTimeRef.current) {
        lastTimeRef.current = now;
        resultRef.current = landmarker.detectForVideo(video, now);
      }
      rafRef.current = requestAnimationFrame(detect);
    };
    rafRef.current = requestAnimationFrame(detect);
  }, []);

  useEffect(() => {
    let aborted = false;
    let stream: MediaStream | null = null;

    async function init() {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.17/wasm"
        );
        if (aborted) return;

        let faceLandmarker: FaceLandmarker;
        try {
          faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath:
                "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
              delegate: "GPU",
            },
            outputFaceBlendshapes: true,
            runningMode: "VIDEO",
            numFaces: 1,
          });
        } catch {
          if (aborted) return;
          faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath:
                "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
              delegate: "CPU",
            },
            outputFaceBlendshapes: true,
            runningMode: "VIDEO",
            numFaces: 1,
          });
        }
        if (aborted) {
          faceLandmarker.close();
          return;
        }

        landmarkerRef.current = faceLandmarker;
      } catch (err) {
        if (aborted) return;
        setError(
          `Failed to load face detection model: ${err instanceof Error ? err.message : String(err)}`
        );
        return;
      }

      // Request webcam
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: 640, height: 480 },
        });
        if (aborted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        if (aborted) return;
        setIsReady(true);
        startDetectionLoop();
      } catch (camErr) {
        if (aborted) return;
        if (
          camErr instanceof DOMException &&
          camErr.name === "NotAllowedError"
        ) {
          setError(
            "Camera permission denied. Please allow camera access to play."
          );
        } else {
          setError(
            `Camera error: ${camErr instanceof Error ? camErr.message : String(camErr)}`
          );
        }
      }
    }

    init();

    return () => {
      aborted = true;
      cancelAnimationFrame(rafRef.current);
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
      const video = videoRef.current;
      if (video) {
        video.srcObject = null;
      }
    };
  }, [startDetectionLoop]);

  return { getResult, isReady, error, videoRef };
}

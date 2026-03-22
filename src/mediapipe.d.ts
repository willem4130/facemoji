declare module "@mediapipe/tasks-vision" {
  export interface BaseOptions {
    modelAssetPath?: string;
    modelAssetBuffer?: Uint8Array;
    delegate?: "GPU" | "CPU";
  }

  export interface FaceLandmarkerOptions {
    baseOptions?: BaseOptions;
    outputFaceBlendshapes?: boolean;
    outputFacialTransformationMatrixes?: boolean;
    runningMode?: "IMAGE" | "VIDEO";
    numFaces?: number;
  }

  export interface NormalizedLandmark {
    x: number;
    y: number;
    z: number;
    visibility?: number;
  }

  export interface Category {
    index: number;
    score: number;
    categoryName: string;
    displayName: string;
  }

  export interface Classifications {
    categories: Category[];
    headIndex: number;
    headName: string;
  }

  export interface FaceLandmarkerResult {
    faceLandmarks: NormalizedLandmark[][];
    faceBlendshapes: Classifications[];
    facialTransformationMatrixes: { data: Float32Array; rows: number; columns: number }[];
  }

  export interface ImageProcessingOptions {
    regionOfInterest?: { left: number; top: number; right: number; bottom: number };
    rotationDegrees?: number;
  }

  export class FaceLandmarker {
    static createFromOptions(
      vision: WasmFileset,
      options: FaceLandmarkerOptions
    ): Promise<FaceLandmarker>;
    detectForVideo(
      videoFrame: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement,
      timestamp: number,
      imageProcessingOptions?: ImageProcessingOptions
    ): FaceLandmarkerResult;
    detect(
      image: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement,
      imageProcessingOptions?: ImageProcessingOptions
    ): FaceLandmarkerResult;
    close(): void;
  }

  export interface WasmFileset {}

  export class FilesetResolver {
    static forVisionTasks(wasmLoaderPath: string): Promise<WasmFileset>;
  }
}

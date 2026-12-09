'use client';

export type FaceResult = {
  face: Array<{
    faceScore?: number;
    boxScore?: number;
    live?: number;
    embedding?: number[];
    rotation?: { angle: { yaw: number; pitch: number } } | null;
    boxRaw?: [number, number, number, number];
  }>;
  gesture: Array<{ gesture: string }>;
};

export type HumanModel = {
  load: () => Promise<void>;
  warmup?: () => Promise<unknown>;
  detect: (video: HTMLVideoElement) => Promise<FaceResult>;
};

let humanLoadPromise: Promise<HumanModel> | null = null;

export function loadHumanModel(): Promise<HumanModel> {
  if (humanLoadPromise) return humanLoadPromise;

  humanLoadPromise = (async () => {
    const humanModule = await import('../../node_modules/@vladmandic/human/dist/human.esm.js');
    const Human = (humanModule as unknown as {
      default: new (userConfig: never) => HumanModel;
    }).default;
    const config = {
      backend: 'webgl',
      debug: false,
      cacheModels: true,
      modelBasePath: 'https://vladmandic.github.io/human-models/models',
      filter: { enabled: true, equalization: true },
      face: {
        enabled: true,
        // Allow partially occluded faces (for example, hair near the forehead)
        // to reach the existing frame-quality and identity checks below.
        detector: { enabled: true, rotation: true, maxDetected: 1, minConfidence: 0.5 },
        mesh: { enabled: true },
        iris: { enabled: true },
        description: { enabled: false },
        insightface: {
          enabled: true,
          modelPath: 'https://vladmandic.github.io/insightface/models/insightface-mobilenet-swish.json',
          skipFrames: 1,
          skipTime: 0,
        },
        antispoof: { enabled: false },
        liveness: { enabled: true },
      },
      gesture: { enabled: true },
      body: { enabled: false },
      hand: { enabled: false },
      object: { enabled: false },
      segmentation: { enabled: false },
    };
    const human = new Human(config as never) as unknown as HumanModel;
    await Promise.all([human.load(), Promise.resolve(human.warmup?.())]);
    return human;
  })().catch((error: unknown) => {
    humanLoadPromise = null;
    throw error;
  });

  return humanLoadPromise;
}

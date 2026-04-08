import type { GifSettings } from "@/components/ControlsPanel";

const OUTPUT_SIZE = 240;

export async function processImageToGif(
  file: File,
  settings: GifSettings
): Promise<string> {
  const img = await loadImage(file);
  const canvas = document.createElement("canvas");
  canvas.width = OUTPUT_SIZE;
  canvas.height = OUTPUT_SIZE;
  const ctx = canvas.getContext("2d")!;

  // Center crop to square
  const size = Math.min(img.width, img.height);
  const sx = (img.width - size) / 2;
  const sy = (img.height - size) / 2;
  ctx.drawImage(img, sx, sy, size, size, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

  // Create a single-frame GIF from static image
  const frame = ctx.getImageData(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
  const qualityMap = { high: 1, balanced: 10, compressed: 20 };
  const delay = Math.round(1000 / settings.fps);

  return encodeGif([frame], OUTPUT_SIZE, OUTPUT_SIZE, delay, qualityMap[settings.quality]);
}

export async function processVideoToGif(
  file: File,
  settings: GifSettings
): Promise<string> {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;

  const url = URL.createObjectURL(file);
  video.src = url;

  await new Promise<void>((resolve) => {
    video.onloadeddata = () => resolve();
    video.load();
  });

  const canvas = document.createElement("canvas");
  canvas.width = OUTPUT_SIZE;
  canvas.height = OUTPUT_SIZE;
  const ctx = canvas.getContext("2d")!;

  const totalFrames = Math.floor(settings.fps * settings.duration);
  const frameDuration = settings.duration / totalFrames;
  const frames: ImageData[] = [];

  for (let i = 0; i < totalFrames; i++) {
    video.currentTime = i * frameDuration;
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
    });

    const size = Math.min(video.videoWidth, video.videoHeight);
    const sx = (video.videoWidth - size) / 2;
    const sy = (video.videoHeight - size) / 2;
    ctx.drawImage(video, sx, sy, size, size, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
    frames.push(ctx.getImageData(0, 0, OUTPUT_SIZE, OUTPUT_SIZE));
  }

  URL.revokeObjectURL(url);

  // Encode as animated GIF using canvas frames
  const qualityMap = { high: 1, balanced: 10, compressed: 20 };
  const delay = Math.round(1000 / settings.fps);

  return encodeGif(frames, OUTPUT_SIZE, OUTPUT_SIZE, delay, qualityMap[settings.quality]);
}

function encodeGif(
  frames: ImageData[],
  width: number,
  height: number,
  delay: number,
  quality: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    // @ts-ignore
    import("gif.js.optimized").then((GIFModule) => {
      const GIF = GIFModule.default || GIFModule;
      const gif = new GIF({
        workers: 2,
        quality,
        width,
        height,
        workerScript: "https://cdn.jsdelivr.net/npm/gif.js@0.2.0/dist/gif.worker.js",
      });

      frames.forEach((frame) => {
        gif.addFrame(frame, { delay });
      });

      gif.on("finished", (blob: Blob) => {
        resolve(URL.createObjectURL(blob));
      });

      gif.render();
    }).catch(reject);
  });
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.src = URL.createObjectURL(file);
  });
}

export function isVideo(file: File): boolean {
  return file.type.startsWith("video/");
}

export function isGif(file: File): boolean {
  return file.type === "image/gif";
}

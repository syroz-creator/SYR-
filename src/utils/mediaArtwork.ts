export function imageSignal(context: CanvasRenderingContext2D, width: number, height: number) {
  const { data } = context.getImageData(0, 0, width, height);
  let lit = 0;
  let total = 0;
  let samples = 0;
  const step = 4 * Math.max(1, Math.floor(width * height / 1200));
  for (let i = 0; i < data.length; i += step) {
    const light = (data[i] * .2126 + data[i + 1] * .7152 + data[i + 2] * .0722) * data[i + 3] / 255;
    if (light >= 20) lit++;
    total += light;
    samples++;
  }
  return lit / samples >= .08 ? total / samples : 0;
}

export function probeMedia(blob: Blob, isVideo: boolean, captureCover: boolean) {
  return new Promise<{ duration: number; coverDataUrl: string | null }>((resolve) => {
    const url = URL.createObjectURL(blob);
    const media = isVideo ? document.createElement('video') : new Audio();
    const canvas = document.createElement('canvas');
    let duration = 0;
    let bestScore = 0;
    let coverDataUrl: string | null = null;
    let targets: number[] = [];
    let finished = false;
    media.preload = captureCover ? 'auto' : 'metadata';
    media.muted = true;

    function finish() {
      if (finished) return;
      finished = true;
      window.clearTimeout(timeout);
      media.onloadedmetadata = media.onseeked = media.onerror = null;
      media.removeAttribute('src');
      media.load();
      URL.revokeObjectURL(url);
      resolve({ duration, coverDataUrl });
    }

    function nextFrame() {
      const target = targets.shift();
      if (target === undefined) finish();
      else media.currentTime = target;
    }

    const timeout = window.setTimeout(finish, captureCover ? 7000 : 15000);
    media.onloadedmetadata = () => {
      const video = media instanceof HTMLVideoElement ? media : null;
      if (Number.isFinite(media.duration) && (!isVideo || video?.videoWidth)) duration = media.duration;
      if (!captureCover || !video || duration <= 0) {
        finish();
        return;
      }
      const scale = Math.min(1, 600 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) {
        finish();
        return;
      }
      targets = [.18, .37, .59, .79].map((part) => duration * part);
      media.onseeked = () => {
        try {
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const score = imageSignal(context, canvas.width, canvas.height);
          if (score > bestScore) {
            bestScore = score;
            coverDataUrl = canvas.toDataURL('image/webp', .82);
          }
          nextFrame();
        } catch {
          finish();
        }
      };
      nextFrame();
    };
    media.onerror = finish;
    media.src = url;
  });
}

export async function hasVisibleArtwork(src: string): Promise<boolean> {
  const image = new Image();
  image.src = src;
  try {
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 24;
    const context = canvas.getContext('2d');
    if (!context) return true;
    context.drawImage(image, 0, 0, 24, 24);
    return imageSignal(context, 24, 24) > 0;
  } catch {
    // Keep images that the canvas cannot read, including cross-origin artwork.
    return image.complete && image.naturalWidth > 0;
  }
}

type DetectorLike = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/** Ancho máximo del cuadro para buscar el QR con jsqr: con la cámara en alta resolución sería lento. */
const QR_FRAME_WIDTH = 960;

/**
 * Lector de QR del video de la cámara: el del navegador si existe (Chrome en Android) o jsqr (Safari), que se descarga
 * solo si hace falta. Entrega el texto del QR, o undefined si en ese cuadro no hay ninguno.
 */
export async function createQrReader(): Promise<(video: HTMLVideoElement) => Promise<string | undefined>> {
  const Detector = (globalThis as { BarcodeDetector?: new (options: { formats: string[] }) => DetectorLike })
    .BarcodeDetector;
  if (Detector) {
    const detector = new Detector({ formats: ["qr_code"] });
    return async (video) => (await detector.detect(video).catch(() => []))[0]?.rawValue;
  }
  const jsQR = (await import("jsqr")).default;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  return async (video) => {
    if (!context) return undefined;
    const scale = Math.min(1, QR_FRAME_WIDTH / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    return jsQR(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data;
  };
}

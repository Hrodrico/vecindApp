import type { OcrLine } from "@/lib/id-card";

/**
 * Lector de texto (OCR) para la MRZ de la cédula, en el mismo celular: tesseract.js con su motor y el
 * modelo servidos desde la propia app (/ocr, los copia scripts/copy-ocr-assets.mjs). Ninguna imagen sale
 * del navegador. El modelo (~10 MB) se descarga la primera vez y tesseract.js lo guarda en el celular.
 */

export const OCR_PATH = "/ocr";

/** Ancho al que se reduce cada cuadro: suficiente para la MRZ y rápido en un celular. */
const FRAME_WIDTH = 1280;

export type MrzReader = {
  /** Lee las líneas de texto de un cuadro del video. */
  read(video: HTMLVideoElement): Promise<OcrLine[]>;
  terminate(): Promise<void>;
};

/** Gris y contraste estirado: la MRZ es negra sobre fondo claro, pero la luz de la conserjería varía. */
function grayscale(image: ImageData): void {
  const { data } = image;
  let min = 255;
  let max = 0;
  for (let i = 0; i < data.length; i += 4) {
    const y = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000;
    data[i] = y;
    if (y < min) min = y;
    if (y > max) max = y;
  }
  const range = Math.max(max - min, 1);
  for (let i = 0; i < data.length; i += 4) {
    const v = ((data[i] - min) * 255) / range;
    data[i] = data[i + 1] = data[i + 2] = v;
  }
}

export async function createMrzReader(): Promise<MrzReader> {
  const { createWorker, OEM } = await import("tesseract.js");
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: `${OCR_PATH}/worker.min.js`,
    corePath: OCR_PATH,
    langPath: OCR_PATH,
    // ! Sin blob: la política de seguridad solo permite workers del propio dominio.
    workerBlobURL: false,
  });
  // * Solo los caracteres de la MRZ: evita que el OCR invente tildes o signos.
  await worker.setParameters({ tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<" });
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });

  return {
    async read(video) {
      if (!context || !video.videoWidth) return [];
      const scale = Math.min(1, FRAME_WIDTH / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = context.getImageData(0, 0, canvas.width, canvas.height);
      grayscale(image);
      context.putImageData(image, 0, 0);
      const { data } = await worker.recognize(canvas, {}, { blocks: true });
      return (data.blocks ?? []).flatMap((block) =>
        block.paragraphs.flatMap((paragraph) =>
          paragraph.lines.map((line) =>
            line.words
              .flatMap((word) => word.symbols)
              .map((symbol) => ({ char: symbol.text.toUpperCase(), x: symbol.bbox.x0 }))
              .filter((symbol) => /^[A-Z0-9<]$/.test(symbol.char)),
          ),
        ),
      );
    },
    async terminate() {
      await worker.terminate();
    },
  };
}

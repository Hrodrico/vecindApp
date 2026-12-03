import type { OcrLine } from "@/lib/id-card";

/**
 * Lector de texto (OCR) para la MRZ de la cédula, en el mismo celular: tesseract.js con su motor y el
 * modelo servidos desde la propia app (/ocr, los copia scripts/copy-ocr-assets.mjs). Ninguna imagen sale
 * del navegador. El modelo (~10 MB) se descarga la primera vez y tesseract.js lo guarda en el celular.
 */

export const OCR_PATH = "/ocr";

/** Ancho al que se reduce cada cuadro: suficiente para la MRZ y rápido en un celular. */
const FRAME_WIDTH = 1280;

/**
 * Recuadro guía del escáner, relativo al video tal como se ve (4:3, `object-cover`): la cédula a lo ancho y,
 * en su parte de abajo, las 3 líneas de la MRZ. El OCR lee ese pedazo agrandado, sin el fondo que lo confunde.
 */
export const GUIDE = {
  /** Ancho de la cédula en el recuadro (fracción del ancho visible). */
  width: 0.88,
  /** Proporción de la cédula (85,6 × 54 mm). */
  ratio: 85.6 / 54,
  /** Dónde empieza la MRZ dentro de la cédula (fracción de su alto, desde arriba). */
  mrzFrom: 0.55,
} as const;

/** Aspecto del video en pantalla (debe coincidir con `aspect-[4/3]` del escáner). */
export const VIEW_ASPECT = 4 / 3;

/** La cédula del recuadro, en fracciones del área visible: left, top, width y height. */
export function guideBox() {
  const height = GUIDE.width / GUIDE.ratio / (1 / VIEW_ASPECT);
  return { left: (1 - GUIDE.width) / 2, top: (1 - height) / 2, width: GUIDE.width, height };
}

/**
 * Pedazo del video (en píxeles de la cámara) con la franja de la MRZ del recuadro, con un margen por si la
 * cédula no calza justo. Considera el recorte de `object-cover` cuando la cámara no es 4:3.
 */
export function mrzCrop(videoWidth: number, videoHeight: number) {
  const wider = videoWidth / videoHeight > VIEW_ASPECT;
  const visibleWidth = wider ? videoHeight * VIEW_ASPECT : videoWidth;
  const visibleHeight = wider ? videoHeight : videoWidth / VIEW_ASPECT;
  const offsetX = (videoWidth - visibleWidth) / 2;
  const offsetY = (videoHeight - visibleHeight) / 2;
  const box = guideBox();
  const margin = 0.04;
  const left = Math.max(0, box.left - margin);
  const right = Math.min(1, box.left + box.width + margin);
  const top = Math.max(0, box.top + box.height * GUIDE.mrzFrom - margin);
  const bottom = Math.min(1, box.top + box.height + margin);
  return {
    x: Math.round(offsetX + left * visibleWidth),
    y: Math.round(offsetY + top * visibleHeight),
    width: Math.round((right - left) * visibleWidth),
    height: Math.round((bottom - top) * visibleHeight),
  };
}

export type MrzReader = {
  /** Lee las líneas de texto de un cuadro del video. */
  read(video: HTMLVideoElement): Promise<OcrLine[]>;
  terminate(): Promise<void>;
};

/** ¿Se ven líneas de la MRZ (con varios `<`) aunque todavía no se lean bien? Para orientar a conserjería. */
export function looksLikeMrz(lines: OcrLine[]): boolean {
  return lines.filter((line) => line.filter((symbol) => symbol.char === "<").length >= 4).length >= 2;
}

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
  const { createWorker, OEM, PSM } = await import("tesseract.js");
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
  let cropNext = false;

  return {
    async read(video) {
      if (!context || !video.videoWidth) return [];
      // * Un cuadro sí y otro no: la franja del recuadro (agrandada) o el cuadro completo, por si la cédula
      // * no está dentro del recuadro.
      cropNext = !cropNext;
      const crop = cropNext
        ? mrzCrop(video.videoWidth, video.videoHeight)
        : { x: 0, y: 0, width: video.videoWidth, height: video.videoHeight };
      const scale = FRAME_WIDTH / crop.width;
      canvas.width = Math.round(crop.width * Math.min(scale, cropNext ? 3 : 1));
      canvas.height = Math.round(crop.height * (canvas.width / crop.width));
      context.drawImage(video, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
      const image = context.getImageData(0, 0, canvas.width, canvas.height);
      grayscale(image);
      context.putImageData(image, 0, 0);
      // * La franja es un solo bloque de texto; el cuadro completo, una página con otras cosas.
      await worker.setParameters({ tessedit_pageseg_mode: cropNext ? PSM.SINGLE_BLOCK : PSM.AUTO });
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

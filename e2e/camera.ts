import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import sharp from "sharp";

/**
 * * Cámara falsa de Chromium para el escaneo de la cédula: un video Y4M que muestra siempre el reverso de
 * * una cédula ficticia (fixtures/cedula-ficticia.jpg: RUN 12.345.678-5, Ana Maria Perez Soto). Es una
 * * imagen versionada: no depende de las fuentes instaladas en la máquina del CI.
 */
// * Fuera de test-results: Playwright lo limpia al empezar.
export const CAMERA_VIDEO = join(tmpdir(), "comunitara-e2e", "cedula.y4m");

const WIDTH = 1280;
const HEIGHT = 960;

/** Convierte la foto a video Y4M (YUV 4:2:0), el formato que acepta --use-file-for-fake-video-capture. */
export default async function createCameraVideo() {
  const source = join(process.cwd(), "e2e", "fixtures", "cedula-ficticia.jpg");
  const { data } = await sharp(source).resize(WIDTH, HEIGHT).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const y = Buffer.alloc(WIDTH * HEIGHT);
  const u = Buffer.alloc((WIDTH / 2) * (HEIGHT / 2));
  const v = Buffer.alloc((WIDTH / 2) * (HEIGHT / 2));
  for (let row = 0; row < HEIGHT; row++) {
    for (let col = 0; col < WIDTH; col++) {
      const i = (row * WIDTH + col) * 3;
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      y[row * WIDTH + col] = 0.299 * r + 0.587 * g + 0.114 * b;
      if (row % 2 === 0 && col % 2 === 0) {
        const j = (row / 2) * (WIDTH / 2) + col / 2;
        u[j] = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        v[j] = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      }
    }
  }
  const frame = Buffer.concat([Buffer.from("FRAME\n"), y, u, v]);
  mkdirSync(dirname(CAMERA_VIDEO), { recursive: true });
  writeFileSync(
    CAMERA_VIDEO,
    Buffer.concat([Buffer.from(`YUV4MPEG2 W${WIDTH} H${HEIGHT} F10:1 Ip A1:1 C420jpeg\n`), ...Array(10).fill(frame)]),
  );
}

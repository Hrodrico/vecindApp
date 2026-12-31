import { qrGrid, type QrLogo } from "@/lib/qr";

/** Lo que muestra la imagen del QR: de qué condominio es, quién viene y qué día. Nunca la casa ni el RUT. */
export type PassImage = {
  code: string;
  communityName: string;
  name: string;
  day: string;
  /** El símbolo de la comunidad, al centro del QR. */
  logo?: QrLogo;
};

/**
 * "qr-de-visita-20261214113905.png", con la hora del equipo: dos QR descargados no quedan con el mismo nombre. Sin
 * el nombre de la visita, que ya va en la imagen.
 */
export function passFileName(now: Date): string {
  const two = (value: number) => String(value).padStart(2, "0");
  const parts = [now.getMonth() + 1, now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds()];
  return `qr-de-visita-${now.getFullYear()}${parts.map(two).join("")}.png`;
}

const WIDTH = 720;
const QR = 560;
const QR_TOP = 104;

/** Lo que se espera al símbolo (ms). Casi siempre ya está en caché: es el del encabezado. */
const MARK_WAIT_MS = 1500;

/**
 * El símbolo ya cargado, para dibujarlo. Si no carga o tarda, undefined: el QR sale sin él, pero sale.
 * ! Sin el plazo, con mala señal "Enviar QR" quedaría esperando, y Safari solo abre Compartir justo después del toque.
 */
export async function loadMark(logo: QrLogo | undefined): Promise<HTMLImageElement | undefined> {
  if (!logo) return undefined;
  const image = new Image();
  image.src = logo.src;
  try {
    const late = new Promise<undefined>((resolve) => setTimeout(resolve, MARK_WAIT_MS));
    return await Promise.race([image.decode().then(() => image), late]);
  } catch {
    return undefined;
  }
}

/**
 * El QR como imagen PNG, para enviarlo por WhatsApp. Se arma en el navegador: no pasa por ningún servicio.
 * ! Siempre oscuro sobre blanco, también en modo oscuro: invertido, muchos lectores no lo leen.
 */
export async function passImageFile({ code, communityName, name, day, logo }: PassImage): Promise<File> {
  const mark = await loadMark(logo);
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = 860;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "black";
    context.textAlign = "center";
    const line = (text: string, y: number, font: string) => {
      context.font = `${font} system-ui, sans-serif`;
      // * El último argumento angosta un nombre largo en vez de cortarlo.
      context.fillText(text, WIDTH / 2, y, WIDTH - 60);
    };
    line(communityName, 64, "600 34px");
    const { modules, logo: place } = qrGrid(code, Boolean(mark));
    const cell = Math.floor(QR / modules.length);
    const left = Math.round((WIDTH - cell * modules.length) / 2);
    modules.forEach((row, y) =>
      row.forEach((dark, x) => {
        if (dark) context.fillRect(left + x * cell, QR_TOP + y * cell, cell, cell);
      }),
    );
    if (logo && mark && place) {
      const { box, radius } = place;
      context.fillStyle = logo.color;
      context.beginPath();
      context.roundRect(
        left + box.start * cell,
        QR_TOP + box.start * cell,
        box.size * cell,
        box.size * cell,
        radius * cell,
      );
      context.fill();
      const markSize = place.mark.size * cell;
      context.drawImage(mark, left + place.mark.start * cell, QR_TOP + place.mark.start * cell, markSize, markSize);
      context.fillStyle = "black";
    }
    line(name, 724, "700 40px");
    line(day, 774, "500 32px");
    line("Muéstralo en la caseta. Sirve una sola vez.", 824, "400 26px");
  }
  const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!png) throw new Error("No se pudo preparar el QR.");
  return new File([png], passFileName(new Date()), { type: "image/png" });
}

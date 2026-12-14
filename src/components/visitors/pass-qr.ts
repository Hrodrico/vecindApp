import { encode } from "uqr";

/** Lo que muestra la imagen del QR: de qué condominio es, quién viene y qué día. Nunca la casa ni el RUT. */
export type PassImage = { code: string; communityName: string; name: string; day: string };

/** Cuadrícula del QR, sin el margen: true es un cuadro oscuro. */
export function qrModules(code: string): boolean[][] {
  return encode(code, { ecc: "M", border: 0 }).data;
}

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

/**
 * El QR como imagen PNG, para enviarlo por WhatsApp. Se arma en el navegador: no pasa por ningún servicio.
 * ! Siempre oscuro sobre blanco, también en modo oscuro: invertido, muchos lectores no lo leen.
 */
export async function passImageFile({ code, communityName, name, day }: PassImage): Promise<File> {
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
    const modules = qrModules(code);
    const cell = Math.floor(QR / modules.length);
    const left = Math.round((WIDTH - cell * modules.length) / 2);
    modules.forEach((row, y) =>
      row.forEach((dark, x) => {
        if (dark) context.fillRect(left + x * cell, 104 + y * cell, cell, cell);
      }),
    );
    line(name, 724, "700 40px");
    line(day, 774, "500 32px");
    line("Muéstralo en la caseta. Sirve una sola vez.", 824, "400 26px");
  }
  const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!png) throw new Error("No se pudo preparar el QR.");
  return new File([png], passFileName(new Date()), { type: "image/png" });
}

import { encode } from "uqr";

/** Cuadrícula de un QR, sin el margen: true es un cuadro oscuro. Se arma en el equipo: no pasa por ningún servicio. */
export function qrModules(code: string): boolean[][] {
  return encode(code, { ecc: "M", border: 0 }).data;
}

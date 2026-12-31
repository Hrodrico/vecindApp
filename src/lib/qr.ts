import { encode } from "uqr";

/** El símbolo de la comunidad para el centro de un QR. */
export type QrLogo = {
  /** Símbolo blanco con transparencia (`config.branding.mark`). */
  src: string;
  /** Color del cuadro que lo rodea: el principal del modo claro, porque un QR es siempre oscuro sobre blanco. */
  color: string;
};

/** Un cuadrado dentro del QR, en módulos desde la esquina de arriba a la izquierda. */
type Square = { start: number; size: number };

export type QrGrid = {
  /** true es un cuadro oscuro. Sin margen. */
  modules: boolean[][];
  /** El cuadro de color del logo, con sus esquinas redondeadas, y dentro de él, el símbolo. Sin logo, undefined. */
  logo?: { box: Square; radius: number; mark: Square };
};

/** Lo que ocupa el hueco del logo a lo ancho: cerca del 5 % de la superficie, y la corrección H recupera hasta el 30 %. */
const LOGO_SHARE = 0.23;

/**
 * Cuadrícula de un QR. Se arma en el equipo o en el servidor: no pasa por ningún servicio.
 * ! Con logo, la corrección de errores sube a H: los cuadros del centro quedan vacíos y el lector los reconstruye.
 */
export function qrGrid(code: string, withLogo = false): QrGrid {
  const modules = encode(code, { ecc: withLogo ? "H" : "M", border: 0 }).data;
  if (!withLogo) return { modules };
  // * El lado de un QR es siempre impar: con un hueco impar, el logo queda centrado sin cortar cuadros.
  const hole = Math.round((modules.length * LOGO_SHARE - 1) / 2) * 2 + 1;
  const start = (modules.length - hole) / 2;
  const inHole = (index: number) => index >= start && index < start + hole;
  // * Medio módulo blanco alrededor del cuadro de color, para separarlo del código.
  const box = { start: start + 0.5, size: hole - 1 };
  const padding = box.size * 0.1;
  return {
    modules: modules.map((row, y) => row.map((dark, x) => dark && !(inHole(x) && inHole(y)))),
    logo: { box, radius: box.size * 0.22, mark: { start: box.start + padding, size: box.size - padding * 2 } },
  };
}

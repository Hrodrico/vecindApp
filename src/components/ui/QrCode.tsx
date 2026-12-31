import { qrGrid, type QrLogo } from "@/lib/qr";

type Props = {
  /** Lo que lleva el QR (un código o un enlace). */
  value: string;
  /** Nombre accesible, ej: "QR de Ana Soto". */
  label: string;
  /** El símbolo de la comunidad, al centro; sin él, el QR va solo. */
  logo?: QrLogo;
  className?: string;
};

/** Margen blanco alrededor del código, en módulos: el que piden los lectores. */
const QUIET_ZONE = 4;

/**
 * Un QR para mostrar en pantalla (el acceso previo de una visita, la huella del conserje en la caseta). `data-code`
 * lleva lo que dice, para los tests.
 * ! Oscuro sobre blanco también en modo oscuro: invertido, muchos lectores no lo leen.
 */
export function QrCode({ value, label, logo, className = "" }: Props) {
  const grid = qrGrid(value, Boolean(logo));
  const size = grid.modules.length + QUIET_ZONE * 2;
  const path = grid.modules
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + QUIET_ZONE} ${y + QUIET_ZONE}h1v1h-1z` : "")))
    .join("");
  const square = ({ start, size }: { start: number; size: number }) => ({
    x: start + QUIET_ZONE,
    y: start + QUIET_ZONE,
    width: size,
    height: size,
  });
  return (
    <svg
      role="img"
      aria-label={label}
      data-code={value}
      viewBox={`0 0 ${size} ${size}`}
      className={`w-full max-w-64 rounded-xl ${className}`}
    >
      <rect width={size} height={size} fill="white" />
      <path d={path} fill="black" shapeRendering="crispEdges" />
      {logo && grid.logo && (
        <>
          <rect {...square(grid.logo.box)} rx={grid.logo.radius} fill={logo.color} />
          <image {...square(grid.logo.mark)} href={logo.src} />
        </>
      )}
    </svg>
  );
}

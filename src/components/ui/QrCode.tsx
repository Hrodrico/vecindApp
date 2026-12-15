import { qrModules } from "@/lib/qr";

type Props = {
  /** Lo que lleva el QR (un código o un enlace). */
  value: string;
  /** Nombre accesible, ej: "QR de Ana Soto". */
  label: string;
  className?: string;
};

/**
 * Un QR para mostrar en pantalla (el acceso previo de una visita, la huella del conserje en la caseta). `data-code`
 * lleva lo que dice, para los tests.
 * ! Oscuro sobre blanco también en modo oscuro: invertido, muchos lectores no lo leen.
 */
export function QrCode({ value, label, className = "" }: Props) {
  const modules = qrModules(value);
  const size = modules.length + 8;
  const path = modules.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + 4} ${y + 4}h1v1h-1z` : ""))).join("");
  return (
    <svg
      role="img"
      aria-label={label}
      data-code={value}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className={`w-full max-w-64 rounded-xl ${className}`}
    >
      <rect width={size} height={size} fill="white" />
      <path d={path} fill="black" />
    </svg>
  );
}

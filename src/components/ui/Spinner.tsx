/** Círculo de carga. Con movimiento reducido queda quieto: el texto o el botón de al lado dicen qué pasa. */
export function Spinner({ className }: { className: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block animate-spin rounded-full border-2 border-border border-t-primary motion-reduce:animate-none ${className}`}
    />
  );
}

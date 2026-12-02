/** Ayuda bajo el texto de una publicación: el mismo formato que WhatsApp. */
export function FormatHint({ id }: { id: string }) {
  return (
    <p id={id} className="mt-1 text-sm text-muted">
      Como en WhatsApp: <span className="font-mono">*negrita*</span>, <span className="font-mono">_cursiva_</span> y{" "}
      <span className="font-mono">~tachado~</span>.
    </p>
  );
}

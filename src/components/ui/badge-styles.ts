/**
 * * El color de una etiqueta dice una sola cosa: `warning`, algo espera respuesta o está atrasado (Abierta, Pendiente,
 * * Atrasada); `neutral`, solo describe (Arrendada, Frecuente, la etiqueta de una publicación). Lo grave va en rojo.
 */
export const badgeTone = {
  warning: "border border-transparent bg-warning text-warning-foreground",
  neutral: "border border-border bg-surface text-foreground",
} as const;

export const badgeClass = (tone: keyof typeof badgeTone): string =>
  `rounded-full px-2 py-0.5 text-xs font-semibold ${badgeTone[tone]}`;

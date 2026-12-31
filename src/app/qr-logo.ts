import type { QrLogo } from "@/lib/qr";
import { site } from "@/lib/site";

/** El símbolo de la comunidad para el centro de los QR; sin símbolo en la config, los QR van solos. */
export const qrLogo: QrLogo | undefined = site.branding.mark
  ? { src: site.branding.mark, color: site.theme.primary }
  : undefined;

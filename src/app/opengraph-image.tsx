import { ImageResponse } from "next/og";
import { site } from "@/lib/site";
import { publicFileAsDataUrl } from "@/lib/brand";
import { initialsOf } from "@/components/brand/AppIconImage";
import { ShareImage } from "@/components/brand/ShareImage";

// * Imagen que muestran WhatsApp y el correo al compartir el enlace de la app.
export const alt = site.name;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  return new ImageResponse(
    <ShareImage
      name={site.name}
      tagline={site.tagline}
      initials={initialsOf(site.shortName)}
      markSrc={site.branding.mark && (await publicFileAsDataUrl(site.branding.mark))}
      background={site.theme.primary}
      foreground={site.theme.primaryForeground}
      height={size.height}
    />,
    size,
  );
}

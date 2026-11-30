import { ImageResponse } from "next/og";
import { site } from "@/lib/site";
import { AppIconImage, initialsOf } from "@/components/brand/AppIconImage";

// TODO: reemplazar por el árbol del logo (public/logos) cuando esté el archivo en alta resolución.
export const size = { width: 512, height: 512 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    <AppIconImage
      initials={initialsOf(site.shortName)}
      background={site.theme.primary}
      foreground={site.theme.primaryForeground}
      size={size.width}
    />,
    size,
  );
}

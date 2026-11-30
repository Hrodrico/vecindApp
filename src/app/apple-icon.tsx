import { ImageResponse } from "next/og";
import { site } from "@/lib/site";
import { publicFileAsDataUrl } from "@/lib/brand";
import { AppIconImage, initialsOf } from "@/components/brand/AppIconImage";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default async function AppleIcon() {
  return new ImageResponse(
    <AppIconImage
      markSrc={site.branding.mark && (await publicFileAsDataUrl(site.branding.mark))}
      initials={initialsOf(site.shortName)}
      background={site.theme.primary}
      foreground={site.theme.primaryForeground}
      size={size.width}
    />,
    size,
  );
}

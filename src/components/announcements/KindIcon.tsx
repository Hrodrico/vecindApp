import type { AnnouncementKind } from "@/types/content";
import { MegaphoneIcon, SearchIcon, WarningTriangleIcon, WrenchIcon } from "@/components/ui/icons";

const icons = {
  works: WrenchIcon,
  service: WarningTriangleIcon,
  lost_found: SearchIcon,
  notice: MegaphoneIcon,
} satisfies Record<AnnouncementKind, unknown>;

type Props = { kind: AnnouncementKind; className?: string };

/** Ícono de cada tipo de aviso, igual al publicar, en el listado y en el inicio. */
export function KindIcon({ kind, className }: Props) {
  const Icon = icons[kind];
  return <Icon aria-hidden className={className} />;
}

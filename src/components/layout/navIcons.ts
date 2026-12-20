import type { NavIcon } from "@/lib/navigation";
import {
  BadgeIcon,
  BookIcon,
  ChartIcon,
  ClipboardIcon,
  HomeIcon,
  MegaphoneIcon,
  PackageIcon,
  ParkingIcon,
  PawIcon,
  SettingsIcon,
  UsersIcon,
  WallIcon,
} from "@/components/ui/icons";

/** Ícono de cada destino de la navegación (barra lateral y barra inferior). */
export const navIcons: Record<NavIcon, typeof HomeIcon> = {
  home: HomeIcon,
  parking: ParkingIcon,
  wall: WallIcon,
  visitors: BadgeIcon,
  community: UsersIcon,
  maintenance: ClipboardIcon,
  pets: PawIcon,
  parcels: PackageIcon,
  announcements: MegaphoneIcon,
  logbook: BookIcon,
  indicators: ChartIcon,
  settings: SettingsIcon,
};

import Link from "next/link";
import { HOME_ANNOUNCEMENTS, homeOrder } from "@/lib/announcements";
import { moduleHrefs } from "@/lib/navigation";
import { site } from "@/lib/site";
import { AnnouncementCard } from "@/components/announcements/AnnouncementCard";
import { ChevronRightIcon } from "@/components/ui/icons";
import { announcementItem } from "../avisos/view";
import type { HomeData } from "./load";

/** Los avisos vigentes más importantes, con el enlace a todos; sin ninguno, no ocupa lugar. */
export function HomeAnnouncements({ home }: { home: HomeData }) {
  const { announcements, announcementsViewer, now, term } = home;
  if (announcements.length === 0) return null;
  return (
    <section aria-labelledby="avisos" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="avisos" className="font-semibold">
          {site.labels.announcements}
        </h2>
        <Link
          href={moduleHrefs.announcements}
          className="-my-2 flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:underline"
        >
          {announcements.length > HOME_ANNOUNCEMENTS ? `Ver los ${announcements.length}` : "Ver todos"}
          <span className="sr-only"> los avisos</span>
          <ChevronRightIcon aria-hidden className="h-4 w-4" />
        </Link>
      </div>
      <ul className="space-y-3">
        {homeOrder(announcements)
          .slice(0, HOME_ANNOUNCEMENTS)
          .map((item) => (
            <li key={item.id}>
              <AnnouncementCard
                headingLevel={3}
                // * Sin el detalle: en el inicio basta con saber qué pasa y cuándo.
                item={{ ...announcementItem(item, { viewer: announcementsViewer, now, term }), excerpt: undefined }}
              />
            </li>
          ))}
      </ul>
    </section>
  );
}

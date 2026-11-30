import type { CommunityLink } from "@/types/content";
import { ExternalLinkIcon } from "@/components/ui/icons";

type Props = {
  links: CommunityLink[];
};

/** Enlaces a documentos y formularios externos; se abren en otra pestaña. */
export function LinkList({ links }: Props) {
  return (
    <ul className="divide-y divide-border rounded-2xl border border-border bg-background">
      {links.map((link) => (
        <li key={link.id}>
          <a
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 transition hover:bg-surface active:bg-surface"
          >
            <span className="min-w-0">
              <span className="block font-medium">{link.label}</span>
              {link.description && <span className="block text-sm text-muted">{link.description}</span>}
            </span>
            <ExternalLinkIcon className="h-5 w-5 shrink-0 text-muted" />
            <span className="sr-only"> (se abre en otra pestaña)</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

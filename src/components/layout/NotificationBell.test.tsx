import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { NotificationItem } from "@/components/notifications/NotificationList";
import { NotificationBell } from "./NotificationBell";

const item: NotificationItem = {
  id: "n1",
  title: "Nuevo en el muro: Corte de agua",
  body: "Publicó Carla Demo.",
  href: "/muro/p1",
  dateLabel: "09/12/2026",
  dateTime: "2026-12-09T15:00:00.000Z",
  unread: true,
};

function renderBell(props: Partial<Parameters<typeof NotificationBell>[0]> = {}) {
  return render(
    <NotificationBell
      href="/notificaciones"
      badge="1"
      label="Notificaciones, 1 sin leer"
      items={[item]}
      openAction={vi.fn()}
      markAllAction={vi.fn(async () => ({ status: "success" as const, message: "" }))}
      {...props}
    />,
  );
}

describe("NotificationBell", () => {
  it("dice cuántas faltan por leer y al tocarla muestra las no leídas", () => {
    renderBell();
    const bell = screen.getByText("1").closest("summary")!;
    expect(bell).toHaveAccessibleName("Notificaciones, 1 sin leer");
    fireEvent.click(bell);
    const panel = screen.getByRole("group", { name: "Notificaciones sin leer" });
    const list = within(panel).getByRole("list", { name: "Últimas sin leer" });
    expect(within(list).getByRole("button", { name: /No leída: Nuevo en el muro: Corte de agua/ })).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: "Marcar todas como leídas" })).toBeInTheDocument();
    expect(within(panel).getByRole("link", { name: "Ver todas" })).toHaveAttribute("href", "/notificaciones");
  });

  it("sin no leídas dice que está al día y no ofrece marcarlas", () => {
    renderBell({ badge: null, label: "Notificaciones", items: [] });
    expect(screen.getByText(/Estás al día/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Marcar todas como leídas" })).not.toBeInTheDocument();
  });
});

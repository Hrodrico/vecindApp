import { act, fireEvent, render, screen, within } from "@testing-library/react";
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
      unread={1}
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
    const { container } = renderBell({ unread: 0, badge: null, label: "Notificaciones", items: [] });
    expect(screen.getByText(/Estás al día/)).toBeInTheDocument();
    expect(container.querySelector("summary svg")).toHaveAttribute("fill", "none");
    expect(screen.queryByRole("button", { name: "Marcar todas como leídas" })).not.toBeInTheDocument();
  });

  it("se rellena con no leídas y se balancea solo cuando llega una nueva", () => {
    sessionStorage.clear();
    const { container, rerender } = renderBell();
    const bell = () => container.querySelector("summary svg")!;
    expect(bell()).toHaveAttribute("fill", "currentColor");
    expect(bell()).toHaveAttribute("data-ringing", "true");
    // * jsdom no tiene AnimationEvent: React escucha el nombre con prefijo.
    act(() => void bell().dispatchEvent(new Event("webkitAnimationEnd", { bubbles: true })));
    expect(bell()).not.toHaveAttribute("data-ringing");

    // * La misma cantidad (otra página) no la vuelve a mover; una más, sí.
    const props = {
      href: "/notificaciones",
      label: "Notificaciones",
      items: [item],
      openAction: vi.fn(),
      markAllAction: vi.fn(async () => ({ status: "success" as const, message: "" })),
    };
    rerender(<NotificationBell {...props} unread={1} badge="1" />);
    expect(bell()).not.toHaveAttribute("data-ringing");
    rerender(<NotificationBell {...props} unread={2} badge="2" />);
    expect(bell()).toHaveAttribute("data-ringing", "true");
  });
});

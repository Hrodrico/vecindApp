import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NotificationList, type NotificationItem } from "./NotificationList";

const items: NotificationItem[] = [
  {
    id: "n1",
    title: "Visita frecuente aprobada",
    body: "Marta Soto ya entra sin anunciarse.",
    href: "/visitas/frecuentes",
    dateLabel: "09/12/2026",
    dateTime: "2026-12-09T15:00:00.000Z",
    unread: true,
  },
  {
    id: "n2",
    title: "Nueva publicación: Corte de agua",
    body: "Publicó Carla Demo en el muro.",
    href: null,
    dateLabel: "08/12/2026",
    dateTime: "2026-12-08T15:00:00.000Z",
    unread: false,
  },
];

const open = async () => {};

describe("NotificationList", () => {
  it("muestra cada notificación con su fecha y marca las no leídas", () => {
    render(<NotificationList items={items} openAction={open} empty={<p>Vacío</p>} />);
    const list = screen.getByRole("list", { name: "Notificaciones" });
    const [unread, read] = within(list).getAllByRole("listitem");
    expect(within(unread).getByRole("button", { name: /No leída: Visita frecuente aprobada/ })).toBeInTheDocument();
    expect(within(unread).getByText("09/12/2026")).toHaveAttribute("datetime", "2026-12-09T15:00:00.000Z");
    expect(unread).toHaveAttribute("data-unread", "true");
    expect(within(read).getByRole("button", { name: /^Nueva publicación: Corte de agua/ })).toBeInTheDocument();
    expect(read).not.toHaveAttribute("data-unread");
  });

  it("cada una es un formulario con su id, para marcarla como leída", () => {
    render(<NotificationList items={items} openAction={open} empty={<p>Vacío</p>} />);
    const hidden = document.querySelectorAll('input[type="hidden"][name="id"]');
    expect([...hidden].map((input) => (input as HTMLInputElement).value)).toEqual(["n1", "n2"]);
  });

  it("sin notificaciones muestra el vacío", () => {
    render(<NotificationList items={[]} openAction={open} empty={<p>No tienes notificaciones</p>} />);
    expect(screen.getByText("No tienes notificaciones")).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
  });
});

import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MaintenanceList, type MaintenanceListItem } from "./MaintenanceList";

const item: MaintenanceListItem = {
  id: "m1",
  href: "/mantencion/m1",
  title: "Luminaria quemada",
  categoryLabel: "Iluminación",
  status: "open",
  statusLabel: "Abierta",
  urgent: true,
  placeLabel: "Espacio común",
  createdLabel: "Hoy, 10:15",
  photoCount: 2,
};

describe("MaintenanceList", () => {
  it("muestra estado, urgencia, categoría, lugar, fecha y fotos, y enlaza al detalle", () => {
    render(<MaintenanceList items={[item]} emptyText="Sin solicitudes." />);
    const link = screen.getByRole("link", { name: /Luminaria quemada/ });
    expect(link).toHaveAttribute("href", "/mantencion/m1");
    for (const text of ["Abierta", "Urgente", "Iluminación"]) expect(within(link).getByText(text)).toBeInTheDocument();
    expect(link).toHaveTextContent("Espacio común · Hoy, 10:15 · 2 fotos");
  });

  it("sin solicitudes muestra el texto vacío", () => {
    render(<MaintenanceList items={[]} emptyText="No hay solicitudes pendientes." />);
    expect(screen.getByText("No hay solicitudes pendientes.")).toBeInTheDocument();
  });
});

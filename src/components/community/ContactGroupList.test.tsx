import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ContactGroup } from "@/types/content";
import { ContactGroupList } from "./ContactGroupList";

const groups: ContactGroup[] = [
  {
    id: "committee",
    title: "Comité",
    email: "comite@demo.invalid",
    contacts: [{ id: "c1", name: "Ana Demo", role: "Presidenta", unitLabel: "Casa 1" }],
  },
  { id: "concierge", title: "Conserjería", phone: "+56 9 0000 0002", contacts: [] },
  { id: "admin", title: "Administración", contacts: [{ id: "c2", name: "Juan Demo", phone: "+56 9 0000 0001" }] },
];

describe("ContactGroupList", () => {
  it("muestra cada grupo con sus contactos, cargo y vivienda", () => {
    render(<ContactGroupList groups={groups} />);
    const committee = screen.getByRole("region", { name: "Comité" });
    expect(within(committee).getByText("Ana Demo")).toBeInTheDocument();
    expect(within(committee).getByText("Presidenta · Casa 1")).toBeInTheDocument();
  });

  it("enlaza el teléfono para llamar y por WhatsApp", () => {
    render(<ContactGroupList groups={groups} />);
    expect(screen.getByRole("link", { name: "Llamar a Conserjería: +56 9 0000 0002" })).toHaveAttribute(
      "href",
      "tel:+56900000002",
    );
    expect(screen.getByRole("link", { name: "WhatsApp a Juan Demo" })).toHaveAttribute(
      "href",
      "https://wa.me/56900000001",
    );
  });

  it("enlaza el correo del grupo", () => {
    render(<ContactGroupList groups={groups} />);
    expect(screen.getByRole("link", { name: /^Escribir a Comité/ })).toHaveAttribute(
      "href",
      "mailto:comite@demo.invalid",
    );
  });
});

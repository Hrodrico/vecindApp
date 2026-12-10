import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ContactGroup } from "@/types/content";
import { ContactGroupList, splitColumns } from "./ContactGroupList";

const groups: ContactGroup[] = [
  {
    id: "committee",
    title: "Comité",
    email: "comite@demo.invalid",
    contacts: [{ id: "c1", name: "Ana Demo", role: "Presidenta", unitLabel: "Casa 1" }],
  },
  { id: "concierge", title: "Conserjería", phone: "9 0000 0002", contacts: [] },
  { id: "admin", title: "Administración", contacts: [{ id: "c2", name: "Juan Demo", phone: "9 0000 0001" }] },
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
    expect(screen.getByRole("link", { name: "Llamar a Conserjería: 9 0000 0002" })).toHaveAttribute(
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

describe("splitColumns", () => {
  const person = (id: string) => ({ id, name: id, phone: "9 0000 0000" });
  const big: ContactGroup = { id: "big", title: "Grande", contacts: ["a", "b", "c", "d"].map(person) };
  const small = (id: string): ContactGroup => ({ id, title: id, phone: "9 0000 0000", contacts: [] });

  it("deja un grupo grande solo y apila los chicos al lado, sin cambiar el orden", () => {
    const columns = splitColumns([big, small("x"), small("y"), small("z")]);
    expect(columns.map((column) => column.map((group) => group.id))).toEqual([["big"], ["x", "y", "z"]]);
  });

  it("con un solo grupo usa una columna", () => {
    expect(splitColumns([big])).toEqual([[big]]);
  });

  it("reparte grupos parecidos por mitades", () => {
    const columns = splitColumns(["a", "b", "c", "d"].map(small));
    expect(columns.map((column) => column.length)).toEqual([2, 2]);
  });
});

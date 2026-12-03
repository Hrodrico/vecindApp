import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SignInList } from "./SignInList";

describe("SignInList", () => {
  it("lista a cada persona con su detalle y su último ingreso", () => {
    render(
      <SignInList
        label="Comité"
        items={[
          {
            id: "a",
            name: "Ana",
            detail: "Comité · Casa 2",
            signIn: { label: "Último ingreso: Hoy, 10:15", signedIn: true },
          },
          {
            id: "b",
            name: "Beto",
            detail: "Comité · Casa 3",
            signIn: { label: "Nunca ha ingresado", signedIn: false },
          },
        ]}
      />,
    );
    const items = within(screen.getByRole("list", { name: "Comité" })).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Casa 2");
    expect(within(items[0]).getByText("Último ingreso: Hoy, 10:15")).toHaveAttribute("data-signed-in", "true");
    expect(within(items[1]).getByText("Nunca ha ingresado")).toHaveAttribute("data-signed-in", "false");
  });
});

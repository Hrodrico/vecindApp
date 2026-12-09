import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { NAV_COLLAPSED_STORAGE_KEY } from "@/lib/navigation";
import { NavCollapseToggle } from "./NavCollapseToggle";

afterEach(() => {
  delete document.documentElement.dataset.navCollapsed;
  localStorage.clear();
});

describe("NavCollapseToggle", () => {
  it("comprime la barra y lo recuerda; al volver a tocarlo la expande y borra la preferencia", async () => {
    const user = userEvent.setup();
    render(<NavCollapseToggle controls="barra" />);
    const button = screen.getByRole("button", { name: "Menú lateral" });
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button).toHaveAttribute("aria-controls", "barra");

    await user.click(button);
    expect(button).toHaveAttribute("aria-expanded", "false");
    // * El globo dice qué hará: queda como su descripción.
    expect(button).toHaveAccessibleDescription("Expandir menú");
    expect(document.documentElement.dataset.navCollapsed).toBe("true");
    expect(localStorage.getItem(NAV_COLLAPSED_STORAGE_KEY)).toBe("true");

    await user.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(document.documentElement.dataset.navCollapsed).toBeUndefined();
    expect(localStorage.getItem(NAV_COLLAPSED_STORAGE_KEY)).toBeNull();
  });
});

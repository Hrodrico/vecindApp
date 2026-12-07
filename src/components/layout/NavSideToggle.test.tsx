import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { NAV_SIDE_STORAGE_KEY } from "@/lib/navigation";
import { NavSideToggle } from "./NavSideToggle";

afterEach(() => {
  delete document.documentElement.dataset.navSide;
  localStorage.clear();
});

describe("NavSideToggle", () => {
  it("parte a la izquierda y recuerda la derecha al elegirla", async () => {
    const user = userEvent.setup();
    render(<NavSideToggle />);
    expect(screen.getByRole("radio", { name: "Izquierda" })).toBeChecked();

    await user.click(screen.getByRole("radio", { name: "Derecha" }));
    expect(screen.getByRole("radio", { name: "Derecha" })).toBeChecked();
    expect(document.documentElement.dataset.navSide).toBe("right");
    expect(localStorage.getItem(NAV_SIDE_STORAGE_KEY)).toBe("right");
  });

  it("volver a la izquierda borra la preferencia", async () => {
    const user = userEvent.setup();
    document.documentElement.dataset.navSide = "right";
    localStorage.setItem(NAV_SIDE_STORAGE_KEY, "right");
    render(<NavSideToggle />);

    await user.click(screen.getByRole("radio", { name: "Izquierda" }));
    expect(document.documentElement.dataset.navSide).toBeUndefined();
    expect(localStorage.getItem(NAV_SIDE_STORAGE_KEY)).toBeNull();
  });
});

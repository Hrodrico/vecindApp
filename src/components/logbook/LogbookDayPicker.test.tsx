import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LogbookDayPicker } from "./LogbookDayPicker";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const props = { day: "2026-12-14", today: "2026-12-14", label: "Hoy, lunes, 14 de diciembre", path: "/libro" };

describe("LogbookDayPicker", () => {
  beforeEach(() => {
    push.mockReset();
    // * jsdom esconde todo `[popover]` pero no tiene `showPopover()`: se simula mostrándolo.
    HTMLElement.prototype.showPopover = function (this: HTMLElement) {
      this.style.display = "block";
    };
  });

  it("muestra el día como título y salta al día elegido, con el filtro que tenía", async () => {
    render(<LogbookDayPicker {...props} params={{ tipo: "reclamos" }} headingId="dia" />);
    expect(screen.getByRole("heading", { name: "Hoy, lunes, 14 de diciembre" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Hoy, lunes, 14 de diciembre" }));
    expect(screen.getByRole("button", { name: /15 de diciembre de 2026/ })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: /^lunes, 7 de diciembre de 2026/ }));
    expect(push).toHaveBeenCalledWith("/libro?tipo=reclamos&dia=2026-12-07");
  });

  it("hoy no va en la URL", async () => {
    render(<LogbookDayPicker {...props} day="2026-12-07" params={{}} headingId="dia" />);
    await userEvent.click(screen.getByRole("button", { name: /Hoy, lunes, 14 de diciembre/ }));
    await userEvent.click(screen.getByRole("button", { name: /^Hoy, lunes, 14 de diciembre de 2026/ }));
    expect(push).toHaveBeenCalledWith("/libro");
  });
});

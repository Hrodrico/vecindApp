import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LogbookDayPicker } from "./LogbookDayPicker";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const props = { day: "2026-12-14", today: "2026-12-14", label: "Hoy, lunes, 14 de diciembre", path: "/libro" };

describe("LogbookDayPicker", () => {
  beforeEach(() => push.mockReset());

  it("muestra el día como título y salta al día elegido, con el filtro que tenía", () => {
    render(<LogbookDayPicker {...props} params={{ tipo: "reclamos" }} headingId="dia" />);
    expect(screen.getByRole("heading", { name: "Hoy, lunes, 14 de diciembre" })).toBeInTheDocument();
    const input = screen.getByLabelText("Elegir otro día");
    expect(input).toHaveAttribute("max", "2026-12-14");
    fireEvent.change(input, { target: { value: "2026-12-07" } });
    expect(push).toHaveBeenCalledWith("/libro?tipo=reclamos&dia=2026-12-07");
  });

  it("hoy no va en la URL", () => {
    render(<LogbookDayPicker {...props} day="2026-12-07" params={{}} headingId="dia" />);
    fireEvent.change(screen.getByLabelText("Elegir otro día"), { target: { value: "2026-12-14" } });
    expect(push).toHaveBeenCalledWith("/libro");
  });
});

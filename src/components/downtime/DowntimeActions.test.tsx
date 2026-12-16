import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DowntimeActions } from "./DowntimeActions";

const action = async () => ({ status: "idle" as const });
const confirm = (id: string, trigger: string) => ({
  id,
  action,
  trigger,
  title: `¿${trigger}?`,
  text: "Detalle.",
  confirm: trigger,
  keep: "Cancelar",
});

describe("DowntimeActions", () => {
  it("mientras se confirma una acción, la otra no se muestra", () => {
    render(
      <DowntimeActions actions={[confirm("start", "Encender ahora"), confirm("cancel", "Cancelar mantención")]} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Encender ahora" }));
    expect(screen.queryByRole("button", { name: "Cancelar mantención" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByRole("button", { name: "Cancelar mantención" })).toBeInTheDocument();
  });
});

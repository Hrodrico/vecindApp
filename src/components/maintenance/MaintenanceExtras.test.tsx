import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MaintenanceComments } from "./MaintenanceComments";
import { MaintenanceConfirmation } from "./MaintenanceConfirmation";
import { MaintenanceSupportButton } from "./MaintenanceSupportButton";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

const action = vi.fn(async () => ({ status: "idle" as const }));

describe("MaintenanceSupportButton", () => {
  it("indica si ya se sumó y envía el cambio contrario", () => {
    const { container } = render(
      <MaintenanceSupportButton requestId="m1" supported countLabel="A 2 vecinos más les pasa" action={action} />,
    );
    expect(screen.getByRole("button", { name: "A mí también me pasa" })).toHaveAttribute("aria-pressed", "true");
    expect(container.querySelector('input[name="supported"]')).toHaveValue("false");
    expect(screen.getByText("A 2 vecinos más les pasa")).toBeInTheDocument();
  });
});

describe("MaintenanceComments", () => {
  const items = [{ id: "c1", body: "¿Cuándo vienen?", authorLabel: "Tú", dateLabel: "Hoy, 10:15" }];

  it("lista las preguntas y deja escribir a quien participa", () => {
    render(<MaintenanceComments requestId="m1" items={items} maxLength={1000} action={action} />);
    expect(screen.getByRole("list", { name: "Preguntas y respuestas" })).toHaveTextContent("¿Cuándo vienen?");
    expect(screen.getByText("Tú · Hoy, 10:15")).toBeInTheDocument();
    expect(screen.getByLabelText("Escribe una pregunta o respuesta")).toBeInTheDocument();
  });

  it("sin acción solo se leen, y sin preguntas no muestra nada", () => {
    const { container, rerender } = render(<MaintenanceComments requestId="m1" items={items} maxLength={1000} />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    rerender(<MaintenanceComments requestId="m1" items={[]} maxLength={1000} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("MaintenanceConfirmation", () => {
  it("pregunta si quedó resuelto, con el plazo para responder", () => {
    render(<MaintenanceConfirmation requestId="m1" days={7} action={action} />);
    expect(screen.getByRole("heading", { name: "¿Quedó resuelto?" })).toBeInTheDocument();
    expect(screen.getByText(/Si no respondes en 7 días/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sí, quedó resuelto" })).toBeInTheDocument();
    expect(screen.getByText("No, sigue el problema")).toBeInTheDocument();
  });
});

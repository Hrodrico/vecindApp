import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ShiftStartForm } from "./ShiftStartForm";

const roster = [
  { id: "c1", name: "Ana Soto", pending: false, hasPin: true },
  { id: "c2", name: "Pedro Rojas", pending: true, hasPin: false },
  { id: "c3", name: "Luis Díaz", pending: false, hasPin: true, lockedLabel: "PIN bloqueado hasta las 10:15" },
];

describe("ShiftStartForm", () => {
  it("lista a los conserjes; un PIN bloqueado no se puede elegir", () => {
    render(<ShiftStartForm roster={roster} pinLength={4} action={vi.fn()} />);
    expect(screen.getByRole("radio", { name: /Ana Soto/ })).toBeEnabled();
    expect(screen.getByRole("radio", { name: "Pedro Rojas" })).toHaveAccessibleDescription(
      "Reemplazo, pendiente de aprobación",
    );
    expect(screen.getByRole("radio", { name: "Luis Díaz" })).toBeDisabled();
  });

  it("la primera vez avisa que el PIN que escriba quedará como el suyo", () => {
    render(<ShiftStartForm roster={roster} pinLength={4} action={vi.fn()} />);
    fireEvent.click(screen.getByRole("radio", { name: /Pedro Rojas/ }));
    expect(screen.getByLabelText("PIN")).toHaveAccessibleDescription(/primera vez/);
  });

  it("el PIN solo acepta dígitos hasta su largo y no envía sin nombre", () => {
    const action = vi.fn();
    render(<ShiftStartForm roster={roster} pinLength={4} action={action} />);
    const pin = screen.getByLabelText("PIN");
    fireEvent.change(pin, { target: { value: "12a345" } });
    expect(pin).toHaveValue("1234");
    fireEvent.click(screen.getByRole("button", { name: "Empezar turno" }));
    expect(screen.getByText("Elige tu nombre.")).toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
  });

  it("“Sigo yo”: quien trabajaba aquí sigue con solo su PIN, sin elegir su nombre", () => {
    const { container } = render(<ShiftStartForm roster={[]} continueAs={roster[0]} pinLength={4} action={vi.fn()} />);
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(container.querySelector('input[name="conciergeId"]')).toHaveValue("c1");
    expect(screen.getByLabelText("PIN")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Seguir con mi turno" })).toBeInTheDocument();
  });

  describe("con la huella encendida", () => {
    const withPasskey = [
      { id: "c1", name: "Ana Soto", pending: false, hasPin: true, hasPasskey: true },
      roster[1],
      {
        ...roster[2],
        hasPasskey: true,
      },
    ];
    const fingerprint = () => ({
      start: vi.fn().mockResolvedValue({ status: "ready", id: "r1", url: "https://app.test/huella/r1", seconds: 120 }),
      poll: vi.fn().mockResolvedValue({ status: "pending" }),
      pollMs: 60_000,
    });

    it("quien registró su huella ve el QR, y el PIN queda de respaldo", async () => {
      const option = fingerprint();
      render(<ShiftStartForm roster={withPasskey} pinLength={4} action={vi.fn()} fingerprint={option} />);
      fireEvent.click(screen.getByRole("radio", { name: /Ana Soto/ }));
      expect(await screen.findByRole("img", { name: /QR para identificarte: Ana Soto/ })).toHaveAttribute(
        "data-code",
        "https://app.test/huella/r1",
      );
      expect(option.start).toHaveBeenCalledWith("c1", "verify");
      expect(screen.queryByLabelText("PIN")).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Usar mi PIN" }));
      expect(screen.getByLabelText("PIN")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Usar mi huella" }));
      expect(await screen.findByRole("img", { name: /QR para identificarte/ })).toBeInTheDocument();
    });

    it("quien no la tiene sigue con su PIN, y un PIN bloqueado no impide usar la huella", () => {
      render(<ShiftStartForm roster={withPasskey} pinLength={4} action={vi.fn()} fingerprint={fingerprint()} />);
      expect(screen.getByRole("radio", { name: /Luis Díaz/ })).toBeEnabled();
      fireEvent.click(screen.getByRole("radio", { name: /Pedro Rojas/ }));
      expect(screen.getByLabelText("PIN")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Usar mi huella" })).not.toBeInTheDocument();
    });
  });
});

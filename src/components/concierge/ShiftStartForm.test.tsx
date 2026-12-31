import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ShiftStartForm } from "./ShiftStartForm";

const roster = [
  { id: "c1", name: "Ana Soto", pending: false, hasPin: true },
  { id: "c2", name: "Pedro Rojas", pending: true, hasPin: false },
  { id: "c3", name: "Luis Díaz", pending: false, hasPin: true, lockedLabel: "PIN bloqueado hasta las 10:15" },
];

describe("ShiftStartForm", () => {
  it("lista a los conserjes; un PIN bloqueado no se puede elegir", () => {
    render(<ShiftStartForm roster={roster} pinLength={4} action={vi.fn()} replacement={null} />);
    expect(screen.getByRole("radio", { name: /Ana Soto/ })).toBeEnabled();
    expect(screen.getByRole("radio", { name: "Pedro Rojas" })).toHaveAccessibleDescription(
      "Reemplazo, pendiente de aprobación",
    );
    expect(screen.getByRole("radio", { name: "Luis Díaz" })).toBeDisabled();
  });

  it("la primera vez avisa que el PIN que escriba quedará como el suyo", () => {
    render(<ShiftStartForm roster={roster} pinLength={4} action={vi.fn()} replacement={null} />);
    fireEvent.click(screen.getByRole("radio", { name: /Pedro Rojas/ }));
    expect(screen.getByLabelText("PIN")).toHaveAccessibleDescription(/primera vez/);
  });

  it("sin elegir a nadie no pide el PIN; al elegir, solo acepta dígitos hasta su largo", () => {
    const action = vi.fn();
    render(<ShiftStartForm roster={roster} pinLength={4} action={action} replacement={null} />);
    expect(screen.getByText("Toca tu nombre para empezar")).toBeInTheDocument();
    expect(screen.queryByLabelText("PIN")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /Ana Soto/ }));
    const pin = screen.getByLabelText("PIN");
    fireEvent.change(pin, { target: { value: "12a" } });
    fireEvent.click(screen.getByRole("button", { name: "Empezar turno" }));
    expect(pin).toBeInvalid();
    expect(action).not.toHaveBeenCalled();
    fireEvent.change(pin, { target: { value: "12a345" } });
    expect(pin).toHaveValue("1234");
  });

  it("envía a quien se eligió, aunque la lista esté fuera del formulario, y no arrastra el PIN de otra persona", async () => {
    const action = vi.fn().mockResolvedValue({ status: "idle" });
    render(<ShiftStartForm roster={roster} pinLength={4} action={action} replacement={null} />);
    fireEvent.click(screen.getByRole("radio", { name: /Ana Soto/ }));
    fireEvent.change(screen.getByLabelText("PIN"), { target: { value: "9999" } });
    fireEvent.click(screen.getByRole("radio", { name: /Pedro Rojas/ }));
    expect(screen.getByLabelText("PIN")).toHaveValue("");
    fireEvent.change(screen.getByLabelText("PIN"), { target: { value: "1234" } });
    fireEvent.click(screen.getByRole("button", { name: "Empezar turno" }));
    await waitFor(() => expect(action).toHaveBeenCalled());
    expect(Object.fromEntries(action.mock.calls[0][1])).toMatchObject({ conciergeId: "c2", pin: "1234" });
  });

  it("“Sigo yo”: quien trabajaba aquí parte elegido y sigue con solo su PIN", () => {
    render(<ShiftStartForm roster={roster} continueAsId="c1" pinLength={4} action={vi.fn()} replacement={null} />);
    expect(screen.getByRole("radio", { name: /Ana Soto/ })).toBeChecked();
    expect(screen.getByRole("heading", { name: "Ana, ¿sigues hasta que llegue el relevo?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Seguir con mi turno" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /Pedro Rojas/ }));
    expect(screen.getByRole("button", { name: "Empezar turno" })).toBeInTheDocument();
  });

  it("quien no está en la lista se registra en el mismo panel", () => {
    render(<ShiftStartForm roster={roster} pinLength={4} action={vi.fn()} replacement={<p>Registro</p>} />);
    expect(screen.queryByText("Registro")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /Ana Soto/ }));
    fireEvent.click(screen.getByRole("button", { name: "No estoy en la lista" }));
    expect(screen.getByText("Registro")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Ana Soto/ })).not.toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: /Ana Soto/ }));
    expect(screen.queryByText("Registro")).not.toBeInTheDocument();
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
      render(
        <ShiftStartForm roster={withPasskey} pinLength={4} action={vi.fn()} fingerprint={option} replacement={null} />,
      );
      fireEvent.click(screen.getByRole("radio", { name: /Ana Soto/ }));
      expect(await screen.findByRole("img", { name: /QR para identificarte: Ana Soto/ })).toHaveAttribute(
        "data-code",
        "https://app.test/huella/r1",
      );
      expect(option.start).toHaveBeenCalledWith("c1", "verify");
      expect(screen.queryByLabelText("PIN")).not.toBeInTheDocument();
      // * Cada botón desaparece al tocarlo: el foco sigue en lo que apareció.
      const usePin = screen.getByRole("button", { name: "Usar mi PIN" });
      usePin.focus();
      fireEvent.click(usePin);
      await waitFor(() => expect(screen.getByLabelText("PIN")).toHaveFocus());
      const useFingerprint = screen.getByRole("button", { name: "Usar mi huella" });
      useFingerprint.focus();
      fireEvent.click(useFingerprint);
      expect(await screen.findByRole("img", { name: /QR para identificarte/ })).toBeInTheDocument();
      await waitFor(() => expect(screen.getByRole("region", { name: "QR para identificarte" })).toHaveFocus());
    });

    it("quien no la tiene sigue con su PIN, y un PIN bloqueado no impide usar la huella", () => {
      render(
        <ShiftStartForm
          roster={withPasskey}
          pinLength={4}
          action={vi.fn()}
          fingerprint={fingerprint()}
          replacement={null}
        />,
      );
      expect(screen.getByRole("radio", { name: /Luis Díaz/ })).toBeEnabled();
      fireEvent.click(screen.getByRole("radio", { name: /Pedro Rojas/ }));
      expect(screen.getByLabelText("PIN")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Usar mi huella" })).not.toBeInTheDocument();
    });
  });
});

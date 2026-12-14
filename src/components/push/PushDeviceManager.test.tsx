import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PushDeviceManager } from "./PushDeviceManager";
import { PushInvite } from "./PushInvite";

const result = { status: "success" as const, message: "Listo" };
const props = {
  description: "Te avisamos cuando llega una encomienda.",
  publicKey: "BAAA",
  enabled: false,
  enableAction: vi.fn(async () => result),
  disableAction: vi.fn(async () => result),
};

/** Navegador con avisos: jsdom no los trae. */
function stubBrowser(permission: NotificationPermission, subscribed = false) {
  const json = { endpoint: "https://fcm.googleapis.com/x", keys: { p256dh: "a", auth: "b" } };
  const subscription = { toJSON: () => json, unsubscribe: vi.fn(async () => true) };
  const registration = {
    pushManager: {
      getSubscription: vi.fn(async () => (subscribed ? subscription : null)),
      subscribe: vi.fn(async () => subscription),
    },
  };
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: {
      register: vi.fn(async () => registration),
      ready: Promise.resolve(registration),
      getRegistration: vi.fn(async () => registration),
    },
  });
  vi.stubGlobal("PushManager", function PushManager() {});
  vi.stubGlobal("Notification", { permission, requestPermission: vi.fn(async () => permission) });
  return { json, subscription };
}

/** La invitación solo sale en pantallas táctiles. */
const touch = () =>
  vi
    .spyOn(window, "matchMedia")
    .mockImplementation((query) => ({ matches: query.includes("coarse") }) as MediaQueryList);

afterEach(() => {
  Reflect.deleteProperty(navigator, "serviceWorker");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  props.enableAction.mockClear();
  props.disableAction.mockClear();
  localStorage.clear();
});

describe("PushDeviceManager", () => {
  it("activa los avisos: pide permiso y guarda el dispositivo", async () => {
    const { json } = stubBrowser("granted");
    render(<PushDeviceManager {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Activar avisos" }));
    await waitFor(() => expect(props.enableAction).toHaveBeenCalledWith(json));
  });

  it("si la persona no da el permiso, no guarda nada", async () => {
    stubBrowser("default");
    render(<PushDeviceManager {...props} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Activar avisos" })));
    expect(props.enableAction).not.toHaveBeenCalled();
  });

  it("ya activos, deja desactivarlos", async () => {
    const { subscription } = stubBrowser("granted", true);
    render(<PushDeviceManager {...props} enabled />);
    expect(screen.getByText("Activos en este dispositivo")).toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Desactivar" })));
    expect(props.disableAction).toHaveBeenCalled();
    expect(subscription.unsubscribe).toHaveBeenCalled();
  });

  it("si el navegador perdió la suscripción, vuelve a ofrecer activarlos", async () => {
    stubBrowser("granted");
    render(<PushDeviceManager {...props} enabled />);
    expect(await screen.findByRole("button", { name: "Activar avisos" })).toBeInTheDocument();
  });

  it("con el permiso bloqueado, dice cómo permitirlos", () => {
    stubBrowser("denied");
    render(<PushDeviceManager {...props} />);
    expect(screen.getByText(/bloqueados en este dispositivo/)).toBeInTheDocument();
  });

  it("en un iPhone sin la app instalada, explica cómo agregarla al inicio", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)");
    render(<PushDeviceManager {...props} />);
    expect(screen.getByText(/Agregar a inicio/)).toBeInTheDocument();
  });

  it("en un navegador sin avisos, lo dice", () => {
    render(<PushDeviceManager {...props} />);
    expect(screen.getByText(/no permite avisos/)).toBeInTheDocument();
  });
});

describe("PushInvite", () => {
  const title = "Recibe los avisos en tu celular";

  it("invita en el celular y la X la oculta para siempre", () => {
    stubBrowser("default");
    touch();
    const { unmount } = render(<PushInvite {...props} />);
    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Ocultar la invitación/ }));
    expect(screen.queryByRole("heading", { name: title })).not.toBeInTheDocument();
    unmount();
    render(<PushInvite {...props} />);
    expect(screen.queryByRole("heading", { name: title })).not.toBeInTheDocument();
  });

  it("en un iPhone sin la app instalada, muestra los pasos ahí mismo", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)");
    touch();
    render(<PushInvite {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Ver cómo activarlos" }));
    expect(screen.getByText(/Agregar a inicio/)).toBeInTheDocument();
  });

  it("no invita en el computador ni si ya están activos", () => {
    stubBrowser("granted", true);
    const { unmount } = render(<PushInvite {...props} />);
    expect(screen.queryByRole("heading", { name: title })).not.toBeInTheDocument();
    unmount();
    touch();
    render(<PushInvite {...props} enabled />);
    expect(screen.queryByRole("heading", { name: title })).not.toBeInTheDocument();
  });
});

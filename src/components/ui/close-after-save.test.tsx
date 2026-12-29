import { useState, type ReactNode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { VehicleList } from "@/components/residents/VehicleList";
import { DirectoryForm } from "@/components/directory/DirectoryForm";
import { MaintenanceEditForm } from "@/components/maintenance/MaintenanceEditForm";
import { MaintenanceStatusForm } from "@/components/maintenance/MaintenanceStatusForm";
import { UpcomingEventForm } from "@/components/wall/UpcomingEventForm";
import { ActionForm } from "./ActionForm";
import { ActionMenu } from "./ActionMenu";
import { AddDisclosure } from "./AddDisclosure";
import type { ActionResult } from "./action-result";

vi.mock("@/components/ui/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

const saved = async (): Promise<ActionResult> => ({ status: "success", message: "Guardado." });
const failed = async (): Promise<ActionResult> => ({ status: "error", message: "No se pudo." });
const disclosure = () => screen.getByText("Agregar").closest("details") as HTMLDetailsElement;

/** El panel del menú ⋮ con un formulario que se vuelve a crear al guardar, como hace la página con el dato nuevo. */
function Panel({ form }: { form: (action: () => Promise<ActionResult>) => ReactNode }) {
  const [version, setVersion] = useState(0);
  const save = async () => {
    setVersion((current) => current + 1);
    return saved();
  };
  return (
    <ActionMenu
      label="Opciones"
      actions={[{ id: "edit", label: "Editar", panel: <div key={version}>{form(save)}</div> }]}
    />
  );
}

async function openPanel() {
  await userEvent.click(screen.getByRole("button", { name: "Opciones" }));
  await userEvent.click(screen.getByRole("button", { name: "Editar" }));
}

describe("al guardar, el formulario se cierra", () => {
  it("la solicitud de mantención que se edita, aunque su formulario se vuelva a crear", async () => {
    const current = { title: "Luz", description: "", category: "light", priority: "low" };
    const categories = [{ value: "light", label: "Luces" }];
    render(
      <Panel
        form={(action) => (
          <MaintenanceEditForm requestId="m1" categories={categories} current={current} action={action} />
        )}
      />,
    );
    await openPanel();
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(screen.queryByRole("region", { name: "Editar" })).toBeNull());
    expect(screen.getByRole("button", { name: "Opciones" })).toHaveFocus();
  });

  it("el cambio de estado de mantención", async () => {
    const options = [{ value: "in-progress", label: "En progreso" }];
    render(
      <Panel form={(action) => <MaintenanceStatusForm requestId="m1" statusOptions={options} action={action} />} />,
    );
    await openPanel();
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(screen.queryByRole("region", { name: "Editar" })).toBeNull());
  });

  it("la patente nueva; con un error sigue abierta y conserva lo escrito", async () => {
    const action = vi.fn(failed);
    render(
      <VehicleList
        unitId="u1"
        unitLabel="Casa 1"
        plates={[{ value: "v1", label: "BBCC-12" }]}
        addAction={() => action()}
        deleteAction={saved}
      />,
    );
    const details = screen.getByText("Patente nueva").closest("details") as HTMLDetailsElement;
    await userEvent.click(screen.getByText("Patente nueva"));
    await userEvent.type(screen.getByLabelText("Patente"), "DDFF34");
    await userEvent.click(screen.getByRole("button", { name: "Agregar patente" }));
    expect(await screen.findByText("No se pudo.")).toBeInTheDocument();
    expect(details.open).toBe(true);
    expect(screen.getByLabelText("Patente")).not.toHaveValue("");

    action.mockImplementation(saved);
    await userEvent.click(screen.getByRole("button", { name: "Agregar patente" }));
    await waitFor(() => expect(details.open).toBe(false));
  });

  it("el próximo evento, y queda sin la fecha anterior", async () => {
    render(
      <AddDisclosure id="agregar" label="Agregar" defaultOpen>
        <UpcomingEventForm minDate="2026-12-01" action={saved} />
      </AddDisclosure>,
    );
    await userEvent.type(screen.getByLabelText("Evento"), "Navidad");
    await userEvent.click(screen.getByLabelText(/^Fecha/));
    await userEvent.click(screen.getByRole("button", { name: "Hoy", hidden: true }));
    expect(screen.getByLabelText(/^Fecha/)).toHaveAttribute("data-value", "2026-12-01");
    await userEvent.click(screen.getByRole("button", { name: "Anunciar en el inicio" }));
    await waitFor(() => expect(disclosure().open).toBe(false));
    expect(screen.getByLabelText(/^Fecha/)).toHaveAttribute("data-value", "");
  });

  it("lo que se agrega al directorio, y al reabrirlo parte en blanco", async () => {
    render(
      <AddDisclosure id="agregar" label="Agregar" defaultOpen>
        <DirectoryForm
          action={saved}
          fields={[{ name: "text", label: "Texto", multiline: true }]}
          submitLabel="Agregar información"
          idPrefix="info"
        />
      </AddDisclosure>,
    );
    await userEvent.type(screen.getByLabelText("Texto"), "Horario de la piscina");
    await userEvent.click(screen.getByRole("button", { name: "Agregar información" }));
    await waitFor(() => expect(disclosure().open).toBe(false));
    expect(screen.getByLabelText("Texto")).toHaveValue("");
  });
});

describe("el foco después de borrar", () => {
  function Comments() {
    const [shown, setShown] = useState(true);
    return (
      <section aria-label="Comentarios">
        {shown && (
          <ActionForm
            action={async () => {
              setShown(false);
              return saved();
            }}
          >
            <button type="submit">Borrar comentario</button>
          </ActionForm>
        )}
      </section>
    );
  }

  it("va a la sección, no al inicio de la página", async () => {
    render(<Comments />);
    await userEvent.click(screen.getByRole("button", { name: "Borrar comentario" }));
    await waitFor(() => expect(screen.getByRole("region", { name: "Comentarios" })).toHaveFocus());
  });
});

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CertificateImageField } from "./CertificateImageField";
import { LOGO_TEXTS, SIGNATURE_TEXTS } from "@/lib/certificates";

const saved = { pngBase64: "AAAA", width: 300, height: 100 };
const props = { maxWidth: 900, maxBytes: 300_000 };

describe("CertificateImageField", () => {
  it("sin imagen ofrece elegir una y la firma no se quita", () => {
    render(
      <CertificateImageField
        {...props}
        image={null}
        change={{ kind: "keep" }}
        onChange={vi.fn()}
        texts={SIGNATURE_TEXTS}
      />,
    );
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Elegir imagen de la firma")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Quitar/ })).not.toBeInTheDocument();
  });

  it("con logo lo muestra; quitarlo solo lo marca y se puede deshacer", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <CertificateImageField
        {...props}
        image={saved}
        change={{ kind: "keep" }}
        onChange={onChange}
        texts={LOGO_TEXTS}
      />,
    );
    expect(screen.getByRole("img", { name: "Logo guardado" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Quitar logo" }));
    expect(onChange).toHaveBeenCalledWith({ kind: "remove" });
    rerender(
      <CertificateImageField
        {...props}
        image={saved}
        change={{ kind: "remove" }}
        onChange={onChange}
        texts={LOGO_TEXTS}
      />,
    );
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText(LOGO_TEXTS.removed)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));
    expect(onChange).toHaveBeenLastCalledWith({ kind: "keep" });
  });

  it("una imagen elegida se ve sin guardar y se puede descartar", () => {
    const onChange = vi.fn();
    render(
      <CertificateImageField
        {...props}
        image={saved}
        change={{ kind: "replace", image: { pngBase64: "BBBB", width: 200, height: 80 } }}
        onChange={onChange}
        texts={SIGNATURE_TEXTS}
        error="Falta la firma"
      />,
    );
    expect(screen.getByRole("img", { name: "Firma elegida, aún sin guardar" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Falta la firma");
    fireEvent.click(screen.getByRole("button", { name: "Descartar" }));
    expect(onChange).toHaveBeenCalledWith({ kind: "keep" });
  });
});

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BankAccountCard } from "./BankAccountCard";

const account = {
  holder: "Condominio demo",
  taxId: "11.111.111-1",
  bank: "Banco demo",
  accountType: "Cuenta corriente",
  accountNumber: "000-000-000",
};

describe("BankAccountCard", () => {
  it("muestra los datos de la cuenta como pares término-valor", () => {
    render(<BankAccountCard account={account} />);
    expect(screen.getByText("N° de cuenta").nextSibling).toHaveTextContent("000-000-000");
    expect(screen.getByText("Banco demo")).toBeInTheDocument();
  });

  it("permite copiar el RUT y el número de cuenta", () => {
    render(<BankAccountCard account={account} />);
    expect(screen.getByRole("button", { name: "Copiar RUT" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copiar número de cuenta" })).toBeInTheDocument();
  });
});

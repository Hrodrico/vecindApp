import type { BankAccount } from "@/types/content";
import { CopyButton } from "@/components/ui/CopyButton";

type Props = {
  account: BankAccount;
};

/** Datos para transferir a la comunidad, con botones para copiar el RUT y el número de cuenta. */
export function BankAccountCard({ account }: Props) {
  const rows = [
    { label: "Titular", value: account.holder },
    { label: "RUT", value: account.taxId, copy: "Copiar RUT" },
    { label: "Banco", value: account.bank },
    { label: "Tipo", value: account.accountType },
    { label: "N° de cuenta", value: account.accountNumber, copy: "Copiar número de cuenta" },
  ];

  return (
    <dl className="divide-y divide-border rounded-2xl border border-border bg-background">
      {rows.map((row) => (
        <div key={row.label} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2">
          <div className="min-w-0">
            <dt className="text-sm text-muted">{row.label}</dt>
            <dd className="font-medium break-words">{row.value}</dd>
          </div>
          {row.copy && <CopyButton value={row.value} label={row.copy} />}
        </div>
      ))}
    </dl>
  );
}

import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { EXPIRED_REQUEST, isPasskeyRequestId } from "@/lib/concierge-passkeys";
import { getConciergePasskeyRequest } from "@/lib/data";
import { FingerprintCeremony } from "@/components/concierge/FingerprintCeremony";
import { Alert } from "@/components/ui/Alert";
import { FingerprintIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/Skeleton";
import { finishConciergePasskeyAction, startConciergePasskeyAction } from "../actions";

export const metadata: Metadata = {
  title: "Huella",
};

// * Cache Components exige al menos un parámetro; los demás se resuelven por petición.
export function generateStaticParams() {
  return [{ id: "_" }];
}

/**
 * Lo que abre el celular del conserje al escanear el QR de la caseta: fuera de la app y sin iniciar sesión (el
 * celular es personal; la cuenta de la caseta, compartida). No muestra datos: el primer nombre y el botón.
 */
export default function FingerprintRequestPage({ params }: PageProps<"/huella/[id]">) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <p className="text-sm font-semibold tracking-wider text-accent-text uppercase">{site.shortName}</p>
      <span aria-hidden className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/12 text-primary">
        <FingerprintIcon className="h-8 w-8" />
      </span>
      <h1 className="text-3xl font-bold tracking-tight">Huella</h1>
      <Suspense fallback={<Skeleton className="h-14 w-full max-w-sm rounded-full" />}>
        <RequestContent params={params} />
      </Suspense>
    </main>
  );
}

async function RequestContent({ params }: Pick<PageProps<"/huella/[id]">, "params">) {
  await connection();
  const { id } = await params;
  const request = isPasskeyRequestId(id) ? await getConciergePasskeyRequest(id) : null;
  if (!request || request.status !== "pending")
    return (
      <div className="w-full max-w-sm">
        <Alert severity="info">{EXPIRED_REQUEST}</Alert>
      </div>
    );
  return (
    <FingerprintCeremony
      firstName={request.firstName}
      purpose={request.purpose}
      start={startConciergePasskeyAction.bind(null, request.id)}
      finish={finishConciergePasskeyAction}
    />
  );
}

import type { ReactNode } from "react";
import { Alert } from "@/components/ui/Alert";
import type { Resident } from "@/types/content";

/** Una sección que esta persona no ve: apagada (`children`) o, si arrendó su casa, porque es de quien vive en ella. */
export function ModuleOff({ resident, children }: { resident: Pick<Resident, "absentOwner">; children: ReactNode }) {
  return (
    <Alert severity="info" role="status">
      {resident.absentOwner ? "Tu casa está arrendada: esto lo ve y lo maneja quien vive en ella." : children}
    </Alert>
  );
}

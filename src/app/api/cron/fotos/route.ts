import { demoMode } from "@/lib/demo-mode";
import { purgeExpiredMaintenancePhotos } from "@/lib/photo-purge";

/**
 * * Vercel Cron mensual (vercel.json): borra los archivos de las fotos de mantención que pasaron su plazo de
 * * conservación. Supabase no deja borrarlos por SQL, por eso lo hace la app con la Storage API.
 * ! Vercel envía `Authorization: Bearer <CRON_SECRET>`; sin ese secreto, la ruta no hace nada.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "No autorizado." }, { status: 401 });
  }
  if (demoMode) return Response.json({ deleted: 0, demo: true });
  const result = await purgeExpiredMaintenancePhotos();
  return Response.json(result, { status: result.error ? 500 : 200 });
}

import { execFileSync } from "node:child_process";

/**
 * * Las claves del Supabase local, leídas de `supabase status` (nunca de un .env, nunca se muestran). Se niega a
 * * seguir si la API no es la del propio computador: estos scripts nunca tocan el proyecto remoto.
 */
export function localSupabase() {
  const output = execFileSync("supabase", ["status", "-o", "env"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  const env = Object.fromEntries(
    output
      .split("\n")
      .map((line) => line.match(/^([A-Z_]+)="?(.*?)"?$/))
      .filter(Boolean)
      .map(([, key, value]) => [key, value]),
  );
  const url = new URL(env.API_URL ?? "http://invalid");
  if (!["127.0.0.1", "localhost"].includes(url.hostname))
    throw new Error("La API de Supabase no es local: estos scripts solo corren contra Supabase local.");
  return { url: env.API_URL, secretKey: env.SECRET_KEY || env.SERVICE_ROLE_KEY, publishableKey: env.PUBLISHABLE_KEY };
}

/**
 * * Las variables para que la app use Supabase local: sin modo demo y con los correos a Mailpit, nunca a un SMTP real.
 * * Van sobre las de `.env.local`, que pueden ser las del remoto (Next.js no pisa lo que ya trae el proceso).
 */
export function localAppEnv() {
  const { url, secretKey, publishableKey } = localSupabase();
  return {
    DEMO_MODE: "false",
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
    SUPABASE_SECRET_KEY: secretKey,
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: "54325",
    SMTP_USER: "",
    SMTP_PASSWORD: "",
    EMAIL_FROM_ADDRESS: "comunitara@example.com",
  };
}

/** Una consulta a la base local, con psql dentro del contenedor (filas separadas por tabulador). */
export function localQuery(sql) {
  const output = execFileSync(
    "docker",
    ["exec", "-i", "supabase_db_comunitara", "psql", "-U", "postgres", "-d", "postgres", "-At", "-F", "\t", "-c", sql],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  return output
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\t"));
}

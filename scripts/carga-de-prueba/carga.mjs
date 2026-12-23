/**
 * * Prueba de carga: N personas navegando la app a la vez contra el build de producción con Supabase local, con el
 * * tiempo de cada página y las consultas más pesadas de la base (pg_stat_statements). Solo contra Supabase local.
 *
 *   node scripts/carga-de-prueba/carga.mjs [--usuarios 30] [--minutos 3] [--puerto 3102] [--sin-build]
 *
 * * Cada persona inicia sesión una vez (enlace de un solo uso de la API de administración) y las sesiones se guardan en
 * * test-results/ (ignorado por git) por si se repite la prueba dentro de la hora. El informe queda en
 * * test-results/carga-informe.md.
 */
import { spawn, execSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { localAppEnv, localQuery, localSupabase } from "../supabase-local.mjs";

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index === -1 ? fallback : Number(args[index + 1]);
};
const USERS = option("usuarios", 30);
const MINUTES = option("minutos", 3);
const PORT = option("puerto", 3102);
const BASE = `http://localhost:${PORT}`;
const SESSIONS = "test-results/carga-sesiones.json";
const REPORT = "test-results/carga-informe.md";

const { url, secretKey, publishableKey } = localSupabase();
const admin = createClient(url, secretKey, { auth: { persistSession: false } });

/** * Lo que abre cada perfil, más o menos en la proporción en que lo usa. */
const pages = {
  resident: [
    "/",
    "/",
    "/estacionamientos",
    "/visitas",
    "/encomiendas",
    "/muro",
    "/avisos",
    "/solicitudes/mantencion",
    "/comunidad",
    "/notificaciones",
    "/mascotas",
    "/indicadores",
    "/perfil",
  ],
  concierge: [
    "/",
    "/visitas",
    "/visitas",
    "/visitas/historial",
    "/encomiendas",
    "/encomiendas",
    "/encomiendas/historial",
    "/libro",
    "/avisos",
    "/estacionamientos/ocupacion",
    "/mascotas",
  ],
  admin: [
    "/",
    "/administracion",
    "/administracion/vecinos",
    "/indicadores",
    "/solicitudes/mantencion",
    "/avisos",
    "/libro",
    "/notificaciones",
    "/encomiendas",
    "/visitas/historial",
  ],
};

/** * Quiénes navegan: la caseta, la administración y el comité siempre; el resto, vecinos al azar. */
function people() {
  const staff = localQuery(`select email, role from people where active and email is not null
    and role in ('concierge', 'admin', 'committee', 'events') order by role`);
  const residents = localQuery(`select email, 'resident' from people where active and email is not null
    and role = 'resident' order by md5(email) limit ${Math.max(0, USERS - staff.length)}`);
  return [...staff, ...residents].slice(0, USERS).map(([email, role]) => ({ email, role }));
}

/** * Inicia sesión como lo hace la app (@supabase/ssr) y devuelve la cabecera Cookie que manda el navegador. */
async function signIn(email) {
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw new Error(`No se pudo crear el enlace de ${email}: ${error.message}`);
  const jar = new Map();
  const client = createServerClient(url, publishableKey, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (cookies) => cookies.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  const verified = await client.auth.verifyOtp({ type: "email", token_hash: data.properties.hashed_token });
  if (verified.error) throw new Error(`No se pudo iniciar sesión con ${email}: ${verified.error.message}`);
  return { cookie: [...jar].map(([name, value]) => `${name}=${value}`).join("; "), userId: data.user.id };
}

async function sessions(list) {
  const saved = existsSync(SESSIONS) ? JSON.parse(readFileSync(SESSIONS, "utf8")) : {};
  // * Una sesión guardada sirve si no venció y su cuenta sigue en la base (supabase db reset borra las cuentas).
  const ids = Object.values(saved)
    .map((entry) => entry.userId)
    .filter(Boolean);
  const alive = new Set(
    ids.length
      ? localQuery(`select id from auth.users where id in (${ids.map((id) => `'${id}'`).join(",")})`).flat()
      : [],
  );
  const fresh = (entry) => entry && entry.at > Date.now() - 50 * 60_000 && alive.has(entry.userId);
  mkdirSync("test-results", { recursive: true });
  for (const person of list) {
    if (!fresh(saved[person.email])) {
      saved[person.email] = { ...(await signInWithRetry(person.email)), at: Date.now() };
      // * Se guarda cada una: si se corta, la próxima vez no las vuelve a pedir.
      writeFileSync(SESSIONS, JSON.stringify(saved));
    }
    person.cookie = saved[person.email].cookie;
  }
}

/**
 * ! El Auth local permite pocas verificaciones cada 5 minutos por IP (token_verifications en config.jsonc):
 * ! con muchas personas, espera a que se libere y sigue.
 */
async function signInWithRetry(email) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await signIn(email);
    } catch (error) {
      if (attempt >= 10 || !/rate limit|too many/i.test(error.message)) throw error;
      console.log(`Límite de inicios de sesión del Auth local: espero un minuto (${email})…`);
      await new Promise((resolve) => setTimeout(resolve, 60_000));
    }
  }
}

function startServer() {
  const env = { ...process.env, ...localAppEnv() };
  if (!args.includes("--sin-build")) {
    console.log("Compilando la app contra Supabase local…");
    execSync("npm run build", { env, stdio: "ignore" });
  }
  const server = spawn("node_modules/.bin/next", ["start", "--port", String(PORT)], { env, stdio: "ignore" });
  return server;
}

async function waitFor(target) {
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(target, { redirect: "manual" })).status < 500) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("La app no respondió.");
}

/** * Una visita: el tiempo hasta las cabeceras (lo que ve primero, el esqueleto) y hasta el final del streaming. */
async function visit(person, path, results) {
  const started = performance.now();
  try {
    const response = await fetch(BASE + path, { headers: { cookie: person.cookie }, redirect: "manual" });
    const firstByte = performance.now() - started;
    await response.arrayBuffer();
    const total = performance.now() - started;
    const ok = response.status === 200;
    results.push({ path, role: person.role, firstByte, total, ok, status: response.status });
  } catch {
    results.push({ path, role: person.role, firstByte: 0, total: performance.now() - started, ok: false, status: 0 });
  }
}

const percentile = (values, p) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
};
const ms = (value) => `${Math.round(value)} ms`;

const list = people();
console.log(`Iniciando sesión con ${list.length} personas…`);
await sessions(list);
const server = startServer();
try {
  await waitFor(`${BASE}/ingresar`);
  // * Primera visita de cada página, para que el servidor ya esté caliente al medir.
  for (const [role, paths] of Object.entries(pages)) {
    const person = list.find((p) => p.role === role);
    if (person) for (const path of new Set(paths)) await visit(person, path, []);
  }
  localQuery("select pg_stat_statements_reset()");

  console.log(`${list.length} personas navegando ${MINUTES} min…`);
  const results = [];
  const deadline = Date.now() + MINUTES * 60_000;
  await Promise.all(
    list.map(async (person) => {
      const paths = pages[person.role] ?? pages.resident;
      while (Date.now() < deadline) {
        await visit(person, paths[Math.floor(Math.random() * paths.length)], results);
        // * Lo que tarda una persona en leer antes de tocar otra cosa: de 2 a 8 segundos.
        await new Promise((resolve) => setTimeout(resolve, 2000 + Math.random() * 6000));
      }
    }),
  );

  const byPath = Map.groupBy(results, (r) => r.path);
  const rows = [...byPath]
    .map(([path, items]) => ({
      path,
      count: items.length,
      errors: items.filter((r) => !r.ok).length,
      p50: percentile(
        items.map((r) => r.total),
        50,
      ),
      p95: percentile(
        items.map((r) => r.total),
        95,
      ),
      max: Math.max(...items.map((r) => r.total)),
      ttfb: percentile(
        items.map((r) => r.firstByte),
        50,
      ),
    }))
    .sort((a, b) => b.p95 - a.p95);
  const all = results.map((r) => r.total);
  const errors = results.filter((r) => !r.ok);

  const queries = localQuery(`select calls, round(mean_exec_time::numeric, 1), round(total_exec_time::numeric),
      regexp_replace(left(query, 110), '\\s+', ' ', 'g')
    from pg_stat_statements
    where query not ilike '%pg_stat_statements%' and dbid = (select oid from pg_database where datname = 'postgres')
    order by total_exec_time desc limit 15`);
  const size = localQuery("select pg_size_pretty(pg_database_size('postgres'))")[0][0];

  const report = [
    `# Prueba de carga: ${list.length} personas, ${MINUTES} min`,
    "",
    `- Visitas: ${results.length} (${(results.length / (MINUTES * 60)).toFixed(1)} por segundo), con error: ${errors.length}`,
    `- Todas las páginas: mediana ${ms(percentile(all, 50))}, p95 ${ms(percentile(all, 95))}, máximo ${ms(Math.max(...all))}`,
    `- Base de datos: ${size}`,
    "",
    "## Por página (tiempo hasta terminar el streaming)",
    "",
    "| Página | Visitas | Errores | Primer byte (mediana) | Mediana | p95 | Máximo |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...rows.map(
      (r) => `| ${r.path} | ${r.count} | ${r.errors} | ${ms(r.ttfb)} | ${ms(r.p50)} | ${ms(r.p95)} | ${ms(r.max)} |`,
    ),
    "",
    "## Consultas con más tiempo total en la base",
    "",
    "| Llamadas | Promedio | Total | Consulta |",
    "| ---: | ---: | ---: | --- |",
    ...queries.map(
      ([calls, mean, total, query]) => `| ${calls} | ${mean} ms | ${total} ms | \`${query.replaceAll("|", "\\|")}\` |`,
    ),
    ...(errors.length
      ? [
          "",
          "## Errores",
          "",
          ...[...Map.groupBy(errors, (e) => `${e.path} → ${e.status}`)].map(([k, v]) => `- ${k}: ${v.length}`),
        ]
      : []),
  ].join("\n");
  writeFileSync(REPORT, report + "\n");
  console.log(report);
} finally {
  server.kill();
}

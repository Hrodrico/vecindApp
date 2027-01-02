import type { NextConfig } from "next";
import { engines } from "./package.json";

// engine-strict solo frena npm install; esto frena dev, build y start con otra versión de Node.
const allowedMajors = engines.node.split("||").map((range) => range.trim().split(".")[0]);
const currentMajor = process.versions.node.split(".")[0];
if (!allowedMajors.includes(currentMajor)) {
  throw new Error(
    `Este proyecto requiere Node ${engines.node} y se está usando ${process.version}. Ejecuta \`nvm use\`.`,
  );
}

// CSP estática (sin nonces): con nonces todas las páginas pasarían a dinámicas y se perdería el
// prerender. 'unsafe-inline' en scripts lo exige Next para su runtime y el script del tema.
// vercel.live: barra de comentarios de Vercel en las vistas previas.
// va.vercel-scripts.com: script de Vercel Analytics en desarrollo (en producción se sirve desde el propio dominio).
// 'wasm-unsafe-eval': compilan WebAssembly el OCR de la cédula (tesseract.js, /ocr) y la compresión WebP en Safari (@jsquash/webp); no habilita eval().
const isDev = process.env.NODE_ENV === "development";
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""} https://va.vercel-scripts.com https://vercel.live`,
  "style-src 'self' 'unsafe-inline' https://vercel.live",
  "img-src 'self' blob: data: https://vercel.live https://vercel.com",
  "font-src 'self' https://vercel.live https://assets.vercel.com",
  "connect-src 'self' https://vercel.live wss://ws-us3.pusher.com",
  "frame-src https://vercel.live",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  // * Aísla la app de una página que la abra desde otro sitio; las ventanas que abre la app (WhatsApp, mapas) siguen igual.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // * camera=(self): conserjería escanea el QR de la cédula desde la app (nunca un sitio externo).
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), browsing-topics=()" },
  /**
   * * Vercel agrega `Access-Control-Allow-Origin: *` a las páginas prerenderizadas y los archivos estáticos.
   * * Sin sesión solo traen el esqueleto, pero se limita al dominio de producción (el .cl cuando se conecte),
   * * que Vercel entrega en el build. Fuera de Vercel no se agrega nada.
   */
  ...(process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? [{ key: "Access-Control-Allow-Origin", value: `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` }]
    : []),
];

const nextConfig: NextConfig = {
  // No revelar la tecnología del servidor.
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // * Service worker (avisos al celular): sin caché, para que un cambio llegue a todos.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
    ];
  },
  // * Mantención pasó a Solicitudes: los enlaces de correos ya enviados (/mantencion/…) siguen funcionando.
  async redirects() {
    return [
      { source: "/mantencion", destination: "/solicitudes/mantencion", permanent: true },
      { source: "/mantencion/:path*", destination: "/solicitudes/mantencion/:path*", permanent: true },
    ];
  },
  // * Las capturas, la fuente y los logos de los PDF se leen del disco: van junto a su función (en Vercel, `public` no viaja con ellas).
  outputFileTracingIncludes: {
    "/ayuda/pdf": ["./src/assets/guia-pdf/*.jpg", "./src/assets/fuentes-pdf/*.ttf", "./public/logos/*.png"],
    // ! Con `*`: en estos patrones, los corchetes de `[id]` son un grupo de letras y la ruta no calzaría.
    "/conserjes/ficha/*": ["./src/assets/fuentes-pdf/*.ttf", "./public/logos/*.png"],
    "/indicadores/asamblea/pdf": ["./src/assets/fuentes-pdf/*.ttf", "./public/logos/*.png"],
  },
  cacheComponents: true,
  experimental: {
    serverActions: {
      // * Las fotos del muro llegan de a una y ya comprimidas; el tope del bucket es 2 MB (config.wall.maxPhotoBytes ≤ 2 MB).
      bodySizeLimit: "3mb",
    },
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        // ! Sin esta condición, `as: "*.css"` convierte los .module.css en CSS global y sus clases llegan como undefined.
        condition: { not: { path: /\.module\.css$/ } },
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

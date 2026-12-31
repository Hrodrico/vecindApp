import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Geist, Geist_Mono } from "next/font/google";
import { site } from "@/lib/site";
import { panelInitScript } from "@/lib/collapsible-panels";
import { navInitScript } from "@/lib/navigation";
import { themeInitScript, themeToCssVars } from "@/lib/theme";
import "./globals.css";
import { Toaster } from "@/components/ui/Toaster";
import { FlashToast } from "@/components/ui/FlashToast";
import { FLASH_COOKIE } from "@/lib/flash";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

// * Códigos, PIN y patentes: monoespaciada con el cero cruzado, como el código del correo (no se confunde con la O).
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: site.name,
    template: `%s | ${site.shortName}`,
  },
  description: site.description,
  applicationName: site.shortName,
  // * Vista previa al compartir el enlace por WhatsApp o correo; la imagen sale de opengraph-image.tsx.
  openGraph: {
    type: "website",
    siteName: site.name,
    title: site.name,
    description: site.description,
    locale: site.locale.replace("-", "_"),
  },
  // * App privada de los vecinos: no debe aparecer en buscadores.
  robots: { index: false, follow: false },
  // * Instalada en la pantalla de inicio de iPhone, se abre a pantalla completa como una app.
  appleWebApp: { capable: true, title: site.shortName, statusBarStyle: "default" },
  formatDetection: { telephone: false },
  // * La letra sigue el tamaño que cada persona eligió en su teléfono (hoy, Chrome y Edge; los demás lo ignoran).
  other: { "text-scale": "scale" },
};

export const viewport: Viewport = {
  // * cover: el contenido llega a los bordes y los paddings con env(safe-area-inset-*) evitan el notch.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: site.theme.background },
    { media: "(prefers-color-scheme: dark)", color: (site.themeDark ?? site.theme).background },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: extensiones (ej. LanguageTool) agregan atributos a <html> antes
    // de hidratar. Solo afecta los atributos de esta etiqueta, no a sus hijos.
    <html
      lang={site.locale}
      style={themeToCssVars(site.theme, site.themeDark)}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      // globals.css usa scroll-behavior: smooth; así Next lo desactiva al cambiar de ruta.
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      {/**
       * * Preferencias del dispositivo (tema, lado y ancho de la barra lateral, y grupos cerrados de Administración) antes de pintar, sin
       * * destello ni salto. Script en línea en el <head>: el navegador lo corre al leerlo.
       * ! No usar next/script con beforeInteractive: en Next 16 lo encola y lo corre después de pintar.
       */}
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `${site.themeDark ? themeInitScript : ""}${navInitScript}${panelInitScript}`,
          }}
        />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        {children}
        {/* * Notificaciones de toda la app (ej: "Patente BBCC-12 agregada"): una sola vez, aquí. */}
        <Toaster />
        {/* ! Lee la URL (usePathname): en su Suspense, o las rutas con parámetros no regeneran su esqueleto. */}
        <Suspense fallback={null}>
          <FlashToast cookie={FLASH_COOKIE} />
        </Suspense>
        {/* Visitas y páginas vistas en el panel de Vercel (Analytics); fuera de Vercel no envía nada. */}
        <Analytics />
      </body>
    </html>
  );
}

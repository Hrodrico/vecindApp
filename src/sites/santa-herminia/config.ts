import type { ParkingSpot, SiteConfig } from "@/types/site";

// * Los estacionamientos 1 y 2 son para personas con discapacidad; el resto, para visitas de todo el condominio.
const spots: ParkingSpot[] = Array.from({ length: 13 }, (_, i) => ({
  id: String(i + 1),
  label: `Estacionamiento ${i + 1}`,
  accessible: i < 2,
}));

// TODO: reemplazar la URL por el dominio real y agregar el contacto de la administración antes de publicar.
export const config: SiteConfig = {
  name: "Condominio Santa Herminia IV",
  shortName: "Santa Herminia IV",
  tagline: "La comunidad de Santa Herminia IV",
  description: "App privada de los vecinos del Condominio Santa Herminia IV.",
  url: "https://santa-herminia-iv.vercel.app",
  locale: "es-CL",
  timeZone: "America/Santiago",
  contact: {},
  branding: {},
  // * Colores del logo: azul petróleo y crema.
  theme: {
    primary: "#0B4A58",
    primaryForeground: "#FFFFFF",
    accent: "#D9C9A0",
    accentForeground: "#0B2F38",
    accentText: "#76592A",
    background: "#FBFAF7",
    foreground: "#13262B",
    surface: "#F2EEE5",
    muted: "#52646A",
    border: "#DDD5C6",
  },
  themeDark: {
    primary: "#6FB6C2",
    primaryForeground: "#062228",
    accent: "#D9C9A0",
    accentForeground: "#1A1A1A",
    accentText: "#E3D4AE",
    background: "#0C1A1E",
    foreground: "#E7EEEF",
    surface: "#14272C",
    muted: "#9FB1B5",
    border: "#263B41",
  },
  modules: {
    parking: true,
  },
  labels: {
    parking: "Estacionamientos",
  },
  parking: {
    spots,
    rules: {
      maxHours: 8,
      maxActivePerUnit: 4,
      bookingWindowDays: 1,
      slotMinutes: 60,
    },
    passCard: {
      enabled: true,
      title: "Devolución de la tarjeta de estacionamiento",
      message:
        "Tu visita recibe una tarjeta en conserjería y debe devolverla al retirarse. Si no la devuelve, se cobrará a tu vivienda su valor de reposición.",
    },
  },
};

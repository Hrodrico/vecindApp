import type { Metadata } from "next";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { ProductFooter } from "../product-footer";
import { getPublicPrivacyNotice } from "@/lib/data";
import { controllerLabel, noticeDate, privacyProviders, privacyPurposeViews, privacyRights } from "@/lib/privacy";
import { Container } from "@/components/layout/Container";
import { navIcons } from "@/components/layout/navIcons";
import { PrivacyPurposeCard } from "@/components/privacy/PrivacyPurposeCard";
import { FileTextIcon, HomeIcon, ShieldCheckIcon, UsersIcon } from "@/components/ui/icons";
import { Skeleton, SkeletonPage } from "@/components/ui/Skeleton";
import type { PublicPrivacyNotice } from "@/types/content";

export const metadata: Metadata = {
  title: "Aviso de privacidad",
  description: `Qué datos personales guarda la app de ${site.name}, para qué, por cuánto tiempo y cómo ejercer tus derechos.`,
};

const purposeIcons: Record<string, typeof HomeIcon> = {
  cuenta: HomeIcon,
  conserjes: UsersIcon,
  registro: FileTextIcon,
};

/**
 * Aviso de privacidad (Ley 21.719). Público y sin sesión: lo leen las visitas desde el QR de la caseta y los vecinos
 * antes de su primer ingreso. El responsable y los plazos salen de la base; el resto, de lo contratado.
 */
export default function PrivacyPage() {
  return (
    <>
      <main className="flex-1 py-10 lg:py-14">
        <Container width="3xl" className="space-y-10">
          <header className="space-y-3">
            <p className="text-sm font-semibold tracking-wider text-accent-text uppercase">{site.shortName}</p>
            <h1 className="flex items-center gap-3 text-3xl font-bold tracking-tight lg:text-4xl">
              <ShieldCheckIcon className="h-9 w-9 shrink-0 text-primary" />
              Aviso de privacidad
            </h1>
            <p className="text-muted">Vigente desde el {noticeDate(site.locale)}.</p>
          </header>
          <Suspense fallback={<PrivacySkeleton />}>
            <PrivacyContent />
          </Suspense>
        </Container>
      </main>
      <ProductFooter />
    </>
  );
}

async function PrivacyContent() {
  const notice = await getPublicPrivacyNotice();
  const controller = controllerLabel(notice, site.name);
  const purposes = privacyPurposeViews({ modules: site.modules, features: site.features }, notice.retention);

  return (
    <>
      <section className="max-w-prose space-y-3">
        <p>
          Esta app la usan los vecinos, el comité, la administración y la conserjería de {site.name}. El responsable de
          tus datos personales es <strong>{controller}</strong>, que la administra por medio de la administración del
          condominio.
        </p>
        <p>
          No te pedimos un consentimiento: usamos tus datos para administrar el condominio y cuidar su seguridad, como
          lo pide la Ley de Copropiedad Inmobiliaria. <strong>No los usamos para publicidad ni los vendemos</strong>, y
          solo los compartimos con los proveedores que hacen funcionar la app.
        </p>
      </section>

      <section aria-labelledby="para-que" className="space-y-4">
        <h2 id="para-que" className="text-2xl font-bold tracking-tight">
          Qué datos guardamos y para qué
        </h2>
        <div className="grid gap-4">
          {purposes.map((item) => {
            const Icon = item.module ? navIcons[item.module] : (purposeIcons[item.id] ?? ShieldCheckIcon);
            return <PrivacyPurposeCard key={item.id} {...item} icon={<Icon className="h-5 w-5" />} />;
          })}
        </div>
        <p className="max-w-prose text-sm text-muted">
          Cada dato se borra solo pasado su plazo, en un borrado que corre una vez por semana. La administración elige
          los plazos según lo que el condominio necesita.
        </p>
      </section>

      <section aria-labelledby="proveedores" className="max-w-prose space-y-3">
        <h2 id="proveedores" className="text-2xl font-bold tracking-tight">
          Quién más los procesa
        </h2>
        <p>
          Estos proveedores guardan o procesan los datos por encargo de la comunidad, solo para que la app funcione:
        </p>
        <ul className="list-disc space-y-1 pl-6">
          {privacyProviders.map((provider) => (
            <li key={provider.name}>
              <strong>{provider.name}:</strong> {provider.role}
            </li>
          ))}
        </ul>
        <p>Sus servidores pueden estar fuera de Chile, por lo que tus datos se transfieren a otros países.</p>
      </section>

      <section aria-labelledby="cuidado" className="max-w-prose space-y-3">
        <h2 id="cuidado" className="text-2xl font-bold tracking-tight">
          Cómo los cuidamos
        </h2>
        <ul className="list-disc space-y-1 pl-6">
          <li>Se entra solo con un código que llega a tu correo, sin contraseñas.</li>
          <li>Cada perfil ve solo lo que necesita: la base de datos lo revisa en cada consulta.</li>
          <li>Las fotos se guardan en espacios privados y viajan cifradas.</li>
          <li>Cada cambio queda registrado con quién lo hizo.</li>
          <li>
            Una vez al mes se hace una copia de seguridad cifrada de la base de datos, solo para recuperar la app ante
            una falla. Se guardan las 3 últimas, así que un dato borrado por su plazo puede seguir en ellas hasta 3
            meses más.
          </li>
          <li>
            Usamos solo las cookies necesarias para mantener tu sesión y tus preferencias (como el modo oscuro), sin
            cookies de publicidad.
          </li>
        </ul>
      </section>

      <RightsSection notice={notice} controller={controller} />
    </>
  );
}

function RightsSection({ notice, controller }: { notice: PublicPrivacyNotice; controller: string }) {
  return (
    <section aria-labelledby="derechos" className="max-w-prose space-y-3">
      <h2 id="derechos" className="text-2xl font-bold tracking-tight">
        Tus derechos
      </h2>
      <p>Sobre tus datos personales tienes derecho a:</p>
      <ul className="list-disc space-y-1 pl-6">
        {privacyRights.map((right) => (
          <li key={right.name}>
            <strong>{right.name}:</strong> {right.description}
          </li>
        ))}
      </ul>
      <p>
        Para ejercerlos,{" "}
        {notice.contactEmail ? (
          <>
            escribe a{" "}
            <a href={`mailto:${notice.contactEmail}`} className="font-semibold text-primary underline">
              {notice.contactEmail}
            </a>
          </>
        ) : (
          "pídelo a la administración del condominio"
        )}{" "}
        indicando tu nombre y tu vivienda (o, si eres visita, la fecha en que viniste). Responde {controller}, dentro
        del plazo que fija la ley. Mientras vivas en el condominio, también puedes ver tus datos y cambiar tu celular en
        Mi Perfil.
      </p>
      <p>
        Si no recibes respuesta o no estás de acuerdo con ella, puedes reclamar ante la Agencia de Protección de Datos
        Personales.
      </p>
    </section>
  );
}

function PrivacySkeleton() {
  return (
    <SkeletonPage>
      <Skeleton className="h-20 w-full" />
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-56 w-full" />
      ))}
    </SkeletonPage>
  );
}

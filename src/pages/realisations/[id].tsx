import type { GetServerSideProps } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Seo } from "@/components/Seo";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { HOME_PILL_OUTLINE, HOME_PILL_WINE, HOME_SECTION } from "@/components/home/homeLayout";
import type { RealisationData } from "@/components/realisations/RealisationCard";
import { PUBLIC_PAGE_CACHE, fetchBackend } from "@/lib/backendServer";
import { breadcrumbJsonLd } from "@/lib/seo";

// Une page par réalisation : photos, lieu, dimensions et description réelles, avec leur propre adresse. C'est ce
// contenu vérifiable que Google et ses réponses générées citent, plutôt qu'une galerie sans texte.
interface RealisationPageProps {
  realisation: RealisationData;
}

export const getServerSideProps: GetServerSideProps<RealisationPageProps> = async ({ params, res }) => {
  const id = Number(params?.id);
  if (!Number.isInteger(id) || id <= 0) return { notFound: true };
  const result = await fetchBackend("/backend/api/realisations.php");
  if (result.status !== "ok") throw new Error("Réalisations indisponibles");
  const list = (result.data as { realisations?: unknown }).realisations;
  const realisation = Array.isArray(list) ? (list as RealisationData[]).find((item) => item.id === id) : undefined;
  if (!realisation) return { notFound: true };
  res.setHeader("Cache-Control", PUBLIC_PAGE_CACHE);
  return { props: { realisation } };
};

// La date se saisit librement dans l'admin (« 2024 », « Mai 2024 ») : affichée telle quelle, sauf une date complète
function displayDate(dateProjet: string): string | null {
  const value = dateProjet?.trim();
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}/.test(value)) return value;
  const parsed = new Date(value);
  return isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

export default function RealisationPage({ realisation }: RealisationPageProps) {
  const { titre, lieu, dimensions, description, categorie, materiaux, finition, poignees, amenagements } = realisation;
  const dureeFabrication = realisation.duree_fabrication;
  const date = displayDate(realisation.date_projet);
  const images = [...(realisation.images ?? [])].sort((a, b) => a.ordre - b.ordre);
  const place = lieu ? ` à ${lieu}` : "";
  const facts = [
    lieu && { label: "Lieu", value: lieu },
    dimensions && { label: "Dimensions", value: dimensions },
    date && { label: "Date", value: date },
    categorie && { label: "Type de meuble", value: categorie },
    materiaux && { label: "Matériaux", value: materiaux },
    finition && { label: "Finition", value: finition },
    poignees && { label: "Poignées", value: poignees },
    amenagements && { label: "Aménagements", value: amenagements },
    dureeFabrication && { label: "Fabrication", value: dureeFabrication },
  ].filter(Boolean) as { label: string; value: string }[];
  const path = `/realisations/${realisation.id}`;

  return (
    <div className="flex min-h-screen flex-col bg-am-paper text-black">
      <Seo
        title={clip(`${titre} — meuble sur mesure${place} | ArchiMeuble`, 70)}
        description={clip(
          description?.trim() ||
            `${titre}, meuble sur mesure conçu, fabriqué et posé par ArchiMeuble${place}${dimensions ? ` (${dimensions})` : ""}.`,
          160
        )}
        path={path}
        image={images[0]?.image_url}
        jsonLd={breadcrumbJsonLd([
          { name: "Accueil", path: "/" },
          { name: "Réalisations", path: "/realisations" },
          { name: titre, path },
        ])}
      />
      <Header />
      <main className={`${HOME_SECTION} flex-1`}>
        <Link href="/realisations" className="inline-flex items-center gap-2 text-sm text-black/70 hover:text-black">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Toutes les réalisations
        </Link>

        <header className="mt-6 max-w-3xl">
          <p className="eyebrow text-black/60">Réalisation sur mesure{place}</p>
          <h1 className="mt-2 text-title text-black">{titre}</h1>
          {description && <p className="mt-5 whitespace-pre-line text-lead text-black/85">{description}</p>}
        </header>

        {images.length > 0 && (
          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            {images.map((image, index) => (
              <figure key={`${image.id}-${index}`} className={`m-0 ${index === 0 ? "sm:col-span-2" : ""}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- photos du backend, tailles inconnues */}
                <img
                  src={image.image_url}
                  alt={image.legende || `${titre}${place}, photo ${index + 1}`}
                  loading={index === 0 ? "eager" : "lazy"}
                  className="h-auto w-full rounded object-cover"
                />
                {image.legende && <figcaption className="mt-2 text-sm text-black/65">{image.legende}</figcaption>}
              </figure>
            ))}
          </div>
        )}

        {facts.length > 0 && (
          <dl className="mt-8 grid max-w-3xl grid-cols-2 gap-x-8 gap-y-4 border-y border-black/10 py-5 sm:grid-cols-4">
            {facts.map((fact) => (
              <div key={fact.label}>
                <dt className="eyebrow text-black/55">{fact.label}</dt>
                <dd className="m-0 mt-1 text-sm font-medium text-black">{fact.value}</dd>
              </div>
            ))}
          </dl>
        )}

        <section className="mt-14 max-w-3xl rounded border border-black/10 bg-white p-6 sm:p-8">
          <h2 className="text-card-title text-black">Un projet similaire chez vous ?</h2>
          <p className="mt-2 text-black/75">
            Dessinez votre meuble à vos dimensions dans le configurateur 3D, ou décrivez-nous votre projet : nous le fabriquons
            dans notre atelier à Lille et le posons chez vous.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/models" className={HOME_PILL_WINE}>Configurer mon meuble →</Link>
            <Link href="/demande-devis" className={HOME_PILL_OUTLINE}>Demander un devis</Link>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}

import type { GetServerSideProps } from "next";
import { Seo } from "@/components/Seo";
import { businessJsonLd, faqJsonLd, websiteJsonLd } from "@/lib/seo";
import { PUBLIC_PAGE_CACHE, fetchBackend } from "@/lib/backendServer";
import type { Category, FurnitureModel } from "@/lib/apiClient";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { HeroSection } from "@/components/home/HeroSection";
import { ProjectTypes, buildProjectTiles, type ProjectTile } from "@/components/home/ProjectTypes";
import { SurMesureTry } from "@/components/home/SurMesureTry";
import { HowItWorks } from "@/components/home/HowItWorks";
import { StartPaths } from "@/components/home/StartPaths";
import { TestimonialsSection } from "@/components/home/TestimonialsSection";
import { WorkshopSection } from "@/components/home/WorkshopSection";
import { FaqSection } from "@/components/home/FaqSection";
import { FinalCtaSection } from "@/components/home/FinalCtaSection";

interface HomePageProps {
  // Tuiles « Que voulez-vous aménager ? » : les catégories du carrousel de /models qui ont un modèle ; null si le
  // backend n'a pas répondu
  projectTiles: ProjectTile[] | null;
}

export const getServerSideProps: GetServerSideProps<HomePageProps> = async ({ res }) => {
  // Mêmes données que la page des modèles, pour que les tuiles et le carrousel montrent les mêmes catégories
  const [modelsResult, categoriesResult] = await Promise.all([
    fetchBackend("/backend/api/models.php"),
    fetchBackend("/backend/api/categories.php?active=true"),
  ]);
  const models = modelsResult.status === "ok" ? (modelsResult.data as { models?: unknown })?.models : null;
  const categories = categoriesResult.status === "ok" ? (categoriesResult.data as { categories?: unknown })?.categories : null;
  if (!Array.isArray(models) || !Array.isArray(categories)) return { props: { projectTiles: null } };
  res.setHeader("Cache-Control", PUBLIC_PAGE_CACHE);
  return { props: { projectTiles: buildProjectTiles(models as FurnitureModel[], categories as Category[]) } };
};

export default function HomePage({ projectTiles = null }: Partial<HomePageProps>) {
  return (
    <div className="flex min-h-screen min-w-0 flex-col overflow-x-hidden bg-am-paper font-sans">
      <Seo
        title="Meubles sur mesure à Lille — ArchiMeuble, menuisier"
        description="Menuisier à Lille, ArchiMeuble conçoit, fabrique et pose vos meubles sur mesure : dressing, bibliothèque, buffet, bureau, meuble TV. Devis gratuit et maquette 3D."
        path="/"
        jsonLd={[businessJsonLd(), websiteJsonLd(), faqJsonLd()]}
      />
      <Header />
      {/* Le parcours du visiteur : ce que nous faisons (sur mesure, à Lille), tout de suite la façon de commencer (photo
          et devis d'abord, configurateur pour gagner du temps), son projet, la preuve que tout se règle, le déroulé,
          puis ce qui rassure (avis, interlocuteur, zone, questions). */}
      <main className="flex flex-1 flex-col">
        <HeroSection />
        <StartPaths />
        <ProjectTypes tiles={projectTiles} />
        <SurMesureTry />
        <HowItWorks />
        <TestimonialsSection />
        <WorkshopSection />
        <FaqSection />
        <FinalCtaSection />
      </main>
      <Footer />
    </div>
  );
}

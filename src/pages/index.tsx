import type { GetServerSideProps } from "next";
import { Seo } from "@/components/Seo";
import { businessJsonLd, faqJsonLd, websiteJsonLd } from "@/lib/seo";
import { PUBLIC_PAGE_CACHE, fetchBackend } from "@/lib/backendServer";
import { modelCategorySlug } from "@/lib/modelCategory";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { HeroSection } from "@/components/home/HeroSection";
import { ProjectTypes } from "@/components/home/ProjectTypes";
import { SurMesureTry } from "@/components/home/SurMesureTry";
import { HowItWorks } from "@/components/home/HowItWorks";
import { StartPaths } from "@/components/home/StartPaths";
import { TestimonialsSection } from "@/components/home/TestimonialsSection";
import { WorkshopSection } from "@/components/home/WorkshopSection";
import { FaqSection } from "@/components/home/FaqSection";
import { FinalCtaSection } from "@/components/home/FinalCtaSection";

interface HomePageProps {
  // Catégories qui ont au moins un modèle à configurer ; null si le backend n'a pas répondu
  modelCategories: string[] | null;
}

export const getServerSideProps: GetServerSideProps<HomePageProps> = async ({ res }) => {
  const result = await fetchBackend("/backend/api/models.php");
  const models = result.status === "ok" ? (result.data as { models?: unknown })?.models : null;
  if (!Array.isArray(models)) return { props: { modelCategories: null } };
  res.setHeader("Cache-Control", PUBLIC_PAGE_CACHE);
  const slugs = models.flatMap((model) => {
    const { name, category } = model as { name?: unknown; category?: unknown };
    return typeof name === "string" ? [modelCategorySlug({ name, category: typeof category === "string" ? category : null })] : [];
  });
  return { props: { modelCategories: [...new Set(slugs)] } };
};

export default function HomePage({ modelCategories = null }: Partial<HomePageProps>) {
  return (
    <div className="flex min-h-screen min-w-0 flex-col overflow-x-hidden bg-am-paper font-sans">
      <Seo
        title="Meubles sur mesure à Lille — ArchiMeuble, menuisier"
        description="Menuisier à Lille, ArchiMeuble conçoit, fabrique et pose vos meubles sur mesure : dressing, bibliothèque, buffet, bureau, meuble TV. Devis gratuit et maquette 3D."
        path="/"
        jsonLd={[businessJsonLd(), websiteJsonLd(), faqJsonLd()]}
      />
      <Header />
      {/* Le parcours du visiteur : ce que nous faisons (sur mesure, à Lille), son projet, la preuve que tout se règle,
          le déroulé, le choix de la façon de commencer, puis ce qui rassure (avis, interlocuteur, zone, questions). */}
      <main className="flex flex-1 flex-col">
        <HeroSection />
        <ProjectTypes modelCategories={modelCategories} />
        <SurMesureTry />
        <HowItWorks />
        <StartPaths />
        <TestimonialsSection />
        <WorkshopSection />
        <FaqSection />
        <FinalCtaSection />
      </main>
      <Footer />
    </div>
  );
}

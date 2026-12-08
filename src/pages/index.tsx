import { Seo } from "@/components/Seo";
import { businessJsonLd, faqJsonLd, websiteJsonLd } from "@/lib/seo";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { HeroSection } from "@/components/home/HeroSection";
import { ProductsMarquee } from "@/components/home/ProductsMarquee";
import { HowItWorks } from "@/components/home/HowItWorks";
import { ServiceAreaSection } from "@/components/home/ServiceAreaSection";
import { FaqSection } from "@/components/home/FaqSection";
import { FinalCtaSection } from "@/components/home/FinalCtaSection";
import { TestimonialsSection } from "@/components/home/TestimonialsSection";
import { QuoteRequestCTA } from "@/components/home/QuoteRequestCTA";
import { ContactUniqueSection } from "@/components/shared/ContactUniqueSection";

export default function HomePage() {
  return (
    <div className="flex min-h-screen min-w-0 flex-col overflow-x-hidden bg-am-paper font-sans">
      <Seo
        title="Meubles sur mesure à Lille — ArchiMeuble, menuisier"
        description="Menuisier à Lille, ArchiMeuble conçoit, fabrique et pose vos meubles sur mesure : dressing, bibliothèque, buffet, bureau, meuble TV. Devis gratuit et maquette 3D."
        path="/"
        jsonLd={[businessJsonLd(), websiteJsonLd(), faqJsonLd()]}
      />
      <Header />
      <main className="flex flex-1 flex-col">
        {/* Ordre : ce que nous faisons (sur mesure, prouvé par le plan animé), comment et où, la preuve (avis), puis le
            reste. Les avis passent avant la zone desservie : on rassure avant d'entrer dans le détail. */}
        <HeroSection />
        <HowItWorks />
        <ProductsMarquee />
        <TestimonialsSection />
        <ServiceAreaSection />
        <QuoteRequestCTA />
        <ContactUniqueSection />
        <FaqSection />
        <FinalCtaSection />
      </main>
      <Footer />
    </div>
  );
}

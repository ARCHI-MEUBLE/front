import Link from "next/link";
import { HOME_MONO, HOME_SECTION } from "@/components/home/homeLayout";

const PRODUITS = [
  { label: "Dressings", href: "/models" },
  { label: "Bibliothèques", href: "/models" },
  { label: "Buffets", href: "/models" },
  { label: "Bureaux", href: "/models" },
];

const SERVICES = [
  { label: "Échantillons", href: "/samples" },
  { label: "Réalisations", href: "/realisations" },
  { label: "Conseils", href: "/conseils" },
  { label: "Avis clients", href: "/avis" },
  { label: "Contact", href: "/contact-request" },
];

export function Footer() {
  return (
    <footer className={`${HOME_SECTION} pb-8`}>
      <div
        className="grid gap-8 border-b border-black/15 pb-12"
        style={{ gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,200px),1fr))" }}
      >
        <p className="m-0 max-w-[30ch] text-[17px] text-black/85">
          Menuisiers à Lille, nous concevons et fabriquons des meubles sur mesure durables pour votre intérieur.
        </p>
        <div className="flex flex-col gap-1">
          <span className={`mb-2 ${HOME_MONO}`}>Produits</span>
          {PRODUITS.map((link) => (
            <Link key={link.label} href={link.href} className="py-1.5 text-black">
              {link.label}
            </Link>
          ))}
        </div>
        <div className="flex flex-col gap-1">
          <span className={`mb-2 ${HOME_MONO}`}>Services</span>
          {SERVICES.map((link) => (
            <Link key={link.label} href={link.href} className="py-1.5 text-black">
              {link.label}
            </Link>
          ))}
        </div>
        <div className="flex flex-col gap-1">
          <span className={`mb-2 ${HOME_MONO}`}>Atelier</span>
          <span className="py-1 text-black">
            30 Rue Henri Regnault
            <br />
            59000 Lille, France
          </span>
          <a href="tel:+33601062867" className="py-1.5 text-black">06 01 06 28 67</a>
          <a href="mailto:pro.archimeuble@gmail.com" className="py-1.5 text-black">pro.archimeuble@gmail.com</a>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="my-6 whitespace-nowrap font-semibold leading-[0.85] tracking-[-0.05em] text-black"
        style={{ fontSize: "clamp(44px,15.2vw,216px)" }}
      >
        ArchiMeuble
        <span className="text-am-mist" style={{ WebkitTextStroke: "2px #000000" }}>.</span>
      </div>

      <div className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-1 ${HOME_MONO}`}>
        <span>© 2026 ArchiMeuble. Tous droits réservés.</span>
        <span className="flex flex-wrap gap-x-5">
          <a href="https://www.instagram.com/archimeuble" className="inline-flex min-h-11 items-center hover:text-black">Instagram</a>
          <Link href="/mentions-legales" className="inline-flex min-h-11 items-center hover:text-black">Mentions légales</Link>
          <Link href="/confidentialite" className="inline-flex min-h-11 items-center hover:text-black">Confidentialité</Link>
        </span>
      </div>
    </footer>
  );
}

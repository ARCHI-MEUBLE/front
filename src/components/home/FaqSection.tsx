"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { HOME_SECTION_COMPACT } from "@/components/home/homeLayout";
import { FAQ } from "@/components/home/homeData";

// Questions fréquentes : le texte est aussi celui du balisage FAQPage (faqJsonLd), à garder identique
export function FaqSection() {
  const [openIndex, setOpenIndex] = useState(0);
  const baseId = useId();

  return (
    <section aria-labelledby="faq-title" className={`${HOME_SECTION_COMPACT} grid grid-cols-1 items-start gap-[clamp(28px,4vw,56px)] lg:grid-cols-[1fr_1.4fr]`}>
      <div className="flex flex-col items-start gap-5">
        <h2 id="faq-title" className="m-0 text-title text-black">Vos questions, nos réponses.</h2>
        <p className="m-0 max-w-[34ch] text-[17px] text-black/75">
          Une question qui n&apos;est pas là ? Écrivez-nous, nous vous répondons directement.
        </p>
        <Link href="/contact-request" className="text-[16px] text-black underline decoration-black/30 underline-offset-4 hover:decoration-black">
          Nous contacter →
        </Link>
      </div>
      <div className="border-t border-black/20">
        {FAQ.map((item, index) => {
          const isOpen = openIndex === index;
          const panelId = `${baseId}-${index}`;
          return (
            <div key={item.q} className="border-b border-black/20">
              <h3 className="m-0">
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? -1 : index)}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  className="flex min-h-16 w-full items-center justify-between gap-4 py-[18px] text-left text-lg font-medium tracking-[-0.02em] text-black"
                >
                  <span>{item.q}</span>
                  <span aria-hidden="true" className="flex-none text-[22px] leading-none text-am-wine">{isOpen ? "−" : "+"}</span>
                </button>
              </h3>
              <div id={panelId} hidden={!isOpen}>
                <p className="m-0 max-w-[60ch] pb-5 text-[16px] leading-[1.55] text-black/75">{item.a}</p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

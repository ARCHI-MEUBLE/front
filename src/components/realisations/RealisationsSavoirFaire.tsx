import { HOME_SECTION_NO_TOP } from "@/components/home/homeLayout";
import { SavoirFaireStepsList } from "@/components/shared/SavoirFaireSteps";

export function RealisationsSavoirFaire() {
  return (
    <section
      aria-label="Notre savoir-faire"
      className={HOME_SECTION_NO_TOP}
      style={{ paddingTop: "clamp(64px,8vw,112px)" }}
    >
      <div className="border-y border-black/15 py-6 sm:py-7">
        <SavoirFaireStepsList />
      </div>
    </section>
  );
}

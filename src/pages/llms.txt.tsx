import type { GetServerSideProps } from "next";
import { buildLlmsTxt, fetchAdvice, fetchModels } from "@/lib/llmsTxt";

// Fiche Markdown du site pour les assistants IA : contenu construit dans lib/llmsTxt.ts
export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  const [models, advice] = await Promise.all([fetchModels(), fetchAdvice()]);
  res.setHeader("Content-Type", "text/markdown; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  res.write(buildLlmsTxt(models, advice));
  res.end();
  return { props: {} };
};

export default function LlmsTxt() {
  return null;
}

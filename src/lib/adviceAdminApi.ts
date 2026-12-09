// Appels admin des conseils : liste, lecture, création, modification, suppression, envoi d'une image. Même principe que
// pricingAdminApi : par le proxy du site, cookies de session admin transmis, message d'erreur du back conservé.

import type { AdviceArticle, AdviceBlock, AdviceStatus, AdviceSummary } from "@/lib/advice";
import { resizeImageForUpload } from "@/lib/resizeImage";

export interface AdviceDraft {
  title: string;
  excerpt: string;
  category: string;
  cover_image_url: string | null;
  cover_image_alt: string;
  content: AdviceBlock[];
  status: AdviceStatus;
}

export class AdviceApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "AdviceApiError";
  }
}

function fallbackMessage(status: number): string {
  if (status === 401 || status === 403) return "Session admin expirée : reconnectez-vous.";
  if (status === 404) return "Ce service n'est pas disponible sur le serveur (mise à jour du backend à déployer ?).";
  if (status === 413) return "Fichier trop volumineux.";
  if (status >= 500) return "Erreur du serveur, réessayez dans un instant.";
  return `Requête refusée par le serveur (${status}).`;
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { credentials: "include", ...init });
  } catch {
    throw new AdviceApiError("Le serveur ne répond pas, réessayez.", 0);
  }
  const body = (await response.json().catch(() => null)) as (T & { message?: string; error?: string }) | null;
  if (!response.ok || !body) {
    throw new AdviceApiError(body?.message || body?.error || fallbackMessage(response.status), response.status);
  }
  return body;
}

const ENDPOINT = "/backend/api/admin/advice.php";
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const adviceAdminApi = {
  async list(): Promise<AdviceSummary[]> {
    return (await call<{ articles: AdviceSummary[] }>(ENDPOINT)).articles;
  },
  async get(id: number): Promise<AdviceArticle> {
    return (await call<{ article: AdviceArticle }>(`${ENDPOINT}?id=${id}`)).article;
  },
  async create(draft: AdviceDraft): Promise<{ id: number; slug: string }> {
    return call<{ id: number; slug: string }>(ENDPOINT, json("POST", draft));
  },
  async update(id: number, draft: Partial<AdviceDraft>): Promise<void> {
    await call(ENDPOINT, json("PUT", { id, ...draft }));
  },
  async remove(id: number): Promise<void> {
    await call(`${ENDPOINT}?id=${id}`, { method: "DELETE" });
  },
  // Photo réduite si besoin, puis envoyée comme le reste des images du site ; renvoie son adresse
  async uploadImage(file: File): Promise<string> {
    const formData = new FormData();
    formData.append("image", await resizeImageForUpload(file));
    const result = await call<{ url?: string }>("/api/admin/upload-image", { method: "POST", body: formData });
    if (!result.url) throw new AdviceApiError("L'envoi de l'image a échoué.", 500);
    return result.url;
  },
};

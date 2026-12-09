// Adresses d'une demande de devis (page /demande-devis et « Demander un devis » du configurateur) : où le meuble sera
// posé, et où vit le client quand ce n'est pas au même endroit (résidence secondaire, commerce, logement d'un proche).
// Le lieu de pose est demandé ; une ville suffit. Le backend les garde avec la demande, les met dans le devis et
// préremplit avec elles le formulaire d'acceptation (adresse de facturation et de livraison).

export const QUOTE_ADDRESS_MAX_LENGTH = 300;

export interface QuoteAddresses {
  installation: string;
  livesElsewhere: boolean;
  home: string;
}

export const EMPTY_QUOTE_ADDRESSES: QuoteAddresses = { installation: '', livesElsewhere: false, home: '' };

export function quoteAddressError({ installation, livesElsewhere, home }: QuoteAddresses): string | null {
  if (!installation.trim()) return 'Indiquez où sera posé le meuble : une ville suffit.';
  if (livesElsewhere && !home.trim()) return 'Indiquez votre adresse, ou décochez « J’habite à une autre adresse ».';
  return null;
}

// Champs envoyés au backend : sans autre adresse, il reprend le lieu de pose comme adresse du client
export function quoteAddressFields({ installation, livesElsewhere, home }: QuoteAddresses) {
  return { installation_address: installation.trim(), customer_address: livesElsewhere ? home.trim() : '' };
}

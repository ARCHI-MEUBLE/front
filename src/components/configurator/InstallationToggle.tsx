import { formatPrice } from '@/lib/format';

interface InstallationToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  // Prix de la pose pour ce meuble (estimation du backend) ; null tant qu'il n'est pas connu
  price: number | null;
  disabled?: boolean;
}

// Livraison en kit ou pose par un artisan : deux choix côte à côte, pour que le client sache sans ambiguïté s'il
// montera le meuble lui-même (demandé en réunion : « mettre très au clair »). La pose est ajoutée au prix du meuble ;
// la livraison reste un frais à part, ajouté au panier.
export default function InstallationToggle({ checked, onChange, price, disabled = false }: InstallationToggleProps) {
  const options = [
    {
      value: false,
      title: 'En kit',
      text: 'Livré en pièces, avec la notice et la quincaillerie : vous le montez vous-même.',
      price: 'Inclus',
    },
    {
      value: true,
      title: 'Posé par un artisan',
      text: 'Un menuisier vient le monter et l’installer chez vous, prêt à servir.',
      price: price !== null && price > 0 ? `+ ${formatPrice(price)}` : null,
    },
  ];

  return (
    <div role="radiogroup" aria-label="Montage du meuble" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {options.map((option) => {
        const active = checked === option.value;
        return (
          <button
            key={option.title}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={`flex flex-col gap-1 border-2 p-3 text-left transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${
              active ? 'border-am-navy bg-am-navy/5' : 'border-black/10 bg-white hover:border-am-navy'
            }`}
            style={{ borderRadius: '2px' }}
          >
            <span className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className={`flex h-4 w-4 flex-none items-center justify-center rounded-full border-2 ${active ? 'border-am-navy' : 'border-black/30'}`}
              >
                {active && <span className="h-2 w-2 rounded-full bg-am-navy" />}
              </span>
              <span className="flex-1 text-[13px] font-semibold leading-tight text-black">{option.title}</span>
              {option.price && (
                <span className={`flex-none font-mono text-xs ${active ? 'font-semibold text-am-navy' : 'text-black/65'}`}>
                  {option.price}
                </span>
              )}
            </span>
            <span className="text-[11px] leading-snug text-black/65">{option.text}</span>
          </button>
        );
      })}
    </div>
  );
}

import { useState } from 'react';
import { HOME_PILL_DARK, HOME_PILL_OUTLINE } from '@/components/home/homeLayout';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { quotePublicApi } from '@/lib/quoteApi';

type Mode = 'change' | 'decline';

const COPY: Record<Mode, { open: string; label: string; placeholder: string; submit: string; done: string }> = {
  change: {
    open: 'Demander une modification',
    label: 'Que souhaitez-vous changer ?',
    placeholder: 'Une dimension, une teinte, le prix, le délai…',
    submit: 'Envoyer ma demande',
    done: 'Votre demande est transmise au menuisier : il vous renvoie un devis modifié par e-mail.',
  },
  decline: {
    open: 'Refuser le devis',
    label: 'Pourquoi ? (facultatif, cela nous aide)',
    placeholder: 'Le prix, le délai, un autre projet…',
    submit: 'Refuser le devis',
    done: 'Le devis est refusé. Merci de nous avoir répondu.',
  },
};

// Les deux autres réponses possibles au devis. « Modification » reste possible sur un devis expiré : le client
// demande alors une nouvelle proposition.
export function QuoteReplyForms({ token, modes, onDone }: { token: string; modes: Mode[]; onDone: () => void }) {
  const [mode, setMode] = useState<Mode | null>(modes.length === 1 && modes[0] === 'change' ? 'change' : null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  if (done) return <p className="m-0 rounded-2xl bg-am-mist p-5 text-[15px]">{done}</p>;

  const submit = async () => {
    if (!mode) return;
    if (mode === 'change' && text.trim().length < 3) {
      setError('Décrivez la modification souhaitée.');
      return;
    }
    setSending(true);
    setError(null);
    try {
      if (mode === 'change') await quotePublicApi.requestChange(token, text.trim());
      else await quotePublicApi.decline(token, text.trim());
      setDone(COPY[mode].done);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Envoi impossible, réessayez.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {modes.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={mode === option}
            onClick={() => {
              setMode(mode === option ? null : option);
              setError(null);
            }}
            className={`${HOME_PILL_OUTLINE} !py-2.5 text-[14px] ${mode === option ? 'bg-white' : ''}`}
          >
            {COPY[option].open}
          </button>
        ))}
      </div>
      {mode && (
        <div className="flex flex-col gap-3 rounded-2xl border border-black/10 bg-white p-5">
          <Label htmlFor="quote-reply">{COPY[mode].label}</Label>
          <Textarea id="quote-reply" rows={4} value={text} maxLength={mode === 'change' ? 3000 : 1000} onChange={(event) => { setText(event.target.value); setError(null); }} placeholder={COPY[mode].placeholder} />
          {error && (
            <p role="alert" className="m-0 text-sm text-am-wine">
              {error}
            </p>
          )}
          <button type="button" onClick={submit} disabled={sending} className={`${HOME_PILL_DARK} w-fit disabled:opacity-60`}>
            {sending ? 'Envoi…' : COPY[mode].submit}
          </button>
        </div>
      )}
    </div>
  );
}

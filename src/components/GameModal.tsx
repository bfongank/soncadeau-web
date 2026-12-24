import { useEffect, useRef } from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { useCurrency } from '../contexts/CurrencyContext';
import { funPlayerName } from '../lib/funName';
import { accessToken } from '../lib/supabase';

/** Enregistre la partie : sous le nom du client connecté, sinon sous un nom tiré au hasard. */
const saveScore = async (game: { score: number; delivered: number; level: number }, country: string) => {
  const token = await accessToken();
  const response = await fetch('/.netlify/functions/game-score', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ ...game, country, playerName: token ? '' : funPlayerName() }),
  });
  if (!response.ok) throw new Error('score non enregistré');
  return (await response.json()) as { playerName: string; location: string };
};

/**
 * Jeu « La Tournée Son Cadeau » en plein écran. Le jeu est une page autonome
 * (public/jeu/la-tournee.html) affichée dans un cadre : il n'est chargé qu'à
 * l'ouverture et s'arrête à la fermeture.
 */
const GameModal = ({ onClose }: { onClose: () => void }) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const { country } = useCurrency();
  const countryRef = useRef('');
  countryRef.current = country?.label ?? '';

  // Fin de partie signalée par le jeu : le score est enregistré, puis le jeu
  // affiche sous quel nom
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frameRef.current?.contentWindow) return;
      if (event.data?.type !== 'soncadeau:game-over') return;
      const { score, delivered, level } = event.data;
      saveScore({ score, delivered, level }, countryRef.current)
        .then((saved) => frameRef.current?.contentWindow?.postMessage({ type: 'soncadeau:score-saved', ...saved }, window.location.origin))
        .catch(() => undefined);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div className="game-modal fixed inset-0 z-[70] bg-[#22060c]" role="dialog" aria-modal="true" aria-label="Jeu La Tournée Son Cadeau">
      <iframe
        ref={frameRef}
        src="/jeu/la-tournee.html"
        title="La Tournée Son Cadeau"
        className="h-full w-full border-0"
        allow="autoplay"
        // Pendant la partie, le clavier est dans le jeu : Échap doit aussi y fermer la fenêtre
        onLoad={(event) => {
          event.currentTarget.contentWindow?.addEventListener('keydown', (key) => {
            if (key.key === 'Escape') onClose();
          });
        }}
      />
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        className="absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/30 bg-black/40 px-4 py-2 text-sm font-semibold text-white backdrop-blur hover:bg-black/60"
      >
        <XMarkIcon className="h-4 w-4" />
        Fermer le jeu
      </button>
    </div>
  );
};

export default GameModal;

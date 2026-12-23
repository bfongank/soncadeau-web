import { useEffect, useRef } from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';

/**
 * Jeu « La Tournée Son Cadeau » en plein écran. Le jeu est une page autonome
 * (public/jeu/la-tournee.html) affichée dans un cadre : il n'est chargé qu'à
 * l'ouverture et s'arrête à la fermeture.
 */
const GameModal = ({ onClose }: { onClose: () => void }) => {
  const closeRef = useRef<HTMLButtonElement>(null);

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

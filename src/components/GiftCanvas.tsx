import { RefObject, useEffect, useRef, useState } from 'react';

interface GiftCanvasProps {
  /** Emplacement du cadeau dans la bannière. */
  anchor: RefObject<HTMLElement | null>;
  /** Conteneur dont les sections (`[data-gift-section]`) font réagir le cadeau. */
  page: RefObject<HTMLElement | null>;
  /** Appelé quand le visiteur clique sur le cadeau. */
  onActivate?: () => void;
  /** Appelé si la 3D ne peut pas s'afficher sur cet appareil. */
  onUnavailable?: () => void;
}

/**
 * Cadeau 3D de la page d'accueil. Le calque couvre l'écran sans capter les
 * clics : les liens de la page restent utilisables sous le cadeau.
 * Three.js n'est chargé qu'ici, après l'affichage de la page.
 */
const GiftCanvas = ({ anchor, page, onActivate, onUnavailable }: GiftCanvasProps) => {
  // Toujours la dernière fonction reçue, sans remonter la scène
  const activateRef = useRef(onActivate);
  activateRef.current = onActivate;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const anchorElement = anchor.current;
    if (!canvas || !anchorElement) return;
    let unmount: (() => void) | undefined;
    let cancelled = false;

    import('../three/giftScene')
      .then(({ mountGiftScene }) => {
        if (cancelled) return;
        unmount = mountGiftScene(canvas, {
          anchor: anchorElement,
          sections: Array.from(page.current?.querySelectorAll<HTMLElement>('[data-gift-section]') ?? []),
          onActivate: () => activateRef.current?.(),
          reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        });
        setReady(true);
      })
      .catch((error) => {
        // WebGL absent ou désactivé : la page reste complète, sans la 3D
        console.warn('Cadeau 3D indisponible :', error);
        if (!cancelled) onUnavailable?.();
      });

    return () => {
      cancelled = true;
      unmount?.();
    };
    // Monté une seule fois : les références ne changent pas
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-30 h-full w-full transition-opacity duration-700 ${ready ? 'opacity-100' : 'opacity-0'}`}
    />
  );
};

export default GiftCanvas;

import { ReactNode, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

/** Les onglets de l'administration s'animent dans leur propre zone (voir AdminLayout). */
const transitionKey = (pathname: string) => (pathname.startsWith('/admin') ? '/admin' : pathname);

/**
 * Transition entre les pages : une fine barre de progression file en haut de
 * l'écran et la nouvelle page arrive en fondu, légèrement par le bas.
 */
const PageTransition = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();
  const [navigations, setNavigations] = useState(0);

  useEffect(() => {
    setNavigations((count) => count + 1);
  }, [pathname]);

  return (
    <>
      {navigations > 1 && <div key={navigations} className="route-progress" aria-hidden="true" />}
      <div key={transitionKey(pathname)} className="page-enter">
        {children}
      </div>
    </>
  );
};

export default PageTransition;

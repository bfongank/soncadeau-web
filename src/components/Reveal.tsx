import { ElementType, ReactNode, useEffect, useRef, useState } from 'react';

interface RevealProps {
  as?: ElementType;
  className?: string;
  children: ReactNode;
  [attribute: `data-${string}`]: string | undefined;
}

/** Fait apparaître son contenu en douceur quand il entre à l'écran. */
const Reveal = ({ as: Tag = 'div', className = '', children, ...rest }: RevealProps) => {
  const ref = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <Tag ref={ref} className={`reveal ${visible ? 'is-visible' : ''} ${className}`} {...rest}>
      {children}
    </Tag>
  );
};

export default Reveal;

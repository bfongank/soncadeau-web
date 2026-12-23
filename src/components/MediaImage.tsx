import { useEffect, useState } from 'react';
import { PhotoIcon } from '@heroicons/react/24/outline';
import { mediaUrl } from '../lib/imagekit';

interface MediaImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  /** Dimensions demandées à ImageKit (ignorées pour les adresses externes) */
  width?: number;
  height?: number;
  eager?: boolean;
}

/** Image avec redimensionnement ImageKit et repli propre si elle est absente ou cassée. */
const MediaImage = ({ src, alt, className = '', width, height, eager }: MediaImageProps) => {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className={`flex items-center justify-center bg-gray-100 text-gray-300 ${className}`} role="img" aria-label={alt}>
        <PhotoIcon className="h-1/3 max-h-12 w-1/3 max-w-12" />
      </div>
    );
  }

  return (
    <img
      src={mediaUrl(src, width || height ? { w: width, h: height } : undefined)}
      alt={alt}
      className={`media-fade ${loaded ? 'is-loaded' : ''} ${className}`}
      loading={eager ? 'eager' : 'lazy'}
      // Image déjà en cache : elle est complète avant même l'événement de chargement
      ref={(image) => {
        if (image?.complete && image.naturalWidth > 0 && !loaded) setLoaded(true);
      }}
      onLoad={() => setLoaded(true)}
      onError={() => setFailed(true)}
    />
  );
};

export default MediaImage;

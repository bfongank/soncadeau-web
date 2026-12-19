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

  useEffect(() => {
    setFailed(false);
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
      className={className}
      loading={eager ? 'eager' : 'lazy'}
      onError={() => setFailed(true)}
    />
  );
};

export default MediaImage;

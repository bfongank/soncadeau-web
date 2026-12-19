// Tous les médias (photos, vidéos, fichiers) sont envoyés et servis par ImageKit.
// Firebase ne garde que l'authentification et la base de données.
//
// L'envoi depuis le navigateur exige une signature produite avec la clé privée :
// elle est fournie par la fonction Netlify `imagekit-auth`, réservée aux
// utilisateurs connectés.
import { auth } from '../firebase/firebaseConfig';

const URL_ENDPOINT = ((import.meta.env.VITE_IMAGEKIT_URL_ENDPOINT as string) || '').replace(/\/+$/, '');
const PUBLIC_KEY = (import.meta.env.VITE_IMAGEKIT_PUBLIC_KEY as string) || '';
const AUTH_ENDPOINT =
  (import.meta.env.VITE_IMAGEKIT_AUTH_ENDPOINT as string) || '/.netlify/functions/imagekit-auth';
const UPLOAD_URL = 'https://upload.imagekit.io/api/v1/files/upload';

export const isImageKitConfigured = Boolean(URL_ENDPOINT && PUBLIC_KEY);

export const IMAGEKIT_FOLDERS = {
  products: '/soncadeau/products',
  categories: '/soncadeau/categories',
  countries: '/soncadeau/countries',
  customers: '/soncadeau/customer-uploads',
} as const;

export interface UploadedMedia {
  url: string;
  fileId: string;
  name: string;
  fileType: string;
}

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_VIDEO_SIZE = 100 * 1024 * 1024;

const getUploadAuth = async () => {
  const user = auth.currentUser;
  if (!user) throw new Error('Connectez-vous pour envoyer un fichier.');
  const idToken = await user.getIdToken();
  let response: Response;
  try {
    response = await fetch(AUTH_ENDPOINT, { headers: { Authorization: `Bearer ${idToken}` } });
  } catch {
    throw new Error("Le service d'envoi de fichiers est injoignable.");
  }
  const isJson = (response.headers.get('content-type') || '').includes('application/json');
  if (!response.ok || !isJson) {
    const detail = isJson ? (await response.json()).error : '';
    throw new Error(
      detail ||
        "Le service d'envoi de fichiers ne répond pas (fonction imagekit-auth). En local, relancez « npm run dev » ; en ligne, vérifiez que la fonction Netlify est déployée.",
    );
  }
  return (await response.json()) as { token: string; expire: number; signature: string };
};

/**
 * Envoie un fichier vers ImageKit et renvoie son adresse publique.
 * `source` peut aussi être l'adresse d'un fichier déjà en ligne : ImageKit le
 * récupère alors lui-même (utilisé pour migrer les anciens médias Firebase).
 */
export const uploadToImageKit = async (
  source: File | string,
  options: { folder: string; fileName?: string },
): Promise<UploadedMedia> => {
  if (!isImageKitConfigured) {
    throw new Error(
      "ImageKit n'est pas configuré : renseignez VITE_IMAGEKIT_URL_ENDPOINT et VITE_IMAGEKIT_PUBLIC_KEY.",
    );
  }
  if (source instanceof File) {
    const isVideo = source.type.startsWith('video/');
    const limit = isVideo ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE;
    if (source.size > limit) {
      throw new Error(`« ${source.name} » dépasse la taille maximale (${Math.round(limit / 1048576)} Mo).`);
    }
  }

  const { token, expire, signature } = await getUploadAuth();
  const rawName =
    options.fileName || (source instanceof File ? source.name : source.split('?')[0].split('/').pop()) || 'media';
  const fileName = decodeURIComponent(rawName).split('/').pop()!.replace(/[^\w.-]+/g, '_');

  const body = new FormData();
  body.append('file', source);
  body.append('fileName', fileName);
  body.append('publicKey', PUBLIC_KEY);
  body.append('signature', signature);
  body.append('expire', String(expire));
  body.append('token', token);
  body.append('folder', options.folder);
  body.append('useUniqueFileName', 'true');

  const response = await fetch(UPLOAD_URL, { method: 'POST', body });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.url) {
    throw new Error(result.message || "L'envoi du fichier vers ImageKit a échoué.");
  }
  return { url: result.url, fileId: result.fileId, name: result.name, fileType: result.fileType };
};

export const isImageKitUrl = (url?: string | null): boolean =>
  Boolean(url && URL_ENDPOINT && url.startsWith(URL_ENDPOINT));

/** Média encore hébergé sur Firebase Storage (à migrer). */
export const isFirebaseStorageUrl = (url?: string | null): boolean =>
  Boolean(url && /firebasestorage\.googleapis\.com|\.appspot\.com|firebasestorage\.app/.test(url));

export const isVideoUrl = (url?: string | null): boolean =>
  Boolean(url && /\.(mp4|webm|mov|m4v|ogv)(\?|$)/i.test(url));

/**
 * Adresse d'affichage d'une image, redimensionnée par ImageKit quand elle y est
 * hébergée. Les adresses externes sont renvoyées telles quelles.
 */
export const mediaUrl = (
  url: string | undefined | null,
  size?: { w?: number; h?: number },
): string => {
  if (!url) return '';
  if (!size || !isImageKitUrl(url) || isVideoUrl(url)) return url;
  const parts = [size.w && `w-${size.w}`, size.h && `h-${size.h}`, 'q-80', 'f-auto'].filter(Boolean);
  return `${url}${url.includes('?') ? '&' : '?'}tr=${parts.join(',')}`;
};

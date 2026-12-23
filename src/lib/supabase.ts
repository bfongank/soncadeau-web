// Client Supabase : authentification et base de données (PostgreSQL).
// Les médias (photos, vidéos, fichiers) passent par ImageKit : voir src/lib/imagekit.ts
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined;

if (!url || !key) {
  console.error('Supabase n’est pas configuré : définissez VITE_SUPABASE_URL et VITE_SUPABASE_KEY (voir .env.example).');
}

// La clé « publishable » (ou « anon ») est publique : les données sont protégées
// par les règles d'accès de la base (supabase/migrations).
export const supabase = createClient(url || 'http://localhost:54321', key || 'cle-manquante');

/** Jeton de la session en cours, pour appeler les fonctions serveur. */
export const accessToken = async (): Promise<string | null> =>
  (await supabase.auth.getSession()).data.session?.access_token ?? null;

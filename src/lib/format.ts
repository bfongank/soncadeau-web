/** Montant en francs CFA : « 12 500 FCFA ». */
export const formatXAF = (amount: unknown): string => {
  const value = Number(amount);
  if (!Number.isFinite(value)) return '— FCFA';
  return `${Math.round(value).toLocaleString('fr-FR')} FCFA`;
};

/** Date lisible ; renvoie le texte d'origine si ce n'est pas une date valide. */
export const formatDate = (value?: string | number | null): string => {
  if (!value) return 'Non précisée';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
};

/** Date du jour au format AAAA-MM-JJ (pour l'attribut `min` des champs date). */
export const todayISO = (): string => {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

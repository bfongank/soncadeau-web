import { useEffect, useState } from 'react';
import { ArrowPathIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import MediaImage from '../../components/MediaImage';
import Spinner from '../../components/Spinner';
import { addReview, deleteReview, fetchReviews, invalidate, Review, setReviewPublished, watch } from '../../lib/data';
import { IMAGEKIT_FOLDERS, uploadToImageKit } from '../../lib/imagekit';
import { callFunction } from '../../lib/paymentApi';

const EMPTY = { name: '', location: '', comment: '' };

/**
 * Avis clients de la page d'accueil : quatre avis publiés y sont tirés au
 * hasard à chaque visite. Ils se saisissent ici (en recopiant un avis reçu)
 * ou s'importent depuis la page Facebook quand son accès est configuré.
 */
const ReviewsPage = () => {
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [photo, setPhoto] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => watch('reviews', fetchReviews, setReviews, { onError: () => setReviews([]) }), []);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const photoUrl = photo ? (await uploadToImageKit(photo, { folder: IMAGEKIT_FOLDERS.reviews })).url : '';
      await addReview({ name: form.name.trim(), location: form.location.trim(), comment: form.comment.trim(), photoUrl });
      setForm(EMPTY);
      setPhoto(null);
      event.currentTarget?.reset();
      setNotice('Avis ajouté.');
    } catch (err) {
      setError(err instanceof Error ? err.message : "L'avis n'a pas pu être enregistré.");
    } finally {
      setSaving(false);
    }
  };

  const importFromFacebook = async () => {
    setError('');
    setNotice('');
    setImporting(true);
    try {
      const result = await callFunction<{ found: number; imported: number; withText: number; withName: number; negative: number }>(
        'facebook-reviews',
        {},
      );
      invalidate('reviews');
      const summary = `${result.found} avis trouvé(s) sur Facebook : ${result.withText} avec un texte, ${result.withName} avec le nom de la personne, ${result.negative} négatif(s). ${result.imported} repris ici.`;
      if (result.found > 0 && result.withName === 0) {
        setError(`${summary} Facebook ne communique pas le nom des auteurs à cette application : les avis ne peuvent pas être repris automatiquement.`);
      } else {
        setNotice(summary);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "L'import depuis Facebook a échoué.");
    } finally {
      setImporting(false);
    }
  };

  const act = async (action: () => Promise<void>) => {
    setError('');
    setNotice('');
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "L'action a échoué.");
    }
  };

  if (reviews === null) return <Spinner />;
  const published = reviews.filter((review) => review.published).length;

  return (
    <div className="space-y-6">
      {error && <p className="alert alert-error">{error}</p>}
      {notice && <p className="alert alert-success">{notice}</p>}

      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Avis de la page d’accueil</h2>
            <p className="mt-1 text-sm text-gray-600">
              {published} avis publié{published > 1 ? 's' : ''} : quatre sont tirés au hasard à chaque visite.
            </p>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={importFromFacebook} disabled={importing}>
            <ArrowPathIcon className={`h-4 w-4 ${importing ? 'animate-spin' : ''}`} />
            Importer depuis Facebook
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="card space-y-4 p-5">
        <h2 className="text-lg font-bold">Ajouter un avis</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="review-name" className="field-label">Nom de la personne</label>
            <input id="review-name" className="field" required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label htmlFor="review-location" className="field-label">Ville, pays (facultatif)</label>
            <input id="review-location" className="field" maxLength={120} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
          </div>
        </div>
        <div>
          <label htmlFor="review-comment" className="field-label">Commentaire, tel qu’il a été écrit</label>
          <textarea id="review-comment" className="field" rows={4} required maxLength={1200} value={form.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} />
        </div>
        <div>
          <label htmlFor="review-photo" className="field-label">Photo de la personne (facultatif)</label>
          <input id="review-photo" type="file" accept="image/*" className="block w-full text-sm" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
        </div>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          <PlusIcon className="h-5 w-5" />
          {saving ? 'Enregistrement…' : 'Ajouter l’avis'}
        </button>
      </form>

      <div className="card overflow-hidden">
        {reviews.length === 0 ? (
          <p className="p-6 text-center text-sm text-gray-500">Aucun avis pour le moment.</p>
        ) : (
          <table className="data-table data-table-stack">
            <thead>
              <tr>
                <th>Personne</th>
                <th>Commentaire</th>
                <th>Origine</th>
                <th>Publié</th>
                <th>Supprimer</th>
              </tr>
            </thead>
            <tbody>
              {reviews.map((review) => (
                <tr key={review.id}>
                  <td className="stack-head">
                    <div className="flex items-center gap-3">
                      <MediaImage src={review.photoUrl} alt="" width={96} height={96} className="h-11 w-11 shrink-0 rounded-full object-cover" />
                      <div>
                        <div className="font-medium text-gray-900">{review.name}</div>
                        {review.location && <div className="text-xs text-gray-500">{review.location}</div>}
                      </div>
                    </div>
                  </td>
                  <td data-label="Commentaire" className="max-w-md text-sm text-gray-600">{review.comment}</td>
                  <td data-label="Origine" className="capitalize">{review.source}</td>
                  <td data-label="Publié">
                    <input
                      type="checkbox"
                      className="h-5 w-5 accent-pink-600"
                      checked={review.published}
                      aria-label={`Publier l'avis de ${review.name}`}
                      onChange={(e) => act(() => setReviewPublished(review.id, e.target.checked))}
                    />
                  </td>
                  <td data-label="Supprimer">
                    <button
                      type="button"
                      className="rounded p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600"
                      aria-label={`Supprimer l'avis de ${review.name}`}
                      onClick={() => {
                        if (window.confirm(`Supprimer l'avis de ${review.name} ?`)) act(() => deleteReview(review.id));
                      }}
                    >
                      <TrashIcon className="h-5 w-5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default ReviewsPage;

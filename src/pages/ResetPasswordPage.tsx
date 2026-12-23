import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthCard from '../components/AuthCard';
import Spinner from '../components/Spinner';
import { useUser } from '../contexts/UserContext';
import { authErrorMessage, changePassword } from '../lib/auth';

/**
 * Choix d'un nouveau mot de passe. Le lien reçu par courriel ouvre cette page
 * avec une session temporaire : c'est elle qui autorise le changement.
 */
const ResetPasswordPage = () => {
  const { currentUser, loading: userLoading } = useUser();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (password !== confirmation) {
      setError('Les deux mots de passe ne sont pas identiques.');
      return;
    }
    setSaving(true);
    try {
      await changePassword(password);
      setDone(true);
      window.setTimeout(() => navigate('/', { replace: true }), 2000);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (userLoading) return <Spinner />;

  return (
    <AuthCard
      title="Nouveau mot de passe"
      error={error}
      footer={
        <Link to="/login" className="font-medium text-primary hover:underline">
          ← Retour à la connexion
        </Link>
      }
    >
      {done ? (
        <div className="alert alert-success">Votre mot de passe a été modifié. Vous êtes connecté.</div>
      ) : !currentUser ? (
        <div className="alert alert-warning">
          Ce lien n’est plus valable. Demandez-en un nouveau depuis{' '}
          <Link to="/forgot-password" className="font-medium underline">
            « Mot de passe oublié »
          </Link>
          .
        </div>
      ) : (
        <form className="space-y-4" onSubmit={handleSubmit}>
          <p className="text-sm text-gray-600">Choisissez un nouveau mot de passe pour {currentUser.email}.</p>
          <div>
            <label htmlFor="new-password" className="field-label">Nouveau mot de passe</label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              minLength={6}
              required
              className="field"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="confirm-password" className="field-label">Confirmez le mot de passe</label>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              minLength={6}
              required
              className="field"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary w-full py-3" disabled={saving}>
            {saving ? 'Enregistrement…' : 'Enregistrer le mot de passe'}
          </button>
        </form>
      )}
    </AuthCard>
  );
};

export default ResetPasswordPage;

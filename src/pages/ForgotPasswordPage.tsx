import { useState } from 'react';
import { Link } from 'react-router-dom';
import { sendPasswordResetEmail } from 'firebase/auth';
import AuthCard from '../components/AuthCard';
import { auth } from '../firebase/firebaseConfig';
import { authErrorMessage } from '../lib/auth';

const ForgotPasswordPage = () => {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setSent(true);
    } catch (err: any) {
      // On ne révèle pas si un compte existe pour cette adresse
      if (err?.code === 'auth/user-not-found') setSent(true);
      else setError(authErrorMessage(err) || '');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCard
      title="Mot de passe oublié"
      error={error}
      footer={
        <Link to="/login" className="font-medium text-primary hover:underline">
          ← Retour à la connexion
        </Link>
      }
    >
      {sent ? (
        <div className="alert alert-success">
          Si un compte existe pour {email.trim()}, un e-mail contenant un lien de réinitialisation vient d'être envoyé.
        </div>
      ) : (
        <form className="space-y-4" onSubmit={handleSubmit}>
          <p className="text-sm text-gray-600">
            Indiquez votre adresse e-mail : nous vous envoyons un lien pour choisir un nouveau mot de passe.
          </p>
          <div>
            <label htmlFor="email" className="field-label">Adresse e-mail</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              className="field"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary w-full py-3" disabled={loading}>
            {loading ? 'Envoi…' : 'Envoyer le lien'}
          </button>
        </form>
      )}
    </AuthCard>
  );
};

export default ForgotPasswordPage;

import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import AuthCard from '../components/AuthCard';
import { auth } from '../firebase/firebaseConfig';
import { authErrorMessage, signInWithGoogle } from '../lib/auth';

const LoginPage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  // Retour à la page d'où vient le visiteur (panier, produit…)
  const from: string = location.state?.from || '/';

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(authErrorMessage(err) || '');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    try {
      const { isNewProfile } = await signInWithGoogle();
      navigate(isNewProfile ? '/account' : from, { replace: true });
    } catch (err) {
      setError(authErrorMessage(err) || '');
    }
  };

  return (
    <AuthCard
      title="Connectez-vous à votre compte"
      error={error}
      onGoogle={handleGoogle}
      googleLabel="Se connecter avec Google"
      footer={
        <>
          Pas encore de compte ?{' '}
          <Link to="/register" className="font-medium text-primary hover:underline">
            S'inscrire
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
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
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="password" className="field-label">Mot de passe</label>
            <Link to="/forgot-password" className="mb-1 text-sm font-medium text-primary hover:underline">
              Mot de passe oublié ?
            </Link>
          </div>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            className="field"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <button type="submit" className="btn btn-primary w-full py-3" disabled={loading}>
          {loading ? 'Connexion…' : 'Se connecter'}
        </button>
      </form>
    </AuthCard>
  );
};

export default LoginPage;

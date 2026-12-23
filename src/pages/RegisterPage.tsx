import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthCard from '../components/AuthCard';
import { COUNTRIES, resolveCountry } from '../config/countries';
import { authErrorMessage, signInWithGoogle, signUp } from '../lib/auth';
import { todayISO } from '../lib/format';

const RegisterPage = () => {
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    name: '',
    surname: '',
    town: '',
    zipCode: '',
    street: '',
    country: '',
    mobileNumber: '',
    birthday: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState(false);
  const navigate = useNavigate();

  const handleChange = (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!/^[\d\s+()-]{6,20}$/.test(formData.mobileNumber)) {
      setError('Veuillez entrer un numéro de téléphone valide.');
      return;
    }
    setLoading(true);
    try {
      const { needsConfirmation } = await signUp(formData.email.trim(), formData.password, {
        name: formData.name.trim(),
        surname: formData.surname.trim(),
        town: formData.town.trim(),
        zipCode: formData.zipCode.trim(),
        street: formData.street.trim(),
        country: formData.country,
        mobileNumber: formData.mobileNumber.trim(),
        birthday: formData.birthday,
      });
      if (needsConfirmation) setConfirmEmail(true);
      else navigate('/');
    } catch (err) {
      setError(authErrorMessage(err) || '');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    try {
      // Nouveau compte : au retour de Google, le client complète ses coordonnées
      await signInWithGoogle('/account');
    } catch (err) {
      setError(authErrorMessage(err) || '');
    }
  };

  const dialCode = resolveCountry(formData.country)?.dialCode || '+237';

  return (
    <AuthCard
      wide
      title="Créer un compte"
      error={error}
      onGoogle={handleGoogle}
      googleLabel="S'inscrire avec Google"
      footer={
        <>
          Vous avez déjà un compte ?{' '}
          <Link to="/login" className="font-medium text-primary hover:underline">
            Se connecter
          </Link>
        </>
      }
    >
      {confirmEmail && (
        <div className="alert alert-success">
          Votre compte est créé. Un courriel vient d’être envoyé à {formData.email.trim()} : cliquez sur le lien qu’il
          contient pour confirmer votre adresse, puis connectez-vous.
        </div>
      )}
      <form className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${confirmEmail ? 'hidden' : ''}`} onSubmit={handleSubmit}>
        <div>
          <label htmlFor="name" className="field-label">Prénom</label>
          <input id="name" name="name" type="text" autoComplete="given-name" required className="field" value={formData.name} onChange={handleChange} />
        </div>
        <div>
          <label htmlFor="surname" className="field-label">Nom</label>
          <input id="surname" name="surname" type="text" autoComplete="family-name" required className="field" value={formData.surname} onChange={handleChange} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="email" className="field-label">Adresse e-mail</label>
          <input id="email" name="email" type="email" autoComplete="email" required className="field" value={formData.email} onChange={handleChange} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="password" className="field-label">Mot de passe</label>
          <input id="password" name="password" type="password" autoComplete="new-password" minLength={6} required className="field" value={formData.password} onChange={handleChange} />
          <p className="mt-1 text-xs text-gray-500">6 caractères minimum.</p>
        </div>
        <div>
          <label htmlFor="country" className="field-label">Pays de résidence</label>
          <select id="country" name="country" autoComplete="country-name" required className="field" value={formData.country} onChange={handleChange}>
            <option value="">Sélectionnez un pays</option>
            {COUNTRIES.map((country) => (
              <option key={country.code} value={country.value}>
                {country.label}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-gray-500">Détermine la devise et les modes de paiement proposés.</p>
        </div>
        <div>
          <label htmlFor="mobileNumber" className="field-label">Téléphone</label>
          <input id="mobileNumber" name="mobileNumber" type="tel" autoComplete="tel" required className="field" placeholder={`${dialCode} …`} value={formData.mobileNumber} onChange={handleChange} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="street" className="field-label">Adresse</label>
          <input id="street" name="street" type="text" autoComplete="street-address" required className="field" placeholder="Rue et numéro" value={formData.street} onChange={handleChange} />
        </div>
        <div>
          <label htmlFor="town" className="field-label">Ville</label>
          <input id="town" name="town" type="text" autoComplete="address-level2" required className="field" value={formData.town} onChange={handleChange} />
        </div>
        <div>
          <label htmlFor="zipCode" className="field-label">Code postal <span className="font-normal text-gray-400">(facultatif)</span></label>
          <input id="zipCode" name="zipCode" type="text" autoComplete="postal-code" className="field" value={formData.zipCode} onChange={handleChange} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="birthday" className="field-label">Date de naissance <span className="font-normal text-gray-400">(facultatif)</span></label>
          <input id="birthday" name="birthday" type="date" max={todayISO()} className="field sm:max-w-xs" value={formData.birthday} onChange={handleChange} />
        </div>
        <button type="submit" className="btn btn-primary w-full py-3 sm:col-span-2" disabled={loading}>
          {loading ? 'Création du compte…' : 'Créer mon compte'}
        </button>
      </form>
    </AuthCard>
  );
};

export default RegisterPage;

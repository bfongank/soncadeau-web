import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { ref, update } from 'firebase/database';
import LoginPrompt from '../components/LoginPrompt';
import Spinner from '../components/Spinner';
import { COUNTRIES, countryLabel, resolveCountry } from '../config/countries';
import { useUser, UserData } from '../contexts/UserContext';
import { auth, database } from '../firebase/firebaseConfig';
import { formatDate, todayISO } from '../lib/format';

type FormData = Omit<UserData, 'role' | 'email'>;

const toForm = (data: UserData | null): FormData => ({
  name: data?.name || '',
  surname: data?.surname || '',
  birthday: data?.birthday || '',
  // Les valeurs enregistrées sous une autre forme (« Cameroun ») sont ramenées à la valeur de référence
  country: resolveCountry(data?.country)?.value || data?.country || '',
  street: data?.street || '',
  town: data?.town || '',
  zipCode: data?.zipCode || '',
  mobileNumber: data?.mobileNumber || '',
});

const AccountPage = () => {
  const { currentUser, userData, loading: userLoading } = useUser();
  const navigate = useNavigate();
  const [formData, setFormData] = useState<FormData>(toForm(userData));
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Le profil arrive après le premier affichage : on garde le formulaire à jour
  useEffect(() => {
    if (!isEditing) setFormData(toForm(userData));
  }, [userData, isEditing]);

  if (userLoading) return <Spinner />;
  if (!currentUser) {
    return <LoginPrompt title="Mon compte" message="Veuillez vous connecter pour accéder à votre compte." />;
  }

  const incomplete = !userData?.name || !userData?.country || !userData?.mobileNumber;

  const handleChange = (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await update(ref(database, `users/${currentUser.uid}`), {
        ...formData,
        email: userData?.email || currentUser.email || '',
      });
      setIsEditing(false);
      setMessage({ type: 'success', text: 'Vos informations ont été enregistrées.' });
    } catch (error) {
      console.error('Erreur lors de la mise à jour du profil :', error);
      setMessage({ type: 'error', text: "L'enregistrement a échoué. Réessayez." });
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth).catch((error) => console.error('Erreur lors de la déconnexion :', error));
    navigate('/');
  };

  const knownCountry = !formData.country || COUNTRIES.some((country) => country.value === formData.country);

  const textField = (name: keyof FormData, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className={props.className}>
      <label htmlFor={name} className="field-label">{label}</label>
      {isEditing ? (
        <input id={name} name={name} value={formData[name]} onChange={handleChange} {...props} className="field" />
      ) : (
        <p className="field-static">
          {(name === 'birthday' && formData.birthday ? formatDate(formData.birthday) : formData[name]) || (
            <span className="text-gray-400">Non renseigné</span>
          )}
        </p>
      )}
    </div>
  );

  return (
    <div className="container max-w-3xl py-8">
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="page-title">Mon compte</h1>
        <button type="button" onClick={handleLogout} className="btn btn-danger-outline btn-sm">
          Déconnexion
        </button>
      </div>

      {incomplete && !isEditing && (
        <p className="alert alert-warning mb-4">
          Complétez votre profil (nom, pays, téléphone) pour pouvoir commander : le pays détermine les modes de paiement proposés.
        </p>
      )}
      {message && <p className={`alert alert-${message.type} mb-4`}>{message.text}</p>}

      <form onSubmit={handleSubmit} className="card p-6">
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="text-lg font-bold">Informations personnelles</h2>
          {!isEditing && (
            <button
              type="button"
              onClick={() => {
                setMessage(null);
                setIsEditing(true);
              }}
              className="btn btn-primary btn-sm"
            >
              Modifier
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {textField('name', 'Prénom', { type: 'text', required: true, autoComplete: 'given-name' })}
          {textField('surname', 'Nom', { type: 'text', required: true, autoComplete: 'family-name' })}

          <div className="sm:col-span-2">
            <span className="field-label">Adresse e-mail</span>
            <p className="field-static">{userData?.email || currentUser.email}</p>
          </div>

          <div>
            <label htmlFor="country" className="field-label">Pays de résidence</label>
            {isEditing ? (
              <select id="country" name="country" value={formData.country} onChange={handleChange} className="field" required>
                <option value="">Sélectionnez un pays</option>
                {!knownCountry && <option value={formData.country}>{formData.country}</option>}
                {COUNTRIES.map((country) => (
                  <option key={country.code} value={country.value}>
                    {country.label}
                  </option>
                ))}
              </select>
            ) : (
              <p className="field-static">
                {countryLabel(formData.country) || <span className="text-gray-400">Non renseigné</span>}
              </p>
            )}
          </div>
          {textField('mobileNumber', 'Téléphone', {
            type: 'tel',
            required: true,
            autoComplete: 'tel',
            pattern: '[0-9+ \\(\\)\\-]{6,20}',
            title: 'Numéro de téléphone',
          })}

          {textField('street', 'Adresse', { type: 'text', autoComplete: 'street-address', className: 'sm:col-span-2' })}
          {textField('town', 'Ville', { type: 'text', autoComplete: 'address-level2' })}
          {textField('zipCode', 'Code postal', { type: 'text', autoComplete: 'postal-code' })}
          {textField('birthday', 'Date de naissance', { type: 'date', max: todayISO() })}
        </div>

        {isEditing && (
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" onClick={() => setIsEditing(false)} className="btn btn-ghost" disabled={saving}>
              Annuler
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </div>
        )}
      </form>
    </div>
  );
};

export default AccountPage;

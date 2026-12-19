import { GoogleIcon } from './icons';

interface Props {
  title: string;
  error?: string;
  children: React.ReactNode;
  footer: React.ReactNode;
  googleLabel?: string;
  onGoogle?: () => void;
  wide?: boolean;
}

/** Cadre commun aux pages de connexion, d'inscription et de mot de passe oublié. */
const AuthCard = ({ title, error, children, footer, googleLabel, onGoogle, wide }: Props) => (
  <div className="flex justify-center px-4 py-12">
    <div className={`card w-full ${wide ? 'max-w-xl' : 'max-w-md'} space-y-6 p-6 sm:p-8`}>
      <h1 className="text-center text-2xl font-bold text-gray-900">{title}</h1>
      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}
      {children}
      {onGoogle && (
        <>
          <div className="flex items-center gap-3 text-xs uppercase text-gray-400">
            <span className="h-px flex-1 bg-gray-200" />
            ou
            <span className="h-px flex-1 bg-gray-200" />
          </div>
          <button type="button" onClick={onGoogle} className="btn w-full border-gray-300 bg-white text-gray-700 hover:bg-gray-50">
            <GoogleIcon className="h-4 w-4" />
            {googleLabel}
          </button>
        </>
      )}
      <div className="text-center text-sm text-gray-600">{footer}</div>
    </div>
  </div>
);

export default AuthCard;

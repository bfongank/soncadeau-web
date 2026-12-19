import { Link, useLocation } from 'react-router-dom';

/** Affiché sur les pages réservées aux clients connectés. */
const LoginPrompt = ({ title, message }: { title: string; message: string }) => {
  const location = useLocation();
  return (
    <div className="container py-16 text-center">
      <h1 className="page-title mb-3">{title}</h1>
      <p className="mb-6 text-gray-600">{message}</p>
      <Link to="/login" state={{ from: location.pathname }} className="btn btn-primary">
        Connexion
      </Link>
    </div>
  );
};

export default LoginPrompt;

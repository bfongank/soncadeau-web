import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="container flex flex-col items-center justify-center py-24 text-center">
      <p className="text-7xl font-bold text-primary">404</p>
      <h1 className="mt-4 text-2xl font-bold">Oups ! Cette page n'existe pas.</h1>
      <p className="mt-2 text-gray-600">Le lien est peut-être erroné ou la page a été déplacée.</p>
      <Link to="/" className="btn btn-primary mt-8">
        Retourner à l'accueil
      </Link>
    </div>
  );
}

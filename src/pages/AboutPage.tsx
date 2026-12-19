import { Link } from 'react-router-dom';
import { GiftIcon, GlobeAltIcon, HeartIcon } from '@heroicons/react/24/outline';
import { SITE } from '../config/site';

const PILLARS = [
  {
    icon: GiftIcon,
    title: 'Des cadeaux qui ont du sens',
    text: 'Packs, surprises et attentions personnalisées : chaque cadeau est préparé avec soin pour marquer le moment.',
  },
  {
    icon: GlobeAltIcon,
    title: 'Où que vous soyez',
    text: 'Commandez depuis l’étranger ou sur place : nos agents livrent votre proche en main propre.',
  },
  {
    icon: HeartIcon,
    title: 'À votre écoute',
    text: 'Une équipe disponible pour adapter chaque commande à vos envies, jusque dans les détails.',
  },
];

const AboutPage = () => (
  <div className="container max-w-5xl py-12">
    <div className="mb-12 text-center">
      <img src={SITE.logo} alt="" className="mx-auto mb-6 h-24 w-auto" />
      <h1 className="page-title mb-4">À propos de Son Cadeau</h1>
      <p className="mx-auto max-w-2xl text-lg text-gray-600">
        Son Cadeau vous aide à faire plaisir à ceux que vous aimez, même à distance. Choisissez un cadeau,
        personnalisez-le, et nous nous chargeons de le remettre à votre proche.
      </p>
    </div>

    <div className="grid gap-6 md:grid-cols-3">
      {PILLARS.map(({ icon: Icon, title, text }) => (
        <div key={title} className="card p-6 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-pink-100">
            <Icon className="h-7 w-7 text-primary" />
          </div>
          <h2 className="mb-2 text-lg font-bold">{title}</h2>
          <p className="text-gray-600">{text}</p>
        </div>
      ))}
    </div>

    <div className="mt-12 rounded-xl bg-pink-50 p-8 text-center">
      <h2 className="mb-2 text-xl font-bold">Une occasion à célébrer ?</h2>
      <p className="mb-6 text-gray-600">Anniversaire, naissance, mariage ou simple pensée : trouvez le cadeau idéal.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link to="/products" className="btn btn-primary">
          Découvrir nos produits
        </Link>
        <Link to="/contact" className="btn btn-outline">
          Nous contacter
        </Link>
      </div>
    </div>
  </div>
);

export default AboutPage;

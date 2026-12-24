import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckIcon, ChevronRightIcon, CreditCardIcon, TruckIcon } from '@heroicons/react/24/outline';
import { resolveCountry } from '../config/countries';
import GameModal from '../components/GameModal';
import GiftCanvas from '../components/GiftCanvas';
import MediaImage from '../components/MediaImage';
import ProductCard, { Product } from '../components/ProductCard';
import Reveal from '../components/Reveal';
import Spinner from '../components/Spinner';
import { FacebookIcon } from '../components/icons';
import { CUSTOMER_PHOTOS, SITE, TESTIMONIALS } from '../config/site';
import { fetchCategories, fetchProducts, fetchReviews, formatReviewDate, watch } from '../lib/data';

interface Category {
  id: string;
  category: string;
  title: string;
  picUrl?: string;
}

interface Testimonial {
  id: string | number;
  name: string;
  location: string;
  comment: string;
  imageUrl: string;
  date?: string;
}

/** `count` éléments pris au hasard, sans répétition. */
const pickRandom = <T,>(list: T[], count: number): T[] => {
  const pool = [...list];
  for (let index = pool.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [pool[index], pool[other]] = [pool[other], pool[index]];
  }
  return pool.slice(0, count);
};

const VALUES = [
  {
    icon: CheckIcon,
    title: 'Produits de qualité',
    text: 'Cadeaux sélectionnés avec soin auprès de fournisseurs de confiance',
  },
  {
    icon: TruckIcon,
    title: 'Livraison rapide',
    text: "Expédition rapide et fiable jusqu'à votre destinataire",
  },
  {
    icon: CreditCardIcon,
    title: 'Paiement adapté à votre pays',
    text: 'Mobile Money, carte bancaire, PayPal ou virement selon l’endroit où vous vous trouvez',
  },
];

const HomePage = () => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [featured, setFeatured] = useState<Product[]>([]);
  const [loading, setLoading] = useState({ categories: true, products: true });
  const [with3d, setWith3d] = useState(true);
  const [playing, setPlaying] = useState(false);
  // Quatre avis tirés au hasard à chaque visite ; ceux du site en attendant la base
  const [reviews, setReviews] = useState<Testimonial[]>(() => pickRandom(TESTIMONIALS, 4));
  const pageRef = useRef<HTMLDivElement>(null);
  const giftRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const offCategories = watch(
      'categories',
      fetchCategories,
      (list) => {
        setCategories(list);
        setLoading((prev) => ({ ...prev, categories: false }));
      },
      { onError: () => setLoading((prev) => ({ ...prev, categories: false })) },
    );
    const offProducts = watch(
      'products',
      fetchProducts,
      (list) => {
        // Un seul produit vedette par pays ; les autres se trouvent dans « Voir tout »
        const seen = new Set<string>();
        setFeatured(
          list.filter((product) => {
            if (!product.starred) return false;
            const key = resolveCountry(product.country)?.code || product.country || '';
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          }),
        );
        setLoading((prev) => ({ ...prev, products: false }));
      },
      { onError: () => setLoading((prev) => ({ ...prev, products: false })) },
    );
    const offReviews = watch('reviews', fetchReviews, (list) => {
      const published = list
        .filter((review) => review.published && review.name)
        .map((review) => ({ id: review.id, name: review.name, location: review.location, comment: review.comment, imageUrl: review.photoUrl, date: review.date }));
      if (published.length) setReviews(pickRandom(published, 4));
    });
    return () => {
      offCategories();
      offProducts();
      offReviews();
    };
  }, []);

  const video = SITE.heroVideoId;

  return (
    <div ref={pageRef} className="bg-white">
      {with3d && (
        <GiftCanvas
          anchor={giftRef}
          page={pageRef}
          onActivate={() => setPlaying(true)}
          onUnavailable={() => setWith3d(false)}
        />
      )}
      {playing && <GameModal onClose={() => setPlaying(false)} />}

      {/* Bannière : le cadeau 3D se tient dans l'emplacement réservé */}
      <section className="relative overflow-hidden bg-gradient-to-br from-pink-100 via-white to-indigo-100">
        <div className="hero-halo" aria-hidden="true" />
        <div className="container relative grid min-h-[calc(100svh-4rem)] items-center gap-4 py-10 lg:grid-cols-2 lg:gap-10">
          <div ref={giftRef} className="relative order-1 mx-auto flex aspect-square w-full max-w-[17rem] items-center justify-center sm:max-w-sm lg:order-2 lg:max-w-xl">
            {!with3d && <img src={SITE.logo} alt="" className="h-40 w-auto" />}
            {/* Le cadeau 3D ne capte pas le clavier : ce bouton ouvre le jeu pour tous */}
            <button
              type="button"
              onClick={() => setPlaying(true)}
              className="absolute bottom-0 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white/80 px-4 py-1.5 text-xs font-semibold text-primary shadow-sm backdrop-blur hover:bg-white"
            >
              🎁 Touchez le cadeau pour jouer
            </button>
          </div>
          <div className="order-2 text-center lg:order-1 lg:text-left">
            <h1 className="mb-4 font-script text-6xl leading-none text-primary sm:text-7xl lg:text-8xl">Émerveillons-les</h1>
            <p className="mx-auto mb-8 max-w-xl text-lg leading-relaxed text-gray-700 sm:text-xl lg:mx-0">
              Loin des yeux et pourtant si près du cœur ! Ensemble, offrons un cadeau mémorable à vos proches.
            </p>
            <Link to="/products" className="btn btn-primary px-7 py-3.5 text-base shadow-lg shadow-pink-300/50">
              Acheter maintenant
            </Link>
          </div>
        </div>
      </section>

      {/* Vidéo de présentation */}
      <Reveal as="section" className="container py-12" data-gift-section="">
        <div className="relative mx-auto aspect-video max-w-5xl overflow-hidden rounded-3xl bg-gray-900 shadow-2xl shadow-pink-200">
          <iframe
            className="pointer-events-none absolute inset-0 h-full w-full"
            src={`https://www.youtube-nocookie.com/embed/${video}?autoplay=1&mute=1&loop=1&playlist=${video}&controls=0&playsinline=1&rel=0`}
            title="Vidéo de présentation Son Cadeau"
            allow="autoplay; encrypted-media; picture-in-picture"
            loading="lazy"
            tabIndex={-1}
          />
        </div>
      </Reveal>

      {/* Catégories */}
      <Reveal as="section" className="container py-12" data-gift-section="">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-2xl font-bold">Nos catégories</h2>
          <Link to="/products" className="flex items-center text-sm font-medium text-primary hover:text-primary-dark">
            Voir tout <ChevronRightIcon className="ml-1 h-4 w-4" />
          </Link>
        </div>
        {loading.categories ? (
          <Spinner className="py-8" />
        ) : categories.length === 0 ? (
          <p className="text-gray-500">Les catégories arrivent bientôt.</p>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {categories.map((category) => (
              <Link
                key={category.id}
                to={`/products?category=${encodeURIComponent(category.category)}`}
                className="tilt group block text-center"
              >
                <div className="mb-2 aspect-square overflow-hidden rounded-xl bg-gray-100">
                  <MediaImage
                    src={category.picUrl}
                    alt={category.title}
                    width={320}
                    height={320}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <h3 className="text-sm font-medium text-gray-900 group-hover:text-primary">{category.title}</h3>
              </Link>
            ))}
          </div>
        )}
      </Reveal>

      {/* Produits vedettes */}
      <section className="bg-gray-50" data-gift-section="">
        <Reveal className="container py-12">
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-2xl font-bold">Produits vedettes</h2>
            <Link to="/products" className="flex items-center text-sm font-medium text-primary hover:text-primary-dark">
              Voir tout <ChevronRightIcon className="ml-1 h-4 w-4" />
            </Link>
          </div>
          {loading.products ? (
            <Spinner className="py-8" />
          ) : featured.length === 0 ? (
            <p className="text-gray-500">
              Aucun produit mis en avant pour le moment.{' '}
              <Link to="/products" className="font-medium text-primary hover:underline">
                Parcourir le catalogue
              </Link>
            </p>
          ) : (
            <div className="stagger grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
              {featured.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </Reveal>
      </section>

      {/* Témoignages */}
      <section className="bg-pink-50" data-gift-section="">
        <Reveal className="container py-12">
          <div className="mb-10 text-center">
            <h2 className="text-2xl font-bold sm:text-3xl">Ils ont adoré leur expérience Son Cadeau 😍</h2>
            <p className="mt-2 text-gray-600">Des souvenirs précieux partagés</p>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            {reviews.map((testimonial) => (
              <figure key={testimonial.id} className="card tilt flex flex-col p-6 text-center">
                {testimonial.imageUrl ? (
                  <MediaImage
                    src={testimonial.imageUrl}
                    alt={testimonial.name}
                    className="mx-auto mb-4 h-20 w-20 rounded-full border-4 border-pink-100 object-cover"
                  />
                ) : (
                  <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full border-4 border-pink-100 bg-pink-50 text-2xl font-bold text-primary" aria-hidden="true">
                    {testimonial.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <blockquote className="flex-1 text-sm italic text-gray-600">« {testimonial.comment} »</blockquote>
                <figcaption className="mt-4">
                  <p className="font-semibold text-gray-900">{testimonial.name}</p>
                  <p className="text-sm text-gray-500">{testimonial.location}</p>
                  {testimonial.date && (
                    <p className="mt-1 text-xs text-gray-400">
                      Publié le <time dateTime={testimonial.date}>{formatReviewDate(testimonial.date)}</time>
                    </p>
                  )}
                </figcaption>
              </figure>
            ))}
          </div>
          <div className="mt-10 text-center">
            <a href={SITE.facebook} target="_blank" rel="noopener noreferrer" className="btn btn-outline">
              <FacebookIcon className="h-5 w-5" />
              Laissez votre avis sur Facebook
            </a>
          </div>
        </Reveal>
      </section>

      {/* Galerie */}
      <Reveal as="section" className="container py-12" data-gift-section="">
        <div className="mb-10 text-center">
          <h2 className="text-2xl font-bold sm:text-3xl">Une image vaut mille mots !</h2>
          <p className="mt-2 text-gray-600">Des moments de bonheur partagés</p>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {CUSTOMER_PHOTOS.map((photo, index) => (
            <div key={photo} className="aspect-square overflow-hidden rounded-xl bg-gray-100">
              <MediaImage
                src={photo}
                alt={`Client heureux ${index + 1}`}
                className="h-full w-full object-cover"
              />
            </div>
          ))}
        </div>
      </Reveal>

      {/* Engagements */}
      <Reveal as="section" className="container pb-16" data-gift-section="">
        <div className="grid gap-8 md:grid-cols-3">
          {VALUES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-pink-100">
                <Icon className="h-7 w-7 text-primary" />
              </div>
              <h3 className="mb-2 text-lg font-bold">{title}</h3>
              <p className="text-gray-600">{text}</p>
            </div>
          ))}
        </div>
      </Reveal>
    </div>
  );
};

export default HomePage;

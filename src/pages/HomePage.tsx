import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckIcon, ChevronRightIcon, CreditCardIcon, TruckIcon } from '@heroicons/react/24/outline';
import MediaImage from '../components/MediaImage';
import ProductCard, { Product } from '../components/ProductCard';
import Spinner from '../components/Spinner';
import { FacebookIcon } from '../components/icons';
import { CUSTOMER_PHOTOS, SITE, TESTIMONIALS } from '../config/site';
import { fetchCategories, fetchProducts, watch } from '../lib/data';

interface Category {
  id: string;
  category: string;
  title: string;
  picUrl?: string;
}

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
        setFeatured(list.filter((product) => product.starred));
        setLoading((prev) => ({ ...prev, products: false }));
      },
      { onError: () => setLoading((prev) => ({ ...prev, products: false })) },
    );
    return () => {
      offCategories();
      offProducts();
    };
  }, []);

  const video = SITE.heroVideoId;

  return (
    <div className="bg-white">
      {/* Bannière */}
      <section className="relative h-72 overflow-hidden bg-gray-900 sm:h-96 lg:h-[30rem]">
        <iframe
          className="pointer-events-none absolute left-1/2 top-1/2 h-[56.25vw] min-h-full w-[177.78vh] min-w-full -translate-x-1/2 -translate-y-1/2"
          src={`https://www.youtube-nocookie.com/embed/${video}?autoplay=1&mute=1&loop=1&playlist=${video}&controls=0&playsinline=1&rel=0`}
          title="Vidéo de présentation Son Cadeau"
          allow="autoplay; encrypted-media; picture-in-picture"
          tabIndex={-1}
        />
        <div className="absolute inset-0 flex items-center justify-center bg-black/40 px-4 text-center">
          <div>
            <h1 className="mb-6 text-3xl font-bold text-white drop-shadow sm:text-4xl lg:text-5xl">
              Cadeaux exceptionnels pour vos proches
            </h1>
            <Link to="/products" className="btn btn-primary px-6 py-3 text-base">
              Acheter maintenant
            </Link>
          </div>
        </div>
      </section>

      {/* Catégories */}
      <section className="container py-12">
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
                className="group block text-center"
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
      </section>

      {/* Produits vedettes */}
      <section className="bg-gray-50">
        <div className="container py-12">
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
            <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
              {featured.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Témoignages */}
      <section className="bg-pink-50">
        <div className="container py-12">
          <div className="mb-10 text-center">
            <h2 className="text-2xl font-bold sm:text-3xl">Ils ont adoré leur expérience Son Cadeau 😍</h2>
            <p className="mt-2 text-gray-600">Des souvenirs précieux partagés</p>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            {TESTIMONIALS.map((testimonial) => (
              <figure key={testimonial.id} className="card flex flex-col p-6 text-center">
                <MediaImage
                  src={testimonial.imageUrl}
                  alt={testimonial.name}
                  className="mx-auto mb-4 h-20 w-20 rounded-full border-4 border-pink-100 object-cover"
                />
                <blockquote className="flex-1 text-sm italic text-gray-600">« {testimonial.comment} »</blockquote>
                <figcaption className="mt-4">
                  <p className="font-semibold text-gray-900">{testimonial.name}</p>
                  <p className="text-sm text-gray-500">{testimonial.location}</p>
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
        </div>
      </section>

      {/* Galerie */}
      <section className="container py-12">
        <div className="mb-10 text-center">
          <h2 className="text-2xl font-bold sm:text-3xl">Une image vaut mille mots !</h2>
          <p className="mt-2 text-gray-600">Des moments de bonheur partagés</p>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {CUSTOMER_PHOTOS.map((photo, index) => (
            <a
              key={photo}
              href={photo}
              target="_blank"
              rel="noopener noreferrer"
              className="block aspect-square overflow-hidden rounded-xl bg-gray-100"
            >
              <MediaImage
                src={photo}
                alt={`Client heureux ${index + 1}`}
                className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
              />
            </a>
          ))}
        </div>
      </section>

      {/* Engagements */}
      <section className="container pb-16">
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
      </section>
    </div>
  );
};

export default HomePage;

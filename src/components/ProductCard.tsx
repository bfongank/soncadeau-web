import { Link } from 'react-router-dom';
import { countryLabel } from '../config/countries';
import { useCurrency } from '../contexts/CurrencyContext';
import MediaImage from './MediaImage';

export interface Product {
  id: string;
  name: string;
  description?: string;
  price: number;
  image?: string;
  images?: string[];
  video?: string;
  country?: string;
  category?: string;
  category_country?: string;
  starred?: boolean;
  favorite?: boolean;
  hasDate?: boolean;
  hasPhoto?: boolean;
  hasSize?: boolean;
  hasText?: boolean;
}

const ProductCard = ({ product }: { product: Product }) => {
  const { formatPrice } = useCurrency();

  return (
    <Link
      to={`/product/${product.id}`}
      className="card group flex h-full flex-col overflow-hidden transition-shadow hover:shadow-md"
    >
      <div className="relative aspect-square overflow-hidden bg-gray-100">
        <MediaImage
          src={product.image || product.images?.[0]}
          alt={product.name}
          width={480}
          height={480}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
        {product.starred && (
          <span className="badge absolute left-2 top-2 bg-amber-400 text-white shadow">★ Vedette</span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-semibold text-gray-900 group-hover:text-primary">{product.name}</h3>
        {product.description && (
          <p className="mt-1 text-sm text-gray-500 line-clamp-2">{product.description}</p>
        )}
        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          <span className="font-bold text-primary">{formatPrice(product.price)}</span>
          {product.country && (
            <span className="badge bg-gray-100 text-gray-600">{countryLabel(product.country)}</span>
          )}
        </div>
      </div>
    </Link>
  );
};

export default ProductCard;

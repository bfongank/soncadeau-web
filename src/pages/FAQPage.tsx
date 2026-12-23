import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDownIcon } from '@heroicons/react/24/outline';

const FAQ_ITEMS = [
  {
    question: 'Comment passer une commande ?',
    answer:
      'Parcourez le catalogue, ajoutez les produits à votre panier puis validez la commande en indiquant le destinataire, la date et le lieu de livraison.',
  },
  {
    question: 'Quels modes de paiement acceptez-vous ?',
    answer:
      'Le paiement se fait en ligne, juste après la validation de la commande, et dépend du pays depuis lequel vous payez : Mobile Money (MTN, Orange) ou carte bancaire via Notch Pay en Afrique, PayPal (compte PayPal ou carte) depuis l’Europe et l’Amérique, et virement Interac depuis le Canada. Votre commande est lancée dès que le paiement est confirmé.',
  },
  {
    question: 'Dans quelle devise sont affichés les prix ?',
    answer:
      'Les prix sont fixés en francs CFA. Selon votre pays, ils sont aussi affichés convertis dans votre devise, à titre indicatif.',
  },
  {
    question: 'Puis-je faire livrer un cadeau à un proche dans un autre pays ?',
    answer:
      'Oui : choisissez le pays de livraison dans le catalogue. Vous pouvez commander et payer depuis l’étranger, nos agents remettent le cadeau à votre proche.',
  },
  {
    question: 'Puis-je personnaliser un cadeau ?',
    answer:
      'Certains produits acceptent un texte, une photo, une taille ou une date : les options apparaissent sur la fiche du produit.',
  },
  {
    question: 'Comment suivre ma commande ?',
    answer:
      'Dans « Commandes », vous retrouvez le statut de chaque commande et de son paiement. Une commande non payée peut être réglée à tout moment depuis cette page. Tant que la commande est en traitement, vous pouvez encore modifier la date de livraison.',
  },
];

const FAQPage = () => {
  const [activeIndex, setActiveIndex] = useState<number | null>(0);

  return (
    <div className="container max-w-3xl py-12">
      <div className="mb-10 text-center">
        <h1 className="page-title mb-3">Questions fréquentes</h1>
        <p className="text-gray-600">Les réponses aux questions que l'on nous pose le plus souvent.</p>
      </div>

      <div className="space-y-3">
        {FAQ_ITEMS.map((item, index) => {
          const open = activeIndex === index;
          return (
            <div key={item.question} className="card overflow-hidden">
              <button
                type="button"
                className="flex w-full items-center justify-between gap-4 p-5 text-left hover:bg-gray-50"
                onClick={() => setActiveIndex(open ? null : index)}
                aria-expanded={open}
              >
                <span className="font-semibold">{item.question}</span>
                <ChevronDownIcon className={`h-5 w-5 shrink-0 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`} />
              </button>
              {open && <p className="px-5 pb-5 text-gray-600">{item.answer}</p>}
            </div>
          );
        })}
      </div>

      <div className="mt-12 text-center">
        <h2 className="mb-4 text-lg font-semibold">Vous ne trouvez pas votre réponse ?</h2>
        <Link to="/contact" className="btn btn-primary">
          Contactez-nous
        </Link>
      </div>
    </div>
  );
};

export default FAQPage;

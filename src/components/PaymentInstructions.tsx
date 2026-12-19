import { PAYMENT_METHODS, PaymentMethodId } from '../config/payments';
import { formatXAF } from '../lib/format';

interface Props {
  methodId?: string;
  total?: number;
  orderNumber?: number | string;
}

/** Marche à suivre pour régler une commande, selon le mode de paiement choisi. */
const PaymentInstructions = ({ methodId, total, orderNumber }: Props) => {
  const method = PAYMENT_METHODS[methodId as PaymentMethodId];
  if (!method) return null;

  return (
    <div className="alert alert-info flex-col text-left">
      <p className="font-semibold">Comment régler — {method.label}</p>
      <p>{method.instructions}</p>
      <dl className="mt-1 w-full space-y-1">
        {total !== undefined && method.kind !== 'card' && (
          <div className="flex justify-between gap-4">
            <dt>Montant</dt>
            <dd className="font-semibold">{formatXAF(total)}</dd>
          </div>
        )}
        {orderNumber !== undefined && method.kind !== 'cash' && method.kind !== 'card' && (
          <div className="flex justify-between gap-4">
            <dt>Référence à indiquer</dt>
            <dd className="font-semibold">Commande n° {orderNumber}</dd>
          </div>
        )}
        {method.merchant?.map((row) => (
          <div key={row.label} className="flex justify-between gap-4">
            <dt>{row.label}</dt>
            <dd className="break-all text-right font-semibold">
              {/^https?:\/\//.test(row.value) ? (
                <a href={row.value} target="_blank" rel="noopener noreferrer" className="underline">
                  {row.value}
                </a>
              ) : (
                row.value
              )}
            </dd>
          </div>
        ))}
      </dl>
      {method.kind !== 'cash' && method.kind !== 'card' && !method.merchant?.length && (
        <p>Les coordonnées de paiement vous sont communiquées par notre équipe dès la validation de la commande.</p>
      )}
    </div>
  );
};

export default PaymentInstructions;

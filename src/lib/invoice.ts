import { brandForOrder } from '../config/brands';
import { countryLabel } from '../config/countries';
import { paymentMethodLabel } from '../config/payments';
import { currencyForCountry, formatMoney } from './currency';
import { formatDate } from './format';
import { getLineItems, itemsSubtotal, orderRecipient } from './orders';

const escapeHtml = (value: unknown): string =>
  String(value ?? '').replace(/[&<>"']/g, (char) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] as string,
  );

/** Ouvre une facture imprimable (à enregistrer en PDF depuis la fenêtre d'impression). */
export const printInvoice = (order: Record<string, any>): boolean => {
  const items = getLineItems(order);
  const subtotal = itemsSubtotal(items);
  const number = order.orderNumber ?? order.id;
  const e = escapeHtml;
  // GMT Elite pour une commande passée du Canada et livrée au Canada, Son Cadeau sinon
  const brand = brandForOrder(order);
  // Montants dans la devise du pays de résidence du client
  const currency = currencyForCountry(order.billing_country || order.payment_country_code);
  const money = (amount: unknown) => formatMoney(amount, currency);
  const paid =
    order.payment_status === 'Payé' && order.payment_amount != null && order.payment_currency
      ? new Intl.NumberFormat('fr-FR', { style: 'currency', currency: order.payment_currency }).format(Number(order.payment_amount))
      : '';
  const logo = new URL(brand.logo, window.location.origin).href;

  const rows = items
    .map(
      (item) => `<tr>
        <td>${e(item.name)}</td>
        <td class="num">${item.quantity}</td>
        <td class="num">${e(money(item.price))}</td>
        <td class="num">${e(money(item.price * item.quantity))}</td>
      </tr>`,
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><title>Facture n° ${e(number)} — ${e(brand.name)}</title>
<style>
  body { font-family: system-ui, sans-serif; color: #111827; margin: 40px; font-size: 14px; }
  h1 { color: ${brand.color}; margin: 0 0 4px; }
  .brand { display: flex; align-items: center; gap: 16px; }
  .brand img { height: 64px; width: auto; }
  .head { display: flex; justify-content: space-between; margin-bottom: 32px; }
  .cols { display: flex; gap: 48px; margin-bottom: 24px; }
  h2 { font-size: 12px; text-transform: uppercase; color: #6B7280; margin: 0 0 6px; }
  p { margin: 2px 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { text-align: left; padding: 8px; border-bottom: 1px solid #E5E7EB; }
  th { font-size: 12px; text-transform: uppercase; color: #6B7280; }
  .num { text-align: right; white-space: nowrap; }
  .totals { margin-left: auto; width: 280px; margin-top: 16px; }
  .totals div { display: flex; justify-content: space-between; padding: 4px 8px; }
  .totals .total { font-weight: 700; font-size: 16px; border-top: 2px solid #111827; margin-top: 4px; padding-top: 8px; }
</style></head><body>
  <div class="head">
    <div class="brand"><img src="${e(logo)}" alt=""><div><h1>${e(brand.name)}</h1><p>Facture n° ${e(number)}</p></div></div>
    <div style="text-align:right"><p>Date : ${e(formatDate(order.order_date))}</p><p>Statut : ${e(order.status || 'En traitement')}</p></div>
  </div>
  <div class="cols">
    <div><h2>Client</h2>
      <p>${e(order.billing_name)}</p><p>${e(order.billing_street)}</p>
      <p>${e(order.billing_zip_Town ?? order.billing_zip_town)}</p><p>${e(countryLabel(order.billing_country))}</p></div>
    <div><h2>Livraison</h2>
      <p>${e(orderRecipient(order))}</p><p>${e(order.delivery_street)}</p>
      <p>${e(order.delivery_zip_Town)}</p><p>${e(countryLabel(order.delivery_country))}</p>
      <p>${e(order.delivery_type)} — ${e(formatDate(order.delivery_date))}</p></div>
    <div><h2>Paiement</h2>
      <p>${e(paymentMethodLabel(order.payment_method))}</p><p>${e(order.payment_status || 'En attente')}${paid ? ` — ${e(paid)}` : ''}</p></div>
  </div>
  <table><thead><tr><th>Article</th><th class="num">Qté</th><th class="num">Prix unitaire</th><th class="num">Total</th></tr></thead>
  <tbody>${rows}</tbody></table>
  <div class="totals">
    <div><span>Sous-total</span><span>${e(money(subtotal))}</span></div>
    <div><span>Livraison</span><span>${e(money(order.deliveryFee ?? 0))}</span></div>
    <div class="total"><span>Total</span><span>${e(money(order.total))}</span></div>
  </div>
  <script>window.onload = function () { window.print(); };<\/script>
</body></html>`;

  const popup = window.open('', '_blank');
  if (!popup) return false;
  popup.document.write(html);
  popup.document.close();
  return true;
};

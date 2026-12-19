# Son Cadeau — site web

Boutique en ligne Son Cadeau : React 19, TypeScript, Vite, Tailwind CSS.

- **Firebase** : authentification et base de données (Realtime Database).
- **ImageKit** : tous les médias (photos, vidéos, fichiers envoyés par les clients).
- **Netlify** : hébergement et fonction serveur `imagekit-auth`.

## Démarrer

```bash
npm install
```

```bash
cp .env.example .env.local
```

```bash
npm run dev
```

Le site est servi sur http://localhost:3000. `npm run build` produit le dossier `build/`.

L'envoi de fichiers passe par la fonction `imagekit-auth`. En local, `npm run dev` la sert
directement : il suffit que `IMAGEKIT_PRIVATE_KEY` soit dans `.env.local` (relancez le
serveur après toute modification de ce fichier).

## Configuration (variables d'environnement)

Toutes les variables sont décrites dans `.env.example`. Sur Netlify, déclarez-les dans
*Site configuration > Environment variables*.

| Variable | Rôle |
| --- | --- |
| `VITE_IMAGEKIT_URL_ENDPOINT`, `VITE_IMAGEKIT_PUBLIC_KEY` | Compte ImageKit (côté navigateur) |
| `IMAGEKIT_PRIVATE_KEY` | Clé privée ImageKit, lue uniquement par la fonction serveur |
| `VITE_PAY_*` | Coordonnées marchandes affichées au client (MoMo, Orange Money, IBAN, PayPal) |
| `VITE_WHATSAPP_*`, `VITE_CONTACT_EMAIL` | Contacts ; le widget WhatsApp n'apparaît que si un numéro est défini |

## Médias et ImageKit

- `src/lib/imagekit.ts` : envoi (`uploadToImageKit`) et affichage redimensionné (`mediaUrl`).
- `netlify/functions/imagekit-auth.mjs` : signe les envois, pour les utilisateurs connectés seulement.
- Administration > Produits : envoi des photos/vidéo des produits, et bouton
  **Migrer vers ImageKit** qui copie les anciens fichiers Firebase Storage et met la base à jour.
- Les photos de la page d'accueil (témoignages, galerie) sont listées dans `src/config/site.ts`.

## Paiement par pays

`src/config/payments.ts` définit les modes de paiement proposés selon le pays du payeur
(`METHODS_BY_COUNTRY`) : Mobile Money en Afrique centrale et de l'Ouest, carte / PayPal /
virement SEPA en Europe, carte / PayPal ailleurs. Le paiement à la livraison n'est proposé
que si le payeur est dans le pays de livraison.

Le site n'encaisse pas lui-même : la commande est enregistrée avec `payment_method`,
`payment_country` et `payment_status: "En attente"`, le client reçoit la marche à suivre,
et le paiement est confirmé dans Administration > Commandes. Un prestataire de paiement
(Stripe, CinetPay, NotchPay…) peut être branché à partir de ces champs.

Les pays, devises et indicatifs sont dans `src/config/countries.ts`. Les prix sont stockés
en FCFA et affichés convertis à titre indicatif (`src/contexts/CurrencyContext.tsx`).

## Administration

Accessible aux comptes dont la fiche `users/<uid>` porte `role: "admin"` : tableau de bord,
produits, commandes (statut, paiement, facture imprimable) et clients (rôle, suppression).

Le contrôle fait par le site est un confort d'affichage : la protection réelle des données
doit être assurée par les règles de sécurité de la Realtime Database.

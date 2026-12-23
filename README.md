# Son Cadeau — site web

Boutique en ligne Son Cadeau : React 19, TypeScript, Vite, Tailwind CSS.

- **Firebase** : authentification et base de données (Realtime Database).
- **ImageKit** : tous les médias (photos, vidéos, fichiers envoyés par les clients).
- **Netlify** : hébergement et fonctions serveur (signature ImageKit, paiements).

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
| Paiements | Notch Pay, PayPal (2 comptes), Interac, compte de service Firebase : voir « Paiement en ligne » |
| `VITE_WHATSAPP_*`, `VITE_CONTACT_EMAIL` | Contacts ; le widget WhatsApp n'apparaît que si un numéro est défini |

## Médias et ImageKit

- `src/lib/imagekit.ts` : envoi (`uploadToImageKit`) et affichage redimensionné (`mediaUrl`).
- `netlify/functions/imagekit-auth.mjs` : signe les envois, pour les utilisateurs connectés seulement.
- Administration > Produits : envoi des photos/vidéo des produits, et bouton
  **Migrer vers ImageKit** qui copie les anciens fichiers Firebase Storage et met la base à jour.
- Les photos de la page d'accueil (témoignages, galerie) sont listées dans `src/config/site.ts`.

## Paiement en ligne

La commande est enregistrée avec le statut « En attente de paiement », puis le client paie
sur `/orders/<id>/pay`. Elle ne passe à « Payé » / « En traitement » que lorsque **le serveur**
(fonctions `netlify/functions`) a obtenu la confirmation du prestataire.

| Pays du payeur | Moyen | Devise | Fichiers |
| --- | --- | --- | --- |
| Afrique (pays Notch Pay) | Notch Pay : Mobile Money, carte | XAF | `netlify/lib/notchpay.mjs` |
| Europe | PayPal, compte « Europe » | EUR | `netlify/lib/paypal.mjs` |
| Amérique | PayPal, compte « Amérique » | USD | `netlify/lib/paypal.mjs` |
| Canada | Virement Interac (+ PayPal Amérique) | CAD | `netlify/lib/interac.mjs`, `mailbox.mjs` |

Les listes de pays, les frais de livraison et les taux de conversion sont dans
`shared/payment-rules.mjs` (fichier commun au site et au serveur). Un pays qui n'est dans
aucune liste paie par PayPal Europe.

Ce que fait le serveur :

- `payment-create` : vérifie que la commande appartient au client, **recalcule le total à
  partir des prix du catalogue** (le total envoyé par le navigateur n'est jamais cru), puis
  crée le paiement Notch Pay / PayPal ou attribue la référence Interac.
- `payment-verify` et `notchpay-webhook` : relisent l'état du paiement chez le prestataire
  et comparent montant, devise et commande avant de valider.
- `interac-sync` (toutes les 2 minutes) : relève la boîte courriel du dépôt automatique.
- `payment-admin` : actions de la page Administration > Paiements.

### Mise en service

1. Renseigner les variables de `.env.example` dans Netlify (Site configuration >
   Environment variables), puis redéployer.
2. Notch Pay : déclarer le webhook `https://<site>/.netlify/functions/notchpay-webhook`
   (événements `payment.complete` et `payment.failed`) et copier sa clé de hachage.
3. PayPal : une application REST « live » par compte ; `PAYPAL_ENV=live`.
4. Interac : activer le dépôt automatique sur l'adresse dédiée, et donner l'accès IMAP à
   cette boîte. Elle doit recevoir les avis **directement** d'Interac (pas de redirection
   depuis une autre adresse).
5. Appliquer les règles de sécurité ci-dessous.

### Virements Interac

Le client voit l'adresse courriel, le montant exact en CAD et un code `SC-XXXXXX` à mettre
dans le message du virement. À chaque avis de dépôt reçu :

- le courriel n'est cru que si le serveur de réception a validé **DKIM et DMARC pour le
  domaine d'Interac** (seul l'en-tête `Authentication-Results` le plus haut est lu) ; un
  courriel transféré, imité ou non authentifié ne valide jamais une commande ;
- code + montant exacts → commande payée ; code absent → rapprochement de secours si une
  seule commande en attente a ce montant **et** ce nom ; sinon le courriel va dans la file
  **Administration > Paiements**, où il est rattaché à la main ou classé ;
- un courriel d'Interac au format inconnu, ou une relève de boîte qui échoue, déclenche une
  alerte sur le tableau de bord ;
- chaque courriel et chaque virement (numéro de référence Interac) ne compte qu'une fois.

Limites à connaître : pas de remboursement automatique (il faut renvoyer un virement), délai
de quelques minutes à 30 minutes, plafonds de réception selon la banque. Un compte
d'entreprise est préférable à un compte personnel pour encaisser des ventes.

### Règles de sécurité à ajouter

Sans elles, un client pourrait écrire lui-même `payment_status: "Payé"` dans sa commande.
À fusionner dans les règles existantes de la Realtime Database (les écritures du serveur,
faites avec le compte de service, ne sont pas soumises aux règles) :

```json
{
  "rules": {
    "payments":        { ".read": false, ".write": false },
    "paymentRefs":     { ".read": false, ".write": false },
    "interacRefs":     { ".read": false, ".write": false },
    "interacDeposits": { ".read": false, ".write": false },
    "interacPending":  { ".read": "root.child('users/' + auth.uid + '/role').val() === 'admin'", ".write": false },
    "interacInbox":    { ".read": "root.child('users/' + auth.uid + '/role').val() === 'admin'", ".write": false },
    "interacState":    { ".read": "root.child('users/' + auth.uid + '/role').val() === 'admin'", ".write": false },
    "orders": {
      "$orderId": {
        "payment_status": {
          ".validate": "newData.val() === data.val() || newData.val() === 'En attente' || root.child('users/' + auth.uid + '/role').val() === 'admin'"
        }
      }
    },
    "users": {
      "$uid": {
        "role": { ".validate": "newData.val() === data.val() || newData.val() === 'client' || root.child('users/' + auth.uid + '/role').val() === 'admin'" },
        "orders": {
          "$orderId": {
            "payment_status": {
              ".validate": "newData.val() === data.val() || newData.val() === 'En attente' || root.child('users/' + auth.uid + '/role').val() === 'admin'"
            }
          }
        }
      }
    }
  }
}
```

### Tester sans argent réel

`npm run dev` sert aussi les fonctions de paiement (variables lues dans `.env.local`).
Utiliser la clé de test Notch Pay et le bac à sable PayPal (`PAYPAL_ENV` vide). Pour
Interac, envoyer un vrai petit virement est le seul test complet : il n'existe pas de bac à
sable.

Les pays, devises et indicatifs sont dans `src/config/countries.ts`. Les prix sont stockés
en FCFA et affichés convertis à titre indicatif (`src/contexts/CurrencyContext.tsx`).

## Administration

Accessible aux comptes dont la fiche `users/<uid>` porte `role: "admin"` : tableau de bord,
produits, commandes (statut, paiement, facture imprimable) et clients (rôle, suppression).

Le contrôle fait par le site est un confort d'affichage : la protection réelle des données
doit être assurée par les règles de sécurité de la Realtime Database.

# Son Cadeau — site web

Boutique en ligne Son Cadeau : React 19, TypeScript, Vite, Tailwind CSS.

- **Supabase** : authentification et base de données (PostgreSQL).
- **ImageKit** : tous les médias (photos, vidéos, fichiers envoyés par les clients).
- **Netlify** : hébergement et fonctions serveur (signature ImageKit, commandes, paiements).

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
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY` | Projet Supabase et sa clé publique (« publishable » ou « anon ») |
| `SUPABASE_SECRET_KEY` | Clé secrète Supabase, lue uniquement par les fonctions serveur |
| `VITE_IMAGEKIT_URL_ENDPOINT`, `VITE_IMAGEKIT_PUBLIC_KEY` | Compte ImageKit (côté navigateur) |
| `IMAGEKIT_PRIVATE_KEY` | Clé privée ImageKit, lue uniquement par la fonction serveur |
| Paiements | Notch Pay, PayPal (2 comptes), Interac : voir « Paiement en ligne » |
| `VITE_WHATSAPP_*`, `VITE_CONTACT_EMAIL` | Contacts ; le widget WhatsApp n'apparaît que si un numéro est défini |

## Supabase

Le schéma complet (tables, règles d'accès, déclencheurs) est dans
`supabase/migrations/`. Mise en place d'un projet neuf :

1. Créer le projet sur supabase.com, puis appliquer le schéma : soit coller le contenu du
   fichier de migration dans *SQL Editor*, soit avec la CLI :

   ```bash
   npx supabase link --project-ref <ref-du-projet>
   ```

   ```bash
   npx supabase db push --remote
   ```

2. *Project Settings > API Keys* : copier l'URL du projet et la clé publique dans
   `VITE_SUPABASE_URL` / `VITE_SUPABASE_KEY`, la clé secrète dans `SUPABASE_SECRET_KEY`.
3. *Authentication > URL Configuration* : mettre l'adresse du site dans **Site URL** et
   ajouter `https://<votre-site>/**` (et `http://localhost:3000/**`) aux **Redirect URLs**.
4. *Authentication > Providers > Google* : activer et renseigner l'identifiant et le secret
   OAuth Google ; dans la console Google, ajouter l'adresse de rappel indiquée par Supabase.
5. Premier administrateur : créer son compte sur le site, puis dans *SQL Editor* :

   ```sql
   update public.profiles set role = 'admin' where email = 'vous@exemple.com';
   ```

Qui peut faire quoi est décidé par la base (RLS), pas par le site : le catalogue est public
en lecture ; chacun ne voit que son profil, son panier, ses souhaits et ses commandes ; un
client ne peut modifier dans une commande que la date de livraison ; les commandes sont
créées et passées à « Payé » uniquement par les fonctions serveur (clé secrète).

### Reprendre les données de Firebase

```bash
VITE_SUPABASE_URL=… SUPABASE_SECRET_KEY=… node scripts/migrate-firebase-to-supabase.mjs --database export.json --auth users.json --dry-run
```

- `export.json` : console Firebase > Realtime Database > ⋮ > *Exporter au format JSON* ;
- `users.json` : `firebase auth:export users.json --format=json` (facultatif) ;
- retirer `--dry-run` pour écrire. Le script peut être relancé sans créer de doublons.

Il reprend comptes, profils (rôle admin compris), catégories, pays, produits, commandes
(avec leur numéro), paniers et listes de souhaits. **Les mots de passe ne sont pas
transférables** : chaque client en choisit un nouveau avec « Mot de passe oublié », ou se
connecte avec Google (même adresse e-mail).

Développement sans toucher au projet en ligne : `npx supabase start` (Docker) lance une base
locale avec le schéma ; `npx supabase status` affiche son URL et ses clés.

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
- `interac-sync` : relève la boîte courriel du dépôt automatique. Déclenchée toutes les 2 minutes,
  elle n'ouvre la boîte que si un client a ouvert la page de paiement Interac d'une commande non
  payée depuis moins d'une heure (rouvrir la page par « Payer maintenant » relance cette heure),
  et une fois par jour en rattrapage. Le bouton « Relever maintenant » de l'administration
  reste disponible à tout moment.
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

### Tester sans argent réel

`npm run dev` sert aussi les fonctions de paiement (variables lues dans `.env.local`).
Utiliser la clé de test Notch Pay et le bac à sable PayPal (`PAYPAL_ENV` vide). Pour
Interac, envoyer un vrai petit virement est le seul test complet : il n'existe pas de bac à
sable.

Les pays, devises et indicatifs sont dans `src/config/countries.ts`. Les prix sont stockés
en FCFA et affichés convertis à titre indicatif (`src/contexts/CurrencyContext.tsx`).

## Administration

Accessible aux comptes dont le profil (`profiles.role`) vaut `admin` : tableau de bord,
produits, commandes (statut, paiement, facture imprimable) et clients (rôle, suppression).

Le contrôle fait par le site est un confort d'affichage : la protection réelle des données
doit être assurée par les règles de sécurité de la Realtime Database.

Toutes les pages d'administration sont utilisables sur téléphone : sous 768 px, les
tableaux (classe `data-table-stack`) deviennent des fiches, une par ligne, chaque valeur
précédée de son intitulé (`data-label`).

## Page d'accueil 3D

Le cadeau animé est une scène Three.js (`src/three/giftScene.ts`), chargée après l'affichage
de la page. Il suit le pointeur, se fait tourner à la souris, lance des confettis au clic,
puis se range en bas à gauche et réagit à chaque section pendant le défilement. Sans WebGL,
la page s'affiche avec le logo à la place ; avec « réduire les animations », il reste immobile.

## Enseigne GMT Elite (Canada → Canada)

Quand le client est au Canada **et** que le cadeau est livré au Canada, le logo de GMT Elite
remplace celui de Son Cadeau sur le catalogue, la fiche produit, la commande, le paiement et
la facture. La règle et les logos sont dans `src/config/brands.ts`.
`public/images/gmt-elite.svg` est un logo provisoire : remplacez ce fichier par le logo officiel.

## Animations

Chaque changement de page est animé (`src/components/PageTransition.tsx`) : barre de
progression en haut de l'écran et arrivée en fondu. Les listes, menus, messages, images et
onglets ont aussi leur animation (fin de `src/index.css`). Tout est désactivé pour les
visiteurs qui ont choisi « réduire les animations ».

## Devise du client

Le client voit tous les montants dans la devise de son pays de résidence (celui de son
profil, sinon le pays détecté) : catalogue, panier, commande, paiement, suivi et facture.
Les prix restent enregistrés en francs CFA et l'administration les affiche en francs CFA.
Les taux sont dans `shared/payment-rules.mjs` (euro, dollars) et `src/lib/currency.ts`.

## Catalogue de départ

`supabase/seed/products.sql` contient les 8 catégories, les 8 pays et 100 produits par pays
(800 en tout). Collez son contenu dans Supabase > SQL Editor ; il peut être rejoué sans
créer de doublons. Pour modifier la liste, éditez `scripts/generate-products.mjs` puis :

```bash
node scripts/generate-products.mjs
```

Chaque produit porte pour l'instant l'image de sa catégorie : remplacez les photos dans
Administration > Produits.

## Jeu « La Tournée Son Cadeau »

Un clic sur le cadeau 3D de la page d'accueil (ou sur le bouton placé dessous) ouvre le jeu
en plein écran. Le jeu est une page autonome, `public/jeu/la-tournee.html`, avec sa copie de
Three.js (`public/jeu/three.min.js`) : on peut le remplacer sans toucher au reste du site.

### Scores du jeu

Chaque partie terminée est enregistrée (table `game_scores`, migration
`supabase/migrations/…_scores_du_jeu.sql`, fonction `game-score`) : un client connecté joue
sous le nom de son profil, un visiteur sous un nom amusant tiré au hasard et gardé dans son
navigateur. La localisation est celle que Netlify déduit de la connexion (ville, pays), sinon
le pays connu du site. Les scores se consultent dans Administration > Jeu.

## Avis clients

La page d'accueil affiche quatre avis publiés, tirés au hasard à chaque visite. Ils se
gèrent dans Administration > Avis (table `reviews`, migration `supabase/migrations/…_avis_clients.sql`) :

- **à la main** : nom, ville, commentaire recopié tel quel et photo ;
- **Importer depuis Facebook** : reprend les recommandations de la page qui ont un texte.
  Facebook ne communique pas l'auteur : ces avis arrivent en brouillon, à compléter (nom, photo)
  avec le bouton « Compléter » avant de les publier.
  Il faut `FACEBOOK_PAGE_ID` et `FACEBOOK_PAGE_TOKEN` (jeton de la page avec la permission
  `pages_read_user_content`). Facebook restreint cet accès selon les versions de son API :
  si l'import est refusé, le message l'indique et la saisie à la main reste possible.

## Photos des produits

`supabase/seed/product-photos.json` liste les 240 produits différents du catalogue (un
produit vendu dans plusieurs pays n'y figure qu'une fois), avec pour chacun le nom des deux
fichiers attendus et une description de prise de vue :

- `<clé>-1.jpg` : photo sur fond blanc (photo principale) ;
- `<clé>-2.jpg` : photo en situation.

Déposez les photos dans un dossier, puis :

```bash
IMAGEKIT_PRIVATE_KEY=… VITE_SUPABASE_URL=… SUPABASE_SECRET_KEY=… node scripts/upload-product-photos.mjs --dir photos --dry-run
```

Sans `--dry-run`, le script envoie les photos sur ImageKit et les rattache à tous les
produits concernés. Il peut être relancé à mesure que les photos arrivent.

## Devises dans l'administration et frais de livraison

- **Administration** : chaque prix s'affiche dans la devise du pays du produit (FCFA au
  Cameroun, euros en France, dollars canadiens au Canada…), et chaque commande dans la devise
  de son pays de livraison. Dans la fiche produit, le prix se saisit dans cette devise ; il
  reste enregistré en francs CFA. Le total « Encaissé » du tableau de bord additionne des
  commandes de pays différents : il reste en FCFA.
- **Frais de livraison** : ils dépendent du pays de livraison. Le tableau `DELIVERY_FEES` de
  `shared/payment-rules.mjs` les fixe (9,90 € en France et en Allemagne, 14,99 $ CA au Canada,
  12,99 $ US aux États-Unis) ; les autres pays gardent le forfait `DELIVERY_FEE` de 5 000 FCFA.
  Les commandes déjà passées gardent les frais qu'elles avaient.

## Un panier, un pays

Un panier ne réunit que des cadeaux d'un même pays. Dès qu'il contient un produit, le
catalogue ne propose plus que les produits de ce pays, la fiche d'un produit d'un autre pays
ne permet pas de l'ajouter, et le pays de livraison de la commande est celui du panier. Le
serveur refuse aussi une commande qui mélangerait les pays. Pour changer de pays, le client
termine ou vide son panier.

La page d'accueil affiche un seul produit vedette par pays (le premier marqué « vedette ») ;
les autres se trouvent par « Voir tout ».


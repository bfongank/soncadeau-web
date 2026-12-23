#!/usr/bin/env node
// Génère supabase/seed/products.sql : les 8 catégories, les 8 pays de livraison
// et 100 produits par pays (800 au total).
//
//   node scripts/generate-products.mjs
//
// Le fichier produit se colle dans Supabase > SQL Editor. Il peut être rejoué :
// les produits déjà présents (même identifiant) sont mis à jour, pas doublés.
// Les prix sont en francs CFA. Faute de photos, chaque produit porte l'image de
// sa catégorie : remplacez-les dans Administration > Produits.
import fs from 'node:fs';

const MEDIA = 'https://ik.imagekit.io/b1hlaud5h/soncadeau';

const CATEGORIES = [
  { category: 'cakes', title: 'Gâteaux' },
  { category: 'events', title: 'Évènements' },
  { category: 'chocolates', title: 'Chocolats' },
  { category: 'drinks', title: 'Boissons' },
  { category: 'accessories', title: 'Accessoires' },
  { category: 'cups', title: 'Tasses' },
  { category: 'wishcards', title: 'Cartes de voeux' },
  { category: 'packs', title: 'Packs' },
].map((entry, index) => ({ ...entry, picUrl: `${MEDIA}/categories/${index + 1}.png` }));

// name : nom enregistré (celui de l'ancienne base) ; factor : niveau de prix du pays
const COUNTRIES = [
  { code: 'cm', name: 'Cameroun', city: 'Douala', factor: 1 },
  { code: 'fr', name: 'France', city: 'Paris', factor: 1.9 },
  { code: 'ca', name: 'Canada', city: 'Montréal', factor: 2 },
  { code: 'us', name: 'USA', city: 'New York', factor: 2.1 },
  { code: 'de', name: 'Germany', city: 'Berlin', factor: 1.9 },
  { code: 'ga', name: 'Gabon', city: 'Libreville', factor: 1.15 },
  { code: 'sn', name: 'Senegal', city: 'Dakar', factor: 1.05 },
  { code: 'ci', name: 'Ivory Coast', city: 'Abidjan', factor: 1.05 },
].map((entry, index) => ({ ...entry, url: `${MEDIA}/countries/${index + 1}.png` }));

// Options : T = texte personnalisé, P = photo du client, S = taille, D = date
// [nom, prix de base en FCFA, description, options]
const COMMON = {
  cakes: [
    ['Gâteau d’anniversaire vanille', 12000, 'Génoise moelleuse à la vanille et crème légère, avec le prénom de votre proche sur le dessus.', 'TS'],
    ['Gâteau au chocolat fondant', 13000, 'Un fondant intense pour les amoureux du chocolat, à partager en famille.', 'S'],
    ['Gâteau photo personnalisé', 18000, 'Votre plus belle photo imprimée sur un gâteau : effet de surprise garanti.', 'TPS'],
    ['Gâteau cœur fraise', 15000, 'Un gâteau en forme de cœur nappé de fraise pour dire « je t’aime » autrement.', 'T'],
    ['Gâteau chiffre', 20000, 'Le chiffre de l’âge fêté, garni de crème et de fruits frais.', 'T'],
    ['Boîte de 12 cupcakes', 9000, 'Douze cupcakes décorés à la main, parfums assortis.', ''],
    ['Gâteau à étages', 35000, 'Deux étages décorés pour les grandes occasions : anniversaire, fiançailles, baptême.', 'TS'],
    ['Tarte aux fruits de saison', 10000, 'Pâte sablée et fruits frais du moment, légère et colorée.', ''],
    ['Gâteau « Félicitations »', 14000, 'Pour un diplôme, une promotion ou une bonne nouvelle à célébrer.', 'T'],
    ['Mini-gâteaux assortis (boîte de 6)', 8000, 'Six mignardises pour une petite attention gourmande.', ''],
    ['Gâteau licorne', 22000, 'Le gâteau qui fait briller les yeux des enfants, tout en couleurs.', 'T'],
  ],
  events: [
    ['Dîner romantique pour deux', 40000, 'Une table réservée et décorée, menu complet : vous n’avez plus qu’à profiter.', 'D'],
    ['Décoration d’anniversaire à domicile', 30000, 'Ballons, guirlandes et table décorée, installés chez votre proche avant son arrivée.', 'DT'],
    ['Petit-déjeuner surprise livré', 15000, 'Un plateau complet déposé le matin, avec un mot de votre part.', 'DT'],
    ['Séance photo en couple', 45000, 'Une heure avec un photographe et vos plus belles images retouchées.', 'D'],
    ['Sérénade surprise', 35000, 'Un musicien se présente à la porte de votre proche et joue sa chanson préférée.', 'DT'],
    ['Chambre décorée pour demande en mariage', 60000, 'Pétales, bougies et lettres lumineuses pour le grand moment.', 'DT'],
    ['Filtre Snapchat personnalisé', 15000, 'Un filtre à vos couleurs pour que votre journée reste inoubliable.', 'DTP'],
    ['Pique-nique surprise', 25000, 'Panier garni, nappe et décoration installés dans un joli cadre.', 'D'],
    ['Soirée cinéma privée', 30000, 'Une séance rien que pour vous, pop-corn et boissons compris.', 'D'],
    ['Journée spa et détente', 50000, 'Massage, soins et tisane pour une vraie pause bien-être.', 'D'],
    ['Animation d’anniversaire pour enfants', 40000, 'Jeux, maquillage et surprises menés par un animateur.', 'D'],
  ],
  chocolates: [
    ['Ballotin de 16 chocolats fins', 9000, 'Un assortiment de pralinés, ganaches et caramels.', ''],
    ['Coffret cœur en chocolat', 12000, 'Des chocolats présentés dans un coffret en forme de cœur.', 'T'],
    ['Tablette personnalisée', 5000, 'Une tablette avec le message de votre choix gravé dessus.', 'T'],
    ['Truffes au cacao (boîte de 20)', 8000, 'Des truffes fondantes roulées dans le cacao.', ''],
    ['Fraises enrobées de chocolat', 11000, 'Douze fraises fraîches trempées dans le chocolat noir et blanc.', ''],
    ['Coffret dégustation noir, lait, blanc', 14000, 'Trois chocolats, trois caractères, pour les connaisseurs.', ''],
    ['Bouquet de chocolats', 16000, 'Un bouquet qui se mange : chocolats montés comme des fleurs.', 'T'],
    ['Rochers pralinés (boîte de 24)', 9500, 'Le grand classique croustillant, à partager… ou pas.', ''],
    ['Chocolats « Merci »', 7000, 'Une petite boîte pour remercier quelqu’un avec gourmandise.', 'T'],
    ['Lettres en chocolat', 10000, 'Un prénom ou un mot doux écrit en lettres de chocolat.', 'T'],
    ['Orangettes et mendiants', 8500, 'Écorces d’orange confites et palets aux fruits secs.', ''],
  ],
  drinks: [
    ['Champagne brut', 35000, 'Une bouteille pour trinquer aux grandes nouvelles.', ''],
    ['Vin rouge de caractère', 15000, 'Un rouge soigneusement choisi pour accompagner un bon repas.', ''],
    ['Vin blanc fruité', 14000, 'Un blanc frais et parfumé, idéal en apéritif.', ''],
    ['Coffret de jus de fruits pressés', 8000, 'Six bouteilles de jus naturels, sans sucre ajouté.', ''],
    ['Coffret de thés du monde', 10000, 'Une sélection de thés et d’infusions à découvrir tasse après tasse.', ''],
    ['Coffret de cafés d’exception', 12000, 'Trois cafés de terroir, moulus ou en grains.', ''],
    ['Vin mousseux rosé', 16000, 'Des bulles légères pour une soirée à deux.', ''],
    ['Cidre artisanal', 7000, 'Un cidre doux et fruité, à boire bien frais.', ''],
    ['Coffret cocktails sans alcool', 13000, 'Tout le nécessaire pour préparer quatre cocktails fruités.', ''],
    ['Whisky 12 ans d’âge', 40000, 'Un whisky rond et boisé pour les amateurs.', ''],
    ['Bouteille gravée au prénom', 25000, 'Une bouteille de vin dont l’étiquette porte le message de votre choix.', 'T'],
  ],
  accessories: [
    ['1 rose', 1000, 'Une rose unique qui marque une présence particulière auprès de votre proche.', ''],
    ['Bouquet de 10 roses', 8500, 'Dix roses pour marquer le coup.', 'T'],
    ['Bouquet de 24 roses', 18000, 'Deux douzaines de roses pour les grandes déclarations.', 'T'],
    ['Peluche ourson', 9000, 'Un ourson tout doux, à serrer quand vous êtes loin.', ''],
    ['Bracelet gravé', 15000, 'Un bracelet gravé d’un prénom ou d’une date.', 'T'],
    ['Collier pendentif cœur', 20000, 'Un pendentif délicat présenté dans son écrin.', ''],
    ['Bougie parfumée', 7000, 'Une bougie aux notes douces pour une ambiance chaleureuse.', ''],
    ['Cadre photo personnalisé', 10000, 'Votre photo encadrée avec un message en dessous.', 'TP'],
    ['Porte-clés photo', 4000, 'Un souvenir à garder toujours sur soi.', 'P'],
    ['Coffret de parfum', 30000, 'Un parfum et sa miniature dans un beau coffret.', ''],
    ['Ballons à l’hélium (lot de 10)', 8000, 'Dix ballons gonflés à l’hélium aux couleurs de la fête.', 'T'],
  ],
  cups: [
    ['Tasse photo', 6000, 'Votre photo imprimée sur une tasse en céramique.', 'P'],
    ['Tasse prénom', 5000, 'Une tasse au prénom de votre proche.', 'T'],
    ['Tasse magique', 8000, 'L’image apparaît quand on verse une boisson chaude.', 'P'],
    ['Duo de tasses pour couple', 10000, 'Deux tasses qui se complètent, pour lui et pour elle.', 'T'],
    ['Tasse « Meilleure maman »', 5500, 'Pour lui rappeler chaque matin qu’elle est la meilleure.', ''],
    ['Tasse « Meilleur papa »', 5500, 'Pour celui qui mérite bien son café.', ''],
    ['Mug isotherme de voyage', 9000, 'Garde le café chaud pendant des heures, partout.', 'T'],
    ['Tasse à message', 5500, 'Le message de votre choix, à lire à chaque gorgée.', 'T'],
    ['Coffret tasse et thé', 9500, 'Une jolie tasse accompagnée d’une sélection de thés.', ''],
    ['Tasse émaillée rétro', 6500, 'Une tasse en émail au charme d’autrefois.', 'T'],
    ['Coffret de 4 tasses à expresso', 12000, 'Quatre petites tasses et leurs soucoupes.', ''],
  ],
  wishcards: [
    ['Carte d’anniversaire', 2000, 'Une carte personnalisée avec votre message pour son anniversaire.', 'T'],
    ['Carte « Je t’aime »', 2000, 'Quelques mots d’amour, écrits pour vous et remis en main propre.', 'T'],
    ['Carte de félicitations', 2000, 'Pour saluer une réussite, un mariage ou une naissance.', 'T'],
    ['Carte de remerciement', 2000, 'Dire merci avec élégance.', 'T'],
    ['Carte de prompt rétablissement', 2000, 'Un mot réconfortant pour accompagner une convalescence.', 'T'],
    ['Carte photo personnalisée', 3500, 'Votre photo en couverture et votre message à l’intérieur.', 'TP'],
    ['Carte musicale', 5000, 'Une mélodie se joue à l’ouverture de la carte.', 'T'],
    ['Carte géante', 7000, 'Une carte format XXL que tout le monde peut signer.', 'T'],
    ['Carte de vœux de fin d’année', 2000, 'Vos vœux pour la nouvelle année, joliment présentés.', 'T'],
    ['Carte pop-up en relief', 4500, 'Un décor en papier se déploie à l’ouverture.', 'T'],
  ],
  packs: [
    ['Pack Je t’aime', 15000, 'Roses, chocolats et carte : tout pour déclarer sa flamme.', 'TS'],
    ['Pack Anniversaire', 25000, 'Gâteau, ballons et carte livrés ensemble.', 'TD'],
    ['Pack Nouveau-né', 20000, 'Un panier de douceurs pour accueillir bébé et féliciter les parents.', 'T'],
    ['Pack Spécial soins', 30000, 'Des soins dans un institut pour lui permettre de vraiment se reposer.', 'D'],
    ['Pack Petit-déjeuner au lit', 18000, 'Viennoiseries, jus, boisson chaude et une rose.', 'DT'],
    ['Pack Fête des mères', 28000, 'Fleurs, chocolats et tasse pour la plus belle des mamans.', 'T'],
    ['Pack Fête des pères', 28000, 'Une bouteille, des gourmandises et une carte pour papa.', 'T'],
    ['Pack Saint-Valentin', 35000, 'Roses rouges, peluche, chocolats et mousseux.', 'T'],
    ['Pack Félicitations', 22000, 'Fleurs, bulles et carte pour célébrer une réussite.', 'T'],
    ['Pack Gourmand', 24000, 'Un assortiment de gâteaux, chocolats et jus.', ''],
  ],
};

// Spécialités locales : [nom, prix de base] par pays et par catégorie.
const LOCAL = {
  cm: {
    cakes: [['Gâteau à la noix de coco', 12000], ['Gâteau marbré façon Douala', 11000]],
    events: [['Soirée grillades de poisson braisé', 30000], ['Escapade à Kribi pour deux', 75000]],
    chocolates: [['Chocolats au cacao du Cameroun', 10000], ['Pâte à tartiner artisanale au cacao du Centre', 6000]],
    drinks: [['Jus de foléré maison', 5000], ['Coffret de café de l’Ouest', 11000]],
    accessories: [['Pagne wax de 6 yards', 18000], ['Sac en raphia tressé', 14000], ['Éventail en tissu wax', 5000]],
    cups: [['Tasse « 237 »', 5500], ['Tasse motif ndop', 6500], ['Chope en bambou gravée', 8000]],
    wishcards: [['Carte en tissu wax', 3500], ['Carte aquarelle du mont Cameroun', 3000], ['Carte « Joyeuse fête » en pidgin', 2500]],
    packs: [['Pack Saveurs du Cameroun', 26000], ['Pack Voyage à deux', 75000], ['Pack Séance photo', 50000]],
  },
  fr: {
    cakes: [['Fraisier', 16000], ['Paris-Brest', 14000]],
    events: [['Croisière-dîner sur la Seine', 70000], ['Atelier pâtisserie à deux', 45000]],
    chocolates: [['Macarons parisiens (boîte de 12)', 11000], ['Calissons et nougats de Provence', 9000]],
    drinks: [['Bordeaux grand cru', 30000], ['Coffret de sirops artisanaux', 9000]],
    accessories: [['Foulard en soie', 22000], ['Béret en laine', 12000], ['Savons de Marseille (coffret)', 8000]],
    cups: [['Tasse tour Eiffel', 6000], ['Bol breton au prénom', 7000], ['Tasse de bistrot parisien', 6500]],
    wishcards: [['Carte aquarelle de Paris', 3000], ['Carte calligraphiée à la plume', 4000], ['Carte « Bonne fête » rétro', 2500]],
    packs: [['Pack Apéritif à la française', 30000], ['Pack Fromages et vin', 32000], ['Pack Douceurs de Provence', 24000]],
  },
  ca: {
    cakes: [['Gâteau à l’érable', 14000], ['Tarte au sucre', 10000]],
    events: [['Sortie à la cabane à sucre', 40000], ['Soirée patinoire et chocolat chaud', 25000]],
    chocolates: [['Chocolats à l’érable', 10000], ['Fudge artisanal (boîte)', 8000]],
    drinks: [['Cidre de glace du Québec', 22000], ['Sirop d’érable ambré', 9000]],
    accessories: [['Tuque en laine', 9000], ['Mitaines doublées', 10000], ['Plaid à carreaux', 16000]],
    cups: [['Tasse feuille d’érable', 6000], ['Tasse de chalet émaillée', 7000], ['Tasse « Montréal »', 6000]],
    wishcards: [['Carte aux couleurs de l’automne', 3000], ['Carte « Bonne fête » québécoise', 2500], ['Carte aurore boréale', 3500]],
    packs: [['Pack Érable', 22000], ['Pack Soirée d’hiver', 26000], ['Pack Brunch du dimanche', 24000]],
  },
  us: {
    cakes: [['Cheesecake new-yorkais', 15000], ['Red velvet', 15000]],
    events: [['Brunch sur un toit-terrasse', 45000], ['Soirée comédie musicale', 80000]],
    chocolates: [['Brownies aux noix de pécan (boîte)', 9000], ['Cookies géants aux pépites (boîte de 8)', 8000]],
    drinks: [['Vin de Californie', 20000], ['Coffret de limonades artisanales', 9000]],
    accessories: [['Casquette brodée au prénom', 10000], ['Sac fourre-tout en toile', 9000], ['Sweat à capuche personnalisé', 22000]],
    cups: [['Tasse « NYC »', 6000], ['Gobelet à café réutilisable', 8000], ['Tasse de diner américain', 6500]],
    wishcards: [['Carte « Happy Birthday » dorée', 2500], ['Carte skyline de New York', 3000], ['Carte « Congrats » à paillettes', 3000]],
    packs: [['Pack Soirée film', 20000], ['Pack Brunch américain', 26000], ['Pack Thanksgiving', 30000]],
  },
  de: {
    cakes: [['Forêt-Noire', 15000], ['Gâteau au fromage blanc', 12000]],
    events: [['Soirée au marché de Noël', 30000], ['Croisière sur le Rhin', 60000]],
    chocolates: [['Massepain de Lübeck', 9000], ['Pain d’épices de Nuremberg', 8000]],
    drinks: [['Riesling de la Moselle', 16000], ['Coffret de bières artisanales', 14000]],
    accessories: [['Écharpe en laine', 13000], ['Calendrier de l’avent garni', 15000], ['Casse-noisette en bois', 17000]],
    cups: [['Chope en grès', 9000], ['Tasse du marché de Noël', 6500], ['Tasse « Berlin »', 6000]],
    wishcards: [['Carte « Alles Gute »', 2500], ['Carte en papier découpé', 4000], ['Carte de Noël traditionnelle', 2500]],
    packs: [['Pack Petit-déjeuner allemand', 24000], ['Pack Noël', 32000], ['Pack Fête de la bière', 28000]],
  },
  ga: {
    cakes: [['Gâteau à la banane', 11000], ['Gâteau à l’ananas', 12000]],
    events: [['Journée à la pointe Denis', 60000], ['Dîner en bord de mer', 40000]],
    chocolates: [['Chocolats à l’atanga', 10000], ['Pralinés aux arachides grillées', 8000]],
    drinks: [['Jus de gingembre maison', 5000], ['Jus de bissap et d’ananas', 5000]],
    accessories: [['Statuette en pierre de Mbigou', 20000], ['Panier tressé', 10000], ['Bracelet en perles', 7000]],
    cups: [['Tasse « Libreville »', 5500], ['Tasse motif masque punu', 6500], ['Tasse « 241 »', 5500]],
    wishcards: [['Carte en raphia', 3500], ['Carte forêt équatoriale', 3000], ['Carte « Bonne fête » aux couleurs du Gabon', 2500]],
    packs: [['Pack Saveurs du Gabon', 26000], ['Pack Détente à la plage', 35000], ['Pack Fruits tropicaux', 15000]],
  },
  sn: {
    cakes: [['Gâteau au bissap', 12000], ['Gâteau à la mangue', 12000]],
    events: [['Excursion à l’île de Gorée', 35000], ['Dîner de thiéboudienne en famille', 30000]],
    chocolates: [['Chocolats au bouye', 10000], ['Nougats aux arachides', 7000]],
    drinks: [['Jus de bissap maison', 4500], ['Jus de bouye', 4500]],
    accessories: [['Boubou brodé', 30000], ['Panier de Thiès', 9000], ['Bijoux en perles', 8000]],
    cups: [['Tasse « Teranga »', 5500], ['Service à thé ataya', 12000], ['Tasse « Dakar »', 5500]],
    wishcards: [['Carte en batik', 3500], ['Carte sous-verre de Dakar', 4500], ['Carte « Bonne fête » en wolof', 2500]],
    packs: [['Pack Teranga', 26000], ['Pack Tabaski', 35000], ['Pack Korité', 28000]],
  },
  ci: {
    cakes: [['Gâteau tout chocolat ivoirien', 13000], ['Gâteau coco et ananas', 12000]],
    events: [['Week-end à Grand-Bassam', 65000], ['Soirée dans un maquis', 25000]],
    chocolates: [['Chocolats grand cru de Côte d’Ivoire', 11000], ['Fèves de cacao enrobées', 8000]],
    drinks: [['Jus de gnamakoudji', 4500], ['Jus de passion maison', 5000]],
    accessories: [['Pagne baoulé tissé', 25000], ['Sandales en cuir artisanales', 15000], ['Collier en perles de Kapo', 9000]],
    cups: [['Tasse « Babi »', 5500], ['Tasse motif korhogo', 6500], ['Tasse « 225 »', 5500]],
    wishcards: [['Carte en toile de Korhogo', 4000], ['Carte lagune Ébrié', 3000], ['Carte « Bonne fête » en nouchi', 2500]],
    packs: [['Pack Cacao', 24000], ['Pack Garba party', 18000], ['Pack Saveurs d’Abidjan', 26000]],
  },
};

const CATEGORY_PHRASE = {
  cakes: 'préparé à la commande par un pâtissier de',
  events: 'un moment organisé pour votre proche à',
  chocolates: 'une douceur choisie auprès d’un artisan de',
  drinks: 'sélectionné avec soin et livré à',
  accessories: 'un cadeau à garder, remis en main propre à',
  cups: 'pour penser à vous à chaque boisson chaude, livrée à',
  wishcards: 'votre message recopié à la main et remis à',
  packs: 'un ensemble complet livré en une fois à',
};
const LOCAL_OPTIONS = { cakes: 'T', events: 'D', chocolates: '', drinks: '', accessories: '', cups: 'T', wishcards: 'T', packs: 'T' };

// Nombre de produits par catégorie : 4 × 13 + 4 × 12 = 100 par pays
const QUOTA = { cakes: 13, events: 13, chocolates: 13, drinks: 13, accessories: 12, cups: 12, wishcards: 12, packs: 12 };

const sql = (value) => `'${String(value).replace(/'/g, "''")}'`;
const roundPrice = (value) => Math.max(500, Math.round(value / 500) * 500);

// Deux photos par produit : -1 sur fond blanc, -2 en situation. Un même produit
// vendu dans plusieurs pays partage ses photos (même clé).
const slug = (text) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const SCENES = {
  cakes: 'posé sur une table de fête décorée, lumière chaleureuse',
  events: 'scène réelle de l’évènement, ambiance joyeuse, lumière naturelle',
  chocolates: 'sur une table en bois sombre avec un ruban rose, lumière douce',
  drinks: 'sur une table dressée avec deux verres, arrière-plan flou',
  accessories: 'tenu dans des mains ou posé sur un tissu rose, lumière naturelle',
  cups: 'sur une table de petit-déjeuner, boisson chaude fumante',
  wishcards: 'posée sur un bureau avec une enveloppe et un stylo',
  packs: 'l’ensemble du pack dans un panier cadeau avec ruban, fond coloré',
};
const photos = new Map();

const lines = [];
const counts = {};
// Un produit vedette par pays, dans une catégorie différente à chaque fois
COUNTRIES.forEach((country, countryIndex) => {
  let total = 0;
  CATEGORIES.forEach(({ category }, categoryIndex) => {
    const local = LOCAL[country.code][category].map(([name, price]) => [
      name,
      price,
      `${name} : ${CATEGORY_PHRASE[category]} ${country.city}.`,
      LOCAL_OPTIONS[category],
    ]);
    [...local, ...COMMON[category]].slice(0, QUOTA[category]).forEach(([name, price, description, options], index) => {
      total += 1;
      const id = `${country.code}-${category}-${String(index + 1).padStart(2, '0')}`;
      const key = `${category}-${slug(name)}`;
      if (!photos.has(key)) {
        photos.set(key, {
          key,
          name,
          category,
          files: [`${key}-1`, `${key}-2`],
          prompts: [
            `Photo de produit professionnelle : ${name}. ${description} Fond blanc uni, éclairage studio, sans texte.`,
            `Photo de produit professionnelle : ${name}, ${SCENES[category]}. Sans texte.`,
          ],
          productIds: [],
        });
      }
      photos.get(key).productIds.push(id);
      const image = CATEGORIES[categoryIndex].picUrl;
      const starred = index === 0 && categoryIndex === countryIndex;
      lines.push(
        `(${[
          sql(id),
          sql(name),
          sql(description),
          roundPrice(price * country.factor),
          sql(image),
          `${sql(JSON.stringify([image]))}::jsonb`,
          sql(country.name),
          sql(category),
          starred,
          options.includes('D'),
          options.includes('P'),
          options.includes('S'),
          options.includes('T'),
        ].join(', ')})`,
      );
    });
  });
  counts[country.name] = total;
});

const output = `-- Catalogue de départ : 8 catégories, 8 pays, 100 produits par pays.
-- Généré par scripts/generate-products.mjs — ne pas modifier à la main.
-- À coller dans Supabase > SQL Editor. Peut être rejoué sans créer de doublons.

insert into public.categories (category, title, pic_url, position) values
${CATEGORIES.map((c, i) => `(${sql(c.category)}, ${sql(c.title)}, ${sql(c.picUrl)}, ${i + 1})`).join(',\n')}
on conflict (category) do update set title = excluded.title, pic_url = excluded.pic_url, position = excluded.position;

insert into public.countries (country, url, position) values
${COUNTRIES.map((c, i) => `(${sql(c.name)}, ${sql(c.url)}, ${i + 1})`).join(',\n')}
on conflict (country) do update set url = excluded.url, position = excluded.position;

insert into public.products
  (id, name, description, price, image, images, country, category, starred, has_date, has_photo, has_size, has_text)
values
${lines.join(',\n')}
-- Les photos déjà remplacées dans l'administration sont conservées
on conflict (id) do update set
  name = excluded.name, description = excluded.description, price = excluded.price,
  country = excluded.country, category = excluded.category, starred = excluded.starred,
  has_date = excluded.has_date, has_photo = excluded.has_photo, has_size = excluded.has_size, has_text = excluded.has_text;
`;

fs.writeFileSync(new URL('../supabase/seed/products.sql', import.meta.url), output);
fs.writeFileSync(
  new URL('../supabase/seed/product-photos.json', import.meta.url),
  `${JSON.stringify([...photos.values()], null, 1)}\n`,
);
console.table(counts);
console.log(`${photos.size} produits différents à photographier (2 photos chacun) : supabase/seed/product-photos.json`);
console.log(`${lines.length} produits écrits dans supabase/seed/products.sql`);

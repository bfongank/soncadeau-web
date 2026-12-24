// Nom de joueur amusant, tiré au hasard pour un visiteur non connecté. Il est
// gardé dans le navigateur : le même visiteur rejoue sous le même nom.
const KEY = 'soncadeau:player-name';

const HEROES = ['Licorne', 'Panthère', 'Gazelle', 'Mangue', 'Papaye', 'Étoile', 'Fée', 'Colombe', 'Perle', 'Luciole', 'Girafe', 'Cigogne', 'Abeille', 'Praline', 'Comète', 'Tortue'];
const MOODS = ['pétillante', 'malicieuse', 'généreuse', 'intrépide', 'romantique', 'gourmande', 'rêveuse', 'joyeuse', 'pressée', 'étincelante', 'surprise', 'audacieuse', 'festive', 'câline'];

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

export const funPlayerName = (): string => {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return saved;
  } catch {
    /* stockage indisponible */
  }
  const name = `${pick(HEROES)} ${pick(MOODS)} ${10 + Math.floor(Math.random() * 90)}`;
  try {
    localStorage.setItem(KEY, name);
  } catch {
    /* stockage indisponible */
  }
  return name;
};

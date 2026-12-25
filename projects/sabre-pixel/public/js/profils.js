// Profils d'affichage, du plus beau au plus léger. Le bloc coûte 55 à 80 % de l'image : chaque cran allège donc surtout LUI
// (nombre de pixels calculés, nombre de cubes, matière), puis les ombres et la lueur. L'interface (textes, photos de la file) reste
// toujours nette : elle est dessinée par la page, pas par la scène 3D.
//  e = échelle de la 3D (1 = 1080×1920) · msaa = lissage · lueur = niveaux de lueur, div = taille du premier · ombre = 0 : ombre peinte
//  max = cubes par côté au plus · pans = pans du biseau · matiere = voir bloc.js · decor = 1 point de la grille sur n
export const PROFILS = [
  { nom: 'haute',   e: 1,    msaa: 4, lueur: 6, div: 2, ombre: 2048, max: 200, pans: 3, matiere: 'vernie', decor: 1 },
  { nom: 'moyenne', e: 0.85, msaa: 2, lueur: 4, div: 4, ombre: 1024, max: 128, pans: 2, matiere: 'legere', decor: 2 },
  { nom: 'basse',   e: 0.70, msaa: 2, lueur: 3, div: 4, ombre: 0,    max: 96,  pans: 1, matiere: 'legere', decor: 4 },
  { nom: 'eco',     e: 0.50, msaa: 0, lueur: 0, div: 4, ombre: 0,    max: 64,  pans: 1, matiere: 'simple', decor: 4 },
];
export const numero = (nom) => PROFILS.findIndex((p) => p.nom === nom);
// Échelle automatique : [profil, images/s]. 30 images/s régulières valent mieux que 45 qui sautent.
export const ECHELLE = [[0, 60], [1, 60], [2, 60], [2, 30], [3, 30]];
// ms = temps mesuré d'une image difficile au profil « moyenne » → échelon de départ. LIVE Studio encode en même temps : on garde de la marge.
export const depart = (ms) => (ms < 3 ? 0 : ms < 7 ? 1 : ms < 12 ? 2 : ms < 26 ? 3 : 4);
export const logiciel = (gpu) => /swiftshader|basic render|llvmpipe|software/i.test(gpu || '');

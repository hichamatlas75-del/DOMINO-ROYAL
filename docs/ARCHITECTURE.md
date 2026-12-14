# Architecture technique

## Principe

Le jeu est une application statique, modulaire, sans backend obligatoire. Le moteur de règles n'accède pas au DOM ; l'interface demande au moteur de valider chaque action.

## Modules

- `js/core/domino-engine.js` : création du Double-Six, distribution, coups légaux, validation, pioche, passes, score, invariants.
- `js/ai/ai-engine.js` : choix stratégique parmi les coups légaux. L'IA ne lit que la main du joueur contrôlé et les informations publiques.
- `js/systems/storage.js` : profil, sauvegarde de partie, progression, XP, récompenses locales.
- `js/systems/i18n.js` : libellés français, anglais et arabe avec direction RTL.
- `js/systems/audio.js` : effets sonores générés par Web Audio.
- `js/app.js` : navigation, orchestration, rendu DOM, modes, écrans et interactions.

## État de partie

L'état contient la configuration, les joueurs et leurs mains, le plateau orienté, la pioche, le joueur actif, l'ouverture obligatoire, les passes publiques, l'historique des mouvements et le statut de la manche.

## Conservation des pièces

L'invariant principal impose que l'union du plateau, des mains et de la pioche contienne exactement les 28 identifiants uniques du Double-Six. La continuité de la chaîne impose que la valeur droite de chaque pièce égale la valeur gauche de la suivante.

## Persistance

Le profil et la partie en cours sont stockés dans LocalStorage avec un numéro de schéma. La partie en cours est restaurée uniquement lorsqu'elle est encore active.

## PWA

`manifest.json` définit l'identité installable. `sw.js` met en cache l'app shell et applique une stratégie cache-first pour les ressources déjà installées.

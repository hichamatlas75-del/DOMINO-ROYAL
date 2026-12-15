# DOMINO ROYAL — The Moroccan Domino Experience

**Édition :** 1.1.0  
**Éditeur :** HICHAM JEUX  
**Type :** jeu de dominos Double-Six, application web progressive (PWA)

DOMINO ROYAL est un jeu autonome en HTML, CSS et JavaScript. Il propose une expérience Double-Six solo et locale, avec intelligence artificielle, mode individuel, équipes 2 contre 2, tournoi local, survie, Pass & Play, progression, statistiques, boutique cosmétique et interface trilingue.

## Nouveautés V1.1 — affichage mobile

- Plateau pleine largeur sur smartphone.
- Chaîne complète répartie automatiquement en rangées en serpentin : les rangées alternent gauche-droite / droite-gauche pour conserver la continuité visuelle.
- Dominos du plateau agrandis et points plus lisibles.
- Main du joueur adaptée aux écrans étroits avec retour à la ligne.
- Recalcul de la disposition lors du redimensionnement et du changement d’orientation.
- Cache PWA versionné en 1.1.0 pour forcer le renouvellement des ressources.

## Démarrer le jeu

Le projet est statique et ne nécessite aucune installation de dépendance. Comme il utilise des modules JavaScript ES, il faut le servir en HTTP local plutôt que d'ouvrir `index.html` directement en `file://`.

### Serveur local recommandé

Avec Python :

```bash
python -m http.server 8080
```

Puis ouvrir `http://localhost:8080` dans le navigateur depuis le dossier du projet. Des scripts `run-local.bat` et `run-local.sh` sont également fournis.

Avec Node.js (si `serve` est déjà installé) :

```bash
npx serve .
```

### Installation PWA

Héberger le dossier sur GitHub Pages, Cloudflare Pages ou un serveur HTTPS. Utiliser le menu du navigateur « Installer l’application » / « Ajouter à l’écran d’accueil ».

## Modes disponibles

- **Duel royal :** 1 joueur contre une IA.
- **Équipe 2 contre 2 :** le joueur humain et un partenaire IA contre deux IA adverses.
- **Tournoi :** trois rencontres successives contre des IA de difficulté croissante.
- **Survie :** trois vies, avec difficulté progressive.
- **Pass & Play :** deux ou quatre joueurs humains sur le même appareil, avec écran de passation.

Le mode multijoueur Internet n'est pas activé. Aucun faux classement mondial ni faux adversaire en ligne n'est présenté.

## Règles par défaut

- Jeu Double-Six de 28 pièces.
- Sept pièces par joueur.
- En duel, les 14 pièces restantes forment la pioche par défaut.
- En quatre joueurs, les 28 pièces sont distribuées (sept par joueur).
- Le plus grand double distribué ouvre la manche. Si aucun double n'est distribué, la pièce de valeur totale la plus élevée ouvre la manche.
- Une pièce doit correspondre à l'une des deux extrémités de la chaîne.
- En duel, la pioche est activée par défaut ; chaque joueur pioche jusqu'à pouvoir jouer ou jusqu'à épuisement de la pioche.
- En quatre joueurs, aucun piocheur n'est utilisé.
- Si tous les joueurs passent successivement, la manche est bloquée.
- En cas de blocage, le joueur ou l'équipe avec le moins de points en main remporte la manche. En cas d'égalité, la manche est nulle.
- Quand un joueur vide sa main, son joueur ou son équipe gagne les points restant dans les mains adverses.

Ces règles constituent la configuration de référence de cette version. Les pratiques régionales peuvent varier ; le moteur sépare les règles de l'interface afin de permettre des variantes ultérieures.

## IA et information cachée

L'IA choisit uniquement parmi les coups légaux. Elle utilise sa propre main, le plateau, les coups visibles et les passes publiques. Elle ne consulte pas les mains cachées des autres joueurs. Les niveaux débutant, intermédiaire et expert utilisent des pondérations différentes. Le moteur transmet à l'IA une vue publique restreinte qui contient sa propre main, le plateau, l'historique public des passes et le nombre de pièces visible, sans inclure les mains adverses.

## Données et confidentialité

La progression, les statistiques, les pièces virtuelles et les paramètres sont enregistrés dans le stockage local du navigateur. Aucun compte, serveur, Firebase, paiement réel ou service analytique n'est requis. Effacer les données du site dans le navigateur efface aussi la progression locale ; une fonctionnalité d'export de sauvegarde n'est pas incluse dans cette édition.

## Tests

Node.js 18+ recommandé.

```bash
npm test
npm run check
```

Les tests du moteur vérifient le jeu Double-Six, la distribution, l'orientation, les coups légaux, la pioche, les passes, le calcul des points, la vue restreinte de l'IA, les choix IA et des simulations aléatoires et IA contre IA de parties complètes. La livraison a passé 14 tests automatisés, dont 1 200 manches à coups aléatoires et 160 manches IA contre IA.

## Structure

```text
index.html
manifest.json
sw.js
css/                 styles séparés par responsabilité
js/app.js            interface et orchestration
js/core/             moteur de règles et état de jeu
js/ai/               stratégie des adversaires IA
js/systems/          stockage, langues et audio
assets/icons/        icône PWA
 tests/               tests automatisés Node
 docs/                règles, architecture, validation, intégration
```

## Limites connues de la version 1.0

- Le multijoueur Internet n'est pas implémenté.
- Les profils et classements restent locaux à un navigateur.
- La boutique utilise exclusivement une monnaie virtuelle sans valeur réelle.
- Les variantes avancées des règles locales pourront être ajoutées après validation de règles régionales précises.
- Les effets sonores sont générés localement via Web Audio ; aucune piste musicale externe n'est incluse.

## Intégration dans HICHAM JEUX

Le dossier est autonome et peut être déployé dans un sous-dossier du dépôt du portail, par exemple `atlas-quiz/` ou `domino-royal/` selon l'arborescence retenue. Pour le chemin cible `hicham-jeux/domino-royal/`, copier l'intégralité du dossier `domino-royal` dans le dépôt du portail sous `domino-royal/`, puis ajouter une carte/entrée de catalogue pointant vers `./domino-royal/`.

Aucun fichier du portail principal n'est inclus ni modifié dans cette livraison.

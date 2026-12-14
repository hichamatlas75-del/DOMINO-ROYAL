# Rapport de tests — DOMINO ROYAL 1.0.0

## Résultat d'exécution

Exécuté dans l'environnement de livraison avec Node.js :

- `npm run check` : PASS — syntaxe JavaScript vérifiée pour les modules applicatifs.
- `npm test` : PASS — 14 tests, 0 échec.
- Simulations aléatoires : 1 200 manches complètes (alternance duel / quatre joueurs), terminées sans dépassement de 220 tours et sans rupture des invariants.
- Simulations IA contre IA : 160 manches complètes en duel et en quatre joueurs, sans coup illégal ni rupture des invariants.

## Couverture des tests

- Nombre et unicité des 28 pièces Double-Six.
- Normalisation des valeurs.
- Distribution pour 2 et 4 joueurs.
- Orientation et raccordement aux deux extrémités.
- Départ au plus grand double distribué.
- Refus des coups illégaux sans mutation de l'état.
- Conservation de toutes les pièces et continuité de la chaîne.
- Fonctionnement de la pioche et des passes.
- Fin de manche bloquée.
- Calcul des points individuel et en équipe.
- Choix IA parmi les seuls coups légaux.
- Simulations complètes de manches IA contre IA.
- Vue IA restreinte sans mains cachées adverses.
- Simulations aléatoires de parties complètes.

## Vérifications non couvertes par ces tests

Les tests du moteur ne remplacent pas une recette visuelle sur appareils physiques. L'installation PWA, l'apparence selon les navigateurs, le comportement tactile sur différents téléphones et le cache offline en production doivent être validés après un premier déploiement HTTPS. Aucun test physique Android/iPhone n'est revendiqué dans ce rapport.

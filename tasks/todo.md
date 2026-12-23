# Hexaeon : le plan

Un RTS sur une île, de la tribu aux étoiles, en six époques : Pierre, Bronze et Fer, Médiéval, Industriel, Atomique, Stellaire.

## Règles décidées

- Windows, Rust et Bevy, installeur MSI, mise à jour automatique depuis les versions publiées. Anglais, français, espagnol.
- Direction artistique : Petit Peuple. L'interface change d'habit à chaque époque, jamais de place.
- **Aucun hexagone visible** (voir `lessons.md`).
- **Pose libre des bâtiments** : n'importe où, dans n'importe quel sens, sans grille. Un bâtiment occupe un disque ; les unités le contournent.
- **Pas de route à construire** : l'herbe s'use sous les pas, le sentier se dessine, on y marche jusqu'à 25 % plus vite, et il s'efface si personne ne passe.
- Solo et multijoueur (2 à 4) dans la V1, sur la même simulation déterministe ; relais, code à partager, pas de compte.
- Îles tirées d'une graine, trois tailles. 150 habitants par joueur, 600 unités en tout, 60 images par seconde sur un portable ordinaire.
- Victoire par conquête ou par la Merveille stellaire.
- 20 lignées de bâtiments, environ 122 formes : chaque bâtiment se transforme d'une époque à l'autre (coût, arrêt pendant les travaux), choisit une branche A ou B à l'ère industrielle, et gagne à être près de certains voisins.
- 8 ressources brutes, 8 transformées, l'énergie et le savoir. Stock commun, convois visibles jusqu'au dépôt, production automatique avec priorités. La barre ne montre que les ressources de l'époque.
- Escarmouche contre l'ordinateur à trois niveaux, et un tutoriel ; pas de campagne.

## Étapes

- [x] **1. Le socle** : île, déplacements, sentiers, deux joueurs synchronisés, menus, six habits, installeur, mise à jour
- [x] **2. La première boucle** : récolter, bâtir en pose libre, se battre ; la chaîne du minerai à l'arme
- [ ] **3. Les six époques** : lignées, branches, recettes, voisinages
- [ ] **4. Seul** : adversaire, tutoriel, sauvegarde, vitesses
- [ ] **5. Ensemble** : relais en ligne, reprise par l'ordinateur d'un joueur parti
- [ ] **6. Finitions** : sons, équilibre, vitesse

## Étape 2 : ce qui a été fait

- Neuf bâtiments de l'âge de pierre, posés n'importe où et dans n'importe quel sens, même en pente ; colons, chasseurs, guerriers.
- Minerai → métal → armes, champs, dépôts, chantiers, réparations, incendies, ruines ; victoire et défaite.
- L'ordinateur joue contre nous (trois niveaux, jusqu'à trois adversaires) avec les mêmes règles.
- Raccourcis habituels du genre, tous modifiables ; petite carte en deux tailles ; vitesse réglable, seul uniquement.
- Réglages complets, langue de l'ordinateur par défaut, qualité de l'image choisie au premier lancement ; discussion au salon.
- Modèles refaits (bâtiments, ressources, personnages) ; tous les sons sont synthétisés au démarrage.

## À décider en jouant

- La chaîne du minerai à l'arme est-elle amusante ? À juger souris en main avant les 122 formes de l'étape 3.
- Faut-il un brouillard de guerre ? Rien ne cache l'adversaire pour l'instant.
- Les sons n'ont été contrôlés que par la mesure : volume et ambiance sont à juger à l'oreille.

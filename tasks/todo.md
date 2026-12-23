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
- **Le sol fait la civilisation.** Six terrains : prairie, forêt, marais, montagne, volcan, côte. Un bouton, un bâtiment différent selon le sol ; mêmes matières en haut, autres façons de les obtenir. Chacun part d'un terrain différent, ou du même pour tous au choix.
- **Chaque bâtiment a son propre modèle pour chaque terrain**, chantier compris : une autre architecture, pas une autre couleur. La forme répond à ce que le lieu impose (`docs/terrains.md`).
- **Le commerce.** Un marché, une monnaie, des caravanes qui vont et viennent seules sur des routes commerciales. Chaque terrain manque de quelque chose : on l'achète, ou on le prend.
- **Survivre** : manger toute l'année, se chauffer l'hiver. En manquer ralentit le village et l'empêche de grandir, sans tuer personne.
- **Une partie ne ressemble pas à la précédente** : chaque île a son caractère, tiré de la graine ; le terrain change par la faute de ceux qui l'habitent, d'une époque à l'autre ; à chaque époque, une tradition à choisir parmi trois, tirées de la façon dont on a joué.
- 20 lignées de bâtiments, environ 122 formes : chaque bâtiment se transforme d'une époque à l'autre (coût, arrêt pendant les travaux), prend la forme de son terrain (à la place des branches A et B), et gagne à être près de certains voisins.
- 8 ressources brutes, 8 transformées, l'énergie et le savoir. Stock commun, convois visibles jusqu'au dépôt, production automatique avec priorités. La barre ne montre que les ressources de l'époque.
- **Brouillard de guerre**, au choix avant la partie : île inconnue (d'office), île connue, ou aucun. On ne bâtit que là où l'on est déjà allé. Un bâtiment adverse reste affiché tel qu'on l'a vu la dernière fois.
- **Changer d'époque** se décide au Foyer : du savoir, des matières, et quelques bâtiments déjà transformés. Pendant les travaux, le Foyer ne forme personne.
- **Le savoir** vient de sa lignée : Cercle des anciens, Maison des scribes, Université, puis Laboratoire (étudie plus vite) ou École (donne plus de savoir).
- **Des découvertes** s'étudient dans ce bâtiment, une à la fois, environ six par époque ; aucune n'est obligatoire pour avancer. Pas d'arbre de compétences : une frise des six époques montre ce qui est ouvert, ce qui vient, et ce qu'il faut.
- Escarmouche contre l'ordinateur à trois niveaux, et un tutoriel ; pas de campagne.

## Étapes

- [x] **1. Le socle** : île, déplacements, sentiers, deux joueurs synchronisés, menus, six habits, installeur, mise à jour
- [x] **2. La première boucle** : récolter, bâtir en pose libre, se battre ; la chaîne du minerai à l'arme
- [ ] **2 bis. Le sol, le commerce et les saisons** : terrains, marchés et caravanes, faim et hiver, caractère de l'île
- [ ] **3. Les six époques** : passage au Foyer, savoir et découvertes, frise, lignées, traditions, le terrain que l'on dompte, abîme puis répare, recettes, voisinages
- [ ] **4. Seul** : adversaire qui part en éclaireur au lieu de tout savoir, tutoriel ; sauvegarde et vitesses faites
- [ ] **5. Ensemble** : relais en ligne, reprise par l'ordinateur d'un joueur parti
- [ ] **6. Finitions** : sons, équilibre, vitesse

## Étape 2 : ce qui a été fait

- Neuf bâtiments de l'âge de pierre, posés n'importe où et dans n'importe quel sens, même en pente ; colons, chasseurs, guerriers.
- Minerai → métal → armes, champs, dépôts, chantiers, réparations, incendies, ruines ; victoire et défaite.
- L'ordinateur joue contre nous (trois niveaux, jusqu'à trois adversaires) avec les mêmes règles.
- Raccourcis habituels du genre, tous modifiables ; petite carte en deux tailles ; vitesse réglable, seul uniquement.
- Réglages complets, langue de l'ordinateur par défaut, qualité de l'image choisie au premier lancement ; discussion au salon.
- Modèles refaits (bâtiments, ressources, personnages) ; tous les sons sont synthétisés au démarrage.

## Brouillard de guerre : ce qui a été fait

- La simulation tient, pour chacun, ce qu'il voit, ce qu'il a vu, et les bâtiments adverses de mémoire. Tout s'en déduit à l'identique sur chaque ordinateur, donc aussi après une reconnexion.
- Une cible que l'on perd de vue n'est plus suivie : on va voir là où elle était. Un bâtiment disparu sans témoin reste affiché jusqu'à ce que l'on y retourne.
- À l'image : une mer de brume sur l'inconnu, des couleurs éteintes là où plus personne ne regarde. Rien n'y passe : ni gens, ni traits, ni bruits, ni arbres coupés, ni sentiers.
- Tout se dévoile quand la partie est finie ou perdue.
- L'ordinateur joue avec les mêmes limites pour bâtir, mais il connaît d'avance la place des foyers.

## De vraies images dans les menus : ce qui a été fait

- Au démarrage, le jeu photographie ses propres modèles, bâtiments et gens, dans les couleurs de chaque joueur, sous la lumière de l'île. Aucune image à fabriquer : un nouveau modèle a sa photo d'office.
- Elles remplacent les pictogrammes partout où l'on parle d'un bâtiment ou d'un métier : menus pour bâtir et former, ce qui est choisi, file d'attente, nouvelles. Les ordres (attaquer, déplacer…) et les matières gardent leur signe.
- À l'étape 3, chaque époque a ses modèles : la planche se refera en changeant d'époque.
- La langue se choisit dans les réglages, plus à l'accueil.

## Bâtir et réparer sans effort : ce qui a été fait

- [x] Poser : un aimant glisse l'ébauche le long des voisins jusqu'à la place libre la plus proche. La façade se tourne seule vers le chemin, la récolte ou le foyer.
- [x] Tourner : la molette, T, ou garder le clic et tirer. Ctrl et la molette pour le zoom pendant ce temps.
- [x] Voir : l'ébauche glisse, pivote et rougit ; la raison du refus est écrite près de la souris ; un trait montre le dépôt le plus proche et dit s'il est loin.
- [x] Réparer : un bouton avec son prix sur le bâtiment abîmé, trois colons y vont puis reprennent leur travail. R marche sans personne de choisi. Cela coûte la moitié du prix, coup de marteau par coup de marteau. L'ordinateur répare aussi.
- [x] Les matières sont photographiées sur leurs vrais modèles : barre du haut, prix, recettes et charges.

## Ce que montre une partie jouée d'un œil neuf : le plan

Mesuré sur cinq îles, ordinateur contre ordinateur, et en jouant le début.

- [x] Réserves : un atelier s'arrête quand la réserve est pleine (200, réglable sur sa carte), et repart seul. Avant : 2 120 outils et plus une pierre.
- [x] Adversaire : les assauts partent groupés et les renforts attendent le suivant. Avant : 137 soldats formés, 135 morts un par un. Il dépense ce qu'il a et bâtit un dépôt quand la forêt s'éloigne. Contre l'ancien, sur 24 parties, il en gagne 23 en facile et en normal, 18 en difficile.
- [x] Reprendre une partie : seul, elle s'enregistre toutes les minutes et en partant ; « Continuer » à l'accueil la reprend avec sa caméra et ses groupes. F5, ou la pause, garde un moment à part. Une page les liste, pour reprendre ou supprimer. Une partie finie s'efface. Avant : fermer la fenêtre perdait tout.
- [x] Premiers pas : douze étapes, du premier arbre au premier assaut, une à la fois. Un cercle et une flèche montrent où, un liseré quel bouton. Ce que l'on fait de soi-même se saute. Si la pierre ou le minerai est encore dans la brume, on envoie d'abord les chasseurs. À la première installation, la difficulté proposée est « Facile » : en normal, l'assaut arrivait à 5 min 30, à la huitième étape.
- [x] Bilan : quand la partie est finie, un tableau dit ce que chacun a récolté, formé, bâti et perdu, et une courbe montre habitants, soldats ou récoltes du début à la fin ; la souris y lit un instant. On le retrouve dans la pause. La simulation compte, donc une partie reprise n'oublie rien. Avant : « Victoire », et trois boutons.

## Le sol, le commerce et les saisons : le plan

Quatre livraisons, chacune jouable seule.

- [x] **Les terrains.** L'île est partagée en régions, chaque foyer dans la sienne ; la côte fait le tour. Un bâtiment prend la forme, le prix et la recette du sol où on le pose, et l'ébauche change sous la souris.

  | Terrain | Nourriture | Bâtir | Ce qu'il a, ce qui lui manque |
  | --- | --- | --- | --- |
  | Prairie | champ : le plus de bras, rien l'hiver | bois | place ; peu de bois |
  | Forêt | ruches : peu chères, rien l'hiver | rondins | bois partout ; pas de place |
  | Marais | nasses, toute l'année | roseaux, sur pilotis | tourbe, qui compte comme du bois ; pierre loin, on y marche lentement |
  | Montagne | chèvres, toute l'année | pierre | pierre et minerai ; peu de bois |
  | Volcan | jardin de cendre, toute l'année | basalte | ateliers et fonderies sans bois ; presque pas de bois |
  | Côte | pêcherie, toute l'année | bois flotté | ouverte à tous |

  Chaque bâtiment a son modèle par terrain, chantiers compris ; le sol, l'herbe, l'eau et la petite carte aussi. Une option donne le même terrain à tous. Une partie enregistrée avant ne se reprend plus : l'île n'est plus la même, et la liste le dit.

- [ ] **Le commerce.**
  - Le **marché** se bâtit comme le reste, avec une forme par terrain. Il ouvre une route, et forme les caravanes.
  - La **monnaie** est une seule réserve, dont le visage change : coquillages, bronze, or, billets, jetons, crédits. Elle s'obtient en vendant, sert à acheter, puis à payer découvertes et mercenaires à l'étape 3.
  - Les **comptoirs** neutres, un par terrain ou presque, achètent ce qui leur manque et vendent ce qu'ils ont. Personne ne peut les détruire.
  - Une **route** relie un marché à un comptoir, à un autre de ses marchés, ou à celui d'un adversaire s'il l'accepte. Plus elle est longue, plus elle rapporte. Un trait sur la carte, un clic pour l'ouvrir.
  - La **caravane** va et vient seule ; ses passages tracent le sentier, donc une vieille route est plus rapide. L'attaquer rapporte son chargement : une route se garde.
  - Les **prix** bougent peu à peu : ce que l'on vend beaucoup baisse, puis remonte.
  - Le **convoi** suit l'époque : traîneau, chariot, charrette et caravelle, camion à vapeur et train, camion et cargo, drone. Les bateaux longent la côte, les drones passent au-dessus de tout.
- [x] **La faim et l'hiver.** Chacun mange. L'année tourne, l'hiver couvre l'île de neige : champs et ruches s'arrêtent, chaque maison brûle du bois, sauf au volcan. La saison se lit en haut à gauche.
  - Une nourriture par habitant et deux bois par logement toutes les dix secondes. L'année dure sept minutes, l'hiver les deux dernières ; il est annoncé 45 secondes avant. Tout se règle dans `season.rs`, et la durée de l'hiver en un seul endroit, `World::winter_long`.
  - En manquer : on travaille deux fois moins vite, personne ne naît ni n'est formé. Personne n'en meurt.
  - L'hiver, les gens des champs et des baies vont au bois ou à la pierre ; leur place les attend au printemps.
  - Ordinateur contre ordinateur, 40 parties par paire : chaque terrain gagne de 45 à 54 % des siennes, en 12 à 13 minutes.
  - Le temps qu'il fait se déduit du pas de simulation (`look/snow.rs`) : une partie reprise en plein hiver est blanche tout de suite.
- [x] **Le caractère de l'île.** Une règle tirée de la graine, la même pour tous, annoncée au départ. La forêt repousse partout où on la laisse tranquille, en quatre à six minutes. Tout est dans `temper.rs`, côté simulation et côté écran.
  - **Grandes marées** : toutes les trois minutes, la mer couvre les plages quarante secondes. À marée basse, un rocher de pierre ou de minerai au large de chacun, à la même distance.
  - **Forêt envahissante** : elle repousse en une minute et gagne les terrains vides ; bâtir, marcher ou couper l'arrête.
  - **Brume qui revient** : ce que l'on ne regarde plus se couvre en une minute et demie. Sans brouillard, l'île est paisible.
  - **Volcan qui se réveille** : toutes les quatre à cinq minutes, vingt-cinq secondes de cercles rouges, puis quatorze bombes par volcan. Les cendres font pousser les champs moitié plus vite pendant trois minutes, mais seulement là où tombent les bombes : plus loin, elles avantageaient celui qui naît sur le volcan (67 % de victoires).
  - **Long hiver** : trois minutes au lieu de deux, dont cinquante secondes de grand froid qui gèlent tous les champs. Sans ce grand froid, seules la prairie et la forêt payaient (moins de 30 % de victoires).
  - **Île paisible** : rien de plus.
  - Une carte au départ dit le nom de l'île, le terrain où l'on naît et son caractère ; la même au menu et dans la pause. Chaque événement s'annonce, avec un compte à rebours et son bruit.
  - Ordinateur contre ordinateur : de 47 à 52 % en tout (300 parties par paire), de 42 à 55 % caractère par caractère (120 par paire). Une moyenne juste cache une règle injuste : mesurer chaque caractère à part, `duels -- 120 Fire`.

L'équilibre se mesure : ordinateur contre ordinateur, sur de nombreuses îles, chaque terrain contre chaque autre.

## À décider en jouant

- La chaîne du minerai à l'arme est-elle amusante ? À juger souris en main avant les 122 formes de l'étape 3.
- Les sons n'ont été contrôlés que par la mesure : volume et ambiance sont à juger à l'oreille.

# Hexaeon : le plan

Un RTS sur une île, de la tribu aux étoiles, en six époques : Pierre, Bronze et Fer, Médiéval, Industriel, Atomique, Stellaire.

## Règles décidées

- Windows, Rust et Bevy, installeur MSI, mise à jour automatique depuis les versions publiées. Anglais, français, espagnol.
- Direction artistique : Petit Peuple. L'interface change d'habit à chaque époque, jamais de place.
- **Aucun hexagone visible** (voir `lessons.md`).
- **Pose libre des bâtiments** : n'importe où, dans n'importe quel sens, sans grille. Un bâtiment occupe un disque ; les unités le contournent.
- **Pas de route à construire** : l'herbe s'use sous les pas, le sentier se dessine, on y marche jusqu'à 25 % plus vite, et il s'efface si personne ne passe. Dès le bronze, de vraies routes se tracent d'elles-mêmes et prennent le relais ; elles changent d'époque avec le village.
- Solo et multijoueur (2 à 4) dans la V1, sur la même simulation déterministe ; un joueur est l'hôte, un code à partager, ni serveur ni compte.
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
- **Ce qui est original et durcit la partie se coupe** dans les réglages avancés, avant de la lancer (`twist.rs`). D'office, tout y est. Une nouveauté de ce genre n'arrive jamais sans son interrupteur.

## Étapes

- [x] **1. Le socle** : île, déplacements, sentiers, deux joueurs synchronisés, menus, six habits, installeur, mise à jour
- [x] **2. La première boucle** : récolter, bâtir en pose libre, se battre ; la chaîne du minerai à l'arme
- [x] **2 bis. Le sol, le commerce et les saisons** : terrains, marchés et caravanes, faim et hiver, caractère de l'île
- [x] **3. Les six époques** : passage au Foyer, savoir et découvertes, frise, lignées, traditions, le terrain que l'on dompte, abîme puis répare, recettes, voisinages
- [x] **4. Seul** : sauvegarde et vitesses faites
  - [x] l'adversaire part en éclaireur au lieu de tout savoir
  - [x] tutoriel : une partie d'école, toujours la même île, des gestes à la première victoire
- [x] **4 bis. La finition des modèles** : la faune et la flore, en profondeur
- [x] **4 ter. Le militaire** : plus de choix, avec des bâtiments dédiés et atypiques à chaque époque, des unités qui tiennent du terrain et de l'époque ; le savoir et la forge améliorent les unités et les bâtiments
- [x] **5. Ensemble** : jouer par Internet sans rien régler, et l'ordinateur qui reprend le village d'un joueur parti
- [x] **6. Finitions** : sons, équilibre, vitesse
- [x] **7. Les mercenaires** : la monnaie et les comptoirs servent aussi à se battre
- [x] **8. En équipe** : des camps, une vue commune, des dons et des appels à l'aide
- [x] **9. La mer** : un marché bâti au bord de l'eau devient un port, et ses navires vont commercer au large
- [x] **10. Les routes** : elles se tracent toutes seules dès le bronze, chaque époque les refait, et les caravanes les suivent
- [x] **11. Une armée qui marche ensemble** (`feat/armee`) : au pas du plus lent, ceux qui cognent devant, ceux qui tirent derrière, les engins au milieu
- [x] **12. La nuit** : le soir tombe, les fenêtres s'allument, et chaque époque éclaire ses rues
- [x] **13. Le film de la partie** : à la fin, l'île grandit en accéléré, de la première hutte aux étoiles, et s'enregistre pour ses amis
- [x] **14. Les vestiges** : une nouvelle île garde les ruines des villages de ses parties passées ; on les fouille, on y gagne du savoir
- [x] **15. Le gardien** : un géant dort sur chaque île, comme une colline ; il s'éveille contre qui salit trop la terre, et s'apaise si on la soigne
- [x] **16. Les légendes** : pas de héros à acheter, ils naissent de ce qu'ils ont fait : un nom, une allure, un petit don, et une statue s'ils tombent
- [x] **17. Les réglages avancés** : tout ce qui est original et durcit la partie se coupe avant de la lancer
- [ ] **18. Le vent** : il emporte les fumées, pousse les navires et le feu ; on le lit sur l'île, sans jauge
- [ ] **19. L'eau que l'on détourne** : un barrage sur la rivière, un lac en amont, un lit à sec en aval, et la vague s'il cède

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
- Elles remplacent les pictogrammes partout où l'on parle d'un bâtiment ou d'un métier : menus pour bâtir et former, ce qui est choisi, file d'attente, nouvelles. Les matières et les ordres (attaquer, déplacer…) ont suivi.
- À l'étape 3, chaque époque a ses modèles : la planche se refera en changeant d'époque.
- La langue se choisit dans les réglages, plus à l'accueil.

## Bâtir et réparer sans effort : ce qui a été fait

- [x] Poser : un aimant glisse l'ébauche le long des voisins jusqu'à la place libre la plus proche. La façade se tourne seule vers le chemin, la récolte ou le foyer.
- [x] Tourner : la molette, T, ou garder le clic et tirer. Ctrl et la molette pour le zoom pendant ce temps.
- [x] Voir : l'ébauche glisse, pivote et rougit ; la raison du refus est écrite près de la souris ; un trait montre le dépôt le plus proche et dit s'il est loin.
- [x] Réparer : un bouton avec son prix sur le bâtiment abîmé, trois colons y vont puis reprennent leur travail. R marche sans personne de choisi. Cela coûte la moitié du prix, coup de marteau par coup de marteau. L'ordinateur répare aussi.
- [x] Les matières sont photographiées sur leurs vrais modèles : barre du haut, prix, recettes et charges.

## Éclaireurs, sons des métiers, adversaires au choix

- [x] « Explorer » pour les chasseurs et les guerriers : chacun prend un bout de l'inconnu, évite les foyers ennemis, revient quand tout est vu. Un pas des premiers pas l'apprend.
- [x] La caméra suit W A S D, ou Z Q S D : le jeu lit la disposition du clavier, puis se corrige aux touches pressées. Attaquer passe sur A ou Q, arrêter sur X, le dépôt sur E.
- [x] Le panneau des ordres prend moitié moins de place, et chaque bouton montre un objet modelé, plus un pictogramme.
- [x] De près, chaque métier s'entend au moment où l'outil touche ; feu, ruche, soufflet et source tournent en boucle. Dix voix au plus, les pas derrière les outils.
- [x] Un niveau par adversaire, et trois niveaux vraiment différents, prouvés par des duels.
- [x] **La faune.** Huit bêtes à chasser, chacune sur son terrain, et d'autres qui ne font que vivre là : oiseaux, papillons, grenouilles, crabes, dauphins. Toutes modelées pièce par pièce : elles paissent, lèvent la tête, courent, chargent et tombent.
  - Prairie : lièvre et aurochs ; forêt : cerf et sanglier ; marais : élan ; montagne : bouquetin ; volcan : lézard de lave ; côte : phoque. Aurochs et sanglier chargent qui les blesse ; les autres détalent, s'essoufflent, et toute la harde avec.
  - « Chasser » (C) : la bête paisible la plus proche, puis la suivante ; une dangereuse demande un clic droit. Une proie perdue de vue se suit à la trace. Les colons rapportent aussi la viande. L'ordinateur chasse.
  - Une naissance par harde toutes les minutes et demie, sauf l'hiver ; une harde détruite met des minutes à revenir ; une harde trop près des maisons s'en va. Tout se règle en haut de `fauna.rs`.
  - Ordinateur contre ordinateur, 240 parties par paire (prairie, forêt, marais, montagne, volcan) : en normal 48, 52, 49, 46 et 51 % ; en difficile 49, 45, 53, 44 et 56 %. Caractère par caractère, 100 par paire : de 43 à 58 %. La caserne de la forêt coûte moins cher et celle du marais un peu plus : la viande avait déplacé l'équilibre.
  - Sur île moyenne, 60 parties par paire : 53, 52, 47, 45 et 51 % ; sur grande île : 45, 46, 51, 52 et 53 %.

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

- [x] **Le commerce.** Un marché envoie des caravanes vendre ce que l'on a de trop et acheter ce qui manque. Tout marche sans rien régler : une route s'ouvre d'elle-même vers le comptoir le plus proche, et la première caravane est comprise dans le prix.
  - Le **marché** (touche M) demande un dépôt, coûte une centaine de matières selon le terrain, et fait aller deux caravanes au plus. Sa carte montre la route, le prochain échange, et deux choix facultatifs : quoi vendre, quoi rapporter.
  - La **monnaie** est une septième matière, qui paraît dans la barre avec le premier marché. Son visage change avec l'époque (`coin1` à `coin6`). Elle paie les découvertes ; elle paiera les mercenaires.
  - Les **comptoirs** : 3 sur une petite île, 4 ou 5 sur une moyenne, 7 ou 8 sur une grande, à la même distance de tous à peu de chose près. Chacun vend ce que son terrain a de trop et achète le reste. Rien ne les détruit. Bâtir un marché révèle où ils sont.
  - Une **route** s'ouvre d'un clic droit, marché choisi ; ou depuis la carte du comptoir ; ou avec Y. Vers le marché d'un autre joueur, il faut que les deux la demandent : l'un reçoit les marchandises, l'autre la monnaie, et leurs soldats épargnent ces caravanes.
  - Une **caravane** (90 points de vie, ne se bat pas, ne loge ni ne mange au village) emporte 40 unités, ou 15 outils ou métaux, et en rapporte jusqu'à 120 ou 40. Ses passages tracent le sentier. L'abattre rapporte la moitié de son chargement.
  - Les **prix** : un point de plus tous les 480 de distance, une demi-tuile ; un chargement fait bouger le prix de six points, qui reviennent en une minute ou deux. Tout se règle en haut de `trade.rs`.
  - Six **convois**, un par époque, montés pièce par pièce (14 à 39 pièces). Les bêtes trottent sans glisser, regardent autour d'elles et broutent à quai ; les roues roulent, l'avant-train tourne, la bielle suit le volant ; le camion se cabre, freine et clignote ; le porteur penche ses hélices et pose sa caisse au bout de ses filins. Poussière, fumée, neige et souffle suivent. Abattu, le convoi verse et perd son chargement. Chacun tient sa droite.
  - L'hiver venant, une caravane ne vend jamais de quoi le passer (`World::larder`), et rapporte d'abord à manger. L'ordinateur bâtit un marché, puis un second, choisit le comptoir selon ce qui lui manque, et pille parfois celles des autres.
  - La mer ne couvre jamais un comptoir, la forêt ne le prend pas, et la brume n'efface pas celui que l'on connaît. Une bombe du volcan peut toucher une caravane.
  - Ordinateur contre ordinateur, 240 parties par paire, caractères compris : prairie 45 %, forêt 43, marais 52, montagne 55, volcan 52. Caractère par caractère, de 40 à 60 % ; la plus à la peine est la forêt par long hiver (41 %, 180 par paire). Qui commerce bat qui ne commerce pas 59 fois sur 100.
  - Reste à faire : une route entre deux de ses propres marchés ; les bateaux qui longent la côte et les drones qui passent au-dessus de tout, avec leur époque.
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
  - **Volcan qui se réveille** : toutes les quatre à cinq minutes, vingt-cinq secondes de cercles rouges, puis vingt bombes par volcan, et la lave. Les cendres font pousser les champs moitié plus vite pendant trois minutes, mais seulement là où tombent les bombes : plus loin, elles avantageaient celui qui naît sur le volcan (67 % de victoires).
  - **La lave** (`lava.rs`) : à chaque éruption, une coulée par cratère, puis deux, puis trois, jamais plus de trois sur l'île. Elle descend quatorze cases au plus, s'arrête à la première eau (un lac de barrage aussi) et ne passe jamais à moins de cinq cases d'un foyer de départ. Une case brûle quarante-cinq secondes, puis nourrit la terre. Tout le monde s'en écarte, sauf qui se bat ou tient la position. Les bombes passent de quatorze à vingt par volcan, puis quatre de plus à chaque éruption, et deux abattent une maison. Un village de douze bâtiments au pied du volcan en perd 39 % à la première, 53 à 60 % aux suivantes (29 petites îles) ; un foyer, jamais.
  - **Long hiver** : trois minutes au lieu de deux, dont cinquante secondes de grand froid qui gèlent tous les champs. Sans ce grand froid, seules la prairie et la forêt payaient (moins de 30 % de victoires).
  - **Île paisible** : rien de plus.
  - Une carte au départ dit le nom de l'île, le terrain où l'on naît et son caractère ; la même au menu et dans la pause. Chaque événement s'annonce, avec un compte à rebours et son bruit.
  - Ordinateur contre ordinateur : de 47 à 52 % en tout (300 parties par paire), de 42 à 55 % caractère par caractère (120 par paire). Une moyenne juste cache une règle injuste : mesurer chaque caractère à part, `duels -- 120 Fire`.

L'équilibre se mesure : ordinateur contre ordinateur, sur de nombreuses îles, chaque terrain contre chaque autre.

## Étape 3 : les six époques

- [x] **Changer d'époque** (`feat/six-epoques`). L'époque d'un joueur est celle de son foyer.
  - Le **savoir** est une huitième matière. Il vient d'un bâtiment à lui, touche L : cercle des anciens, puis maison des scribes, université, académie, laboratoire, observatoire.
  - Le **passage** se demande au foyer, touche U : des matières, du savoir, et assez de bâtiments de l'époque du moment. Les travaux durent de 40 à 80 secondes, pendant lesquelles le foyer ne forme personne. Y renoncer rend tout.
  - Ce que l'on bâtit ensuite naît à cette époque. Ce que l'on avait se **transforme** contre la différence de prix, sans colon, en une quinzaine de secondes, pendant lesquelles il s'arrête.
  - Chaque époque rend les murs, le travail, les armes et les logements meilleurs (`ages.rs`, `merits`).
  - La **frise**, sous le nom de l'époque en haut à gauche, montre les six et ce qu'il faut pour la suivante.
  - L'interface prend l'habit de l'époque de son propre foyer.
  - Personne ne reste bloqué faute de gisements : tous les comptoirs vendent de la pierre dès qu'un joueur est au Moyen Âge, du métal dès l'âge industriel. Sans consigne, une caravane met de côté la moitié de son gain jusqu'à pouvoir payer le passage suivant. Avant : 7 villages sur 10 s'arrêtaient à l'industrie ou à l'atome, minerai épuisé et des milliers de pièces inutiles.
  - L'ordinateur, laissé tranquille sur dix îles : bronze vers 9 minutes, Moyen Âge vers 13, industrie vers 17, atome vers 23, étoiles vers 32.
  - En chemin : un colon de l'ordinateur recevait deux ordres contraires au même instant, et les champs restaient vides toute la partie en facile et en normal.
- [x] **Les formes de chaque terrain aux époques 2 à 6** (`feat/terrains-epoques`) : 270 modèles, cinq terrains. Un test refuse qu'il en manque un.
  - Tout bâtiment des époques est en cinq pièces (`Craft`, `ages/plans.ts`) : un terrain change ce qui porte, ce qui couvre et la silhouette, et garde le reste.
  - L'idée de chaque époque sur chaque terrain est dans [docs/terrains.md](../docs/terrains.md), « D'âge en âge ».
  - Un fichier par terrain : `ages/forest.ts`, `marsh.ts`, `mountain.ts`, `volcano.ts`, `coast.ts`.
  - Vus en jeu sur chaque terrain, à chaque époque : pas de voisins qui se touchent, et les caravanes s'arrêtent au bord des marchés.
  - `models.bin` passe de 25 à 49 Mo. Un modèle ne se déplie que si l'on s'en sert : seul le téléchargement s'alourdit.
- [x] **Les découvertes et les traditions** (`feat/decouvertes`). Tout est dans `lore.rs`, côté simulation, et `mind.rs`, côté écran.
  - Une **découverte** s'étudie dans la maison du savoir, une à la fois par maison, contre du savoir, des pièces et une matière. Les travaux d'étude avancent seuls, plus vite dans une maison plus récente. Y renoncer rend tout.
  - Six par époque : cinq que tout le monde connaît, et une que seul le terrain de son foyer apprend. Soixante en tout, trente-six par partie. Aucune n'est obligatoire ; celles d'une époque passée restent ouvertes.
  - Une découverte donne un seul don, dit en une ligne : « Champs : 15 % plus vite ». Vingt-quatre dons, dont quelques-uns changent la façon de jouer : la forêt et le marais ne ralentissent plus, les champs poussent l'hiver, les blessés guérissent près des maisons.
  - Une **tradition** se choisit à chaque passage d'époque, une sur trois, parmi quatorze. Les trois sont celles que l'on a le plus méritées depuis le passage d'avant, et la carte dit pourquoi : « 640 bois coupés ». Rien ne presse : le choix attend, replié, tant que l'on veut.
  - [x] Simulation : `Gift`, `Lesson`, `Creed`, `Mind` ; ordres étudier, renoncer, choisir ; dons appliqués partout ; empreinte, sauvegarde, protocole 10.
  - [x] L'ordinateur étudie (pas en facile) et choisit ses traditions.
  - [x] Écran : les découvertes dans la frise et sur la carte de la maison du savoir, l'étude en cours, le choix de la tradition, les annonces.
  - [x] Modèles : un objet par découverte et par tradition, 74 en tout. `models.bin` : 50 Mo, dont un seul de plus.
  - [x] Les premiers pas ont une étape de plus : choisir sa première découverte. Le bilan montre les totems de chacun.
  - [x] Preuves : un essai par don, qui mesure son effet dans une vraie partie ; `duo.py` jusqu'après l'hiver ; tout vu en jeu, dans les trois langues.
  - Ordinateur contre ordinateur, 60 parties par paire, en normal : prairie 49 %, forêt 54, marais 50, montagne 46, volcan 48 ; à deux points près, comme avant. Qui étudie bat qui n'étudie pas 56 fois sur 100 en normal, 57 en difficile : cela aide sans décider.
- [x] **De nouvelles matières et recettes** (`feat/matieres`). Une époque, une matière : elle se fabrique dans un seul bâtiment, la **manufacture**, dont le métier change à chaque époque.
  - Bronze : **briques** (briqueterie). Moyen Âge : **étoffe** (tisserands). Industrie : **acier** (aciérie), avec du **charbon**. Atome : **plastique** (raffinerie), avec du **pétrole**. Étoiles : **prismes** (cristallerie), avec du **cristal**. L'uranium attend la Merveille.
  - La recette vient du terrain : la forêt fait son acier au charbon de bois, le volcan le sien à la chaleur de la terre, la montagne file la laine, le marais presse ses algues.
  - Ce que l'on bâtit ou transforme à une époque demande sa matière, et le passage suivant aussi. La manufacture et le marché s'en passent : on ne reste jamais bloqué.
  - La barre du haut ne montre que les matières de l'époque. Les restes des époques passées se vendent seuls.
  - Charbon, pétrole et cristal ne se ramassent qu'à partir de leur époque, et tous les comptoirs en vendent dès qu'un joueur y est.
  - [x] Simulation : `Good` à seize matières, `Make::Factory`, recettes par terrain et par époque, prix, passages, commerce, sauvegardes d'avant, protocole 11.
  - [x] L'ordinateur bâtit sa manufacture, la sert, et achète ce qui lui manque.
  - [x] Écran : barre, menu de construction, carte de la manufacture, frise, premiers pas, annonces, bruits, trois langues.
  - [x] Modèles : la manufacture à cinq époques sur six terrains, huit matières en tas et à l'épaule. `models.bin` : 53 Mo.
  - [x] Preuves : essais, équilibre ordinateur contre ordinateur, `duo.py` jusqu'après l'hiver, tout vu en jeu.
  - Ordinateur contre ordinateur, 200 parties par paire, en normal : prairie 48 %, forêt 50, marais 46, montagne 51, volcan 52. En difficile, 100 parties par paire : 50, 46, 51, 44, 55 ; avant, la montagne y était à 42 et le volcan à 58.
- [x] **Des gens de leur époque** (`feat/soldats`). Colons, chasseurs et guerriers changent de tenue, de coiffe, d'outils et d'armes à chaque époque.
  - On ne reforme personne : ses gens se rééquipent quand le bâtiment qui les forme a fini de se transformer. Le foyer habille les colons, le camp les chasseurs, la caserne les guerriers, le marché les caravanes. Transformer sa caserne vaut donc pour toute l'armée, d'un clic.
  - On tire de loin comme on le fait à cette époque : javelot, arc, arbalète, fusil, carabine, rayon ; le trait va de plus en plus vite.
  - [x] Simulation : rééquiper à la fin des travaux, l'époque d'un trait, sa vitesse ; essais, équilibre.
  - [x] Écran : assemblage par époque, gestes de l'arc et du fusil, traits, bruits des armes, photos des métiers à la bonne époque, annonce.
  - [x] Modèles : 155 pièces, `tools/models/folk/`. `models.bin` : 54 Mo, dont un seul de plus.
  - [x] Preuves : `duo.py`, tout vu en jeu.
  - Ordinateur contre ordinateur, 200 parties par paire, en normal : prairie 48 %, forêt 49, marais 47, montagne 50, volcan 53.
- [x] **Les bons voisinages** (`feat/voisinages`). Chaque bâtiment a un compagnon ; à côté de lui, il travaille mieux. Un seul bonus par bâtiment, dit en une ligne, montré pendant la pose et sur la carte.
  - Toujours deux par deux : hutte et champ, dépôt et atelier, fonderie et manufacture, camp et caserne, tour et maison du savoir, foyer et marché. Côte à côte veut dire un rayon et demi d'hexagone entre leurs murs.
  - Le champ, l'atelier, la fonderie, la manufacture et le savoir vont 10 % plus vite ; le foyer, le camp et la caserne forment 15 % plus vite ; la hutte loge une personne de plus, puis davantage ; le dépôt garde 10 % de plus de chaque charge ; les caravanes emportent 15 % de plus ; la tour tire 15 % plus loin.
  - En posant, on voit jusqu'où s'étend le bon voisinage des trois compagnons les plus proches, puis un fil vert et ce que l'on y gagne.
  - L'ordinateur bâtit à côté de ses compagnons quand il y a la place.
  - Ordinateur contre ordinateur, 200 parties par paire, en normal : prairie 46 %, forêt 50, marais 47, montagne 50, volcan 55. En difficile, 100 par paire : 42, 46, 54, 47 et 58. Avec 15 % de travail en plus au lieu de 10, le volcan et la montagne passaient à 57 en normal.
- [x] **Le terrain dompté, abîmé, réparé** (`feat/sol`). Le sol autour d'un village change lentement, et cela se voit. Tout est dans `soil.rs`.
  - Chaque case va de -100 à 100. Toutes les quatre secondes, elle fait un pas vers ce qu'en font les bâtiments à moins de quatre cases et demie ; ce que l'on quitte redevient sauvage.
  - **Dompter** : maisons, champs et foyers soignent la terre. On y marche partout sans ralentir, et les champs y donnent 10 % de plus.
  - **Abîmer** : à l'industrie et à l'atome, ateliers, fonderies et manufactures la noircissent. Les champs y donnent 30 % de moins, la forêt n'y repousse plus, les hardes s'en vont. À chacun d'éloigner ses fumées de ses champs, alors que les bons voisinages rapprochent tout.
  - **Réparer** : aux étoiles, chaque bâtiment rend la terre à elle-même.
  - En posant, l'ébauche dit ce qu'un champ perdrait dans la fumée, ou combien de champs une fumée étoufferait. L'ordinateur ne pose pas de champ dans la fumée.
  - À l'écran : herbe tondue et fleurs, ou terre noire et neige grise, plus vingt objets posés çà et là. `models.bin` ne bouge presque pas.
  - Ordinateur contre ordinateur, 200 parties par paire, en normal : prairie 46 %, forêt 49, marais 52, montagne 51, volcan 50. Sans retoucher la vitesse des champs et des fonderies, la prairie tombait à 42 et le marais montait à 56 : l'une enfume plus que l'autre.

- [x] **Des adversaires que l'on peut tenir** (`fix/ia-plus-douce`). « Même en facile, très dur » : dans une partie enregistrée, 11 soldats arrivaient à 8 min sur un village de 12 habitants et 2 chasseurs, puis 7 autres une minute et demie après.
  - **Facile** : rien avant 15 minutes, puis un assaut toutes les cinq minutes en tout, chacun son tour ; de 2 à 6 soldats, jamais plus des trois quarts de la force d'en face. L'assaut s'annonce quand il part.
  - **Normale** : premier assaut à 9 minutes au lieu de 5, avec 5 soldats au lieu de toute l'armée, puis 3 de plus à chaque fois, chacun son tour toutes les trois minutes. **Difficile** ne change pas.
  - Avant même le premier assaut, ses chasseurs suivaient une bête jusque chez nous et s'y battaient, et un de nos colons près de son dépôt faisait venir toute son armée. Il ne chasse plus chez les autres, rentre s'il s'y perd, et ne craint que les soldats.
  - Un village qui ne forme pas un soldat (`duels -- tenir 60 Easy`) tenait encore à 20 minutes 45 fois sur 100 face à un adversaire, 61 face à trois ; maintenant, 98 fois sur 100 au moins à 40 minutes. En duel, la normale bat la facile 59 fois sur 60, et la difficile la normale 60 sur 60.
  - Les parties d'ordinateur en normale durent maintenant deux fois plus longtemps, et l'équilibre s'y voit autrement : prairie 45 %, forêt 62, marais 56, montagne 49, volcan 36. À reprendre avec la Merveille, qui allonge aussi les parties.
- [x] **Les bêtes ont disparu l'hiver** : il n'en restait que l'ombre et la barre de vie. Corrigé, oiseaux et crabes compris.
- [x] **La Merveille** (`feat/merveille`). Aux étoiles, un bâtiment par joueur, différent sur chaque terrain, qui demande de l'uranium. Une fois bâtie, elle s'éveille en cinq minutes, au vu de tous ; si elle tient jusqu'au bout, la partie est gagnée. Tout est dans `wonder.rs`.
  - Il faut une manufacture, 200 d'uranium (gisements ou comptoirs) et un millier de bois et de pierre, selon le terrain. Six bâtisseurs y passent deux minutes et demie.
  - Tout le monde voit autour d'elle, sa place sur la petite carte et le temps qu'il reste. On est prévenu quand elle est finie, puis à une minute de la fin.
  - L'ordinateur économise pour elle, y envoie ses bâtisseurs, et attaque celle des autres avant tout le reste. En facile, il n'en bâtit pas, et n'envoie pas toute son armée sur la nôtre.
  - Six Merveilles, une par terrain, avec deux étapes de chantier et un cœur qui tourne de plus en plus vite.
  - Les parties durent plus longtemps : champs et fours sont réglés de nouveau. En difficile (200 parties par paire), prairie 46 %, forêt 41, marais 57, montagne 47, volcan 57 ; en normale (60 par paire), 45, 60, 50, 52 et 41. La forêt aime les longues parties, le volcan les courtes.

## 4 bis. La finition des modèles : ce qui a été fait

- [x] **La flore** (`feat/nature`) : cent treize modèles de plantes, d'arbres et de pierres, refaits ou nouveaux, chacun chez lui. `land.rs` tient une table par terrain, à découvert et sous les arbres, avec la part de chaque espèce ; elles poussent par nappes. La plage a son sable sec et sa laisse de mer, les mares leurs iris et leurs lentilles d'eau.
- [x] **La faune** : les dix-neuf bêtes refaites, du bouquetin au papillon (robes, bois, crinières, faons tachetés). Les grandes broutent enfin le museau dans l'herbe, un essai le vérifie.
- Au plus lourd, le marais passe d'environ 320 à 240 images par seconde ; ailleurs, la différence se perd dans la mesure.

## 4 ter. Le militaire : ce qui a été fait

- [x] **L'enclos et ses cavaliers** (`feat/militaire`) : la bête est celle du sol où l'enclos est bâti, et non celle du pays où l'on est né. Six montures, chacune avec un don : l'aurochs lancé frappe double, le cerf traverse la forêt, l'élan la vase et les gués, le bouquetin voit de loin, le lézard a des écailles, le crabe abat les murs. Tout est dans `war.rs`.
- [x] **L'arsenal et ses engins** : un par époque à partir du bronze (bélier, trébuchet, canon à vapeur, lance-missiles, colosse). Du trébuchet au lance-missiles, ils tirent de plus loin que les tours ; contre des gens, ils ne valent presque rien.
- [x] **Qui craint qui** : le chasseur use le guerrier, le guerrier arrête le cavalier, le cavalier rattrape le chasseur et l'engin. Une ligne sur la fiche de chacun le dit, avec leurs photos.
- [x] **La forge et le savoir** : à chaque époque, trois ouvrages là où l'on fond le métal (coups, protection, puis tours ou murs), et une découverte d'armée au cercle des anciens (montures, engins, marche, portée, blessés, formation).
- À prix égal, sur six champs ouverts : les cavaliers battent les chasseurs et il leur reste de 53 à 90 % de leurs forces ; les guerriers battent les cavaliers et en gardent de 58 à 80 %. Une tour tombe en 4 à 11 secondes devant les engins, en 10 devant les crabes, en 15 devant les guerriers.
- L'ordinateur s'en sert, et les parties n'ont pas basculé : en difficile, prairie 43 %, forêt 42, marais 48, montagne 57, volcan 57 ; en normale (60 par paire), 48, 53, 55, 52 et 39. Le volcan aime toujours les parties courtes. En facile, il ne dresse ni bête ni engin. En facile, un village sans armée tient encore à 40 minutes 98 fois sur 100.
- Une monture et un engin prennent leur vraie place : on compte leurs coups depuis leur bord, et un groupe à l'arrêt ne s'emmêle plus.
- Un bâtiment abattu verse et s'enfonce dans sa poussière au lieu de disparaître d'une image à l'autre.
- Les modèles : trente-six cavaliers, leur harnais à chaque époque, six enclos, cinq arsenaux, cinq engins et ce qu'ils tirent, vingt-quatre ouvrages.

## 3 bis. Ce que les joueurs en disent

- [x] **Changer d'époque sans tant de clics** (`feat/passage`). « Tout transformer » : les bâtiments suivent le foyer d'eux-mêmes, deux à la fois, les plus utiles d'abord, dès que l'on peut payer. L'ordre tient d'une époque à l'autre et se retrouve dans la partie enregistrée. On n'annonce que la fin.
- [x] **« Camp des chars : forme des chasseurs »** : ceux qui se battent changent de nom à chaque époque (archer, arbalétrier, tirailleur, éclaireur, guetteur ; hoplite, chevalier, cuirassier, sapeur, gardien), et leur camp porte le leur.
- [x] **Le journal des nouveautés** (`feat/nouveautes`) : après une mise à jour, le jeu s'ouvre sur ce qui a changé, nouveautés et corrections, chacune avec sa photo et un petit film ou une capture. On y revient par le bouton « Nouveautés » de l'accueil. Qui vient d'installer le jeu ne le voit pas. Depuis `feat/journal`, chaque nouveauté porte sa version et son jour de sortie, lus dans git à la publication.
- [x] **Le feu** (`feat/feu`) : langues de flamme, flammèches, braises, lueur, suie et fumée qui se couche dans le vent, devant le foyer à toutes les époques et sur les toits de ce qui brûle. Il prend, s'étend et retombe, et on l'entend. Tout tient dans un maillage que le shader anime : un village entier en flammes passe de 340 à 284 images par seconde.
- [x] **Les bâtiments inoccupés** (`feat/desoeuvres`) : une bulle au-dessus du toit montre ce qui manque (un colon, la matière attendue, une caravane, une route, un sujet d'étude). Un clic y envoie le colon libre le plus proche ; « Envoyer un colon » fait de même depuis le panneau. Rien pour celui qui se repose exprès : champ l'hiver, réserve pleine, métier passé. Qui répare un atelier désert y reste travailler.
- [x] **De vrais objets à la place des logos** (`feat/objets`) : vingt et un petits modèles (`tokens.ts`) pour le caractère de l'île, les marées, le volcan, les saisons, les alertes, la fin de partie, l'attaque et l'armure, l'accueil et les réglages. Les seuls dessins plats qui restent sont des boutons de commande : flèche, corbeille, pause, onglets.
- [x] **« La faune est excessive »** (`fix/moins-de-betes`). Une petite île portait 44 bêtes et 150 papillons, crabes, grenouilles et oiseaux pour 16 habitants. Il en reste 20 et une cinquantaine : hardes plus petites et plus espacées, mais chaque bête nourrit davantage et une harde rend autant de viande à la minute. L'équilibre n'a pas bougé (difficile, 200 parties par paire : prairie 46, forêt 42, marais 57, montagne 49, volcan 53), et en facile un village sans armée tient encore à 40 minutes 98 fois sur 100.
- [x] **Les colons sans travail** (`feat/flaneurs`) : ils font signe à qui regarde, puis s'assoient, flânent ou bavardent à deux, chacun son tour. Tout se passe à l'écran (`leisure.rs`) : la partie n'en sait rien, ils ne s'écartent que de quelques pas et reviennent dès qu'un ordre arrive.

- [x] **La partie en quelques clics** (`feat/menu-partie`) : une seule page, seul ou à plusieurs. Quatre places qui ne bougent pas ; sur une place libre, un bouton « Ordinateur » et un bouton « Ami » ; la force d'un ordinateur en épées, qui change d'un clic ; cinq règles en tuiles à image ; l'île, sa taille, sa graine et ce que l'on y trouve à côté d'elle. L'île s'agrandit toute seule. Rien ne défile, et les bulles d'aide s'ouvrent à côté, sans rien couvrir.
  - Au salon, des ordinateurs peuvent compléter la table : ils ont les dernières places et se poussent quand un ami arrive. Chaque jeu les calcule de son côté (`tools/duo.py` en met un).
- [x] **Noël** (`feat/noel`) : du 1er décembre au 6 janvier, tout seul, ou selon les réglages (automatique, toujours, jamais). Au menu, l'île blanche, un sapin géant, le traîneau qui en fait le tour et l'emblème en bonnet ; en jeu, un sapin par foyer et par époque, un bonhomme de neige, des guirlandes entre les toits, des bonnets, des colons qui sautent de joie, un peu de neige et le traîneau qui passe avec ses grelots.
  - La partie n'en sait rien : tout est dans `noel.rs`, et deux joueurs peuvent avoir chacun leur réglage. On contourne le sapin à l'écran seulement ; il change de place si l'on bâtit là.

## 5. Ensemble : ce qui a été fait

- [x] **Jouer en ligne sans serveur** (`feat/en-ligne`). Il fallait un relais que personne n'hébergeait : la partie en ligne ne marchait que chez nous. L'hôte tient maintenant la table dans son propre jeu (`net/host.rs`, `net/table.rs`), et le code suffit à le trouver : six caractères, dont un calcul volontairement lent tire son adresse (`net/code.rs`, `iroh`). Liaison directe et chiffrée quand c'est possible, relais publics d'iroh sinon, et le réseau local même sans Internet.
  - Le code ne s'affiche qu'une fois la porte ouverte, vérifiée comme le ferait un ami. Sinon, on dit pourquoi : seulement le réseau local, ou pas de réseau.
  - Un joueur s'en va ou sa ligne se tait (huit secondes, puis cinq de patience) : l'ordinateur mène son village, de la force du premier ordinateur choisi. Il le rend à son retour. Après un plantage, on reprend sa place avec le même code ; un autre ami peut la prendre aussi.
  - L'hôte s'en va : chacun continue de son côté, l'ordinateur à la place des autres. La partie s'enregistre alors comme une partie jouée seul.
  - Tout passe par un ordre du tour (`Command::Lead`) : les parties restent les mêmes partout. `tools/duo.py` fait partir puis revenir l'invité.

## 6. Finitions : ce qui a été fait

- [x] **L'équilibre du volcan** (`fix/finitions`) : au bout de vingt minutes, il n'y avait plus une pierre sur l'île, et le volcan, qui bâtit tout en pierre, perdait les parties longues. Un gisement en donne presque deux fois plus. 200 parties par paire : en normal, prairie 50 %, forêt 51, marais 50, montagne 50, volcan 47 (il était à 38) ; en difficile, 49, 42, 51, 53, 53. `duels` dit maintenant ce que chacun possède de minute en minute.
- [x] **Les sons** : ceux que l'on choisit ou commande répondent, un seul à la fois, chaque métier avec sa voix et chaque maison avec sa matière. On entend rouler les convois, se poser les sabots et s'écrouler les tours, de leur côté de l'écran. La bataille a ses tambours, chaque époque deux airs. Tout est toujours calculé au lancement, sans un seul fichier.
- [x] **La vitesse**, mesurée étape par étape (`--features bevy/trace_chrome`) au plus fort d'une partie à quatre sur une grande île, chaque village autour de cinquante habitants : tout ce que fait le jeu lui-même prend une milliseconde par image, et un pas de simulation trois au pire. Le reste est le moteur et la carte graphique, dont les ombres d'abord. 231 images par seconde avec la mesure en marche : rien à reprendre.

## 7. Les mercenaires : ce qui a été fait

La monnaie devait les payer ; la voilà utile du début à la fin, et les comptoirs deviennent des endroits que l'on se dispute.

- [x] **Les règles** (`feat/mercenaires`, `hire.rs`). Chaque comptoir abrite une bande, faite de ce que son terrain sait donner : cavaliers d'aurochs en prairie, chasseurs et cerf en forêt, élans au marais, guerriers et bouquetin en montagne, engin et guerriers au volcan, crabes sur la côte. Elle est de l'époque la plus avancée de l'île.
  - On l'engage avec des pièces, de n'importe où, dès que l'on connaît le comptoir : cinq minutes de contrat, à prolonger une fois d'avance. Un seul joueur à la fois. Le prix est le quart de ce que coûterait de les former.
  - Ils ne mangent pas et ne prennent la place de personne. Le contrat fini, ils posent les armes et rentrent d'eux-mêmes ; on ne peut plus ni leur commander ni les frapper. La bande revient, au complet, une minute après la fin du contrat.
- [x] **L'ordinateur** : jamais en facile ; en normal et en difficile, pour un assaut ou une défense, avec les pièces dont la suite n'a pas besoin. En normal, il n'attaque avec eux qu'après cinq vagues : un village qui ne fait rien tient presque aussi longtemps que sans eux (à vingt minutes, 34 % debout au lieu de 40 ; à trente, 2 au lieu de 5, sur 240 parties). Qui en engage gagne 59 fois sur cent en normal (1,6 contrat par partie), 50 en difficile. Les terrains restent entre 45 et 53 %.
- [x] **À l'écran** (`camp.rs`) : la bande attend autour de son feu, ses armes au râtelier ; crème tant qu'elle n'est à personne, elle prend la couleur de qui la paie. Chacun porte dans le dos un étendard à la pièce de son époque. Portraits, prix et bouton sur la carte du comptoir ; temps qu'il reste en haut à droite, où un clic les choisit ; bouton « Prolonger » ; nouvelles du héraut ; trois langues.
- [x] Partie en ligne identique des deux côtés (`tools/duo.py`), partie enregistrée, note des nouveautés, README.

## 8. En équipe : ce qui a été fait

Quatre places et une seule façon de jouer, chacun pour soi. On peut maintenant jouer avec quelqu'un, ami ou ordinateur.

- [x] **Les règles** (`feat/equipes`, `sides.rs`). Deux camps au plus, ou chacun seul. Des alliés voient tout ce que voient les autres, ne se frappent pas, guérissent les uns chez les autres, et la Merveille de l'un fait gagner tout le camp. Un camp tombe avec son dernier foyer.
  - **Donner** : cinquante d'une matière à la fois, qui arrivent aussitôt. **Appeler** : un point de l'île, pendant une minute.
  - L'ordinateur vient défendre son allié et répond à l'appel, donne de quoi manger et se chauffer à qui en manque, et ne s'installe pas devant sa porte.
- [x] **L'équilibre** : à deux contre deux, 77 victoires sur 160 avec le voisin et 81 avec celui d'en face, en 45 minutes. Un débutant qui ne fait rien contre deux ordinateurs normaux est encore debout à trente minutes 43 fois sur cent seul, 95 fois avec un allié ; à quarante, 22 et 75.
- [x] **À l'écran** : un drapeau par place, un clic change de camp ; il n'apparaît qu'à partir de trois joueurs. En jeu, un petit panneau en haut à droite : « Appeler », et chaque allié avec sa réserve et de quoi lui donner (Maj : cinq fois plus). Anneaux sur le sol et sur la petite carte, nouvelles du héraut, bilan rangé par camp. Qui est tombé continue de regarder.
- [x] Partie en ligne identique des deux côtés, l'hôte et l'invité alliés contre l'ordinateur (`tools/duo.py 6600`), partie enregistrée, trois langues.

## 9. La mer : ce qui a été fait

L'île est entourée d'eau, et personne ne s'en servait. Un marché bâti près du rivage est maintenant un port, sans rien de plus à
construire ni à régler.

- [x] **Les règles** (`feat/port`, `sea.rs`). Un marché à moins de six rayons de l'eau, avec la mer ouverte devant, a son ponton et son navire. Il part dès que l'on a de quoi le charger, passe le bord de la carte et revient avec ce qui manque, ou avec ce qu'on lui demande. Pas besoin de connaître un comptoir ; il porte autant que deux caravanes.
  - Personne ne l'attaque en mer : ce serait un second jeu. Mais des soldats adverses près du ponton le font attendre au large, et il coule avec son port. Du quai et du pont, on voit alentour.
- [x] **L'ordinateur** : ses marchés choisissent le rivage quand il n'est pas loin. Qui en bâtit gagne 60 fois sur cent en normal (240 parties), autant qu'avec les caravanes ou les mercenaires ; 50 en difficile, où l'on se bat trop tôt pour en profiter. Contre l'ordinateur facile, un village qui ne fait rien tient toujours : 97 fois sur cent à quarante minutes.
- [x] **À l'écran** (`ships.rs`, `port.rs`, `sea.bin`) : six navires et leurs pontons, de la pirogue au voilier solaire ; houle, voiles, rames, sillage, naufrage. Il arrive, pivote devant le ponton et se range l'étrave vers le large. En posant un marché, une ligne verte montre s'il sera un port et par où il sortira. Un clic sur le navire ou le ponton ouvre le port : où en est le navire, et ce qu'il doit rapporter. Points sur la petite carte, nouvelles du héraut, trois langues.
- [x] Partie en ligne identique des deux côtés (`tools/duo.py` et `duo.py 6600`), partie enregistrée, note des nouveautés, README.

## 10. Les routes : ce qui a été fait

Les sentiers se creusaient tout seuls sous les pas, et plaisaient ; mais à l'époque des étoiles on suivait encore les traces de l'âge de
pierre. Les repaver n'a pas suffi : ce sont maintenant de vraies routes, qui se tracent toutes seules et que chaque époque refait.

- [x] **Les règles** (`feat/chemins`, `roads.rs`). À l'âge de pierre, rien ne change : l'herbe s'use où l'on marche. Dès le bronze, une rue mène du foyer à chaque bâtiment, et une route de chaque marché à son ponton, à son comptoir ou à l'autre marché. Les premières suivent les sentiers les plus battus ; chaque époque les retrace, du foyer vers les bords, plus droites (41 % de lignes droites au bronze, 70 % aux étoiles) et plus larges. Un mur bâti dessus, elles font le tour ; un bâtiment tombé, sa rue s'efface. Rien à poser, rien à payer.
  - On y gagne 30 % de vitesse au bronze, et 5 % de plus par époque. Dans le marais ce sont des planches : la vase n'y colle plus. Les ennemis en profitent aussi.
  - Les caravanes suivent leur route dans les deux sens, chacune à sa droite. Leur commerce rapporte un quart de plus, et elles s'arrêtent moins longtemps qu'avant en chemin (0,9 % du temps contre 1,3).
- [x] **L'équilibre** : cinq terrains entre 47 et 55 victoires sur cent, comme avant (environ 500 parties par terrain). L'ordinateur facile n'est pas devenu plus dangereux : un village sans armée tient toujours, 100 fois sur cent à quarante minutes.
- [x] **À l'écran** (`streets.rs`, `ground.wesl`) : pierres plates et ornières, pavés, granit et trottoirs, goudron et lignes blanches, dalles lumineuses ; la pierre ou le bois du pays, la neige que l'on a dégagée, une place devant le foyer, un tour devant chaque porte. Les chantiers partent du foyer. Sur la petite carte aussi. Pas d'image par seconde de perdue.
- [x] Parties en ligne identiques des deux côtés, partie enregistrée, note des nouveautés avec son film, README.

## Étape 11 : une armée qui marche ensemble

Avant, sur la même route, les cavaliers arrivaient en 17 s, les guerriers en 22 et les engins en 42 : une armée s'étirait sur 32 pas de 47, et les plus vifs mouraient seuls.

- [x] **Les rangs** (`feat/armee`, `ranks.rs`). Ceux qui partent côte à côte et ne vont pas du même pas forment une troupe, dès qu'il s'y trouve un soldat. Elle va au pas du plus lent : guerriers et cavaliers devant, engins au milieu, tireurs derrière, colons sous escorte tout au fond. À l'arrivée, chacun prend place dans cet ordre.
  - On s'attend : trop avancé, on ralentit ; en retard, on court. Du premier au dernier arrivé, l'écart est plus de trois fois plus court, et le dernier ne perd presque rien.
  - Au premier ennemi, ou en vue du village que l'on attaque, chacun charge ; puis on se remet en rang. Qui ne fait que passer et reçoit des coups n'attend plus personne.
  - Deux clics droits au même endroit (`Command::Rush`), et chacun court. On quitte une bataille de la même façon.
  - Un homme ne fait plus reculer un engin en le poussant : c'est lui qui s'écarte.
- [x] **L'ordinateur** marche par les mêmes ordres, donc en rang lui aussi. L'équilibre n'a pas bougé : les cinq terrains entre 45 et 59 victoires sur cent, contre 46 à 61 avant, et un village sans armée tient aussi bien face à l'ordinateur facile (97 à 100 fois sur cent à quarante minutes, contre 95 à 99).
- [x] **À l'écran** : la première fois, le héraut dit comment courir ; la fiche de « Déplacer » aussi.
- [x] Parties en ligne identiques des deux côtés (`tools/duo.py` et `duo.py 6600`), partie enregistrée, protocole 27, note des nouveautés avec son film, README.

## Étape 12 : la nuit

Le soleil ne bougeait jamais, et les routes étaient nues. Le soir tombe maintenant doucement sur l'île ; seulement pour l'œil, aucune
règle n'en dépend.

- [x] **L'heure** (`feat/nuit`, `look/night.rs`) se déduit du pas de la partie : la même pour tous en ligne, arrêtée par la pause, juste après une sauvegarde. Une journée dure six minutes ; on naît le matin, le premier soir vient après quatre minutes et demie, et tout ce qui n'est pas le plein jour en prend un quart. Le menu, la partie d'école, les portraits et le film d'une partie restent de jour.
- [x] **On joue la nuit comme le jour** : la même vue y garde la moitié de sa clarté. Au moment le plus sombre, 49 % en prairie, 52 au marais, 54 en forêt, 58 au volcan, 61 en montagne, et bien plus au milieu d'un village éclairé. Inconnu, exploré et vu restent trois choses différentes.
- [x] **Les lampes** (`look/lamps.rs`, `lamps.bin`) : torches autour du foyer à l'âge de pierre, puis braseros, lanternes, becs de gaz, lampadaires et balises qui flottent, d'un côté de la route puis de l'autre. Leur place ne dépend que de la route ; jamais dans un mur, sur la chaussée, dans l'eau ni devant une porte. Elles s'allument du foyer vers les bords, et suivent le brouillard.
  - Une seule carte de lumière vue du dessus, que lisent le sol, l'herbe, les murs et les gens. Le feu du foyer, les incendies, le seuil des maisons, le fanal des caravanes et les guirlandes de Noël y sont aussi.
- [x] **Les fenêtres** des maisons habitées s'allument une à une. Un chantier, une ruine, une maison en feu ou un logement où personne ne dort restent éteints.
- [x] **Cadence**, sur un gros village atomique : 304 images par seconde de jour au lieu de 310, et autant la nuit et le soir que le jour, en qualité haute comme en légère. C'est moins que l'écart d'une partie à l'autre. La lune est haute et du côté du soleil : en face, ses ombres coûtaient un sixième des images par seconde.
- [x] Réglage « Nuit », grillons l'été et hibou en forêt (jamais l'hiver), note des nouveautés avec son film, README.
- Pas de fanal aux navires. Les sons n'ont été contrôlés que par la mesure.
## Étape 13 : le film de la partie

- [x] **Rien n'est filmé pendant que l'on joue** (`feat/film`, `record.rs`). La partie garde les ordres donnés et ses grands moments : époques, batailles, Merveilles, villages tombés. Le film la recalcule pas à pas, et finit sur la même empreinte. Une partie enregistrée puis reprise garde aussi de quoi se revoir.
- [x] **Le montage** (`film.rs`). Le premier matin au pas de la vie, puis la caméra tourne et recule à mesure que le village grandit. Elle ralentit sur les trois plus grands moments et va les voir de près, puis finit sur l'île entière. Une partie de sept minutes fait 24 secondes, une de quarante-deux en fait 46.
- [x] **À l'écran** (`film/screen.rs`) : le nom de l'île et de chacun, une légende avec le vrai modèle de ce dont elle parle, un trait du temps avec ses grands moments. L'habillage change avec l'époque. Échap ferme.
- [x] **La vidéo** (`film/video.rs`, `crates/movie`). Un clic, et elle est dans le dossier Vidéos, avec la musique de l'époque atteinte. Moins de dix millions d'octets, la limite de Discord. Personne ne sait d'avance ce que pèsera une image nette : le jeu en écrit huit à la fois, de la plus belle à la plus légère, et garde la première qui tient.
- [x] Note des nouveautés avec son film, README, trois langues.

## Étape 14 : les vestiges

Un village fini ne disparaît plus : la partie d'après, on en retrouve les ruines sur l'île neuve.

- [x] **Ce que l'on emporte** (`crates/sim/src/relic.rs`). Au plus beau moment d'une partie, le jeu retient sept bâtiments au plus (le foyer, la Merveille, puis un de chaque sorte), leurs places, le terrain, l'époque, les traditions et les découvertes. Quand la partie est jouée, ce souvenir rejoint les derniers, dans `vestiges.json`.
- [x] **Ce que l'on retrouve.** Seul : un, deux ou trois villages passés selon la taille de l'île. À plusieurs, chacun apporte le sien, et tous peuvent fouiller. Qui n'a encore rien fini, ou joue pour la première fois, trouve le hameau d'un peuple oublié. L'école n'en a pas. Les règles les portent (`Setup::relics`) ; l'île, elle, ne change pas.
- [x] **Où.** Du côté de chacun, vers les deux cinquièmes du chemin entre les foyers, de préférence sur le terrain où ce village vivait. Les ruines tiennent de la place comme un comptoir, sans jamais fermer un passage.
- [x] **Fouiller.** Un clic droit avec des colons, comme pour une carrière : ils creusent, rapportent du savoir, et recommencent. Trente de savoir, plus dix par époque, au rythme d'une maison du savoir. Le dernier coup de pelle rend une découverte que ce village connaissait et que l'on ignore encore.
- [x] **À voir.** Les vrais bâtiments, rongés, moussus, avec des ronces et des arbres dedans ; ce qui ne tient plus à rien est tombé, les feux et les lampes sont éteints ; les vieilles rues qui s'effacent, dalles éparses ; les totems de ses traditions. Une fois fouillées, elles restent là, ouvertes.
- [x] **À lire.** Le nom de l'île d'où il vient, son époque, et s'il avait gagné ou s'il est tombé ; à qui il était, à plusieurs.
- [x] Note des nouveautés avec son film, README, trois langues, `duo.py`.

Ce que l'on ne fait pas : l'ordinateur ne fouille pas, et n'apporte rien.

## Étape 15 : le gardien de l'île

Au milieu de l'île dort un géant que l'on prend pour une colline. L'industrie qui salit trop la terre le réveille.

- [x] **Où il dort** (`crates/sim/src/giant.rs`). À mi-chemin des villages, sur le terrain que le sort désigne : d'une île à l'autre, ce n'est pas le même. On ne bâtit pas sur lui, la forêt n'y repousse pas, et la terre d'alentour se porte bien.
- [x] **Ce qui l'éveille.** Les cases salies par les fumées, donc l'industrie et l'atome, jamais les époques d'avant. Sa colère monte et retombe avec elles. Une minute avant de se lever, il remue, et tout le monde l'apprend, avec le nom de qui le gêne le plus.
- [x] **Ce qu'il fait.** Il marche sur le village qui salit le plus, et n'y abat que ce qui fume, en quatre coups chacun. Trois bâtiments tombés, et sa colère est passée : il rentre dormir quelques minutes. Il se voit de partout.
- [x] **Ce que l'on y peut.** Avec des soldats, le repousser : ce qui poussait sur son dos est à qui l'a le plus frappé. Avec des colons, l'apaiser : quatre suffisent à l'arrêter, et la terre guérit sous ses pas quand il rentre. Avant qu'il ne se lève, deux ou trois colons autour de sa colline.
- [x] **Les ordinateurs** se défendent contre lui, et ceux qui attaquent vont l'attendre devant chez eux. Ceux du niveau facile ne font que se défendre.
- [x] **À voir** (`tools/models/giants/`, `giant.rs`) : six géants, un par terrain, qui respirent sous l'herbe, s'ébrouent, laissent un nid ouvert et des traces de pas ; leurs cris, leur souffle. Les arbres se couchent un par un sur leur passage, et se relèvent.
- [x] **À lire** (`guardian.rs`) : sa carte dit son humeur, sa colère, à cause de qui, et quoi faire ; un refus s'explique. Le film de la partie s'arrête sur son réveil.
- [x] Note des nouveautés avec son film, README, trois langues, `duo.py`.

Ce que l'on ne fait pas : un géant à dresser, ni un géant à soi.

## Étape 16 : les légendes

Pas de héros à acheter : ils naissent de ce qu'ils ont fait, et l'on s'en souvient.

- [x] **Qui en devient une** (`crates/sim/src/legend.rs`). Un soldat, un chasseur ou un cavalier qui sort vivant de trois batailles (il y a rendu autant de points que sa propre santé), abat dix bêtes, ou découvre le premier la moitié de la terre ferme. Jamais un colon, un engin, une caravane ni un mercenaire. Un peuple n'en a qu'une de chaque sorte à la fois, et n'en retrouve une autre que cinq minutes après sa chute.
- [x] **Son don**. Santé + 50 %, et : les soldats de son camp frappent 15 % plus fort près d'une légende de guerre ; une légende de chasse frappe 25 % plus fort et de plus loin ; une légende des chemins voit 50 % plus loin et marche 25 % plus vite.
- [x] **Sa statue**. Quand elle tombe, elle se dresse en vue du foyer, à l'écart des chemins, cinq au plus par village. Elle reste, même si le village tombe.
- [x] **À voir** (`tools/models/legends/`, `folk.rs`, `glory.rs`, `statue.rs`) : dix-huit parures, trois par époque, à pied comme sur les six montures. Quand un nom naît, il brandit son arme dans un souffle d'or et les siens l'acclament. Sa statue, le même corps en pierre, en bronze ou en lumière, monte sous une toile que l'on tire, tourne le dos au foyer, a ses lampes la nuit, et des flâneurs s'y arrêtent.
- [x] **Ce que l'on en lit** (`renown.rs`). Un nom parmi quarante-huit, sur sa carte avec ce qu'elle a fait et son don, au-dessus d'elle quand on la choisit ou la vise, et au-dessus de sa statue avec ses dates. Un soldat qui s'en approche le dit : « Vers la légende : 2/3 batailles ». Les légendes d'une partie sont au bilan, sous le nom de leur peuple, et le film s'arrête à leur naissance et à leur chute.
- [x] **Mesuré** (`duels -- légendes`) : de zéro à deux par partie, presque toujours une statue. Une légende ne renverse pas une partie : le plus fort gagne aussi souvent qu'avant.

## Étape 17 : le vent

Il souffle d'un côté de l'île et tourne avec les saisons. Pas de cadran : il se lit sur les fumées.

- [x] **Les règles** (`crates/sim/src/wind.rs`). Une fumée va deux fois plus loin sous le vent, deux fois moins loin contre lui : elle couvre autant de terre qu'avant, mais pas la même. Un bâtiment en flammes en touche un autre sous le vent, sans jamais lui prendre plus de la moitié. Un navire à voile gagne jusqu'à 40 % vent arrière et en perd 22 vent debout. Un moulin du Moyen Âge que rien n'abrite rend 15 % de plus.
- [x] **À voir** (`look/gale.rs`, `mill.rs`). De longs panaches qui vont jusqu'où ils salissent, et tournent quand vient l'hiver ; celui du bâtiment que l'on s'apprête à poser. Des flammèches d'un toit à l'autre. Des ailes de moulin qui tournent, plus vite en plein vent.
- [x] **À lire**. « Ses fumées iraient salir les champs d'un rival », « En plein vent : ce moulin rendrait 15 % de plus », « Le vent porte le feu sur nos toits ! ».
- [x] **Se coupe** dans les réglages avancés (`Twist::Wind`).
- [x] Note des nouveautés avec son film, README, trois langues, `duo.py`.

## Étape 18 : l'eau que l'on détourne

Un barrage en travers d'un gué : un lac derrière, un lit à sec devant, et une vague quand il lâche.

- [x] **Les règles** (`crates/sim/src/dam.rs`). Dès le bronze. Le lac se remplit en une minute, sans jamais noyer un bâtiment, un gisement ni un passage ; à moitié plein, le lit est à sec jusqu'à la mer ou au barrage suivant. Un champ près du lac rend 15 % de plus, près du lit à sec 15 % de moins. Dès le Moyen Âge il fait tourner les ateliers d'à côté (10 % de plus), dès l'atome leurs fumées salissent deux fois moins. Vannes ouvertes ou barrage abattu, l'eau repart à quatre cases par seconde.
- [x] **À voir** (`dam.rs`, `brook.rs`, `course.rs`) : trente barrages, cinq époques sur six terrains, dont les vannes, les roues et les ascenseurs bougent. Le lac gagne la rive et noie les arbres, le lit se vide et laisse ses galets, ses épaves et ses poissons, et la vague emporte tout ça.
- [x] **À lire**. L'ébauche va d'elle-même au gué le plus proche, dit combien de champs boiraient et auraient soif, les tiens comme ceux d'un rival, et ce que la vague menacerait. Sa carte montre où en est le lac, et un bouton ouvre ou ferme les vannes.
- [x] **Se coupe** dans les réglages avancés (`Twist::Dams`).
- [x] Note des nouveautés avec son film, README, trois langues, `duo.py`.

## Étape 19 : la lave

Demandé en jouant : « le volcan devrait faire bien plus de dégâts et avoir de la coulée de lave ».

- [x] **Les règles** (`crates/sim/src/lava.rs`, chiffres plus haut, au volcan qui se réveille). Le trajet se connaît dès le grondement et se déduit de l'île : rien à ranger, sauf où une eau l'a arrêtée.
- [x] **À voir** (`lava.rs`, `lava/`). Le sol qui se fend, la langue de feu sous ses plaques noires, les arbres et les murs qui s'enflamment, la vapeur dans l'eau, la roche qui durcit puis verdit en trois minutes. Des bombes avec leur chevelure de feu et leur petit cratère.
- [x] **À lire**. « La lave va passer sur ton village », « La lave brûle nos murs ! », le trajet sur la petite carte, et un refus de bâtir là où c'est brûlant.
- [x] **Se coupe** avec le caractère de l'île (`Twist::Temper`).
- [x] Note des nouveautés avec son film, README, trois langues, `duo.py`.

## À décider en jouant

- La chaîne du minerai à l'arme est-elle amusante ? À juger souris en main avant les 122 formes de l'étape 3.
- Les sons n'ont été contrôlés que par la mesure : volume et ambiance sont à juger à l'oreille.

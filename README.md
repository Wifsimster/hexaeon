<div align="center">

<img src="docs/icon.png" alt="" width="96" />

# Hexaeon

**Six époques. Une île. Du silex aux étoiles.**

Un jeu de stratégie en temps réel, seul ou de 2 à 4 joueurs. Windows, en français, anglais et espagnol.

### [Télécharger pour Windows](https://github.com/Wifsimster/hexaeon/releases/latest/download/Hexaeon.msi)

![Le début d'une partie](docs/jeu.jpg)

</div>

> L'âge de pierre se joue déjà : récolter, bâtir, forger, se battre, seul contre l'ordinateur ou à plusieurs.
> Les cinq époques suivantes arrivent : voir [le plan](tasks/todo.md).

| On pose les bâtiments où l'on veut, dans le sens que l'on veut | Les chemins naissent sous les pas |
| :-: | :-: |
| ![Un atelier que l'on promène dans le village : il se glisse entre les huttes, puis tourne avec la molette](docs/pose.webp) | ![Des sentiers entre les huttes](docs/sentier.jpg) |
| **On se bat pour son foyer** | **L'île se découvre à pied** |
| ![Une attaque sur un village](docs/combat.jpg) | ![Un village au milieu de la brume](docs/brume.jpg) |
| **On répare ce qui a souffert** | **On se rappelle ce que l'on a vu** |
| ![Trois colons réparent une hutte](docs/reparer.jpg) | ![Un village ennemi, tel qu'on l'a quitté](docs/souvenir.jpg) |

## Installer

Ouvrir `Hexaeon.msi` : pas de question, pas de mot de passe, le jeu se lance. Il n'est pas signé, et Windows peut demander
confirmation la première fois. Ensuite, il se met à jour tout seul.

## Jouer

Les colons récoltent, bâtissent et travaillent. Les huttes logent de nouveaux habitants, les dépôts raccourcissent les trajets, les
champs nourrissent tout le monde. La pierre et le bois font des outils à l'atelier ; le minerai devient du métal à la fonderie ; outils
et métal arment les guerriers. Un atelier s'arrête quand la réserve est pleine ; sa fiche dit jusqu'où la remplir. On gagne quand
il ne reste plus un foyer en face.

![La fiche d'un atelier dont la réserve est pleine](docs/atelier.jpg)

La première partie dit quoi faire, une chose à la fois, et montre où. Elle se tait quand on sait jouer, ou d'un clic sur la croix ; les
réglages la font revenir.

![Premiers pas : une flèche montre le foyer, où former un colon](docs/premiers-pas.jpg)

| Pour | Faire |
| --- | --- |
| choisir | clic, glisser autour du groupe, double clic pour tous les mêmes, Maj pour ajouter |
| donner un ordre | clic droit : aller, récolter, bâtir, réparer ou attaquer selon ce que l'on vise ; Maj pour enchaîner |
| bâtir | B, puis la lettre du bâtiment ; molette ou T pour tourner, clic pour poser, Maj pour en poser plusieurs |
| réparer | choisir le bâtiment abîmé, puis R ; ou R d'abord, puis le bâtiment |
| commander | A attaquer, M déplacer, P patrouiller, H tenir, S arrêter, Y point de ralliement |
| retrouver ses gens | F1 un colon sans travail, F3 tous, F2 l'armée, F4 tout le monde |
| former un groupe | Ctrl + chiffre, puis le chiffre ; deux fois pour y aller |
| se déplacer sur l'île | flèches, bords de l'écran, clic molette, molette pour le zoom, Espace pour la dernière alerte |
| la petite carte | N pour l'agrandir ou la réduire |
| le temps, seul | Pause, + et − |
| garder ce moment, seul | F5 |

L'île est couverte de brume, et chacun n'en voit que ce qui entoure les siens : un chasseur voit plus loin qu'un colon, une tour plus
loin encore. Là où l'on est passé, on se rappelle le terrain et les bâtiments, mais plus ce qui s'y passe. Avant la partie, on peut
choisir une île connue d'avance, ou pas de brouillard du tout.

Un bâtiment trouve tout seul la place libre la plus proche de la souris, et tourne sa façade vers le chemin. On peut aussi garder le
clic enfoncé et tirer pour choisir où elle regarde. À flanc de colline, le sol s'aplanit dessous. S'il ne peut pas aller là, il
rougit et dit pourquoi. Réparer coûte la moitié du prix.

Seul, la partie s'enregistre toute seule : « Continuer », à l'accueil, la reprend là où on l'a laissée. F5 garde un moment à part, que
la suite n'efface pas.

![La liste des parties enregistrées](docs/parties.jpg)

À la fin, le bilan raconte la partie : ce que chacun a récolté, formé, bâti et perdu, et comment son village a grandi
ou fondu.

![Le bilan d'une partie gagnée à trois : la courbe des habitants montre les deux villages qui tombent](docs/bilan.jpg)

À plusieurs, on peut se parler au salon en attendant le
départ ; un mot, ou un numéro…

![Le salon, en attendant le départ](docs/salon.jpg)

Toutes les touches se changent dans les réglages, comme l'image, le son et la langue. Chaque île a une **graine**, à copier pour la rejouer ou la partager, et trois tailles.

![La page des réglages](docs/reglages.jpg)

## Fabriquer

`cargo run -p hexaeon` pour jouer, `cargo run -p relay` pour le relais des parties à plusieurs, à donner au jeu avec
`--relay ws://127.0.0.1:8787/ws`. Les modèles viennent de [Petit Peuple](https://github.com/Wifsimster/petit-peuple), la police est
[Saira](https://fonts.google.com/specimen/Saira) (licence SIL OFL 1.1), le moteur est [Bevy](https://bevy.org).

<div align="center">

<img src="docs/icon.png" alt="" width="96" />

# Hexaeon

**Six époques. Une île. Du silex aux étoiles.**

Un jeu de stratégie en temps réel, seul ou de 2 à 4 joueurs. Windows, en français, anglais et espagnol.

### [Télécharger pour Windows](https://github.com/Wifsimster/hexaeon/releases/latest/download/Hexaeon.msi)

![Le début d'une partie](docs/jeu.jpg)

</div>

> Le jeu commence tout juste. On peut choisir une île, s'y promener avec sa tribu et y tracer des sentiers.
> Récolter, bâtir et se battre arrivent ensuite : voir [le plan](tasks/todo.md).

| L'interface change d'habit à chaque époque | Les sentiers naissent sous les pas |
| :-: | :-: |
| ![Les six interfaces](docs/epoques.jpg) | ![Un sentier dans l'herbe](docs/sentier.jpg) |
| **On choisit son île avant de partir** | |
| ![Le menu et son île](docs/menu.jpg) | |

## Installer

Ouvrir `Hexaeon.msi` : pas de question, pas de mot de passe, le jeu se lance. Il n'est pas signé, et Windows peut demander
confirmation la première fois. Ensuite, il se met à jour tout seul.

## Jouer

| Pour | Faire |
| --- | --- |
| choisir | clic, ou glisser autour du groupe |
| envoyer | clic droit |
| se déplacer sur l'île | flèches, bords de l'écran, molette |
| retrouver un groupe | Ctrl + chiffre pour le former, le chiffre pour y revenir |

Chaque île a une **graine**, à copier pour la rejouer ou la partager, et trois tailles.

## Fabriquer

`cargo run -p hexaeon` pour jouer, `cargo run -p relay` pour le relais des parties à plusieurs, à donner au jeu avec
`--relay ws://127.0.0.1:8787/ws`. Les modèles viennent de [Petit Peuple](https://github.com/Wifsimster/petit-peuple), la police est
[Saira](https://fonts.google.com/specimen/Saira) (licence SIL OFL 1.1), le moteur est [Bevy](https://bevy.org).

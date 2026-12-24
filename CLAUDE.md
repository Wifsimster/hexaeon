# Hexaeon : règles du projet

- Lire `tasks/todo.md` (règles décidées, étapes) et `tasks/lessons.md` avant de travailler.
- `crates/sim` est déterministe : entiers seulement, ni flottant, ni horloge, ni table de hachage parcourue. Si l'empreinte `REPLAY` de `tests/world.rs` change, c'est que la règle du jeu change : le faire exprès.
- Vérifications : `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace`. Un changement du réseau ou de la simulation : `python tools/duo.py`, deux vrais jeux dont un perd sa connexion.
- Un changement visible se regarde : `tools/tour.sh "attend 3; photo menu"` range ses images dans `captures/`. `--age 1..6` montre une époque.
- La bande-annonce se tourne dans le jeu (`tools/film/tournage.sh`) et se monte sur sa musique (`tools/film/montage.py`). Dans un scénario, `cache` masque l'interface, `camera x,z,recul,tour,hauteur` (deux fois, puis une durée) fait un travelling, `cherche bataille 18|chasse|caravane|bombes` avance jusqu'à la scène.
- Les modèles sont dessinés en TypeScript et rangés dans `models.bin` : `node tools/models/export.ts`. `tools/models/lib` vient de Petit Peuple, ne pas le retoucher ; ajouter dans `extra.ts`. Le fichier pèse 53 Mo et GitHub refuse au-delà de 100 : ne le valider qu'une fois par branche.
- Ce qui bouge pièce par pièce se dessine avec `tools/models/rig.ts` (chaque pièce a son pivot et son geste) et s'anime dans `convoy.rs`. À regarder image par image : `--vitrine convoy1 --geste route|virage|quai|chute --film 60`, ou l'étape `film nom 5` d'un scénario.
- Un bâtiment a un modèle par terrain, chantiers compris : `make:hut0` en prairie, `make:hut.marsh0` et `site:hut.marsh0` au marais. Matières et formes : `docs/terrains.md`.
- Aux époques 2 à 6, un bâtiment s'appelle `make:hut@3` en prairie, `make:hut.marsh@3` au marais (jamais de foyer sur la côte). Il est dessiné en cinq pièces (`Craft`, `raise`) ; un terrain n'en change que certaines, dans son fichier de `tools/models/ages/`. Neuf mille triangles au plus, et la hauteur de la prairie à 15 % près : `tall()` ne connaît que l'époque. Dans un scénario, `epoque 4` y amène tout son village et `donne 500` remplit la réserve.
- La manufacture n'existe qu'à partir du bronze (`make:factory@2` à `@6`, chantiers compris) et change de métier à chaque époque. Une matière a deux modèles, dans `tools/models/goods.ts` : `pile:steel`, celui de l'écran, et `carried:steel`, dans les bras ou à l'épaule. Sa recette se règle dans `crates/sim/src/works.rs`, terrain par terrain.
- Une découverte ou une tradition a son objet : `find:plough`, `creed:hunt`, dans `tools/models/finds/` et `creeds.ts`. Ce qu'elles donnent se règle dans `crates/sim/src/lore.rs`, et `tests/lore.rs` refuse un don sans effet.
- Trois langues, toujours complètes : `crates/client/src/text.rs`.
- Chaque `feat:` ou `fix:` fusionné sur `main` publie une version, que les jeux installés prennent tout seuls. `Hexaeon.exe`, `Hexaeon.msi` et l'`UpgradeCode` ne changent jamais de nom ni de valeur.
- README court, en français, fait de captures ; les refaire quand le jeu change.

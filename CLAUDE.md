# Hexaeon : règles du projet

- Lire `tasks/todo.md` (règles décidées, étapes) et `tasks/lessons.md` avant de travailler.
- `crates/sim` est déterministe : entiers seulement, ni flottant, ni horloge, ni table de hachage parcourue. Si l'empreinte `REPLAY` de `tests/world.rs` change, c'est que la règle du jeu change : le faire exprès.
- Vérifications : `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace`. Un changement du réseau ou de la simulation : `python tools/duo.py`, deux vrais jeux dont un perd sa connexion.
- Un changement visible se regarde : `tools/tour.sh "attend 3; photo menu"` range ses images dans `captures/`. `--age 1..6` montre une époque.
- Les modèles sont dessinés en TypeScript et rangés dans `models.bin` : `node tools/models/export.ts`. `tools/models/lib` vient de Petit Peuple, ne pas le retoucher ; ajouter dans `extra.ts`.
- Ce qui bouge pièce par pièce se dessine avec `tools/models/rig.ts` (chaque pièce a son pivot et son geste) et s'anime dans `convoy.rs`. À regarder image par image : `--vitrine convoy1 --geste route|virage|quai|chute --film 60`, ou l'étape `film nom 5` d'un scénario.
- Un bâtiment a un modèle par terrain, chantiers compris : `make:hut0` en prairie, `make:hut.marsh0` et `site:hut.marsh0` au marais. Matières et formes : `docs/terrains.md`.
- Trois langues, toujours complètes : `crates/client/src/text.rs`.
- Chaque `feat:` ou `fix:` fusionné sur `main` publie une version, que les jeux installés prennent tout seuls. `Hexaeon.exe`, `Hexaeon.msi` et l'`UpgradeCode` ne changent jamais de nom ni de valeur.
- README court, en français, fait de captures ; les refaire quand le jeu change.

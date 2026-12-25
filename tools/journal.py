"""La version et le jour de chaque nouveauté, lus dans git : `python tools/journal.py [prochaine version]`.

Rend « 0 0.40.0 2026-12-26;24 0.39.0 2026-12-25;… » : la note, la version qui l'a apportée et le jour de cette version. La
note 0 est le jeu que l'on compile. La publication le donne à la compilation par HEXAEON_JOURNAL, et `news.rs` l'affiche.
"""

import re
import subprocess
import sys

NEWS = "crates/client/src/news.rs"


def git(*words):
    return subprocess.run(["git", *words], check=True, capture_output=True, encoding="utf-8").stdout.split()


here = (sys.argv[1] if len(sys.argv) > 1 else "dev", git("log", "-1", "--format=%cs")[0])
found = [(0, *here)]
for note in re.findall(r"\bid: (\d+),", open(NEWS, encoding="utf-8").read()):
    # Le premier commit où ce numéro apparaît, puis la première version qui contient ce commit.
    came = git("log", "--reverse", "--format=%H", f"-Sid: {note},", "--", NEWS)
    tags = came and git("for-each-ref", "--sort=creatordate", f"--contains={came[0]}", "--format=%(refname:short) %(creatordate:short)", "refs/tags/v*")
    found.append((note, tags[0].removeprefix("v"), tags[1]) if tags else (note, *here))
print(";".join(f"{note} {version} {day}" for note, version, day in found))

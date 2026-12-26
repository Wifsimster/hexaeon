"""Deux vrais jeux dans la même partie, par le vrai réseau, dont l'un s'en va puis revient : `python tools/duo.py`.

L'ordinateur mène son village entre-temps. Les deux doivent finir sur la même empreinte ; les photos vont dans captures/.
`python tools/duo.py 6600` va jusqu'en hiver, en cinq minutes et demie : chacun y bâtit aussi un marché, dont les caravanes
vont et viennent, et ils sont alliés : l'un appelle l'autre, qui lui envoie à manger. Dans les deux cas, l'un chasse et l'autre explore, et un ordinateur complète la table.
"""

import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TARGET = Path(os.environ.get("CARGO_TARGET_DIR", ROOT / "target"))
EXE = ".exe" if os.name == "nt" else ""
END = int(sys.argv[1]) if len(sys.argv) > 1 else 600
# L'invité s'en va quatre secondes, quinze secondes avant la fin.
CUT = f"empreinte {END - 300}; coupe 4; attend 1; photo duo-coupure; "
TEMP = ROOT / "captures" / "duo"
# Les chasseurs de l'hôte chassent, ceux de l'invité explorent ; puis chacun reprend ses colons.
HUNT, SCOUT = (f"tape F2; attend 0.3; touche {key}; attend 0.3; tape F3; attend 0.3; " for key in "ce")
# Un dépôt, puis un marché : leur première caravane part toute seule.
TRADE = "touche b; touche e; attend 0.3; sol 0,5; empreinte 1600; touche b; touche m; attend 0.3; sol 5,-2; " if END > 3000 else ""
# Alliés contre l'ordinateur. L'invité appelle, l'hôte ouvre la réserve de son allié et lui envoie à manger.
SIDES = {"people": ["First", "First", "Alone", "Alone"], "bots": ["Alone"] * 3}
CALL = "touche g; attend 0.3; sol 4,4; attend 0.5; photo duo-appel; " if TRADE else ""
SEND = "clique 95,10.7; attend 0.5; clique 84,17; attend 0.5; photo duo-reserve; clique 95,10.7; " if TRADE else ""


def play(who, script):
    home = TEMP / who
    (home / "Hexaeon").mkdir(parents=True, exist_ok=True)
    # Qui débute voit d'abord l'école, à la place où l'on clique ici.
    settings = {"learned": True} | ({"wealth": "High", "sides": SIDES} if TRADE else {})
    (home / "Hexaeon" / "settings.json").write_text(json.dumps(settings), encoding="utf-8")
    env = {**os.environ, "APPDATA": str(home), "RUST_LOG": "warn,hexaeon=info,wgpu_hal=off", "NO_COLOR": "1"}
    args = [TARGET / "debug" / f"hexaeon{EXE}", "--script", script]
    return subprocess.Popen(args, cwd=ROOT, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, encoding="utf-8")


subprocess.run(["cargo", "build", "-q", "-p", "hexaeon"], cwd=ROOT, check=True)
TEMP.mkdir(parents=True, exist_ok=True)
code = TEMP / "code.txt"
code.unlink(missing_ok=True)
host = play(
    "hote",
    f"clique 15,42; attend 3; photo duo-partie; clique 32,47.7; dit-le-code {code}; joueurs 2; attend 1; photo duo-salon; "
    f"tape Entree; empreinte 40; tape F4; clicdroit 70,30; empreinte 200; clicdroit 30,60; {HUNT}{TRADE}{SEND}empreinte {END}; photo duo-hote; attend 2",
)
# Une fenêtre qui s'ouvre par-dessus l'autre lui ferait perdre un clic.
while not code.exists() and host.poll() is None:
    time.sleep(0.1)
guest = play(
    "invite",
    f"clique 15,53; attend 0.4; lit-le-code {code}; tape Entree; joueurs 2; attend 1; photo duo-invite-salon; "
    f"empreinte 40; tape F4; clicdroit 35,35; empreinte 120; {SCOUT}{TRADE}{CALL}{CUT}empreinte {END}; photo duo-invite; attend 2",
)
outs = [p.communicate(timeout=90 + END / 20)[0] for p in (host, guest)]
marks = [re.findall(r"empreinte au pas (\d+) : (\w+), écart signalé : (\w+)", out) for out in outs]
for who, out, mark in zip(("hôte", "invité"), outs, marks):
    print(who, *(l for l in out.splitlines() if "allocator" not in l), sep="\n  ")
# La table compare les deux parties toutes les deux secondes : chacune doit arriver au bout sans qu'il ait rien trouvé.
fine = all(mark and int(mark[-1][0]) >= END and all(m[2] == "false" for m in mark) for mark in marks)
print("les deux parties sont les mêmes" if fine else "ÉCHEC")
sys.exit(not fine)

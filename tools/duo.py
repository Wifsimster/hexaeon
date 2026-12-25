"""Deux vrais jeux dans la même partie, par un vrai relais, avec une coupure chez l'invité : `python tools/duo.py`.

Les deux doivent finir sur la même empreinte. Les photos vont dans captures/. `python tools/duo.py 6600` va jusqu'en
hiver, en cinq minutes et demie : chacun y bâtit aussi un marché, dont les caravanes vont et viennent. Dans les deux cas,
l'un chasse et l'autre explore, et un ordinateur complète la table.
"""

import json
import os
import re
import socket
import subprocess
import sys
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EXE = ".exe" if os.name == "nt" else ""
RELAY, PROXY = 18787, 18788
END = int(sys.argv[1]) if len(sys.argv) > 1 else 600
# Vingt pas par seconde ; la coupure vient peu avant la fin.
CUT_AT, CUT_FOR = END / 20 - 18, 4.0
TEMP = ROOT / "captures" / "duo"
# Les chasseurs de l'hôte chassent, ceux de l'invité explorent ; puis chacun reprend ses colons.
HUNT, SCOUT = (f"tape F2; attend 0.3; touche {key}; attend 0.3; tape F3; attend 0.3; " for key in "ce")
# Un dépôt, puis un marché : leur première caravane part toute seule.
TRADE = "touche b; touche e; attend 0.3; sol 0,5; empreinte 1600; touche b; touche m; attend 0.3; sol 5,-2; " if END > 3000 else ""
lines, closed = [], threading.Event()


def pump(a, b):
    try:
        while data := a.recv(4096):
            b.sendall(data)
    except OSError:
        pass
    for s in (a, b):
        s.close()


def proxy():
    """Le fil de l'invité, que l'on peut couper."""
    server = socket.create_server(("127.0.0.1", PROXY))
    while True:
        near, _ = server.accept()
        if closed.is_set():
            near.close()
            continue
        far = socket.create_connection(("127.0.0.1", RELAY))
        lines.extend((near, far))
        for pair in ((near, far), (far, near)):
            threading.Thread(target=pump, args=pair, daemon=True).start()


def cut():
    closed.set()
    for s in lines:
        try:
            s.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass
    lines.clear()
    time.sleep(CUT_FOR)
    closed.clear()


def play(who, port, script):
    home = TEMP / who
    (home / "Hexaeon").mkdir(parents=True, exist_ok=True)
    # Qui débute voit d'abord l'école, à la place où l'on clique ici.
    settings = {"learned": True} | ({"wealth": "High"} if TRADE else {})
    (home / "Hexaeon" / "settings.json").write_text(json.dumps(settings), encoding="utf-8")
    env = {**os.environ, "APPDATA": str(home), "RUST_LOG": "warn,hexaeon=info,wgpu_hal=off", "NO_COLOR": "1"}
    args = [ROOT / "target" / "debug" / f"hexaeon{EXE}", "--relay", f"ws://127.0.0.1:{port}/ws", "--script", script]
    return subprocess.Popen(args, cwd=ROOT, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, encoding="utf-8")


subprocess.run(["cargo", "build", "-q", "-p", "hexaeon", "-p", "relay"], cwd=ROOT, check=True)
TEMP.mkdir(parents=True, exist_ok=True)
code = TEMP / "code.txt"
code.unlink(missing_ok=True)
relay = subprocess.Popen(
    [ROOT / "target" / "debug" / f"relay{EXE}"], env={**os.environ, "HEXAEON_RELAY_LISTEN": f"127.0.0.1:{RELAY}"}
)
threading.Thread(target=proxy, daemon=True).start()
time.sleep(1)
try:
    host = play(
        "hote",
        RELAY,
        f"clique 15,42; attend 3; photo duo-partie; clique 32,50.5; dit-le-code {code}; joueurs 2; attend 1; photo duo-salon; "
        f"tape Entree; empreinte 40; tape F4; clicdroit 70,30; empreinte 200; clicdroit 30,60; {HUNT}{TRADE}empreinte {END}; photo duo-hote; attend 2",
    )
    # Une fenêtre qui s'ouvre par-dessus l'autre lui ferait perdre un clic.
    while not code.exists() and host.poll() is None:
        time.sleep(0.1)
    guest = play(
        "invite",
        PROXY,
        f"clique 15,53; attend 0.4; lit-le-code {code}; tape Entree; joueurs 2; attend 1; photo duo-invite-salon; "
        f"empreinte 40; tape F4; clicdroit 35,35; empreinte 120; attend 2; photo duo-coupure; {SCOUT}{TRADE}empreinte {END}; photo duo-invite; attend 2",
    )
    time.sleep(CUT_AT)
    cut()
    outs = [p.communicate(timeout=60 + END / 20)[0] for p in (host, guest)]
finally:
    relay.kill()
marks = [re.findall(r"empreinte au pas (\d+) : (\w+), écart signalé : (\w+)", out) for out in outs]
for who, out, mark in zip(("hôte", "invité"), outs, marks):
    print(who, *(l for l in out.splitlines() if "allocator" not in l), sep="\n  ")
# Le relais compare les deux parties toutes les deux secondes : chacune doit arriver au bout sans qu'il ait rien trouvé.
fine = all(mark and int(mark[-1][0]) >= END and all(m[2] == "false" for m in mark) for mark in marks)
print("les deux parties sont les mêmes" if fine else "ÉCHEC")
sys.exit(not fine)

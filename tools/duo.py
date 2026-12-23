"""Deux vrais jeux dans la même partie, par un vrai relais, avec une coupure chez l'invité : `python tools/duo.py`.

Les deux doivent finir sur la même empreinte. Les photos vont dans captures/.
"""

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
CUT_AT, CUT_FOR = 9.0, 4.0
TEMP = ROOT / "captures" / "duo"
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
    home.mkdir(parents=True, exist_ok=True)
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
        f"clique 15,53; attend 0.4; photo duo-multi; clique 20,56; dit-le-code {code}; joueurs 2; attend 1; photo duo-salon; "
        "tape Entree; empreinte 40; touche a; clicdroit 70,30; empreinte 200; clicdroit 30,60; empreinte 400; photo duo-hote; attend 2",
    )
    guest = play(
        "invite",
        PROXY,
        f"clique 15,53; attend 0.4; clique 14,65.5; lit-le-code {code}; tape Entree; joueurs 2; attend 1; photo duo-invite-salon; "
        "empreinte 40; touche a; clicdroit 35,35; empreinte 120; attend 2; photo duo-coupure; empreinte 400; photo duo-invite; attend 2",
    )
    while not code.exists():
        time.sleep(0.1)
    time.sleep(CUT_AT)
    cut()
    outs = [p.communicate(timeout=90)[0] for p in (host, guest)]
finally:
    relay.kill()
marks = [re.findall(r"empreinte au pas (\d+) : (\w+), écart signalé : (\w+)", out) for out in outs]
for who, out, mark in zip(("hôte", "invité"), outs, marks):
    print(who, *(l for l in out.splitlines() if "allocator" not in l), sep="\n  ")
common = dict(m[:2] for m in marks[0]).items() & dict(m[:2] for m in marks[1]).items()
print("empreintes communes :", sorted(common))
sys.exit(not common or any(m[2] == "true" for mark in marks for m in mark))

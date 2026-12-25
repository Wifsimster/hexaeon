"""Monte la bande-annonce : les plans de captures/ (voir tournage.sh), les textes, la musique et les bruits du jeu.

`python tools/film/montage.py sortie.mp4 [--planche]`. Il faut ffmpeg, numpy et pillow, et les sons du jeu :
`cargo test --release -p hexaeon sons -- --ignored`.

Tout est compté en temps de la musique, 66 à la minute : les plans se coupent dessus.
"""

import subprocess
import sys
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
SHOTS, SOUNDS = ROOT / "captures", ROOT / "target/atelier/sons"
W, H, FPS, RATE = 1920, 1080, 30, 44100
BEAT = 60 / 66
INK, SUN = (255, 250, 240), (255, 176, 88)

# Le plan, combien de temps il dure, sa première image, son texte, et où : à gauche, ou au milieu quand l'interface est là.
PLAN = [
    ("ep1", 1, 0, "Âge de pierre", "age"),
    ("ep2", 1, 0, "Bronze et fer", "age"),
    ("ep3", 1, 0, "Âge médiéval", "age"),
    ("ep4", 1, 0, "Âge industriel", "age"),
    ("ep5", 1, 0, "Âge atomique", "age"),
    ("ep6", 1, 0, "Âge stellaire", "age"),
    ("ile", 4, 0, "", "titre"),
    ("vieb", 3, 0, "Bâtis où tu veux.", "gauche"),
    ("t-prairie", 1, 6, "La prairie", "terrain"),
    ("t-foret", 1, 6, "La forêt", "terrain"),
    ("t-marais", 1, 6, "Le marais", "terrain"),
    ("t-montagne", 1, 6, "La montagne", "terrain"),
    ("t-volcan", 1, 6, "Le volcan", "terrain"),
    ("chasse", 2, 0, "Chasse.", "gauche"),
    ("car3", 3, 20, "Commerce.", "gauche"),
    ("ete", 2, 45, "Et prépare-toi…", "gauche"),
    ("hiver", 3, 0, "L’hiver revient chaque année.", "gauche"),
    ("feu", 3, 55, "L’île a son caractère.", "gauche"),
    ("bata", 3, 10, "Défends ton foyer.", "gauche"),
    ("batb", 2, 20, "Ou prends celui d’en face.", "gauche"),
    ("ui", 2, 0, "Seul, ou de 2 à 4 joueurs", "milieu"),
    ("frise", 2, 0, "Six époques à traverser", "milieu"),
    ("etoile", 4, 0, "Jusqu’où iras-tu ?", "gauche"),
    ("etoile", 6, 109, "", "fin"),
]
BEATS = sum(p[1] for p in PLAN)
# La mélodie entre dès le titre, et sa dernière note tombe sur le carton de fin.
SONG_FROM = 12


def at(beat):
    return round(beat * BEAT * FPS)


def font(size, weight=800, width=100):
    f = ImageFont.truetype(str(ROOT / "crates/client/assets/fonts/Saira.ttf"), size)
    f.set_variation_by_axes([weight, width])
    return f


def words(layer, place, text, f, ink=INK, anchor="ls"):
    """Un texte et son ombre, pour qu'il se lise sur la neige comme sur la lave."""
    shade = Image.new("RGBA", layer.size)
    ImageDraw.Draw(shade).text((place[0], place[1] + 4), text, font=f, fill=(8, 12, 20, 210), anchor=anchor)
    for blur in (22, 7):
        layer.alpha_composite(shade.filter(ImageFilter.GaussianBlur(blur)))
    ImageDraw.Draw(layer).text(place, text, font=f, fill=ink, anchor=anchor)


def blank():
    return Image.new("RGBA", (W, H))


def caption(kind, text, rank):
    """Ce qui s'écrit sur un plan : les couches, et l'instant, en temps, où chacune arrive."""
    if kind == "titre":
        name, line = blank(), blank()
        words(name, (W / 2, 560), "HEXAEON", font(250, 900, 112), anchor="ms")
        words(line, (W / 2, 660), "Six époques. Une île. Du silex aux étoiles.", font(58, 600), anchor="ms")
        return [(name, 0.0), (line, 1.0)]
    if kind == "fin":
        name, line, get, where = blank(), blank(), blank(), blank()
        icon = Image.open(ROOT / "docs/icon.png").convert("RGBA").resize((190, 190), Image.LANCZOS)
        name.alpha_composite(icon, ((W - 190) // 2, 190))
        words(name, (W / 2, 575), "HEXAEON", font(200, 900, 112), anchor="ms")
        words(line, (W / 2, 665), "Un jeu de stratégie en temps réel", font(54, 600), anchor="ms")
        words(get, (W / 2, 800), "À télécharger pour Windows", font(62, 800), SUN, "ms")
        words(where, (W / 2, 872), "github.com/Wifsimster/hexaeon", font(46, 600), anchor="ms")
        return [(name, 0.5), (line, 1.0), (get, 2.0), (where, 2.0)]
    layer = blank()
    if kind == "milieu":
        words(layer, (W / 2, 985), text, font(80), anchor="ms")
        return [(layer, 0.0)]
    words(layer, (110, 900), text, font(112))
    if kind == "terrain":
        words(layer, (114, 962), "À chaque sol ses bâtiments", font(46, 600))
    if kind == "age":
        draw = ImageDraw.Draw(layer)
        for k in range(6):
            draw.rounded_rectangle((114 + k * 92, 936, 114 + k * 92 + 78, 946), 5, fill=SUN if k <= rank else (255, 250, 240, 110))
    return [(layer, 0.0)]


def shade(kind):
    """Le bas s'assombrit sous le texte ; tout s'assombrit derrière un carton."""
    y = np.linspace(0, 1, H)[:, None, None]
    if kind == "titre":
        return np.full((H, 1, 1), 0.72)
    if kind == "fin":
        return np.full((H, 1, 1), 0.34)
    if kind == "milieu":
        return np.ones((H, 1, 1))
    return 1 - 0.5 * np.clip((y - 0.6) / 0.4, 0, 1) ** 1.2


def frames():
    beat = 0
    for rank, (shot, long, first, text, kind) in enumerate(PLAN):
        start, end = at(beat), at(beat + long)
        layers = [(np.asarray(layer, np.float32), when) for layer, when in caption(kind, text, rank)]
        layers = [(l[..., :3], l[..., 3:] / 255, when) for l, when in layers]
        dark = shade(kind)
        files = sorted(f for f in SHOTS.glob(f"{shot}-*.png") if f.stem[len(shot) + 1 :].isdigit())
        for k in range(start, end):
            image = np.asarray(Image.open(files[min(first + k - start, len(files) - 1)]).convert("RGB"), np.float32)
            now = (k - start) / FPS / BEAT
            if kind == "fin":
                image = image * (1 - (1 - dark) * min(now / 0.8, 1))
            else:
                image = image * dark
            for ink, alpha, when in layers:
                # Le tout premier texte est là dès la première image : c'est aussi la vignette.
                part = 1.0 if kind in ("age", "terrain") else np.clip((now - when) / 0.22, 0, 1)
                if part <= 0:
                    continue
                part = 1 - (1 - part) ** 3
                rise = round(26 * (1 - part))
                ink, alpha = (np.roll(ink, rise, 0), np.roll(alpha, rise, 0)) if rise else (ink, alpha)
                image = image * (1 - alpha * part) + ink * alpha * part
            left = at(BEATS) - k
            yield k, (image * min(left / 18, 1)).clip(0, 255).astype(np.uint8)
        beat += long


def sound(name):
    with wave.open(str(SOUNDS / f"{name}.wav")) as w:
        assert w.getframerate() == RATE
        data = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
        return data.reshape(-1, w.getnchannels()) * np.ones((1, 2), np.float32)


def score():
    """L'air du jeu, et ses propres bruits sur les images qui les appellent."""
    total = int(at(BEATS) / FPS * RATE)
    mix = np.zeros((total, 2), np.float32)

    def put(name, beat, loud, pan=0.0, long=None, fade=0.3):
        data = sound(name)
        if long:
            data = data[: int(long * BEAT * RATE)].copy()
            n = min(int(fade * RATE), len(data) // 2)
            data[:n] *= np.linspace(0, 1, n)[:, None]
            data[-n:] *= np.linspace(1, 0, n)[:, None]
        i = int(beat * BEAT * RATE)
        data = data[: total - i] * loud * np.array([1 - max(pan, 0), 1 + min(pan, 0)], np.float32)
        mix[i : i + len(data)] += data

    song = sound("Song-Some-0---0--0")[int(SONG_FROM * BEAT * RATE) :][:total] * 1.5
    song[:2000] *= np.linspace(0, 1, 2000)[:, None]
    mix[: len(song)] += song
    for k in range(1, 6):
        put(f"Noise-Placed--{k % 3}", k, 0.9)
        put("Noise-Idea--0", k, 0.22 + 0.03 * k)
    put("Noise-Epoch--0", 6, 0.8)
    put("Sea-0", 6, 0.3, long=4, fade=0.8)
    for k, beat in enumerate([10.25, 10.75, 11.25, 11.5, 12.0, 12.5]):
        put(f"Craft-Mallet--{k % 5}", beat, 0.55, (-0.4, 0.3)[k % 2])
    for k in range(13, 18):
        put(f"Noise-Placed--{k % 3}", k, 0.7)
    put("Craft-Bow--1", 18.5, 0.9, 0.2)
    put("Craft-Bow--2", 19.3, 0.8, -0.2)
    put("Noise-Coin--0", 21.0, 0.6)
    put("Noise-Coin--1", 22.2, 0.5)
    put("Noise-Season--0", 25, 0.7)
    put("Frost-0", 24.6, 0.8, long=3.8, fade=0.6)
    put("Noise-Rumble--0", 28, 1.0, long=4, fade=0.4)
    put("Noise-Blast--0", 28.6, 0.8, -0.3)
    put("Noise-Blast--1", 30.1, 0.8, 0.2)
    put("Noise-Alert--0", 31, 0.6)
    for k in range(20):
        put(f"Noise-Hit--{k % 4}", 31.5 + k * 0.23, 0.5, (-0.5, 0.1, 0.5)[k % 3])
    put("Noise-Click--0", 36, 0.7)
    put("Noise-Click--1", 38, 0.7)
    put("Noise-Epoch--0", 40, 0.7)
    put("Sea-0", 43, 0.25, long=7, fade=1.5)
    mix = np.tanh(mix * 1.25)
    n = int(1.6 * RATE)
    mix[-n:] *= np.linspace(1, 0, n)[:, None] ** 1.5
    return mix


def main():
    out = Path(sys.argv[1])
    if "--planche" in sys.argv:
        # Une image par plan, prise aux deux tiers.
        beats = np.cumsum([0] + [p[1] for p in PLAN])
        wanted = {at(a + (b - a) * 0.7) for a, b in zip(beats, beats[1:])}
        kept = [Image.fromarray(f).resize((640, 360)) for k, f in frames() if k in wanted]
        sheet = Image.new("RGB", (640 * 4, 360 * -(-len(kept) // 4)))
        for k, image in enumerate(kept):
            sheet.paste(image, (k % 4 * 640, k // 4 * 360))
        return sheet.save(out, quality=88)
    track = out.with_suffix(".wav")
    with wave.open(str(track), "wb") as w:
        w.setnchannels(2), w.setsampwidth(2), w.setframerate(RATE)
        w.writeframes((score() * 32000).astype(np.int16).tobytes())
    # Ce que X demande : H.264, 4:2:0, 30 images par seconde, AAC, et l'index au début du fichier.
    ask = f"-y -v error -f rawvideo -pix_fmt rgb24 -s {W}x{H} -r {FPS} -i - -i".split() + [str(track)]
    ask += ["-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-af", "loudnorm=I=-15:TP=-1.5:LRA=11"]
    ask += "-c:v libx264 -preset slow -crf 17 -maxrate 18M -bufsize 30M -profile:v high -g 60".split()
    ask += "-colorspace bt709 -color_primaries bt709 -color_trc bt709".split()
    ask += "-c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart".split()
    pipe = subprocess.Popen(["ffmpeg", *ask, str(out)], stdin=subprocess.PIPE)
    for _, frame in frames():
        pipe.stdin.write(frame.tobytes())
    pipe.stdin.close()
    if pipe.wait():
        sys.exit("ffmpeg a échoué")
    track.unlink()


main()

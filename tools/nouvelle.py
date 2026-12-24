"""L'image ou le petit film d'une nouveauté : `python tools/nouvelle.py nom captures/a-*.png [--pas 4] [--ms 120] [--retour] [--fondu]`.

Tout est recadré en 960 × 540 et rangé dans crates/client/news/, d'où le jeu le montre après une mise à jour (`news.rs`).
`--pas` ne garde qu'une image sur tant, `--retour` rejoue à l'envers pour boucler sans saut, `--fondu` fond une vue dans la
suivante. Un film tient sous deux méga-octets et demi.
"""

import argparse
import glob
from pathlib import Path

from PIL import Image, ImageOps, ImageSequence

SIZE = (960, 540)
MOST = 2_500_000

ask = argparse.ArgumentParser()
ask.add_argument("name")
ask.add_argument("sources", nargs="+")
ask.add_argument("--pas", type=int, default=1)
ask.add_argument("--ms", type=int, default=120)
ask.add_argument("--retour", action="store_true")
ask.add_argument("--fondu", action="store_true")
ask.add_argument("--qualite", type=int, default=0)
ask = ask.parse_args()

files = [f for s in ask.sources for f in sorted(glob.glob(s))]
views, times = [], []
for v in (v for f in files for v in ImageSequence.Iterator(Image.open(f))):
    views.append(ImageOps.fit(v.convert("RGB"), SIZE, Image.LANCZOS))
    times.append(int(v.info.get("duration") or ask.ms))
views = views[:: ask.pas]
# Un film déjà monté garde son rythme.
made = len(files) == 1 and len(views) > 1
times = times if made else [ask.ms] * len(views)
if ask.fondu:
    held, views, times = views, [], []
    for a, b in zip(held, held[1:] + held[:1]):
        views += [a] + [Image.blend(a, b, k / 6) for k in range(1, 6)]
        times += [ask.ms] + [70] * 5
elif len(views) > 1 and not made:
    if ask.retour:
        views += views[-2:0:-1]
        times = [ask.ms] * len(views)
    else:
        # On s'arrête un instant sur la première et sur la dernière.
        times[0], times[-1] = 700, 1500

out = Path(__file__).resolve().parent.parent / "crates/client/news" / f"{ask.name}.webp"
out.parent.mkdir(exist_ok=True)
if len(views) == 1:
    views[0].save(out, quality=ask.qualite or 84, method=6)
else:
    quality = ask.qualite or 58
    while True:
        views[0].save(out, save_all=True, append_images=views[1:], duration=times, loop=0, quality=quality, method=6)
        if out.stat().st_size < MOST or quality < 30:
            break
        quality -= 8
print(f"{out.name} : {len(views)} image(s), {out.stat().st_size // 1024} Ko")

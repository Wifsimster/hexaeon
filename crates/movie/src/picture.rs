//! D'une image de l'écran à celle du film : réduite, puis dite en clarté et en couleur comme le veut H.264.

/// Une taille en points : largeur, hauteur.
pub type Size = (u32, u32);

/// Réduit une image RGBA à cette taille et la rend en NV12 : la clarté de chaque point, puis la couleur, une fois sur deux.
///
/// Chaque point est la moyenne de ce qu'il recouvre : rien ne scintille, même en partant d'un écran 4K.
pub fn shrink(rgba: &[u8], from: Size, to: Size) -> Vec<u8> {
    let (w, h) = (to.0 as usize, to.1 as usize);
    assert!(w.is_multiple_of(2) && h.is_multiple_of(2) && rgba.len() == from.0 as usize * from.1 as usize * 4);
    let (across, down) = (spans(from.0, to.0), spans(from.1, to.1));
    let row = from.0 as usize * 4;
    let mut out = vec![0; w * h * 3 / 2];
    let (light, color) = out.split_at_mut(w * h);
    // Deux lignes à la fois : elles partagent leur couleur.
    let pairs = light.chunks_exact_mut(w * 2).zip(color.chunks_exact_mut(w)).zip(down.chunks_exact(2));
    let mut lines = [vec![[0.0f32; 3]; w], vec![[0.0f32; 3]; w]];
    for ((light, color), down) in pairs {
        for ((line, ys), light) in lines.iter_mut().zip(down).zip(light.chunks_exact_mut(w)) {
            line.fill([0.0; 3]);
            for (y, share) in ys.iter() {
                let source = &rgba[y * row..(y + 1) * row];
                for (sum, xs) in line.iter_mut().zip(&across) {
                    for (x, part) in xs.iter() {
                        let p = &source[x * 4..x * 4 + 3];
                        sum.iter_mut().zip(p).for_each(|(sum, v)| *sum += f32::from(*v) * part * share);
                    }
                }
            }
            light.iter_mut().zip(line).for_each(|(out, c)| *out = (16.5 + 219.0 / 255.0 * luma(c)) as u8);
        }
        for (k, out) in color.chunks_exact_mut(2).enumerate() {
            let four = [lines[0][k * 2], lines[0][k * 2 + 1], lines[1][k * 2], lines[1][k * 2 + 1]];
            let [r, g, b] = std::array::from_fn(|c| four.iter().map(|p| p[c]).sum::<f32>() / 4.0);
            let y = luma(&[r, g, b]);
            // BT.709, comme tout ce qui est en haute définition.
            out[0] = (128.5 + 224.0 / 255.0 * (b - y) / 1.8556) as u8;
            out[1] = (128.5 + 224.0 / 255.0 * (r - y) / 1.5748) as u8;
        }
    }
    out
}

fn luma([r, g, b]: &[f32; 3]) -> f32 {
    0.2126 * r + 0.7152 * g + 0.0722 * b
}

/// Ce que recouvre un point du film : le premier point de l'écran, puis la part de chacun.
struct Span(usize, Vec<f32>);

impl Span {
    fn iter(&self) -> impl Iterator<Item = (usize, f32)> {
        self.1.iter().enumerate().map(|(k, part)| (self.0 + k, *part))
    }
}

fn spans(from: u32, to: u32) -> Vec<Span> {
    let step = from as f32 / to as f32;
    let one = |k: u32| {
        let (a, b) = (k as f32 * step, (k + 1) as f32 * step);
        let (first, last) = (a as usize, (b.ceil() as usize).clamp(a as usize + 1, from as usize));
        let shares: Vec<f32> = (first..last).map(|x| (b.min(x as f32 + 1.0) - a.max(x as f32)).max(0.0)).collect();
        let sum: f32 = shares.iter().sum();
        Span(first, shares.into_iter().map(|s| s / sum).collect())
    };
    (0..to).map(one).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn flat(size: Size, color: [u8; 3]) -> Vec<u8> {
        [color[0], color[1], color[2], 255].repeat((size.0 * size.1) as usize)
    }

    #[test]
    fn plain_colors_keep_their_value_whatever_the_size() {
        for (color, want) in [([0, 0, 0], [16, 128, 128]), ([255, 255, 255], [235, 128, 128]), ([255, 0, 0], [63, 102, 240])] {
            for from in [(64, 36), (101, 57), (33, 20)] {
                let out = shrink(&flat(from, color), from, (32, 18));
                assert_eq!(out.len(), 32 * 18 * 3 / 2);
                assert!(out[..32 * 18].iter().all(|v| v.abs_diff(want[0]) <= 1), "{color:?} {}", out[0]);
                let mut colors = out[32 * 18..].chunks_exact(2);
                assert!(colors.all(|c| c[0].abs_diff(want[1]) <= 1 && c[1].abs_diff(want[2]) <= 1), "{color:?}");
            }
        }
    }

    #[test]
    fn a_shrunk_picture_is_the_mean_of_what_it_covers() {
        // Un damier d'un point : réduit de moitié, il est gris partout.
        let (w, h) = (64, 32);
        let board: Vec<u8> = (0..w * h).flat_map(|k| [if (k % w + k / w) % 2 == 0 { 0 } else { 255 }; 4]).collect();
        let out = shrink(&board, (w, h), (w / 2, h / 2));
        assert!(out[..(w * h / 4) as usize].iter().all(|v| v.abs_diff(126) <= 1), "{}", out[0]);
    }
}

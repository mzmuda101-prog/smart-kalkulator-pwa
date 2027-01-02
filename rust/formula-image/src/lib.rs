// Silnik obróbki zdjęć wzorów matematycznych w Rust (jedyne źródło prawdy dla operacji na pikselach;
// js/formula-image.js jest cienkim łącznikiem WASM + drobnymi funkcjami nieobrazowymi).
//
// Struktura pliku (przyjazna do nauki Rusta):
//   1. Funkcje pomocnicze zaokrągleń i arytmetyki stałoprzecinkowej.
//   2. Czysta, w 100% bezpieczna logika Rust (działa na zwykłych wycinkach `&[u8]`,
//      można ją testować lokalnie przez `cargo test` bez przeglądarki).
//   3. Cienka warstwa ABI dla WebAssembly (`mod wasm_abi`) na samym dole — jedyne miejsce,
//      które wymienia wskaźniki z JavaScriptem.

use std::f64::consts::PI;

/// Prostokąt w pikselach obrazu (odpowiednik `{ x, y, w, h }` w JS).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}

/// Wynik prostowania obrazu (`deskew`).
pub struct DeskewResult {
    pub angle: f64,
    pub width: usize,
    pub height: usize,
    /// Puste gdy `angle == 0.0` (obraz wejściowy zostaje bez zmian — bez zbędnego kopiowania).
    pub data: Vec<u8>,
}

const GAP_K: f64 = 0.6;
const COMMA_K: f64 = 0.35;
const ROW_K: f64 = 0.05;
/// `frame_without_flat`: pół okna domknięcia (kreska do ok. 30 px w oknie stuknięcia) i kontrast, od którego piksel jest pismem.
const FLAT_R: usize = 15;
const FLAT_MIN: u8 = 32;
/// Papier po wybieleniu: na równo oświetlonej karcie co najmniej 241, w cieniu grzbietu książki poniżej 225 (zdjęcia 2026-12-23).
const PAPER_MIN: u8 = 232;

// ─────────────────────────────────────────────────────────────────────────────
// 1. Pomocnicze zaokrąglenia i szybka jasność (zgodność 1:1 z JS)
// ─────────────────────────────────────────────────────────────────────────────

/// Odpowiednik `Math.round(x)` z JavaScriptu (`floor(x + 0.5)`).
#[inline(always)]
fn js_round(x: f64) -> f64 {
    (x + 0.5).floor()
}

/// Odpowiednik zapisu `float` do `Uint8ClampedArray` w JS:
/// zaokrąglenie do najbliższej parzystej (round-half-to-even) i przycięcie do `0..=255`.
#[inline(always)]
fn clamp_u8(v: f64) -> u8 {
    if !v.is_finite() || v <= 0.0 {
        0
    } else if v >= 255.0 {
        255
    } else {
        v.round_ties_even() as u8
    }
}

/// Szybki odpowiednik `clamp_u8` dla `f32` (używany w gorącej pętli `whiten_background`).
#[inline(always)]
fn clamp_u8_f32(v: f32) -> u8 {
    if v <= 0.0 {
        0
    } else if v >= 255.0 {
        255
    } else {
        v.round_ties_even() as u8
    }
}

/// Ładuje 16 kolejnych bajtów do rejestru WASM SIMD128 (bezpieczny Rust; LLVM zwija to do jednego `v128.load`).
#[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
#[inline(always)]
fn load_u8x16(s: &[u8]) -> core::arch::wasm32::v128 {
    let lo = u64::from_le_bytes([s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7]]);
    let hi = u64::from_le_bytes([s[8], s[9], s[10], s[11], s[12], s[13], s[14], s[15]]);
    core::arch::wasm32::u64x2(lo, hi)
}

/// Dokładna jasność BT.601 przeskalowana ×1000 jako liczba całkowita `0..=255_000`.
/// Dzięki temu unikamy milionów konwersji `u8 -> f64` i nie musimy alokować `Vec<f64>`.
#[inline(always)]
fn luma_x1000(r: u8, g: u8, b: u8) -> u32 {
    (r as u32) * 299 + (g as u32) * 587 + (b as u32) * 114
}

/// Jasność `0..=255` zaokrąglona w czystej arytmetyce całkowitej (kompilator zamienia `/ 1000`
/// na pojedyncze mnożenie i przesunięcie bitowe).
#[inline(always)]
fn luma_round_u8(r: u8, g: u8, b: u8) -> usize {
    ((luma_x1000(r, g, b) + 500) / 1000) as usize
}

/// Wyznacza próg jasności ×1000 odpowiadający `stretched(img) < limit` BEZ alokowania tablicy `Vec<f64>`.
/// Matematycznie: `(v - lo) / (hi - lo) * 255 < limit`  <=>  `v_x1000 < ceil(lo + (limit / 255) * (hi - lo))`.
fn stretched_threshold_x1000(data: &[u8], limit: f64) -> u32 {
    let mut lo = u32::MAX;
    let mut hi = 0_u32;
    for px in data.chunks_exact(4) {
        let v = luma_x1000(px[0], px[1], px[2]);
        if v < lo { lo = v; }
        if v > hi { hi = v; }
    }
    let thr_f = if hi > lo {
        (lo as f64) + (limit / 255.0) * ((hi - lo) as f64)
    } else {
        limit * 1000.0
    };
    thr_f.ceil().max(0.0) as u32
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Czysta logika przetwarzania obrazu (zero `unsafe`)
// ─────────────────────────────────────────────────────────────────────────────

/// Rdzeń `whiten_background`: wykonuje kroki 1–4 w miejscu na `buf` i zwraca opcjonalną tablicę LUT
/// rozciągnięcia kontrastu (krok 5), którą złączony potok może wpleść w przebieg `clean_paper`.
fn whiten_background_core(buf: &mut [u8], w: usize, h: usize) -> Option<[u8; 256]> {
    let n = w * h;
    if n == 0 {
        return None;
    }
    let d_len = n * 4;
    let d = &mut buf[..d_len];

    // 1) Histogram jasności — detekcja ciemnego motywu (zrzut ekranu z białym pismem).
    let mut lh = [0_u32; 256];
    for px in d.chunks_exact(4) {
        lh[luma_round_u8(px[0], px[1], px[2])] += 1;
    }
    let nf = n as f64;
    let q = |f: f64| -> i32 {
        let thr = nf * f;
        let mut v: usize = 0;
        let mut acc: u32 = 0;
        while v < 255 && ((acc + lh[v]) as f64) < thr {
            acc += lh[v];
            v += 1;
        }
        v as i32
    };
    let med = q(0.5);
    let p75 = q(0.75);
    let p1 = q(0.01);
    let p99 = q(0.99);

    // Dla ciemnego motywu robimy negatyw w miejscu — bez kopiowania 4 MB!
    if med < 110 && p75 < 130 && (p99 - med) > (med - p1) {
        for px in d.chunks_exact_mut(4) {
            px[0] = 255 - px[0];
            px[1] = 255 - px[1];
            px[2] = 255 - px[2];
        }
    }

    // 2) Kafelki 90. centyla dla każdego z 3 kanałów RGB (jedno przejście po pikselach).
    let b_size = ((w.min(h) as f64 / 3.0) + 0.5).floor().max(8.0) as usize;
    let bw = w.div_ceil(b_size);
    let bh = h.div_ceil(b_size);
    let step = (b_size / 24).max(1);

    let tiles_len = bw * bh;
    let mut tile = [
        vec![0.0_f32; tiles_len],
        vec![0.0_f32; tiles_len],
        vec![0.0_f32; tiles_len],
    ];
    let mut hist = [[0_u32; 256]; 3];

    for by in 0..bh {
        let y_start = by * b_size;
        let y_end = ((by + 1) * b_size).min(h);
        for bx in 0..bw {
            let x_start = bx * b_size;
            let x_end = ((bx + 1) * b_size).min(w);
            hist[0].fill(0);
            hist[1].fill(0);
            hist[2].fill(0);
            let mut cnt: u32 = 0;
            let mut y = y_start;
            while y < y_end {
                let row = y * w;
                let mut x = x_start;
                while x < x_end {
                    let o = (row + x) * 4;
                    hist[0][d[o] as usize] += 1;
                    hist[1][d[o + 1] as usize] += 1;
                    hist[2][d[o + 2] as usize] += 1;
                    cnt += 1;
                    x += step;
                }
                y += step;
            }
            let thr = (cnt as f64) * 0.1;
            let tidx = by * bw + bx;
            for c in 0..3 {
                let mut k: usize = 255;
                let mut acc: u32 = 0;
                while k > 0 && ((acc + hist[c][k]) as f64) < thr {
                    acc += hist[c][k];
                    k -= 1;
                }
                tile[c][tidx] = k as f32;
            }
        }
    }

    // 3) Kafelek zalany ciemnym tuszem bierze najjaśniejszego sąsiada (wspólnie dla RGB).
    let mut bg = [
        vec![0.0_f32; tiles_len],
        vec![0.0_f32; tiles_len],
        vec![0.0_f32; tiles_len],
    ];
    let tluma = |idx: usize| -> f64 {
        0.299 * (tile[0][idx] as f64)
            + 0.587 * (tile[1][idx] as f64)
            + 0.114 * (tile[2][idx] as f64)
    };
    for i in 0..tiles_len {
        let mut src_idx = i;
        let base_l = tluma(i);
        if base_l < 55.0 {
            let bx = (i % bw) as i32;
            let by = (i / bw) as i32;
            let mut best_l = base_l;
            for dy in -1..=1 {
                let ny = by + dy;
                if ny < 0 || ny >= bh as i32 { continue; }
                for dx in -1..=1 {
                    let nx = bx + dx;
                    if nx < 0 || nx >= bw as i32 { continue; }
                    let j = (ny as usize) * bw + (nx as usize);
                    let l = tluma(j);
                    if l > best_l {
                        best_l = l;
                        src_idx = j;
                    }
                }
            }
        }
        for c in 0..3 {
            bg[c][i] = tile[c][src_idx].max(32.0);
        }
    }

    // 4) Interpolacja dwuliniowa tła + dzielenie piksela przez tło.
    // Kluczowa optymalizacja: w obrębie jednego kafelka w poziomie tło zmienia się liniowo z `x`,
    // więc dzielimy szerokość `w` na kilka spójnych przedziałów (dla 1200 px to tylko ~4 przedziały!)
    // i w wewnętrznej pętli nie robimy żadnych odczytów z `bg` ani obliczeń `floor/clamp`.
    let inv_b = 1.0_f64 / (b_size as f64);
    let max_x0 = bw.saturating_sub(2);
    let max_y0 = bh.saturating_sub(2);

    // Przedziały stałego `(x0, x1)` wzdłuż osi X: `(x_start, x_end, x0, x1, ax_start, ax_step)`
    let mut x_runs: Vec<(usize, usize, usize, usize, f32, f32)> = Vec::with_capacity(bw + 2);
    {
        let mut x = 0_usize;
        while x < w {
            let fx = ((x as f64) * inv_b - 0.5).clamp(0.0, (bw - 1) as f64);
            let x0 = (fx.floor() as usize).min(max_x0);
            let x1 = (x0 + 1).min(bw - 1);
            let ax0 = (fx - (x0 as f64)) as f32;
            let start = x;
            let mut end = x + 1;
            let mut step_ax = 0.0_f32;
            while end < w {
                let fx2 = ((end as f64) * inv_b - 0.5).clamp(0.0, (bw - 1) as f64);
                let nx0 = (fx2.floor() as usize).min(max_x0);
                let nx1 = (nx0 + 1).min(bw - 1);
                if nx0 != x0 || nx1 != x1 {
                    break;
                }
                if end == start + 1 {
                    step_ax = ((fx2 - (x0 as f64)) as f32) - ax0;
                } else {
                    // Sprawdź, czy `fx2` nie dobiło do granicy clamp (wtedy step spada do 0)
                    let cur_step = ((fx2 - (x0 as f64)) as f32) - (ax0 + step_ax * ((end - start - 1) as f32));
                    if (cur_step - step_ax).abs() > 1e-4 {
                        break;
                    }
                }
                end += 1;
            }
            x_runs.push((start, end, x0, x1, ax0, step_ax));
            x = end;
        }
    }

    let (bg0, bg1, bg2) = (&bg[0], &bg[1], &bg[2]);
    let mut final_hist = [0_u32; 256];

    for y in 0..h {
        let fy = ((y as f64) * inv_b - 0.5).clamp(0.0, (bh - 1) as f64);
        let y0 = (fy.floor() as usize).min(max_y0);
        let y1 = (y0 + 1).min(bh - 1);
        let ay = (fy - (y0 as f64)) as f32;
        let one_my = 1.0_f32 - ay;
        let row0 = y0 * bw;
        let row1 = y1 * bw;

        let row_off = y * w * 4;
        let row_slice = &mut d[row_off..row_off + w * 4];

        for &(xs, xe, x0, x1, ax0, ax_step) in &x_runs {
            let r_l = bg0[row0 + x0] * one_my + bg0[row1 + x0] * ay;
            let r_r = bg0[row0 + x1] * one_my + bg0[row1 + x1] * ay;
            let g_l = bg1[row0 + x0] * one_my + bg1[row1 + x0] * ay;
            let g_r = bg1[row0 + x1] * one_my + bg1[row1 + x1] * ay;
            let b_l = bg2[row0 + x0] * one_my + bg2[row1 + x0] * ay;
            let b_r = bg2[row0 + x1] * one_my + bg2[row1 + x1] * ay;

            let dr = r_r - r_l;
            let dg = g_r - g_l;
            let db = b_r - b_l;

            let br_init = r_l + ax0 * dr;
            let bg_init = g_l + ax0 * dg;
            let bb_init = b_l + ax0 * db;
            let step_r = ax_step * dr;
            let step_g = ax_step * dg;
            let step_b = ax_step * db;

            let p_slice = &mut row_slice[xs * 4..xe * 4];

            if step_r == 0.0 && step_g == 0.0 && step_b == 0.0 {
                // Stałe tło na całym odcinku (brzegi obrazu lub jednolita kartka):
                // dzielenie wykonujemy RAZ przed pętlą zamiast na każdym pikselu!
                let sr = 255.0_f32 / br_init;
                let sg = 255.0_f32 / bg_init;
                let sb = 255.0_f32 / bb_init;
                #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
                {
                    use core::arch::wasm32::*;
                    let v_255 = f32x4_splat(255.0);
                    let v_scale = f32x4(sr, sg, sb, 0.0);
                    for px in p_slice.chunks_exact_mut(4) {
                        // px >= 0 i v_scale > 0, więc iloczyn >= 0 — wystarczy górne przycięcie do 255.
                        let v_px = f32x4(px[0] as f32, px[1] as f32, px[2] as f32, 0.0);
                        let v_i32 = i32x4_trunc_sat_f32x4(f32x4_nearest(f32x4_pmin(f32x4_mul(v_px, v_scale), v_255)));
                        let nr = i32x4_extract_lane::<0>(v_i32) as u8;
                        let ng = i32x4_extract_lane::<1>(v_i32) as u8;
                        let nb = i32x4_extract_lane::<2>(v_i32) as u8;
                        px[0] = nr;
                        px[1] = ng;
                        px[2] = nb;
                        final_hist[luma_round_u8(nr, ng, nb)] += 1;
                    }
                }
                #[cfg(not(all(target_arch = "wasm32", target_feature = "simd128")))]
                for px in p_slice.chunks_exact_mut(4) {
                    let nr = clamp_u8_f32((px[0] as f32) * sr);
                    let ng = clamp_u8_f32((px[1] as f32) * sg);
                    let nb = clamp_u8_f32((px[2] as f32) * sb);
                    px[0] = nr;
                    px[1] = ng;
                    px[2] = nb;
                    final_hist[luma_round_u8(nr, ng, nb)] += 1;
                }
            } else {
                #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
                {
                    use core::arch::wasm32::*;
                    let v_255 = f32x4_splat(255.0);
                    let mut v_bg = f32x4(br_init, bg_init, bb_init, 255.0);
                    let v_step = f32x4(step_r, step_g, step_b, 0.0);
                    for px in p_slice.chunks_exact_mut(4) {
                        // px >= 0 i v_bg >= 32, więc iloraz >= 0 — wystarczy górne przycięcie do 255.
                        let v_px = f32x4(px[0] as f32, px[1] as f32, px[2] as f32, 0.0);
                        let v_div = f32x4_div(f32x4_mul(v_px, v_255), v_bg);
                        let v_i32 = i32x4_trunc_sat_f32x4(f32x4_nearest(f32x4_pmin(v_div, v_255)));
                        let nr = i32x4_extract_lane::<0>(v_i32) as u8;
                        let ng = i32x4_extract_lane::<1>(v_i32) as u8;
                        let nb = i32x4_extract_lane::<2>(v_i32) as u8;
                        px[0] = nr;
                        px[1] = ng;
                        px[2] = nb;
                        final_hist[luma_round_u8(nr, ng, nb)] += 1;
                        v_bg = f32x4_add(v_bg, v_step);
                    }
                }
                #[cfg(not(all(target_arch = "wasm32", target_feature = "simd128")))]
                {
                    let (mut br, mut bg_v, mut bb) = (br_init, bg_init, bb_init);
                    for px in p_slice.chunks_exact_mut(4) {
                        let nr = clamp_u8_f32((px[0] as f32) * 255.0_f32 / br);
                        let ng = clamp_u8_f32((px[1] as f32) * 255.0_f32 / bg_v);
                        let nb = clamp_u8_f32((px[2] as f32) * 255.0_f32 / bb);
                        px[0] = nr;
                        px[1] = ng;
                        px[2] = nb;
                        final_hist[luma_round_u8(nr, ng, nb)] += 1;
                        br += step_r;
                        bg_v += step_g;
                        bb += step_b;
                    }
                }
            }
        }
    }

    // 5) Końcowe łagodne rozciągnięcie liniowe przez 256-bajtową tablicę LUT (zero dzieleń w pętli!).
    let pct = |q_val: f64| -> usize {
        let thr = nf * q_val;
        let mut v: usize = 0;
        let mut acc: u32 = 0;
        while v < 255 && ((acc + final_hist[v]) as f64) < thr {
            acc += final_hist[v];
            v += 1;
        }
        v
    };
    let lo = pct(0.005);
    let pw = pct(0.8);
    let hi = if pw >= 180 { pw } else { 255 };
    if (lo > 0 || hi < 255) && hi >= lo + 64 {
        let span = (hi - lo) as f64;
        let mut lut = [0_u8; 256];
        for v in 0..256 {
            lut[v] = clamp_u8(((v as f64) - (lo as f64)) * 255.0 / span);
        }
        Some(lut)
    } else {
        None
    }
}

/// Wyrównuje tło do białego (kafelki 90. centyla + interpolacja dwuliniowa + łagodne rozciągnięcie)
/// bezpośrednio w buforze `buf` (zero alokacji RGBA — używane w złączonym potoku WASM).
pub fn whiten_background_in_place(buf: &mut [u8], w: usize, h: usize) {
    let n = w * h;
    if n == 0 {
        return;
    }
    if let Some(lut) = whiten_background_core(buf, w, h) {
        for px in buf[..n * 4].chunks_exact_mut(4) {
            px[0] = lut[px[0] as usize];
            px[1] = lut[px[1] as usize];
            px[2] = lut[px[2] as usize];
        }
    }
}

/// Wyrównuje tło do białego (kafelki 90. centyla + interpolacja dwuliniowa + łagodne rozciągnięcie).
/// Zwraca nowy bufor RGBA o tym samym rozmiarze.
pub fn whiten_background(src: &[u8], w: usize, h: usize) -> Vec<u8> {
    let n = w * h;
    if n == 0 {
        return Vec::new();
    }
    let mut out = src[..n * 4].to_vec();
    whiten_background_in_place(&mut out, w, h);
    out
}

#[inline(always)]
fn is_blue_grid(r: u8, g: u8, b: u8, v: usize) -> bool {
    // Najpierw najtańszy warunek `b >= 185` — odrzuca większość pikseli od razu
    if b < 185 || v < 150 {
        return false;
    }
    let bi = b as i32;
    (bi - (r as i32)) >= 22 && (bi - (g as i32)) >= 12
}

fn apply_pale_dots(
    out: &mut [u8],
    luma: &[u8],
    row_has_dark: &[bool],
    row_has_pale: &[bool],
    dark_any: bool,
    w: usize,
    h: usize,
    mut erased: Option<&mut Vec<usize>>,
) {
    let n = w * h;
    const R: usize = 2;
    const D: usize = 4;
    let mut near_x = vec![0_u8; n];
    if dark_any {
        for y in 0..h {
            if !row_has_dark[y] {
                continue;
            }
            let row = y * w;
            let l_row = &luma[row..row + w];
            let nx_row = &mut near_x[row..row + w];
            let mut run: i32 = 0;
            for x in 0..w.min(R) {
                if l_row[x] < 175 { run += 1; }
            }
            let mid_start = (R + 1).min(w);
            let mid_end = w.saturating_sub(R);
            for x in 0..mid_start {
                if x + R < w && l_row[x + R] < 175 { run += 1; }
                if run > 0 { nx_row[x] = 1; }
            }
            if mid_start < mid_end {
                for x in mid_start..mid_end {
                    run += (l_row[x + R] < 175) as i32 - (l_row[x - R - 1] < 175) as i32;
                    if run > 0 { nx_row[x] = 1; }
                }
            }
            for x in mid_end.max(mid_start)..w {
                if x + R < w && l_row[x + R] < 175 { run += 1; }
                if x >= R + 1 && l_row[x - R - 1] < 175 { run -= 1; }
                if run > 0 { nx_row[x] = 1; }
            }
        }
    }

    // Przebieg wiersz-po-wierszu (sekwencyjny w pamięci — przyjazny cache L1).
    let mut col_run = vec![0_i32; w];
    if dark_any {
        for y in 0..h.min(R) {
            if !row_has_dark[y] {
                continue;
            }
            let nx_row = &near_x[y * w..(y + 1) * w];
            for (cr, &v) in col_run.iter_mut().zip(nx_row.iter()) {
                *cr += v as i32;
            }
        }
    }

    for y in 0..h {
        if dark_any {
            if y + R < h && row_has_dark[y + R] {
                let add_row = &near_x[(y + R) * w..(y + R + 1) * w];
                for (cr, &v) in col_run.iter_mut().zip(add_row.iter()) {
                    *cr += v as i32;
                }
            }
            if y >= R + 1 && row_has_dark[y - R - 1] {
                let sub_row = &near_x[(y - R - 1) * w..(y - R) * w];
                for (cr, &v) in col_run.iter_mut().zip(sub_row.iter()) {
                    *cr -= v as i32;
                }
            }
        }

        if !row_has_pale[y] {
            continue;
        }

        let row = y * w;
        let l_row = &luma[row..row + w];
        let has_up = y >= D;
        let has_dn = y + D < h;
        let up_row = if has_up { &luma[(y - D) * w..(y - D + 1) * w] } else { l_row };
        let dn_row = if has_dn { &luma[(y + D) * w..(y + D + 1) * w] } else { l_row };
        let out_row = &mut out[row * 4..(row + w) * 4];

        let mut x = 0;
        #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
        if has_up && has_dn && w >= 2 * D + 16 {
            use core::arch::wasm32::*;
            for xx in 0..D {
                if col_run[xx] != 0 { continue; }
                let v = l_row[xx];
                if v >= 175 && v < 240 {
                    let thr = (v as u16 + 16).max(240) as u8;
                    let bright = (up_row[xx] >= thr) as u8
                        + (dn_row[xx] >= thr) as u8
                        + 1_u8
                        + (l_row[xx + D] >= thr) as u8;
                    if bright >= 3 {
                        let o = xx * 4;
                        out_row[o] = 255;
                        out_row[o + 1] = 255;
                        out_row[o + 2] = 255;
                        if let Some(ref mut er) = erased {
                            er.push(row + xx);
                        }
                    }
                }
            }
            let v_175 = u8x16_splat(175);
            let v_240 = u8x16_splat(240);
            let v_16 = u8x16_splat(16);
            let v_m3 = i8x16_splat(-3);
            x = D;
            let x_lim = w - D;
            while x + 16 <= x_lim {
                let cur = load_u8x16(&l_row[x..x + 16]);
                let is_pale = v128_and(u8x16_ge(cur, v_175), u8x16_lt(cur, v_240));
                if v128_any_true(is_pale) {
                    let thr = u8x16_max(u8x16_add_sat(cur, v_16), v_240);
                    let g_up = u8x16_ge(load_u8x16(&up_row[x..x + 16]), thr);
                    let g_dn = u8x16_ge(load_u8x16(&dn_row[x..x + 16]), thr);
                    let g_lf = u8x16_ge(load_u8x16(&l_row[x - D..x - D + 16]), thr);
                    let g_rt = u8x16_ge(load_u8x16(&l_row[x + D..x + D + 16]), thr);
                    // Każde `ge` daje 0xFF (-1) dla prawdy, więc suma <= -3 <=> bright >= 3.
                    let b_neg = i8x16_add(i8x16_add(g_up, g_dn), i8x16_add(g_lf, g_rt));
                    let hits = v128_and(is_pale, i8x16_le(b_neg, v_m3));
                    let mut mask = u8x16_bitmask(hits) as u32;
                    while mask != 0 {
                        let b = mask.trailing_zeros() as usize;
                        let xx = x + b;
                        if col_run[xx] == 0 {
                            let o = xx * 4;
                            out_row[o] = 255;
                            out_row[o + 1] = 255;
                            out_row[o + 2] = 255;
                            if let Some(ref mut er) = erased {
                                er.push(row + xx);
                            }
                        }
                        mask &= mask - 1;
                    }
                }
                x += 16;
            }
        }
        while x < w {
            if col_run[x] == 0 {
                let v = l_row[x];
                if v >= 175 && v < 240 {
                    let thr = (v as u16 + 16).max(240) as u8;
                    let up = if has_up { up_row[x] } else { 255 };
                    let dn = if has_dn { dn_row[x] } else { 255 };
                    let lf = if x >= D { l_row[x - D] } else { 255 };
                    let rt = if x + D < w { l_row[x + D] } else { 255 };
                    let bright = (up >= thr) as u8
                        + (dn >= thr) as u8
                        + (lf >= thr) as u8
                        + (rt >= thr) as u8;
                    if bright >= 3 {
                        let o = x * 4;
                        out_row[o] = 255;
                        out_row[o + 1] = 255;
                        out_row[o + 2] = 255;
                        if let Some(ref mut er) = erased {
                            er.push(row + x);
                        }
                    }
                }
            }
            x += 1;
        }
    }
}

/// Usuwa niebieską kratkę i blade izolowane kropki zeszytu w miejscu; zwraca `true`, jeśli zmodyfikowano bufor.
/// Niebieską kratkę wybiela od razu w pierwszym przebiegu (bez drugiego przejścia po buforze RGBA).
pub fn clean_paper_in_place(buf: &mut [u8], w: usize, h: usize) -> bool {
    let n = w * h;
    if n == 0 {
        return false;
    }
    let slice = &mut buf[..n * 4];
    let mut luma = vec![0_u8; n];
    let mut row_has_dark = vec![false; h];
    let mut row_has_pale = vec![false; h];
    let mut blue_any = false;
    let mut pale_any = false;
    let mut dark_any = false;

    for y in 0..h {
        let buf_row = &mut slice[y * w * 4..(y + 1) * w * 4];
        let l_row = &mut luma[y * w..(y + 1) * w];
        let mut r_dark = false;
        let mut r_pale = false;
        for (l_out, px) in l_row.iter_mut().zip(buf_row.chunks_exact_mut(4)) {
            let r = px[0];
            let g = px[1];
            let b = px[2];
            let v = luma_round_u8(r, g, b);
            if is_blue_grid(r, g, b, v) {
                blue_any = true;
                px[0] = 255;
                px[1] = 255;
                px[2] = 255;
                *l_out = 255;
                continue;
            }
            *l_out = v as u8;
            if v < 175 {
                r_dark = true;
            } else if v < 240 {
                r_pale = true;
            }
        }
        if r_dark {
            row_has_dark[y] = true;
            dark_any = true;
        }
        if r_pale {
            row_has_pale[y] = true;
            pale_any = true;
        }
    }

    if !blue_any && !pale_any {
        return false;
    }
    if pale_any {
        apply_pale_dots(slice, &luma, &row_has_dark, &row_has_pale, dark_any, w, h, None);
    }
    true
}

/// Usuwa niebieską kratkę i blade izolowane kropki zeszytu.
/// Zwraca `None`, gdy obraz jest czysty (wtedy JS oddaje oryginalny obiekt bez kopiowania).
pub fn clean_paper(src: &[u8], w: usize, h: usize) -> Option<Vec<u8>> {
    let n = w * h;
    if n == 0 {
        return None;
    }
    let slice = &src[..n * 4];
    let mut luma = vec![0_u8; n];
    let mut row_has_dark = vec![false; h];
    let mut row_has_pale = vec![false; h];
    let mut blue_any = false;
    let mut pale_any = false;
    let mut dark_any = false;

    for y in 0..h {
        let src_row = &slice[y * w * 4..(y + 1) * w * 4];
        let l_row = &mut luma[y * w..(y + 1) * w];
        let mut r_dark = false;
        let mut r_pale = false;
        for (l_out, px) in l_row.iter_mut().zip(src_row.chunks_exact(4)) {
            let r = px[0];
            let g = px[1];
            let b = px[2];
            let v = luma_round_u8(r, g, b);
            if is_blue_grid(r, g, b, v) {
                blue_any = true;
                *l_out = 255;
                continue;
            }
            *l_out = v as u8;
            if v < 175 {
                r_dark = true;
            } else if v < 240 {
                r_pale = true;
            }
        }
        if r_dark {
            row_has_dark[y] = true;
            dark_any = true;
        }
        if r_pale {
            row_has_pale[y] = true;
            pale_any = true;
        }
    }

    if !blue_any && !pale_any {
        return None;
    }

    let mut out = slice.to_vec();
    if blue_any {
        for (px, &lv) in out.chunks_exact_mut(4).zip(luma.iter()) {
            if lv == 255 && px[2] >= 185 && px[0] <= 233 && is_blue_grid(px[0], px[1], px[2], luma_round_u8(px[0], px[1], px[2])) {
                px[0] = 255;
                px[1] = 255;
                px[2] = 255;
            }
        }
    }
    if pale_any {
        apply_pale_dots(&mut out, &luma, &row_has_dark, &row_has_pale, dark_any, w, h, None);
    }
    Some(out)
}

// ── Tusz na białym: obraz dla modelu bez kratki, linii i faktury papieru ──
// Po `whiten_background` kratka i faktura zeszytu zostają jako jasna szarość (ciemność do ok. 115), a tusz jest wyraźnie
// ciemniejszy (rdzeń kresek 150–225). Próg Otsu dzieli jedno od drugiego, a piksele w promieniu INK_KEEP_R od tuszu zostają,
// żeby nie ścinać krawędzi i cienkich końcówek kresek. Czyści tylko, gdy na obrazie są co najmniej 3 linie papieru (kratka, linie zeszytu):
// druk, zrzuty ekranu i zdjęcia gładkiej kartki zostają bez zmian, bo tam jasna szarość bywa cienkim tuszem.
const INK_FLOOR: u8 = 20; // ciemność faktury papieru po wybieleniu; jaśniejsze nie liczy się ani do progu, ani do linii
const INK_KEEP_R: usize = 2; // promień ochrony wokół pewnego tuszu (px)
const LINE_COV: f64 = 0.6; // linia papieru: jasna szarość na odcinku o >= 60% przekroju dłuższym niż zwykle na tym papierze (ziarno to nie linia)
const LINE_END: f64 = 0.1; // ... i przy obu końcach przekroju (10% długości), bo papier biegnie przez cały kadr
const LINE_MAX_DEG: i32 = 12; // przechył kartki sprawdzany co 1°

/// Ciemność `255 - jasność` każdego piksela RGBA.
fn darkness(src: &[u8], n: usize) -> Vec<u8> {
    src[..n * 4].chunks_exact(4).map(|p| 255 - luma_round_u8(p[0], p[1], p[2]) as u8).collect()
}

/// Próg Otsu na pikselach o ciemności > `floor`; `None`, gdy takich pikseli jest mniej niż 20.
fn otsu_above(d: &[u8], floor: u8) -> Option<u8> {
    let mut hist = [0_u64; 256];
    for &v in d {
        if v > floor {
            hist[v as usize] += 1;
        }
    }
    let total: u64 = hist.iter().sum();
    if total < 20 {
        return None;
    }
    let tf = total as f64;
    let mt: f64 = hist.iter().enumerate().map(|(i, &c)| i as f64 * c as f64).sum::<f64>() / tf;
    let (mut w, mut mu, mut best, mut arg) = (0.0_f64, 0.0_f64, -1.0_f64, 0_usize);
    for (i, &c) in hist.iter().enumerate() {
        w += c as f64 / tf;
        mu += i as f64 * c as f64 / tf;
        let s = (mt * w - mu).powi(2) / (w * (1.0 - w)).max(1e-9);
        if s > best {
            best = s;
            arg = i;
        }
    }
    Some(arg as u8)
}

/// Maska 0/1 poszerzona kwadratem (2r+1)×(2r+1): poziomo wokół każdego piksela, pionowo jako OR całych wierszy (po pamięci po kolei).
fn dilate_square(m: &[u8], w: usize, h: usize, r: usize) -> Vec<u8> {
    let mut hz = vec![0_u8; w * h];
    for (src, dst) in m.chunks_exact(w).zip(hz.chunks_exact_mut(w)) {
        for x in (0..w).filter(|&x| src[x] != 0) {
            dst[x.saturating_sub(r)..(x + r + 1).min(w)].fill(1);
        }
    }
    let mut out = vec![0_u8; w * h];
    for y in 0..h {
        let dst = &mut out[y * w..(y + 1) * w];
        for yy in y.saturating_sub(r)..(y + r + 1).min(h) {
            for (o, &v) in dst.iter_mut().zip(&hz[yy * w..(yy + 1) * w]) {
                *o |= v;
            }
        }
    }
    out
}

/// Ile linii papieru biegnie przez obraz (poziomo, pionowo). Kandydaci: jasna szarość (`floor < D < thr`) dalej niż
/// INK_KEEP_R od tuszu. Dla każdej rodziny kąt (±LINE_MAX_DEG) z najostrzejszym profilem rzutu; linia = cienki pas binów
/// z pokryciem dostępnego przekroju o LINE_COV większym niż środkowy bin (na ziarnistym papierze szum sam daje pokrycie 0,6),
/// z kandydatami przy obu końcach przekroju.
fn paper_lines(d: &[u8], near: &[u8], w: usize, h: usize, thr: u8) -> (usize, usize) {
    let pale = |i: usize| d[i] > INK_FLOOR && d[i] < thr && near[i] == 0;
    let total = (0..w * h).filter(|&i| pale(i)).count();
    if total == 0 {
        return (0, 0);
    }
    // kąt wystarczy oszacować na próbce (czas i pamięć na dużym wycinku)
    let cand: Vec<(u32, u32)> = (0..w * h).filter(|&i| pale(i)).step_by(total.div_ceil(2048)).map(|i| ((i % w) as u32, (i / w) as u32)).collect();
    let maxth = 3_usize.max((0.03 * w.min(h) as f64).round() as usize);
    let mut res = [0_usize; 2];
    for (fam, out) in res.iter_mut().enumerate() {
        // rodzina 0 (poziome): rho ~ y, wzdłuż ~ x; rodzina 1 (pionowe): na odwrót
        let ab = |x: u32, y: u32| -> (f64, f64) { if fam == 0 { (y as f64, x as f64) } else { (x as f64, y as f64) } };
        let corners = [(0_u32, 0_u32), (w as u32 - 1, 0), (0, h as u32 - 1), (w as u32 - 1, h as u32 - 1)];
        let mut best: Option<(f64, f64, f64, usize)> = None; // (wynik, cos, sin, liczba binów)
        for deg in -LINE_MAX_DEG..=LINE_MAX_DEG {
            let t = deg as f64 * PI / 180.0;
            let (c, s) = (t.cos(), t.sin());
            let rho = |x: u32, y: u32| { let (a, b) = ab(x, y); (a * c - b * s).round() };
            let lo = corners.iter().map(|&(x, y)| rho(x, y)).fold(f64::MAX, f64::min);
            let hi = corners.iter().map(|&(x, y)| rho(x, y)).fold(f64::MIN, f64::max);
            let nb = (hi - lo) as usize + 1;
            let mut cnt = vec![0_u64; nb];
            for &(x, y) in &cand {
                cnt[(rho(x, y) - lo) as usize] += 1;
            }
            let sc: f64 = cnt.iter().map(|&v| (v * v) as f64).sum();
            if best.map_or(true, |b| sc > b.0) {
                best = Some((sc, c, s, nb));
            }
        }
        let (_, c, s, nb) = best.unwrap();
        let rho0 = corners.iter().map(|&(x, y)| { let (a, b) = ab(x, y); (a * c - b * s).round() }).fold(f64::MAX, f64::min);
        // na binie: kandydaci, dostępne (nie przy tuszu), wszystkie; zakres „wzdłuż” wszystkich pikseli i kandydatów
        let (mut cnt, mut av, mut full) = (vec![0_u32; nb], vec![0_u32; nb], vec![0_u32; nb]);
        let (mut q0, mut q1, mut p0, mut p1) = (vec![f64::MAX; nb], vec![f64::MIN; nb], vec![f64::MAX; nb], vec![f64::MIN; nb]);
        // co czwarty piksel wzdłuż linii: pokrycie pasa to stosunek, więc się nie zmienia, a czas spada czterokrotnie
        let (sx, sy) = if fam == 0 { (4, 1) } else { (1, 4) };
        for y in (0..h).step_by(sy) {
            for x in (0..w).step_by(sx) {
                let i = y * w + x;
                let (a, b) = ab(x as u32, y as u32);
                let k = ((a * c - b * s).round() - rho0) as usize;
                let along = b * c + a * s;
                full[k] += 1;
                q0[k] = q0[k].min(along);
                q1[k] = q1[k].max(along);
                if near[i] == 0 {
                    av[k] += 1;
                    if pale(i) {
                        cnt[k] += 1;
                        p0[k] = p0[k].min(along);
                        p1[k] = p1[k].max(along);
                    }
                }
            }
        }
        let fmax = *full.iter().max().unwrap_or(&0) as f64;
        let seen = |k: usize| av[k] as f64 >= 0.3 * full[k] as f64 && full[k] as f64 >= 0.6 * fmax;
        let cov = |k: usize| cnt[k] as f64 / av[k].max(1) as f64;
        let mut covs: Vec<f64> = (0..nb).filter(|&k| seen(k)).map(cov).collect();
        let mid = covs.len() / 2;
        let usual = if covs.is_empty() { 0.0 } else { *covs.select_nth_unstable_by(mid, f64::total_cmp).1 };
        let ok = |k: usize| seen(k) && cov(k) >= usual + LINE_COV;
        let mut k = 0;
        while k < nb {
            if !ok(k) {
                k += 1;
                continue;
            }
            let g0 = k;
            while k < nb && ok(k) {
                k += 1;
            }
            if k - g0 > maxth {
                continue;
            }
            let (mut a0, mut a1, mut b0, mut b1) = (f64::MAX, f64::MIN, f64::MAX, f64::MIN);
            for j in g0..k {
                a0 = a0.min(p0[j]);
                a1 = a1.max(p1[j]);
                b0 = b0.min(q0[j]);
                b1 = b1.max(q1[j]);
            }
            let e = LINE_END * (b1 - b0);
            if a1 >= a0 && a0 <= b0 + e && a1 >= b1 - e {
                *out += 1;
            }
        }
    }
    (res[0], res[1])
}

/// Obraz dla modelu: na papierze z liniami (kratka, linie zeszytu) zostaje tylko tusz i jego krawędzie, reszta = biel.
/// Wejście po `whiten_background`, przed `clean_paper` (ten rwie cienkie linie na kropki). Zwraca `false` bez zmian, gdy na obrazie nie ma linii papieru.
pub fn ink_on_white_in_place(buf: &mut [u8], w: usize, h: usize) -> bool {
    let n = w * h;
    if w < 8 || h < 8 {
        return false;
    }
    let d = darkness(buf, n);
    let Some(thr) = otsu_above(&d, INK_FLOOR) else { return false };
    let strong: Vec<u8> = d.iter().map(|&v| (v >= thr) as u8).collect();
    let near = dilate_square(&strong, w, h, INK_KEEP_R);
    let (lh, lv) = paper_lines(&d, &near, w, h, thr);
    // kartka w kratkę albo w linie pokazuje w kadrze kilka linii; dwie bywają brzegiem kadru albo kreską ułamka
    if lh + lv < 3 {
        return false;
    }
    let mut changed = false;
    for (px, &k) in buf[..n * 4].chunks_exact_mut(4).zip(near.iter()) {
        if k == 0 && (px[0] != 255 || px[1] != 255 || px[2] != 255) {
            px[0] = 255;
            px[1] = 255;
            px[2] = 255;
            changed = true;
        }
    }
    changed
}

/// Złączony krok (opcjonalny LUT z `whiten_background`) + `clean_paper_in_place` + `ink_mask`:
/// wybiela niebieską kratkę i blade kropki w miejscu, jednocześnie budując dokładną tablicę `luma`,
/// histogram i `lo/hi` dla `ink_mask_from_luma` (eliminuje 3 pełne przebiegi po 4 MB RGBA i drugą alokację `luma`).
/// Oddaje maskę tuszu i jasność po czyszczeniu.
fn clean_paper_and_ink_mask_in_place(buf: &mut [u8], w: usize, h: usize, lut: Option<&[u8; 256]>) -> (Vec<u8>, Vec<u8>) {
    let n = w * h;
    if n == 0 {
        return (Vec::new(), Vec::new());
    }
    let slice = &mut buf[..n * 4];
    let mut luma = vec![0_u8; n];
    let mut hist = [0_u32; 256];
    let mut row_has_dark = vec![false; h];
    let mut row_has_pale = vec![false; h];
    let mut blue_any = false;
    let mut pale_any = false;
    let mut dark_any = false;
    let mut lo_all = u32::MAX;
    let mut hi_all = 0_u32;
    let mut lo_dark = u32::MAX;

    for y in 0..h {
        let buf_row = &mut slice[y * w * 4..(y + 1) * w * 4];
        let l_row = &mut luma[y * w..(y + 1) * w];
        let mut r_dark = false;
        let mut r_pale = false;
        if let Some(t) = lut {
            for (l_out, px) in l_row.iter_mut().zip(buf_row.chunks_exact_mut(4)) {
                let r = t[px[0] as usize];
                let g = t[px[1] as usize];
                let b = t[px[2] as usize];
                let v1000 = luma_x1000(r, g, b);
                let v = ((v1000 + 500) / 1000) as usize;
                if is_blue_grid(r, g, b, v) {
                    blue_any = true;
                    px[0] = 255;
                    px[1] = 255;
                    px[2] = 255;
                    *l_out = 255;
                    hist[255] += 1;
                    hi_all = 255_000;
                    continue;
                }
                px[0] = r;
                px[1] = g;
                px[2] = b;
                *l_out = v as u8;
                hist[v] += 1;
                if v1000 < lo_all { lo_all = v1000; }
                if v1000 > hi_all { hi_all = v1000; }
                if v < 175 {
                    r_dark = true;
                    if v1000 < lo_dark { lo_dark = v1000; }
                } else if v < 240 {
                    r_pale = true;
                }
            }
        } else {
            for (l_out, px) in l_row.iter_mut().zip(buf_row.chunks_exact_mut(4)) {
                let r = px[0];
                let g = px[1];
                let b = px[2];
                let v1000 = luma_x1000(r, g, b);
                let v = ((v1000 + 500) / 1000) as usize;
                if is_blue_grid(r, g, b, v) {
                    blue_any = true;
                    px[0] = 255;
                    px[1] = 255;
                    px[2] = 255;
                    *l_out = 255;
                    hist[255] += 1;
                    hi_all = 255_000;
                    continue;
                }
                *l_out = v as u8;
                hist[v] += 1;
                if v1000 < lo_all { lo_all = v1000; }
                if v1000 > hi_all { hi_all = v1000; }
                if v < 175 {
                    r_dark = true;
                    if v1000 < lo_dark { lo_dark = v1000; }
                } else if v < 240 {
                    r_pale = true;
                }
            }
        }
        if r_dark {
            row_has_dark[y] = true;
            dark_any = true;
        }
        if r_pale {
            row_has_pale[y] = true;
            pale_any = true;
        }
    }

    let mut erased: Vec<usize> = Vec::new();
    if pale_any {
        apply_pale_dots(slice, &luma, &row_has_dark, &row_has_pale, dark_any, w, h, Some(&mut erased));
        for &idx in &erased {
            let old = luma[idx] as usize;
            hist[old] -= 1;
            hist[255] += 1;
            luma[idx] = 255;
        }
    }

    let erased_any = blue_any || !erased.is_empty();
    let (lo, hi) = if !erased_any {
        (lo_all, hi_all)
    } else if dark_any {
        // Każdy piksel z v < 175 (nie-kratka) jest nietykalny i ma v1000 < 174_500, a wybielone piksele mają 255_000.
        (lo_dark, 255_000)
    } else {
        // Rzadki przypadek: pusta kartka bez ciemnego tuszu — wyznaczamy dokładne min/max po czyszczeniu.
        let mut lo_clean = u32::MAX;
        let mut hi_clean = 0_u32;
        for px in slice.chunks_exact(4) {
            let v1000 = luma_x1000(px[0], px[1], px[2]);
            if v1000 < lo_clean { lo_clean = v1000; }
            if v1000 > hi_clean { hi_clean = v1000; }
        }
        (lo_clean, hi_clean)
    };

    let mut m = ink_mask_from_luma(slice, &luma, &hist, lo, hi, w, h);
    // bez kratki maska zostaje jak w ścieżce krokowej: druk, zrzut czy wycinek przycięty do wzoru (kreska ułamka przez
    // całą szerokość, duża ∫) nie traci znaków
    if contrast_cut(&mut m, &luma, &hist, w, h) {
        remove_edges_and_specks(&mut m, w, h);
    }
    (m, luma)
}

/// Prostuje lekko przechylony wycinek wzoru (zakres `[-12°, +12°]`).
pub fn deskew(src: &[u8], w: usize, h: usize) -> DeskewResult {
    let thr = stretched_threshold_x1000(src, 175.0);
    let mut minx = w;
    let mut miny = h;
    let mut maxx: i32 = -1;
    let mut maxy: i32 = -1;
    let mut count: usize = 0;

    for y in 0..h {
        let row = &src[y * w * 4..(y + 1) * w * 4];
        for (x, px) in row.chunks_exact(4).enumerate() {
            if luma_x1000(px[0], px[1], px[2]) < thr {
                count += 1;
                if x < minx { minx = x; }
                if (x as i32) > maxx { maxx = x as i32; }
                if y < miny { miny = y; }
                if (y as i32) > maxy { maxy = y as i32; }
            }
        }
    }

    if count < 20 || maxx < 0 || maxy < 0 {
        return DeskewResult { angle: 0.0, width: w, height: h, data: Vec::new() };
    }
    let bw = (maxx as usize) - minx + 1;
    let bh = (maxy as usize) - miny + 1;
    if bw < 2 * bh {
        return DeskewResult { angle: 0.0, width: w, height: h, data: Vec::new() };
    }

    let step = (count / 2500).max(1);
    let max_pts = count.div_ceil(step) + 1;
    let mut xs = Vec::with_capacity(max_pts);
    let mut ys = Vec::with_capacity(max_pts);
    let mut seen: usize = 0;
    let mut sx: f64 = 0.0;
    let mut sy: f64 = 0.0;

    for y in miny..=(maxy as usize) {
        let row = &src[(y * w + minx) * 4..(y * w + (maxx as usize) + 1) * 4];
        for (dx, px) in row.chunks_exact(4).enumerate() {
            if luma_x1000(px[0], px[1], px[2]) < thr {
                let cur = seen;
                seen += 1;
                if cur % step == 0 {
                    let x = minx + dx;
                    xs.push(x as f32);
                    ys.push(y as f32);
                    sx += x as f64;
                    sy += y as f64;
                }
            }
        }
    }

    let n = xs.len();
    let mx = sx / (n as f64);
    let my = sy / (n as f64);
    for i in 0..n {
        xs[i] = ((xs[i] as f64) - mx) as f32;
        ys[i] = ((ys[i] as f64) - my) as f32;
    }

    let diag = ((bw as f64).hypot(bh as f64)).ceil() as i32 + 4;
    let mut bins = vec![0_i32; (diag as usize) * 2 + 1];

    let mut score = |deg: f64| -> f64 {
        let rad = deg * PI / 180.0;
        let ca = rad.cos();
        let sa = rad.sin();
        bins.fill(0);
        let blen = bins.len() as i32;
        for i in 0..n {
            let b = js_round(-(xs[i] as f64) * sa + (ys[i] as f64) * ca) as i32 + diag;
            if b >= 0 && b < blen {
                bins[b as usize] += 1;
            }
        }
        let mut s: f64 = 0.0;
        for &v in &bins {
            let vf = v as f64;
            s += vf * vf;
        }
        s
    };

    let s0 = score(0.0);
    let mut best_a = 0.0_f64;
    let mut best_s = s0;
    for deg in -12..=12 {
        let s = score(deg as f64);
        if s > best_s {
            best_s = s;
            best_a = deg as f64;
        }
    }
    let base_a = best_a;
    for k in -4..=4 {
        let d = base_a + (k as f64) * 0.25;
        let s = score(d);
        if s > best_s {
            best_s = s;
            best_a = d;
        }
    }

    if best_a.abs() < 4.0 || best_s <= s0 * 1.08 {
        return DeskewResult { angle: 0.0, width: w, height: h, data: Vec::new() };
    }

    let rad = best_a * PI / 180.0;
    let ca = rad.cos();
    let sa = rad.sin();
    let aca = ca.abs();
    let asa = sa.abs();
    let w2 = ((w as f64) * aca + (h as f64) * asa).ceil() as usize + 2;
    let h2 = ((w as f64) * asa + (h as f64) * aca).ceil() as usize + 2;
    let mut out = vec![255_u8; w2 * h2 * 4];
    let cx = (w as f64) * 0.5;
    let cy = (h as f64) * 0.5;
    let ox = (w2 as f64) * 0.5;
    let oy = (h2 as f64) * 0.5;
    let wi = w as i32;
    let hi = h as i32;

    for y in 0..h2 {
        let v = (y as f64) - oy;
        let mut fx = -ox * ca - v * sa + cx;
        let mut fy = -ox * sa + v * ca + cy;
        let out_row = &mut out[y * w2 * 4..(y + 1) * w2 * 4];
        for x in 0..w2 {
            let x0 = fx.floor() as i32;
            let y0 = fy.floor() as i32;
            if x0 >= -1 && y0 >= -1 && x0 < wi && y0 < hi {
                let ax = (fx - (x0 as f64)) as f32;
                let ay = (fy - (y0 as f64)) as f32;
                let one_mx = 1.0_f32 - ax;
                let one_my = 1.0_f32 - ay;
                let w00 = one_mx * one_my;
                let w10 = ax * one_my;
                let w01 = one_mx * ay;
                let w11 = ax * ay;
                let x1 = x0 + 1;
                let y1 = y0 + 1;
                let di = x * 4;

                if x0 >= 0 && y0 >= 0 && x1 < wi && y1 < hi {
                    let p00 = ((y0 as usize) * w + (x0 as usize)) * 4;
                    let p10 = p00 + 4;
                    let p01 = p00 + w * 4;
                    let p11 = p01 + 4;
                    out_row[di] = clamp_u8_f32(
                        src[p00] as f32 * w00 + src[p10] as f32 * w10
                            + src[p01] as f32 * w01 + src[p11] as f32 * w11,
                    );
                    out_row[di + 1] = clamp_u8_f32(
                        src[p00 + 1] as f32 * w00 + src[p10 + 1] as f32 * w10
                            + src[p01 + 1] as f32 * w01 + src[p11 + 1] as f32 * w11,
                    );
                    out_row[di + 2] = clamp_u8_f32(
                        src[p00 + 2] as f32 * w00 + src[p10 + 2] as f32 * w10
                            + src[p01 + 2] as f32 * w01 + src[p11 + 2] as f32 * w11,
                    );
                } else {
                    for c in 0..3 {
                        let s00 = if x0 >= 0 && y0 >= 0 { src[((y0 as usize) * w + (x0 as usize)) * 4 + c] as f32 } else { 255.0 };
                        let s10 = if x1 < wi && y0 >= 0 { src[((y0 as usize) * w + (x1 as usize)) * 4 + c] as f32 } else { 255.0 };
                        let s01 = if x0 >= 0 && y1 < hi { src[((y1 as usize) * w + (x0 as usize)) * 4 + c] as f32 } else { 255.0 };
                        let s11 = if x1 < wi && y1 < hi { src[((y1 as usize) * w + (x1 as usize)) * 4 + c] as f32 } else { 255.0 };
                        out_row[di + c] = clamp_u8_f32(s00 * w00 + s10 * w10 + s01 * w01 + s11 * w11);
                    }
                }
            }
            fx += ca;
            fy += sa;
        }
    }

    DeskewResult { angle: best_a, width: w2, height: h2, data: out }
}

/// Zwraca `(top, bot)` — ile wierszy od góry i od dołu wyczyścić w `trimEdgeBlobs`.
pub fn trim_edge_blobs_bounds(src: &[u8], w: usize, h: usize) -> (usize, usize) {
    if w == 0 || h == 0 {
        return (0, 0);
    }
    let thr = stretched_threshold_x1000(src, 200.0);
    let mut ink = vec![0_u8; h];
    for y in 0..h {
        let row = &src[y * w * 4..(y + 1) * w * 4];
        if row.chunks_exact(4).any(|px| luma_x1000(px[0], px[1], px[2]) < thr) {
            ink[y] = 1;
        }
    }
    let max_sliver = 0.25 * (h as f64);
    let min_gap = (0.08 * (h as f64)).max(3.0);

    let cut = |from_top: bool| -> usize {
        let row_ink = |i: usize| -> bool {
            let idx = if from_top { i } else { h - 1 - i };
            ink[idx] != 0
        };
        let mut i = 0;
        while i < h && row_ink(i) { i += 1; }
        let a = i;
        while i < h && !row_ink(i) { i += 1; }
        if a == 0 || (a as f64) > max_sliver || ((i - a) as f64) < min_gap || i >= h {
            0
        } else {
            a
        }
    };

    let mut top = cut(true);
    let mut bot = cut(false);
    let rest = if top < h.saturating_sub(bot) {
        ink[top..h - bot].iter().any(|&v| v != 0)
    } else {
        false
    };
    if !rest {
        if top > bot {
            top = 0;
        } else if bot > top {
            bot = 0;
        } else {
            top = 0;
            bot = 0;
        }
    }
    (top, bot)
}

/// Maska tuszu na podstawie gotowej tablicy jasności `l`, histogramu `hist` oraz zakresu `lo..=hi`.
fn ink_mask_from_luma(src: &[u8], l: &[u8], hist: &[u32; 256], lo: u32, hi: u32, w: usize, h: usize) -> Vec<u8> {
    let n = w * h;
    if n == 0 {
        return Vec::new();
    }
    let thr_f = if hi > lo {
        (lo as f64) + (200.0 / 255.0) * ((hi - lo) as f64)
    } else {
        200.0 * 1000.0
    };
    let thr = thr_f.ceil().max(0.0) as u32;
    // Z zaokrąglenia `u = (v + 500) / 1000` wynika `1000*u - 500 <= v <= 1000*u + 499`:
    // dla `u < sure_ink` mamy na pewno `v < thr`, a dla `u >= sure_bg` na pewno `v >= thr`;
    // dokładne RGBA sprawdzamy tylko dla pojedynczego poziomu granicznego.
    let sure_ink = ((thr + 500) / 1000).min(256) as u16;
    let sure_bg = ((thr + 1499) / 1000).min(256) as u16;

    let mut m = vec![0_u8; n];
    // Zliczamy liczbę pikseli tuszu w każdej kolumnie — pomijamy potem całe puste kolumny!
    let mut col_cnt = vec![0_u32; w];
    for y in 0..h {
        let l_row = &l[y * w..(y + 1) * w];
        let m_row = &mut m[y * w..(y + 1) * w];
        let src_row = &src[y * w * 4..(y + 1) * w * 4];
        let mut x = 0;
        #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
        if sure_bg <= 255 {
            use core::arch::wasm32::*;
            let v_bg = u8x16_splat(sure_bg as u8);
            while x + 16 <= w {
                let cur = load_u8x16(&l_row[x..x + 16]);
                let cand = u8x16_lt(cur, v_bg);
                if v128_any_true(cand) {
                    let mut mask = u8x16_bitmask(cand) as u32;
                    while mask != 0 {
                        let b = mask.trailing_zeros() as usize;
                        let xx = x + b;
                        let uu = l_row[xx] as u16;
                        if uu < sure_ink {
                            m_row[xx] = 1;
                            col_cnt[xx] += 1;
                        } else {
                            let o = xx * 4;
                            if luma_x1000(src_row[o], src_row[o + 1], src_row[o + 2]) < thr {
                                m_row[xx] = 1;
                                col_cnt[xx] += 1;
                            }
                        }
                        mask &= mask - 1;
                    }
                }
                x += 16;
            }
        }
        while x < w {
            let uu = l_row[x] as u16;
            if uu < sure_ink {
                m_row[x] = 1;
                col_cnt[x] += 1;
            } else if uu < sure_bg {
                let o = x * 4;
                if luma_x1000(src_row[o], src_row[o + 1], src_row[o + 2]) < thr {
                    m_row[x] = 1;
                    col_cnt[x] += 1;
                }
            }
            x += 1;
        }
    }

    let min_len = ((0.3 * (h as f64)) + 0.5).floor().max(40.0) as usize;
    for x in 0..w {
        // Jeśli w całej kolumnie jest mniej pikseli tuszu niż `min_len`, nie może tam być długiej pionowej kreski!
        if (col_cnt[x] as usize) < min_len {
            continue;
        }
        let mut y = 0;
        while y < h {
            if m[y * w + x] == 0 {
                y += 1;
                continue;
            }
            let a = y;
            while y < h && m[y * w + x] != 0 {
                y += 1;
            }
            if y - a < min_len {
                continue;
            }
            let mid = ((a + y) >> 1) * w;
            let mut l = x;
            let mut r = x;
            while l > 0 && m[mid + l - 1] != 0 { l -= 1; }
            while r + 1 < w && m[mid + r + 1] != 0 { r += 1; }
            if r - l <= 4 {
                for yy in a..y {
                    m[yy * w + x] = 0;
                }
            }
        }
    }
    clear_paper_lines(&mut m, l, hist, w, h);
    m
}

/// Maska tuszu (jasność < 200 po rozciągnięciu) bez długich cienkich pionowych krawędzi kart.
pub fn ink_mask(src: &[u8], w: usize, h: usize) -> Vec<u8> {
    let n = w * h;
    if n == 0 {
        return Vec::new();
    }
    // Jedno przejście po RGBA: wyznacza min/max jasności (dla progu rozciągnięcia) oraz tablicę luma + histogram
    // dla `clear_paper_lines` — eliminuje 2 zbędne przebiegi po pełnym 4-kanałowym buforze.
    let mut l = vec![0_u8; n];
    let mut hist = [0_u32; 256];
    let mut lo = u32::MAX;
    let mut hi = 0_u32;
    for (lv, px) in l.iter_mut().zip(src.chunks_exact(4)) {
        let v = luma_x1000(px[0], px[1], px[2]);
        if v < lo { lo = v; }
        if v > hi { hi = v; }
        let u = ((v + 500) / 1000) as u8;
        *lv = u;
        hist[u as usize] += 1;
    }
    ink_mask_from_luma(src, &l, &hist, lo, hi, w, h)
}

/// Kratka w dowolnym kolorze i szare tło w cieniu znikają z maski, ale tylko na kratce (jak `clearPaperLines` w JS).
fn clear_paper_lines(m: &mut [u8], l: &[u8], hist: &[u32; 256], w: usize, h: usize) {
    let n = w * h;
    if n == 0 {
        return;
    }
    let thr = grid_thr(hist, n);
    if !paper_grid(l, w, h, thr) {
        return;
    }
    let lmin = 20_usize.max((0.03 * w.max(h) as f64).round() as usize);
    let g = 4_usize.max(lmin >> 2);
    let mm: Vec<u8> = l.iter().map(|&v| (v < 240) as u8).collect();
    // Wspólna maska linii poziomych i pionowych (`lh | lv`): o 1 MB mniej alokacji i lepsza lokalność cache.
    let mut grid = vec![0_u8; n];
    for y in 0..h {
        let r0 = &mm[y.saturating_sub(1) * w..(y.saturating_sub(1) + 1) * w];
        let r1 = &mm[y * w..(y + 1) * w];
        let r2 = &mm[(y + 1).min(h - 1) * w..((y + 1).min(h - 1) + 1) * w];
        let g_row = &mut grid[y * w..(y + 1) * w];
        let mut a: Option<usize> = None;
        let mut last = 0_usize;
        let mut x = 0_usize;
        while x < w {
            #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
            if a.is_none() && x + 16 <= w {
                use core::arch::wasm32::*;
                let dil = v128_or(v128_or(load_u8x16(&r0[x..x + 16]), load_u8x16(&r1[x..x + 16])), load_u8x16(&r2[x..x + 16]));
                if !v128_any_true(dil) {
                    x += 16;
                    continue;
                }
            }
            if (r0[x] | r1[x] | r2[x]) != 0 {
                if a.is_none() {
                    a = Some(x);
                }
                last = x;
            } else if let Some(st) = a {
                if x - last > g {
                    if last - st + 1 >= lmin {
                        g_row[st..=last].fill(1);
                    }
                    a = None;
                }
            }
            x += 1;
        }
        if let Some(st) = a {
            if last - st + 1 >= lmin {
                g_row[st..=last].fill(1);
            }
        }
    }
    // Pasy pionowe wiersz-po-wierszu z leniwym zamykaniem pasów: puste bloki 16 px są pomijane jednym testem SIMD128,
    // a stan kolumn aktualizowany jest tylko na faktycznie zajętych pikselach (identyczny wynik co pełne `line_runs`).
    let mut v_start = vec![-1_i32; w];
    let mut v_last = vec![0_usize; w];
    let mut touch_col = |x: usize, y: usize| {
        if v_start[x] >= 0 {
            if y - v_last[x] > g {
                let st = v_start[x] as usize;
                let en = v_last[x];
                if en - st + 1 >= lmin {
                    for k in st..=en {
                        grid[k * w + x] = 1;
                    }
                }
                v_start[x] = y as i32;
            }
        } else {
            v_start[x] = y as i32;
        }
        v_last[x] = y;
    };
    for y in 0..h {
        let mm_row = &mm[y * w..(y + 1) * w];
        if w == 1 {
            if mm_row[0] != 0 { touch_col(0, y); }
            continue;
        }
        if (mm_row[0] | mm_row[1]) != 0 {
            touch_col(0, y);
        }
        let mut x = 1_usize;
        let x_end = w - 1;
        #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
        {
            use core::arch::wasm32::*;
            while x + 16 <= x_end {
                let dil = v128_or(
                    v128_or(load_u8x16(&mm_row[x - 1..x + 15]), load_u8x16(&mm_row[x..x + 16])),
                    load_u8x16(&mm_row[x + 1..x + 17]),
                );
                if v128_any_true(dil) {
                    let mut mask = u8x16_bitmask(u8x16_ne(dil, u8x16_splat(0))) as u32;
                    while mask != 0 {
                        let b = mask.trailing_zeros() as usize;
                        touch_col(x + b, y);
                        mask &= mask - 1;
                    }
                }
                x += 16;
            }
        }
        while x < x_end {
            if (mm_row[x - 1] | mm_row[x] | mm_row[x + 1]) != 0 {
                touch_col(x, y);
            }
            x += 1;
        }
        if (mm_row[w - 2] | mm_row[w - 1]) != 0 {
            touch_col(w - 1, y);
        }
    }
    for x in 0..w {
        if v_start[x] >= 0 {
            let st = v_start[x] as usize;
            let en = v_last[x];
            if en - st + 1 >= lmin {
                for k in st..=en {
                    grid[k * w + x] = 1;
                }
            }
        }
    }

    const R: usize = 2;
    let mut near_x = vec![0_u8; n];
    let mut row_has_dark = vec![false; h];
    for y in 0..h {
        let l_row = &l[y * w..(y + 1) * w];
        let mut has_dark = false;
        let mut x = 0_usize;
        #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
        {
            use core::arch::wasm32::*;
            let v_thr = u8x16_splat(thr);
            while x + 16 <= w {
                if v128_any_true(u8x16_lt(load_u8x16(&l_row[x..x + 16]), v_thr)) {
                    has_dark = true;
                    break;
                }
                x += 16;
            }
        }
        if !has_dark {
            while x < w {
                if l_row[x] < thr {
                    has_dark = true;
                    break;
                }
                x += 1;
            }
        }
        if !has_dark {
            continue;
        }
        row_has_dark[y] = true;
        let nx_row = &mut near_x[y * w..(y + 1) * w];
        let mut run: i32 = 0;
        for xx in 0..w.min(R) {
            if l_row[xx] < thr { run += 1; }
        }
        let mid_start = (R + 1).min(w);
        let mid_end = w.saturating_sub(R);
        for xx in 0..mid_start {
            if xx + R < w && l_row[xx + R] < thr { run += 1; }
            if run > 0 { nx_row[xx] = 1; }
        }
        if mid_start < mid_end {
            for xx in mid_start..mid_end {
                run += (l_row[xx + R] < thr) as i32 - (l_row[xx - R - 1] < thr) as i32;
                if run > 0 { nx_row[xx] = 1; }
            }
        }
        for xx in mid_end.max(mid_start)..w {
            if xx + R < w && l_row[xx + R] < thr { run += 1; }
            if xx >= R + 1 && l_row[xx - R - 1] < thr { run -= 1; }
            if run > 0 { nx_row[xx] = 1; }
        }
    }
    // Pionowe okno ±R wiersz-po-wierszu (pomija wiersze bez ciemnego tuszu + szybki test SIMD128 na `m & grid`).
    let mut col_run = vec![0_i32; w];
    for y in 0..h.min(R) {
        if !row_has_dark[y] { continue; }
        let nx_row = &near_x[y * w..(y + 1) * w];
        for (cr, &v) in col_run.iter_mut().zip(nx_row.iter()) {
            *cr += v as i32;
        }
    }
    for y in 0..h {
        if y + R < h && row_has_dark[y + R] {
            let add_row = &near_x[(y + R) * w..(y + R + 1) * w];
            for (cr, &v) in col_run.iter_mut().zip(add_row.iter()) {
                *cr += v as i32;
            }
        }
        if y >= R + 1 && row_has_dark[y - R - 1] {
            let sub_row = &near_x[(y - R - 1) * w..(y - R) * w];
            for (cr, &v) in col_run.iter_mut().zip(sub_row.iter()) {
                *cr -= v as i32;
            }
        }
        let off = y * w;
        let mm_row = &mm[off..off + w];
        let l_row = &l[off..off + w];
        let g_row = &grid[off..off + w];
        let m_row = &mut m[off..off + w];
        let mut x = 0_usize;
        #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
        {
            use core::arch::wasm32::*;
            let v_zero = u8x16_splat(0);
            while x + 16 <= w {
                let cand = v128_and(load_u8x16(&m_row[x..x + 16]), load_u8x16(&g_row[x..x + 16]));
                if v128_any_true(cand) {
                    let mut mask = u8x16_bitmask(u8x16_ne(cand, v_zero)) as u32;
                    while mask != 0 {
                        let b = mask.trailing_zeros() as usize;
                        let xx = x + b;
                        if col_run[xx] == 0 && mm_row[xx] != 0 && l_row[xx] >= thr {
                            m_row[xx] = 0;
                        }
                        mask &= mask - 1;
                    }
                }
                x += 16;
            }
        }
        while x < w {
            if col_run[x] == 0 && mm_row[x] != 0 && l_row[x] >= thr && g_row[x] != 0 {
                m_row[x] = 0;
            }
            x += 1;
        }
    }
}

/// Maksimum w oknie `2r+1` wzdłuż wierszy (`step` = 1) albo kolumn (`step` = w) — van Herk/Gil-Werman, O(n) niezależnie od `r`.
fn max_filter_1d(src: &[u8], dst: &mut [u8], len: usize, lines: usize, step: usize, stride: usize, r: usize) {
    let k = 2 * r + 1;
    let (mut g, mut hh) = (vec![0u8; len], vec![0u8; len]);
    for li in 0..lines {
        let at = |i: usize| li * stride + i * step;
        for i in 0..len {
            let v = src[at(i)];
            g[i] = if i % k == 0 { v } else { g[i - 1].max(v) };
        }
        for i in (0..len).rev() {
            let v = src[at(i)];
            hh[i] = if i % k == k - 1 || i == len - 1 { v } else { hh[i + 1].max(v) };
        }
        for i in 0..len {
            let (a, b) = (i.saturating_sub(r), (i + r).min(len - 1));
            dst[at(i)] = hh[a].max(g[b]);
        }
    }
}

/// Grubość kreski: mediana po pikselach maski z min(odcinek poziomy, odcinek pionowy) przez ten piksel (0, gdy pusta).
/// Sama mediana odcinków pionowych to raczej wysokość liter druku, a gruba krawędź kartki ją zawyża.
fn stroke_width(m: &[u8], w: usize, h: usize) -> usize {
    let mut len = vec![0u16; w * h];
    for y in 0..h {
        let mut x = 0;
        while x < w {
            if m[y * w + x] == 0 {
                x += 1;
                continue;
            }
            let a = x;
            while x < w && m[y * w + x] != 0 {
                x += 1;
            }
            len[y * w + a..y * w + x].fill((x - a).min(u16::MAX as usize) as u16);
        }
    }
    let mut hist = vec![0u32; 65536];
    for x in 0..w {
        let mut y = 0;
        while y < h {
            if m[y * w + x] == 0 {
                y += 1;
                continue;
            }
            let a = y;
            while y < h && m[y * w + x] != 0 {
                y += 1;
            }
            let v = (y - a).min(u16::MAX as usize) as u16;
            for yy in a..y {
                hist[len[yy * w + x].min(v) as usize] += 1;
            }
        }
    }
    let n: u32 = hist.iter().sum();
    let (mut acc, mut t) = (0u32, 0usize);
    while t + 1 < hist.len() && 2 * acc < n {
        t += 1;
        acc += hist[t];
    }
    t
}

/// Krawędzie kartki, zgięcie zeszytu i brzeg biurka to długie cienkie kreski, które w projekcji wierszy łączą wszystkie
/// linijki w jeden blok. Składowa spójna (8-sąsiedztwo) cienka (tusz ≤ 25 px na piksel długości; brzeg kartki w cieniu
/// bywa gruby) i długa: wysoka na ≥ 30% okna i sięgająca jego góry lub dołu, szeroka na ≥ 50% i sięgająca boku albo
/// wygięta czy ukośna (wysoka na ≥ 10% szerokości, tusz na ≤ 30% swojego prostokąta), albo przez prawie całe okno. Znak pisany (∫, klamra, prosta kreska
/// ułamka) mieści się w oknie wokół palca, więc zostaje. Do tego okruchy po kratce (składowa
/// mniejsza niż pół kwadratu grubości kreski): między linijkami tworzą bloki, które `row_blocks` dokleja do sąsiadów.
/// Kropka „·” i przecinek pisane tym samym długopisem mają co najmniej kwadrat grubości. Wołane tylko na kratce: na druku
/// okruchy to kawałki znaków (indeksy, kropki), a „długa kreska” to kreska ułamka w wycinku przyciętym do wzoru.
fn remove_edges_and_specks(m: &mut [u8], w: usize, h: usize) {
    // grubość ≤ 5: grubsze kreski w masce to raczej krawędź ekranu czy kartki niż długopis (klatka 47: druk 2 px + ramka)
    let t = stroke_width(m, w, h).min(5);
    let mut seen = vec![false; w * h];
    let mut stack: Vec<usize> = Vec::new();
    let mut comp: Vec<usize> = Vec::new();
    for start in 0..w * h {
        if m[start] == 0 || seen[start] {
            continue;
        }
        comp.clear();
        seen[start] = true;
        stack.push(start);
        let (mut x0, mut y0, mut x1, mut y1) = (w, h, 0usize, 0usize);
        while let Some(k) = stack.pop() {
            comp.push(k);
            let (x, y) = (k % w, k / w);
            x0 = x0.min(x);
            x1 = x1.max(x);
            y0 = y0.min(y);
            y1 = y1.max(y);
            for yy in y.saturating_sub(1)..=(y + 1).min(h - 1) {
                for xx in x.saturating_sub(1)..=(x + 1).min(w - 1) {
                    let q = yy * w + xx;
                    if m[q] != 0 && !seen[q] {
                        seen[q] = true;
                        stack.push(q);
                    }
                }
            }
        }
        let (bw, bh) = (x1 - x0 + 1, y1 - y0 + 1);
        let thin = comp.len() <= 25 * bw.max(bh);
        let (nx, ny) = (w / 50, h / 50); // „przy brzegu” = do 2% okna
        let long = (10 * bh >= 3 * h && (y0 <= ny || y1 + ny >= h - 1))
            || (2 * bw >= w && (x0 <= nx || x1 + nx >= w - 1 || (10 * bh >= bw && 10 * comp.len() <= 3 * bw * bh)))
            || 10 * bh >= 8 * h
            || 10 * bw >= 9 * w;
        if (thin && long) || 2 * comp.len() < t * t {
            for &k in &comp {
                m[k] = 0;
            }
        }
    }
}

/// Zdjęcie zeszytu: po wybieleniu linie kratki (każdego koloru) są szare, ciemniejsze niż próg maski, i łączą linijki
/// w jeden blok; cień drugiej strony zostaje ciemną plamą. Tusz odróżnia kontrast lokalny: tło okna 15×15 (jego
/// najjaśniejszy piksel) minus piksel. Kratka ma 50–110, tusz długopisu 150–255, wnętrze cienia ≈ 0 (arkusz-01,
/// 2026-12-19). Do szukania wzoru wystarczy rdzeń kreski:
/// odczyt dostaje wycinek z oryginału.
fn contrast_cut(m: &mut [u8], l: &[u8], lhist: &[u32; 256], w: usize, h: usize) -> bool {
    // tło piksela = najjaśniejszy piksel okna ±r (r ≥ 7; grubsza kreska niż ~5 px, np. zbliżenie, poszerza okno, żeby
    // wnętrze kreski nie wyglądało jak tło)
    if w < 15 || h < 15 {
        return false;
    }
    let mut tmp = vec![0u8; w * h];
    let mut bg = vec![0u8; w * h];
    let contrast_bg = |r: usize, tmp: &mut [u8], bg: &mut [u8]| {
        max_filter_1d(l, tmp, w, h, 1, w, r);
        max_filter_1d(tmp, bg, h, w, w, 1, r);
    };
    contrast_bg(7, &mut tmp, &mut bg);
    // próg = połowa kontrastu mocnego tuszu tego zdjęcia (95. centyl kontrastu ≥ 32, bez wnętrz plam): kreska bledsza
    // niż pół najmocniejszego tuszu to kratka albo cień. Słaby tusz (ołówek, półmrok) obniża próg razem z sobą, więc
    // nie znika; gdy jest blady jak kratka, cięcie po prostu nic nie zmienia.
    let threshold = |bg: &[u8]| -> u8 {
        let mut hist = [0u32; 256];
        for i in 0..w * h {
            if m[i] != 0 {
                hist[(bg[i] - l[i].min(bg[i])) as usize] += 1;
            }
        }
        let n: u32 = hist[32..].iter().sum();
        let (mut acc, mut p95) = (0u32, 255usize);
        while p95 > 32 && 20 * (acc + hist[p95]) <= n {
            acc += hist[p95];
            p95 -= 1;
        }
        (p95 / 2).max(16) as u8
    };
    let mut tv = threshold(&bg);
    // grubość mocnego tuszu t (≈ 5 px w oknie stuknięcia na zdjęciu 1080 px) wyznacza skalę: „cienki pion” = blado do t
    // w bok, odcinek ≥ 2,5 t — ta sama kratka w innej skali zdjęcia daje te same decyzje
    let strong_m: Vec<u8> = (0..w * h).map(|i| (m[i] != 0 && bg[i] - l[i].min(bg[i]) >= tv) as u8).collect();
    let t = stroke_width(&strong_m, w, h).clamp(2, 16);
    let r = (3 * t).div_ceil(2);
    if r > 7 && w >= 2 * r + 1 && h >= 2 * r + 1 {
        contrast_bg(r, &mut tmp, &mut bg);
        tv = threshold(&bg);
    }
    let (side, run_min) = (t, (5 * t).div_ceil(2));
    // tylko kratka: wykryta okresowość (paper_grid) albo blade piksele (tv/4 ≤ kontrast < tv) układają się w cienkie
    // pionowe kreski (t w bok już nie blado, odcinek ≥ 2,5 t) — co najmniej 12% liczby pikseli mocnego tuszu (kratka pod
    // kątem, w cieniu). Druk ze zdjęcia ekranu ma blade tylko kreski ułamków (klatka 47), a zdjęcie książki szerokie blade
    // plamy tła (biurko, mysz) — oba zostają bez cięcia.
    let lo = tv / 4;
    let weak = |x: usize, y: usize| { let i = y * w + x; let d = bg[i] - l[i].min(bg[i]); m[i] != 0 && d >= lo && d < tv };
    let (mut vert, mut strong) = (0usize, 0usize);
    for x in 0..w {
        let mut run = 0usize;
        for y in 0..=h {
            if y < h && weak(x, y) && !(x >= side && weak(x - side, y)) && !(x + side < w && weak(x + side, y)) {
                run += 1;
            } else {
                if run >= run_min {
                    vert += run;
                }
                run = 0;
            }
            if y < h && m[y * w + x] != 0 && bg[y * w + x] - l[y * w + x].min(bg[y * w + x]) >= tv {
                strong += 1;
            }
        }
    }
    if 100 * vert < 12 * strong && !paper_grid(l, w, h, grid_thr(lhist, w * h)) {
        return false;
    }
    for i in 0..w * h {
        if m[i] != 0 && bg[i] - l[i].min(bg[i]) < tv {
            m[i] = 0;
        }
    }
    true
}

/// Próg jasnych kresek kratki: w połowie między 0,5. centylem jasności a bielą.
fn grid_thr(hist: &[u32; 256], n: usize) -> u8 {
    let lim = n as f64 * 0.005;
    let mut p = 0_usize;
    let mut acc = 0_u32;
    while p < 255 && ((acc + hist[p]) as f64) < lim {
        acc += hist[p];
        p += 1;
    }
    (p + ((255 - p) >> 1)) as u8
}

/// Czy to kratka: cienkie jasne kreski powtarzają się co stały odstęp (jak `paperGrid` w JS).
fn paper_grid(l: &[u8], w: usize, h: usize, thr: u8) -> bool {
    const T: usize = 5;
    const D: u8 = 10;
    const MAX_V: u8 = 255 - D; // dla v > 245 warunek v + 10 <= min(sąsiedzi <= 255) nigdy nie zachodzi
    let mut rows = vec![0_u32; h];
    let mut cols = vec![0_u32; w];
    for y in 0..h {
        let cur_row = &l[y * w..(y + 1) * w];
        let has_up = y >= T;
        let has_dn = y + T < h;
        let up_row = if has_up { &l[(y - T) * w..(y - T + 1) * w] } else { cur_row };
        let dn_row = if has_dn { &l[(y + T) * w..(y + T + 1) * w] } else { cur_row };
        let mut r_cnt = 0_u32;

        let x_mid_start = T.min(w);
        let x_mid_end = w.saturating_sub(T);
        for x in 0..x_mid_start {
            let v = cur_row[x];
            if v < thr || v > MAX_V { continue; }
            let vd = v + D;
            let up = if has_up { up_row[x] } else { 255 };
            let dn = if has_dn { dn_row[x] } else { 255 };
            let rt = if x + T < w { cur_row[x + T] } else { 255 };
            if vd <= up.min(dn) { r_cnt += 1; }
            if vd <= rt { cols[x] += 1; }
        }
        if x_mid_start < x_mid_end {
            if has_up && has_dn {
                let mut x = x_mid_start;
                #[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
                {
                    use core::arch::wasm32::*;
                    let v_thr = u8x16_splat(thr);
                    let v_max = u8x16_splat(MAX_V);
                    let v_d = u8x16_splat(D);
                    while x + 16 <= x_mid_end {
                        let cur = load_u8x16(&cur_row[x..x + 16]);
                        let in_range = v128_and(u8x16_ge(cur, v_thr), u8x16_le(cur, v_max));
                        if v128_any_true(in_range) {
                            let vd = u8x16_add_sat(cur, v_d);
                            let up = load_u8x16(&up_row[x..x + 16]);
                            let dn = load_u8x16(&dn_row[x..x + 16]);
                            let row_hit = v128_and(in_range, u8x16_le(vd, u8x16_min(up, dn)));
                            r_cnt += (u8x16_bitmask(row_hit) as u32).count_ones();

                            let lf = load_u8x16(&cur_row[x - T..x - T + 16]);
                            let rt = load_u8x16(&cur_row[x + T..x + T + 16]);
                            let col_hit = v128_and(in_range, u8x16_le(vd, u8x16_min(lf, rt)));
                            let mut cmask = u8x16_bitmask(col_hit) as u32;
                            while cmask != 0 {
                                let b = cmask.trailing_zeros() as usize;
                                cols[x + b] += 1;
                                cmask &= cmask - 1;
                            }
                        }
                        x += 16;
                    }
                }
                while x < x_mid_end {
                    let v = cur_row[x];
                    if v >= thr && v <= MAX_V {
                        let vd = v + D;
                        if vd <= up_row[x].min(dn_row[x]) { r_cnt += 1; }
                        if vd <= cur_row[x - T].min(cur_row[x + T]) { cols[x] += 1; }
                    }
                    x += 1;
                }
            } else {
                for x in x_mid_start..x_mid_end {
                    let v = cur_row[x];
                    if v < thr || v > MAX_V { continue; }
                    let vd = v + D;
                    let up = if has_up { up_row[x] } else { 255 };
                    let dn = if has_dn { dn_row[x] } else { 255 };
                    if vd <= up.min(dn) { r_cnt += 1; }
                    if vd <= cur_row[x - T].min(cur_row[x + T]) { cols[x] += 1; }
                }
            }
        }
        for x in x_mid_end.max(x_mid_start)..w {
            let v = cur_row[x];
            if v < thr || v > MAX_V { continue; }
            let vd = v + D;
            let up = if has_up { up_row[x] } else { 255 };
            let dn = if has_dn { dn_row[x] } else { 255 };
            let lf = if x >= T { cur_row[x - T] } else { 255 };
            if vd <= up.min(dn) { r_cnt += 1; }
            if vd <= lf { cols[x] += 1; }
        }
        rows[y] = r_cnt;
    }
    let period = |a: &[u32]| -> (f64, usize) {
        let len = a.len();
        let sum: u64 = a.iter().map(|&v| v as u64).sum();
        let mean = (sum as f64) / (len as f64);
        let centered: Vec<f64> = a.iter().map(|&v| (v as f64) - mean).collect();
        let mut v0 = 0.0;
        for &d in &centered {
            v0 += d * d;
        }
        let smax = (len as f64 / 2.5).floor() as usize;
        if v0 == 0.0 || smax < 8 {
            return (0.0, 0);
        }
        let mut r = vec![0.0_f64; smax + 2];
        let mut best = 0.0_f64;
        let scale = (len as f64) / v0;
        for s in 8..=smax {
            let mut acc = 0.0;
            for (&x, &y) in centered[..len - s].iter().zip(centered[s..].iter()) {
                acc += x * y;
            }
            r[s] = acc * scale / (len - s) as f64;
            if r[s] > best {
                best = r[s];
            }
        }
        // okres podstawowy: najmniejszy odstęp z siłą >= 85% najlepszej, lokalne maksimum
        for s in 8..=smax {
            if r[s] >= 0.85 * best && r[s] >= r[s - 1] && (s == smax || r[s] >= r[s + 1]) {
                return (r[s], s);
            }
        }
        (0.0, 0)
    };
    let (rr, rs) = period(&rows);
    let (cr, cs) = period(&cols);
    let ok_r = rr >= 0.6 && rs >= 16;
    let ok_c = cr >= 0.6 && cs >= 16;
    (ok_r && ok_c && (rs as f64 - cs as f64).abs() <= 0.25 * rs.max(cs) as f64)
        || (ok_c && h < 3 * cs)
        || (ok_r && w < 3 * rs)
}

/// Pełne ciemne plamy (ramka ekranu, tkanina pod kartką) to nie tusz: piksel, wokół którego cały kwadrat o boku 6·t+1
/// (t = mediana grubości pionowych odcinków tuszu) jest tuszem, usuwamy z otoczką 2× większą; gdy celownik (px, py) leży
/// w strefie plamy, plama jest tłem (ciemny ekran bez negatywu) i nic nie ruszamy. Jak removeSolid w formula-image.js.
fn remove_solid(m: &mut [u8], w: usize, h: usize, px: f64, py: f64) {
    let mut hist = vec![0u32; h + 1];
    let mut n_runs = 0u32;
    let mut max_run = 0usize;
    // Przebieg wiersz-po-wierszu (sekwencyjny w L1) zamiast skanowania kolumnami ze skokiem `w`.
    let mut run = vec![0u32; w];
    for y in 0..h {
        let m_row = &m[y * w..(y + 1) * w];
        for (r, &v) in run.iter_mut().zip(m_row.iter()) {
            if v != 0 {
                *r += 1;
            } else if *r != 0 {
                let len = *r as usize;
                hist[len] += 1;
                n_runs += 1;
                if len > max_run {
                    max_run = len;
                }
                *r = 0;
            }
        }
    }
    for &r in &run {
        if r != 0 {
            let len = r as usize;
            hist[len] += 1;
            n_runs += 1;
            if len > max_run {
                max_run = len;
            }
        }
    }
    if n_runs == 0 {
        return;
    }
    let (mut t, mut acc) = (0usize, 0u32);
    while acc <= n_runs >> 1 {
        t += 1;
        acc += hist[t];
    }
    let r = 3usize.max(3 * t);
    if max_run < 2 * r + 1 {
        return; // bez tak długiego pionowego odcinka nie ma pełnego kwadratu
    }
    let w1 = w + 1;
    let mut integ = vec![0u32; w1 * (h + 1)];
    let mut box_sum = |src: &[u8], rad: usize, out: &mut [u8], full: bool| {
        for y in 0..h {
            let mut s = 0u32;
            for x in 0..w {
                s += src[y * w + x] as u32;
                integ[(y + 1) * w1 + x + 1] = integ[y * w1 + x + 1] + s;
            }
        }
        let area = ((2 * rad + 1) * (2 * rad + 1)) as u32;
        for y in 0..h {
            let (y0, y1) = (y.saturating_sub(rad), h.min(y + rad + 1));
            for x in 0..w {
                let (x0, x1) = (x.saturating_sub(rad), w.min(x + rad + 1));
                let v = integ[y1 * w1 + x1] + integ[y0 * w1 + x0] - integ[y0 * w1 + x1] - integ[y1 * w1 + x0];
                out[y * w + x] = if full {
                    (x >= rad && y >= rad && x + rad < w && y + rad < h && v == area) as u8
                } else {
                    (v > 0) as u8
                };
            }
        }
    };
    let mut core = vec![0u8; w * h];
    box_sum(m, r, &mut core, true);
    if !core.iter().any(|&v| v != 0) {
        return;
    }
    let mut kill = vec![0u8; w * h];
    box_sum(&core, 2 * r, &mut kill, false);
    let (tx, ty) = (px.floor().max(0.0).min((w - 1) as f64) as usize, py.floor().max(0.0).min((h - 1) as f64) as usize);
    if kill[ty * w + tx] != 0 {
        return;
    }
    for (v, &k) in m.iter_mut().zip(kill.iter()) {
        if k != 0 {
            *v = 0;
        }
    }
}

/// Bloki wierszy z tuszem `[y0, y1)` w zakresie kolumn `[x0, x1)` i wierszy `[ya, yb)`.
fn row_blocks(m: &[u8], w: usize, x0: usize, x1: usize, ya: usize, yb: usize, k: f64) -> Vec<(usize, usize)> {
    let mut raw: Vec<(usize, usize)> = Vec::new();
    let mut y = ya;
    while y < yb {
        let row = &m[y * w + x0..y * w + x1];
        if !row.iter().any(|&v| v != 0) {
            y += 1;
            continue;
        }
        let a = y;
        while y < yb {
            let r = &m[y * w + x0..y * w + x1];
            if !r.iter().any(|&v| v != 0) {
                break;
            }
            y += 1;
        }
        raw.push((a, y));
    }

    let mut out: Vec<(usize, usize)> = Vec::with_capacity(raw.len());
    for (i, &r) in raw.iter().enumerate() {
        if let Some(last) = out.last_mut() {
            let prev = raw[i - 1];
            let prev_h = prev.1 - prev.0;
            let r_h = r.1 - r.0;
            // kreska ułamka łączy licznik z mianownikiem przy większej przerwie (do 0,6 wyższego): kreska ≤ 3 px jako osobny
            // blok albo płaska kreska przy przerwie, która przykrywa ≥ połowę drugiej strony. Jak rowBlocks w formula-image.js.
            let c = prev_h.max(r_h);
            let cf = c as f64;
            let reg = 3usize.max((0.3 * cf).ceil() as usize);
            let (min_len, max_t) = (0.5 * cf, 3f64.max(0.25 * cf));
            let thin = prev_h.min(r_h) <= 3
                || bar_len(m, w, x0, x1, prev.0.max(prev.1.saturating_sub(reg)), prev.1, min_len, max_t, cf) as f64
                    >= 0.5 * ink_w(m, w, x0, x1, r) as f64
                || bar_len(m, w, x0, x1, r.0, r.1.min(r.0 + reg), min_len, max_t, cf) as f64
                    >= 0.5 * ink_w(m, w, x0, x1, prev) as f64;
            let lim = if thin {
                (0.6 * cf).max(4.0)
            } else {
                (k * ((last.1 - last.0).max(r_h) as f64)).max(4.0)
            };
            if ((r.0 - last.1) as f64) < lim {
                last.1 = r.1;
            } else {
                out.push(r);
            }
        } else {
            out.push(r);
        }
    }
    out
}

/// Łączna długość kresek ułamka w wierszach `[ya, yb)`: poziome odcinki ≥ `min_len`, cienkie (≤ `max_t`), bez daszka √
/// (od lewego końca daszka znak √ schodzi w dół przez ≥ 0,4 wysokości; kreska ułamka kończy się po 1–2 wierszach).
#[allow(clippy::too_many_arguments)]
fn bar_len(m: &[u8], w: usize, x0: usize, x1: usize, ya: usize, yb: usize, min_len: f64, max_t: f64, c: f64) -> usize {
    let h = m.len() / w;
    let (down, back) = ((0.4 * c).ceil() as usize, (0.3 * c).ceil() as usize);
    let mut seen = vec![false; x1 - x0];
    let mut total = 0usize;
    for y in ya..yb {
        let mut x = x0;
        while x < x1 {
            if m[y * w + x] == 0 {
                x += 1;
                continue;
            }
            let s = x;
            while x < x1 && m[y * w + x] != 0 {
                x += 1;
            }
            if ((x - s) as f64) < min_len {
                continue;
            }
            let mx = (s + x) >> 1;
            let (mut t0, mut t1) = (y, y);
            while t0 > 0 && m[(t0 - 1) * w + mx] != 0 {
                t0 -= 1;
            }
            while t1 + 1 < h && m[(t1 + 1) * w + mx] != 0 {
                t1 += 1;
            }
            if ((t1 - t0 + 1) as f64) > max_t {
                continue;
            }
            let (xa, xb) = (x0.max(s.saturating_sub(back)), (x1 - 1).min(s + 2));
            let rows = (t1 + 1..=t1 + down)
                .take_while(|&yy| yy < h)
                .filter(|&yy| m[yy * w + xa..=yy * w + xb].iter().any(|&v| v != 0))
                .count();
            if rows as f64 >= 0.7 * down as f64 {
                continue; // daszek √
            }
            for xx in s..x {
                if !seen[xx - x0] {
                    seen[xx - x0] = true;
                    total += 1;
                }
            }
        }
    }
    total
}

/// Szerokość tuszu bloku wierszy `q` w paśmie `[x0, x1)`.
fn ink_w(m: &[u8], w: usize, x0: usize, x1: usize, q: (usize, usize)) -> usize {
    let (mut lo, mut hi) = (usize::MAX, 0usize);
    for y in q.0..q.1 {
        let row = &m[y * w + x0..y * w + x1];
        if let Some(a) = row.iter().position(|&v| v != 0) {
            lo = lo.min(x0 + a);
            hi = hi.max(x0 + row.iter().rposition(|&v| v != 0).unwrap());
        }
    }
    if lo == usize::MAX { 0 } else { hi - lo + 1 }
}

/// Czy grupa `[x0, xl]` kończy się przecinkiem przed przerwą `d` px (jak `commaEnd` w JS): składowa spójna od
/// najniższego tuszu w ostatniej kolumnie ≤ 0,4·d, co najmniej 3 px szerokości, wyższa niż szeroka i przy znaku po lewej. Wynik nie zależy od
/// kolejności zalewania — przerwanie oznacza, że ramka składowej już przekroczyła limit.
fn comma_end(m: &[u8], w: usize, y0: usize, y1: usize, x0: usize, xl: usize, d: f64) -> bool {
    let mut sy: i64 = -1;
    for y in (y0..y1).rev() {
        if m[y * w + xl] != 0 { sy = y as i64; break; }
    }
    if sy < 0 { return false; }
    let sy = sy as usize;
    let lim = 0.4 * d;
    let mut seen = std::collections::HashSet::new();
    seen.insert(sy * w + xl);
    let mut stack = vec![sy * w + xl];
    let (mut bx0, mut by0, mut by1) = (xl, sy, sy);
    while let Some(k) = stack.pop() {
        let (x, y) = (k % w, k / w);
        if x < bx0 { bx0 = x; }
        if y < by0 { by0 = y; }
        if y > by1 { by1 = y; }
        if (by1 - by0 + 1) as f64 > lim || (xl - bx0 + 1) as f64 > lim { return false; }
        for dy in -1_i64..=1 {
            for dx in -1_i64..=1 {
                let (xx, yy) = (x as i64 + dx, y as i64 + dy);
                if xx < x0 as i64 || xx > xl as i64 || yy < y0 as i64 || yy >= y1 as i64 { continue; }
                let q = yy as usize * w + xx as usize;
                if m[q] == 0 || !seen.insert(q) { continue; }
                stack.push(q);
            }
        }
    }
    let (cw, ch) = ((xl - bx0 + 1) as f64, (by1 - by0 + 1) as f64);
    // przecinek przylega do znaku po lewej; okrągły znak z odstępem z obu stron to kropka mnożenia: 5×6 px dzieliło „3 + 4 · (7 − 2)”
    let near = bx0.saturating_sub((0.4 * d) as usize).max(x0);
    let dot = ch < 1.5 * cw && (y0..y1).all(|y| m[y * w + near..y * w + bx0].iter().all(|&v| v == 0));
    cw >= 3.0 && ch >= 1.2 * cw && !dot
}

/// Grupy kolumn w paśmie `[xa, xb)` z tuszem w wierszach `[y0, y1)` linii wysokości `lh`: rozdziela przerwa > gap_k·lh,
/// a po przecinku już > COMMA_K·lh.
#[allow(clippy::too_many_arguments)]
fn col_groups(m: &[u8], w: usize, xa: usize, xb: usize, y0: usize, y1: usize, lh: f64, gap_k: f64) -> Vec<(usize, usize)> {
    let mut has_col = vec![0_u8; xb - xa];
    for y in y0..y1 {
        let row = &m[y * w + xa..y * w + xb];
        for (dst, &v) in has_col.iter_mut().zip(row.iter()) {
            *dst |= v;
        }
    }

    let mut out = Vec::new();
    let mut a: i32 = -1;
    let mut end: i32 = -1;
    for (i, &has) in has_col.iter().enumerate() {
        if has == 0 { continue; }
        let xi = (xa + i) as i32;
        let d = (xi - end) as f64;
        if a >= 0 && (d > gap_k * lh || (d > COMMA_K * lh && comma_end(m, w, y0, y1, a as usize, end as usize, d))) {
            out.push((a as usize, (end + 1) as usize));
            a = -1;
        }
        if a < 0 { a = xi; }
        end = xi;
    }
    if a >= 0 {
        out.push((a as usize, (end + 1) as usize));
    }
    out
}

/// Zwraca posortowane zakresy `[y0, y1)` kandydatów linii dla `lineCandidates` (najbliżej `aim_y` w `0..1`).
pub fn line_candidate_ranges(src: &[u8], w: usize, h: usize, aim_y: f64) -> Vec<(usize, usize)> {
    if w == 0 || h == 0 {
        return Vec::new();
    }
    let ay = if aim_y.is_finite() { aim_y.clamp(0.0, 1.0) } else { 0.5 };
    let m = ink_mask(src, w, h);
    let mut groups = row_blocks(&m, w, 0, w, 0, h, ROW_K);

    let mut i = 0;
    while i < groups.len() {
        let tall = groups.iter().map(|p| p.1 - p.0).max().unwrap_or(0);
        let g = groups[i];
        let gh = g.1 - g.0;
        if (gh as f64) >= (tall as f64) * 0.5 || g.0 <= 1 || g.1 >= h - 1 {
            i += 1;
            continue;
        }
        let up = if i > 0 { (g.0 - groups[i - 1].1) as f64 } else { f64::INFINITY };
        let dn = if i + 1 < groups.len() { (groups[i + 1].0 - g.1) as f64 } else { f64::INFINITY };
        if up.min(dn) >= (0.15 * (tall as f64)).max(4.0) {
            i += 1;
            continue;
        }
        let j = if up <= dn { i - 1 } else { i + 1 };
        groups[j] = (groups[j].0.min(g.0), groups[j].1.max(g.1));
        groups.remove(i);
        i = 0;
    }

    if groups.len() < 2 {
        return Vec::new();
    }
    let tall = groups.iter().map(|p| p.1 - p.0).max().unwrap_or(0);
    let half_tall = (tall as f64) * 0.5;
    let target = ay * (h as f64);
    let idist = |p: &(usize, usize)| -> f64 {
        let a = p.0 as f64;
        let b = p.1 as f64;
        if target < a { a - target } else if target > b { target - b } else { 0.0 }
    };

    let mut kept: Vec<(usize, usize)> = groups
        .into_iter()
        .filter(|p| ((p.1 - p.0) as f64) >= half_tall)
        .collect();

    kept.sort_by(|p, q| {
        let ip = idist(p);
        let iq = idist(q);
        let dp = (((p.0 + p.1) as f64) * 0.5 - target).abs();
        let dq = (((q.0 + q.1) as f64) * 0.5 - target).abs();
        ip.total_cmp(&iq)
            .then_with(|| dp.total_cmp(&dq))
            .then_with(|| (q.1 - q.0).cmp(&(p.1 - p.0)))
    });
    kept
}

/// Prostokąt wzoru wokół punktu `(px, py)` z gotowej maski tuszu `m`.
fn find_formula_at_from_mask(m: &mut [u8], w: usize, h: usize, px: f64, py: f64, gap_k: f64) -> Option<Rect> {
    if w == 0 || h == 0 {
        return None;
    }
    let gk = if gap_k.is_finite() && gap_k > 0.0 { gap_k } else { GAP_K };
    remove_solid(m, w, h, px, py);
    let mut xa = ((px - 0.25 * (w as f64)).floor().max(0.0) as usize).min(w);
    let mut xb = ((px + 0.25 * (w as f64)).ceil().max(0.0) as usize).min(w);
    let mut found: Option<Rect> = None;

    for pass in 0..2 {
        let bl = row_blocks(m, w, xa, xb, 0, h, ROW_K);
        let mut b = bl.iter().copied().find(|q| py >= q.0 as f64 && py < q.1 as f64);
        if b.is_none() {
            let mut best = f64::INFINITY;
            for &q in &bl {
                let d = if py < q.0 as f64 { q.0 as f64 - py } else { py - q.1 as f64 + 1.0 };
                if d < best && d <= (q.1 - q.0) as f64 {
                    best = d;
                    b = Some(q);
                }
            }
        }
        let b = match b {
            Some(v) => v,
            None => return if pass > 0 { found } else { None },
        };
        let lh = (b.1 - b.0) as f64;
        let gr = col_groups(m, w, 0, w, b.0, b.1, lh, gk);
        let mut g = gr.iter().copied().find(|q| px >= q.0 as f64 && px < q.1 as f64);
        if g.is_none() {
            let mut best = f64::INFINITY;
            for &q in &gr {
                let d = if px < q.0 as f64 { q.0 as f64 - px } else { px - q.1 as f64 + 1.0 };
                if d < best && d <= 2.0 * gk * lh {
                    best = d;
                    g = Some(q);
                }
            }
        }
        let g = match g {
            Some(v) => v,
            None => return if pass > 0 { found } else { None },
        };
        found = Some(Rect {
            x: g.0 as i32,
            y: b.0 as i32,
            w: (g.1 - g.0) as i32,
            h: (b.1 - b.0) as i32,
        });
        xa = g.0;
        xb = g.1;
    }

    let r = found?;
    let mg = (js_round(0.04 * (r.h as f64)) as i32).max(3);
    let x0 = (r.x - mg).max(0);
    let y0 = (r.y - mg).max(0);
    let x1 = (r.x + r.w + mg).min(w as i32);
    let y1 = (r.y + r.h + mg).min(h as i32);
    Some(Rect { x: x0, y: y0, w: x1 - x0, h: y1 - y0 })
}

/// Prostokąt wzoru wokół punktu `(px, py)` z jawnym progiem przerwy `gap_k` (domyślnie `GAP_K`).
pub fn find_formula_at_with_gap(src: &[u8], w: usize, h: usize, px: f64, py: f64, gap_k: f64) -> Option<Rect> {
    if w == 0 || h == 0 {
        return None;
    }
    let mut m = ink_mask(src, w, h);
    find_formula_at_from_mask(&mut m, w, h, px, py, gap_k)
}

/// Prostokąt wzoru wokół punktu `(px, py)` albo `None`.
pub fn find_formula_at(src: &[u8], w: usize, h: usize, px: f64, py: f64) -> Option<Rect> {
    find_formula_at_with_gap(src, w, h, px, py, GAP_K)
}

/// Wszystkie prostokąty wzorów na stronie z gotowej maski tuszu `m`, posortowane z góry na dół.
fn find_all_formulas_from_mask(m: &[u8], w: usize, h: usize, gap_k: f64) -> Vec<Rect> {
    if w == 0 || h == 0 {
        return Vec::new();
    }
    let gk = if gap_k.is_finite() && gap_k > 0.0 { gap_k } else { GAP_K };
    let mut out = Vec::new();
    all_in_band(m, w, h, 0, w, 0, h, gk, 0, &mut out);
    out.sort_by(|p, q| p.y.cmp(&q.y).then_with(|| p.x.cmp(&q.x)));
    out
}

/// Bloki wierszy w paśmie, w nich grupy kolumn; grupa z kilkoma blokami wierszy (kolumna wzorów pod sobą, którą na całej
/// szerokości strony skleiła krawędź kartki czy inna kolumna) dzieli się dalej, aż ramka to jedna linijka — tak jak stuknięcie.
#[allow(clippy::too_many_arguments)]
fn all_in_band(m: &[u8], w: usize, h: usize, xa: usize, xb: usize, ya: usize, yb: usize, gk: f64, depth: u32, out: &mut Vec<Rect>) {
    for b in row_blocks(m, w, xa, xb, ya, yb, ROW_K) {
        for g in col_groups(m, w, xa, xb, b.0, b.1, (b.1 - b.0) as f64, gk) {
            let rb = row_blocks(m, w, g.0, g.1, b.0, b.1, ROW_K);
            if rb.is_empty() { continue; }
            if rb.len() > 1 && depth < 4 {
                all_in_band(m, w, h, g.0, g.1, b.0, b.1, gk, depth + 1, out);
                continue;
            }
            let y0 = rb[0].0 as i32;
            let y1 = rb[rb.len() - 1].1 as i32;
            let mg = (js_round(0.04 * ((y1 - y0) as f64)) as i32).max(3);
            let x0 = (g.0 as i32 - mg).max(0);
            let yy = (y0 - mg).max(0);
            let x1 = (g.1 as i32 + mg).min(w as i32);
            let yy1 = (y1 + mg).min(h as i32);
            out.push(Rect { x: x0, y: yy, w: x1 - x0, h: yy1 - yy });
        }
    }
}

/// Wszystkie prostokąty wzorów na stronie z jawnym progiem przerwy `gap_k`, posortowane z góry na dół.
pub fn find_all_formulas_with_gap(src: &[u8], w: usize, h: usize, gap_k: f64) -> Vec<Rect> {
    if w == 0 || h == 0 {
        return Vec::new();
    }
    let m = ink_mask(src, w, h);
    find_all_formulas_from_mask(&m, w, h, gap_k)
}

/// Wszystkie prostokąty wzorów na stronie, posortowane z góry na dół.
pub fn find_all_formulas(src: &[u8], w: usize, h: usize) -> Vec<Rect> {
    find_all_formulas_with_gap(src, w, h, GAP_K)
}

// Płaszczyzny robocze `frame_without_flat`: po wykryciu tuszu obraz RGBA nie jest już potrzebny, więc jego cztery bajty na piksel
// niosą jasność, kontrast i znaczniki. Dzięki temu drugie podejście nie podnosi szczytu pamięci (w iOS obok modelu liczy się każdy MB).
const LUMA: usize = 0;
const CONTRAST: usize = 1;
const MARK: usize = 2;
const INK: u8 = 1;
const SEEN: u8 = 2;
/// Tło, a nie pismo.
const WALL: u8 = 4;
/// Z tego: duże płaszczyzny i obwódki.
const BIG: u8 = 8;
/// I jeszcze długie, wąskie pasy.
const PLANE: u8 = 16;
/// Da się tu dojść od celownika bez wchodzenia na tło.
const HERE: u8 = 32;
/// Tuż przy dużej płaszczyźnie.
const ALONG: u8 = 64;
const DONE: u8 = 128;

/// Ramka składowej, końce włącznie: `(x0, y0, x1, y1)`.
type Span = (usize, usize, usize, usize);

/// Zalewa odcinkami obszar od `start` (`diag` = 1 także po skosie): ustawia bity `set`, zdejmuje `clear`, woła `visit(piksel, x, y)`.
/// Po zalaniu piksel nie może już spełniać `open`. Na stosie są tylko początki odcinków, nie każdy piksel. Oddaje ramkę obszaru.
#[allow(clippy::too_many_arguments)]
fn flood(p: &mut [u8], w: usize, h: usize, start: usize, diag: usize, open: impl Fn(&[u8]) -> bool, set: u8, clear: u8, mut visit: impl FnMut(&[u8], usize, usize)) -> Span {
    let mut stack = vec![start as u32];
    let mut b = (w, h, 0usize, 0usize);
    while let Some(i) = stack.pop() {
        let y = i as usize / w;
        let row = &mut p[y * w * 4..(y + 1) * w * 4];
        let (mut x0, mut x1) = (i as usize % w, i as usize % w);
        if !open(&row[x0 * 4..x0 * 4 + 4]) {
            continue;
        }
        while x0 > 0 && open(&row[x0 * 4 - 4..x0 * 4]) {
            x0 -= 1;
        }
        while x1 + 1 < w && open(&row[x1 * 4 + 4..x1 * 4 + 8]) {
            x1 += 1;
        }
        for x in x0..=x1 {
            row[x * 4 + MARK] = row[x * 4 + MARK] & !clear | set;
            visit(&row[x * 4..x * 4 + 4], x, y);
        }
        b = (b.0.min(x0), b.1.min(y), b.2.max(x1), b.3.max(y));
        for yy in [y.wrapping_sub(1), y + 1] {
            if yy >= h {
                continue;
            }
            let mut before = false;
            for x in x0.saturating_sub(diag)..=(x1 + diag).min(w - 1) {
                let at = (yy * w + x) * 4;
                let now = open(&p[at..at + 4]);
                if now && !before {
                    stack.push((yy * w + x) as u32);
                }
                before = now;
            }
        }
    }
    b
}

/// Kontrast w prostokącie `q`: o ile piksel jest ciemniejszy od domknięcia jasności (max, potem min w oknie 2·FLAT_R+1). Pismo jest węższe
/// od okna i ciemniejsze od obu stron, więc domknięcie je zakrywa; ciemna płaszczyzna i jej brzeg mają kontrast 0.
fn flat_contrast(p: &mut [u8], w: usize, q: Span) {
    let (cw, ch) = (q.2 - q.0 + 1, q.3 - q.1 + 1);
    let mut a = Vec::with_capacity(cw * ch);
    for row in p.chunks_exact(4 * w).skip(q.1).take(ch) {
        a.extend(row[4 * q.0..4 * (q.0 + cw)].chunks_exact(4).map(|v| v[LUMA]));
    }
    let mut b = vec![0u8; cw * ch];
    for _ in 0..2 {
        max_filter_1d(&a, &mut b, cw, ch, 1, cw, FLAT_R);
        max_filter_1d(&b, &mut a, ch, cw, cw, 1, FLAT_R);
        a.iter_mut().for_each(|v| *v = 255 - *v); // min = max odwróconego
    }
    for (row, top) in p.chunks_exact_mut(4 * w).skip(q.1).zip(a.chunks_exact(cw)) {
        for (v, &t) in row[4 * q.0..].chunks_exact_mut(4).zip(top) {
            v[CONTRAST] = t.saturating_sub(v[LUMA]);
        }
    }
}

/// Drugie podejście do ramki, gdy w pierwszej (`ra`) jest tło, a nie tylko pismo: ciemna strona wokół jasnej karty albo brzeg panelu
/// o innym odcieniu tuż pod wzorem (karty 2026-12-23). Składowe tuszu bez kontrastu (`flat_contrast`) to tło: wypadają całe, a pismo
/// zostaje co do piksela. Nowa ramka wchodzi tylko wtedy, gdy nie gubi niczego, co może być znakiem; w razie wątpliwości zostaje `ra`.
/// `p` to płaszczyzny robocze z wypełnionym `LUMA` i `INK`.
fn frame_without_flat(p: &mut [u8], w: usize, h: usize, px: f64, py: f64, gap_k: f64, ra: Rect) -> Rect {
    let k = 2 * FLAT_R + 1;
    if w < k || h < k {
        return ra;
    }
    let flat = |q: &[u8]| q[CONTRAST] < FLAT_MIN;
    // zwykła kartka: w ramce samo pismo, więc nie ma czego poprawiać i nie liczymy całego okna
    let (x0, y0, x1, y1) = (ra.x as usize, ra.y as usize, (ra.x + ra.w) as usize, (ra.y + ra.h) as usize);
    let pad = 2 * FLAT_R;
    flat_contrast(p, w, (x0.saturating_sub(pad), y0.saturating_sub(pad), (x1 + pad).min(w) - 1, (y1 + pad).min(h) - 1));
    if (y0..y1).all(|y| p[(y * w + x0) * 4..(y * w + x1) * 4].chunks_exact(4).all(|q| q[MARK] & INK == 0 || !flat(q))) {
        return ra;
    }
    flat_contrast(p, w, (0, 0, w - 1, h - 1));

    let (tx, ty) = ((px.max(0.0) as usize).min(w - 1), (py.max(0.0) as usize).min(h - 1));
    let mut frames: Vec<Span> = Vec::new();
    let mut kept: Vec<(Span, usize, usize)> = Vec::new(); // ramka, piksel startowy, liczba pikseli
    let mut dropped = false;
    for start in 0..w * h {
        if p[start * 4 + MARK] & (INK | SEEN) != INK {
            continue;
        }
        let (mut n, mut n_flat, mut side) = (0usize, 0usize, [false; 4]); // side: z której strony celownika jest ten tusz
        let q = flood(p, w, h, start, 1, |v| v[MARK] & (INK | SEEN) == INK, SEEN, 0, |v, x, y| {
            n += 1;
            n_flat += flat(v) as usize;
            side[0] |= x == tx && y <= ty;
            side[1] |= x == tx && y > ty;
            side[2] |= y == ty && x <= tx;
            side[3] |= y == ty && x > tx;
        });
        let (cw, ch) = (q.2 - q.0 + 1, q.3 - q.1 + 1);
        let on_ra = q.2 as i32 >= ra.x && q.3 as i32 >= ra.y && (q.0 as i32) < ra.x + ra.w && (q.1 as i32) < ra.y + ra.h;
        let flat_part = 2 * n_flat > n;
        // otwarty kształt (√, nawias) widać z celownika najwyżej z dwóch stron, obwódkę i otoczenie karty co najmniej z trzech
        let round = side.iter().filter(|&&s| s).count() >= 3;
        if !flat_part && !(round && 2 * cw >= w && 2 * ch >= h) {
            kept.push((q, start, n));
            continue;
        }
        let big = cw >= k && ch >= k;
        let page = (2 * cw >= w || 2 * ch >= h) && (q.0 == 0 || q.1 == 0 || q.2 + 1 == w || q.3 + 1 == h);
        if on_ra && big && !page {
            if !round {
                return ra; // litera grubsza niż 2·FLAT_R w środku też wygląda jak tło
            }
            frames.push(q);
        }
        dropped |= on_ra && (flat_part || n_flat >= k * k);
        let set = WALL | if big { BIG } else { 0 } | if big || n_flat >= k * k { PLANE } else { 0 };
        flood(p, w, h, start, 1, |v| v[MARK] & (INK | WALL) == INK, set, 0, |_, _, _| ());
    }
    let tap = ty * w + tx;
    // karta ma w środku pismo
    let cards = frames.iter().all(|f| {
        kept.iter().any(|(q, _, _)| q.0 > f.0 && q.1 > f.1 && q.2 < f.2 && q.3 < f.3 && (q.2 - q.0).max(q.3 - q.1) >= 8)
    });
    if !dropped || !cards || p[tap * 4 + MARK] & WALL != 0 {
        return ra;
    }
    // resztki obwódki leżą wzdłuż tła; pismo najwyżej o nie zahacza
    {
        let mut a: Vec<u8> = p.chunks_exact(4).map(|q| q[MARK] & BIG).collect();
        let mut b = vec![0u8; w * h];
        max_filter_1d(&a, &mut b, w, h, 1, w, FLAT_R / 2);
        max_filter_1d(&b, &mut a, h, w, w, 1, FLAT_R / 2);
        p.chunks_exact_mut(4).zip(&a).filter(|(_, &v)| v != 0).for_each(|(q, _)| q[MARK] |= ALONG);
    }
    // pismo z sąsiedniej karty (za ciemnym tłem) to nie ten wzór: zostaje to, do czego da się dojść od celownika bez wchodzenia na tło
    flood(p, w, h, tap, 0, |v| v[MARK] & (WALL | HERE) == 0, HERE, 0, |_, _, _| ());
    let mut rim: Vec<Span> = Vec::new();
    kept.retain(|&(q, start, n)| {
        let on = p[start * 4 + MARK] & HERE != 0;
        let mut near = 0usize;
        flood(p, w, h, start, 1, |v| v[MARK] & (INK | WALL | DONE) == INK, DONE, 0, |v, _, _| near += (v[MARK] & ALONG != 0) as usize);
        let keep = on && 2 * near < n;
        if !keep {
            flood(p, w, h, start, 1, |v| v[MARK] & (INK | WALL) == INK, 0, INK, |_, _, _| ());
            if on {
                rim.push(q);
            }
        }
        keep
    });
    let rb = {
        let mut ink: Vec<u8> = p.chunks_exact(4).map(|q| (q[MARK] & (INK | WALL) == INK) as u8).collect();
        find_formula_at_from_mask(&mut ink, w, h, px, py, gap_k)
    };
    let Some(rb) = rb else { return ra };
    if (rb.w as i64) * (rb.h as i64) >= (ra.w as i64) * (ra.h as i64) {
        return ra;
    }

    // Odstęp składowej od nowej ramki w poziomie i w pionie; ujemny = zachodzą na siebie.
    let gaps = |q: &Span| {
        ((rb.x - 1 - q.2 as i32).max(q.0 as i32 - rb.x - rb.w), (rb.y - 1 - q.3 as i32).max(q.1 as i32 - rb.y - rb.h))
    };
    let sticks_out = |q: &Span| (q.0 as i32) < rb.x || (q.1 as i32) < rb.y || q.2 as i32 >= rb.x + rb.w || q.3 as i32 >= rb.y + rb.h;
    let like_sign = |q: &Span| {
        let size = (q.2 - q.0).max(q.3 - q.1) as f64;
        size >= 0.3 * rb.h as f64 && size <= 1.5 * rb.h as f64
    };
    // coś wielkości znaku tuż obok wzoru zostało za ramką: „1” leżąca wzdłuż cienia albo znak po szerszym odstępie („1  + 2”)
    let beside = |q: &Span| like_sign(q) && (0..=rb.h).contains(&gaps(q).0) && gaps(q).1 < 0;
    if kept.iter().any(|(q, _, _)| beside(q) || (gaps(q).0 < 0 && gaps(q).1 < 0 && sticks_out(q))) || rim.iter().any(beside) {
        return ra;
    }
    // znak, który wypadł razem z tłem: blady (ołówek, wykładnik) albo napisany na płaszczyźnie (mianownik na brzegu panelu). Płaszczyzna
    // sama w sobie nie ma kontrastu, więc każdy jej kontrastowy kawałek wielkości znaku to pismo
    let lost = |v: &[u8]| v[MARK] & (WALL | DONE) == WALL && (!flat(v) || v[MARK] & PLANE == 0);
    for y in (rb.y - rb.h / 2).max(0)..(rb.y + rb.h + rb.h / 2).min(h as i32) {
        for x in (rb.x - rb.h).max(0)..(rb.x + rb.w + rb.h).min(w as i32) {
            let i = y as usize * w + x as usize;
            if !lost(&p[i * 4..i * 4 + 4]) {
                continue;
            }
            let q = flood(p, w, h, i, 1, lost, DONE, 0, |_, _, _| ());
            let (gx, gy) = gaps(&q);
            if like_sign(&q) && sticks_out(&q) && ((gx <= rb.h && gy < 0) || (gx < 0 && gy <= rb.h / 2)) {
                return ra;
            }
        }
    }
    let plane = |x: i32, y: i32| x >= 0 && y >= 0 && x < w as i32 && y < h as i32 && p[(y as usize * w + x as usize) * 4 + MARK] & PLANE != 0;
    // płaszczyzna tuż za ramką z każdej strony: to sama karta w odwróconej jasności, a „pismo” to wnętrze zamkniętej cyfry (0, 6, 8)
    let (cx, cy) = (rb.x + rb.w / 2, rb.y + rb.h / 2);
    if (1..=rb.h / 2).any(|d| plane(rb.x - d, cy)) && (1..=rb.h / 2).any(|d| plane(rb.x + rb.w - 1 + d, cy))
        && (1..=rb.h / 2).any(|d| plane(cx, rb.y - d)) && (1..=rb.h / 2).any(|d| plane(cx, rb.y + rb.h - 1 + d)) {
        return ra;
    }
    // cień na kartce też wygląda jak tło, ale może mieć w sobie litery tego samego wzoru (podręcznik: „y = eᵃˣ” w cieniu grzbietu). Brzeg karty
    // jest w każdym wierszu tak samo ciemny; cień z literami raz jasny, raz czarny
    let shaded = [-1i32, 1].into_iter().any(|dir| {
        let from = if dir < 0 { rb.x } else { rb.x + rb.w - 1 };
        let (mut lo, mut hi) = (255u8, 0u8);
        for y in rb.y..rb.y + rb.h {
            if let Some(d) = (1..=rb.h).find(|&d| plane(from + dir * d, y)) {
                let low = (d..d + 8).map(|d| from + dir * d).filter(|&x| x >= 0 && x < w as i32).map(|x| p[(y as usize * w + x as usize) * 4 + LUMA]).min().unwrap_or(255);
                (lo, hi) = (lo.min(low), hi.max(low));
            }
        }
        lo <= 64 && hi - lo >= 40
    });
    // przygaszony papier w samej ramce: cień leży na wzorze, maska gubi w nim znaki i ramka objęłaby tylko te ocalałe
    let (mut paper, mut dim) = (0usize, 0usize);
    for y in rb.y as usize..(rb.y + rb.h) as usize {
        for q in p[(y * w + rb.x as usize) * 4..(y * w + (rb.x + rb.w) as usize) * 4].chunks_exact(4).filter(|q| flat(q)) {
            paper += 1;
            dim += (q[LUMA] < PAPER_MIN) as usize;
        }
    }
    if shaded || 10 * dim > paper { ra } else { rb }
}

/// Złączony potok wykrywania wzoru w miejscu: `whiten_background` → `clean_paper` → `find_formula_at_with_gap` → `frame_without_flat`
/// (tego ostatniego nie ma ani ścieżka krokowa, ani wykrywanie wszystkich wzorów). Bufor `buf` służy potem za pamięć roboczą: po powrocie nie jest już obrazem.
pub fn detect_formula_at_in_place(
    buf: &mut [u8],
    w: usize,
    h: usize,
    px: f64,
    py: f64,
    gap_k: f64,
) -> Option<Rect> {
    let n = w * h;
    if n == 0 {
        return None;
    }
    let slice = &mut buf[..n * 4];
    let lut = whiten_background_core(slice, w, h);
    let (mut m, luma) = clean_paper_and_ink_mask_in_place(slice, w, h, lut.as_ref());
    for ((q, &ink), &l) in slice.chunks_exact_mut(4).zip(&m).zip(&luma) {
        q[LUMA] = l;
        q[MARK] = if ink != 0 { INK } else { 0 };
    }
    drop(luma);
    let ra = find_formula_at_from_mask(&mut m, w, h, px, py, gap_k)?;
    drop(m);
    Some(frame_without_flat(slice, w, h, px, py, gap_k, ra))
}

/// Złączony potok wykrywania wzoru wokół `(px, py)` bez modyfikowania wejścia `src`.
pub fn detect_formula_at(src: &[u8], w: usize, h: usize, px: f64, py: f64, gap_k: f64) -> Option<Rect> {
    let n = w * h;
    if n == 0 {
        return None;
    }
    let mut buf = src[..n * 4].to_vec();
    detect_formula_at_in_place(&mut buf, w, h, px, py, gap_k)
}

/// Złączony potok wykrywania wszystkich wzorów w miejscu: `whiten_background` → `clean_paper` → `find_all_formulas_with_gap`.
/// Modyfikuje bufor `buf` w miejscu (zero pośrednich alokacji RGBA i bez powtórnego przeliczania `luma`).
pub fn detect_all_formulas_in_place(buf: &mut [u8], w: usize, h: usize, gap_k: f64) -> Vec<Rect> {
    let n = w * h;
    if n == 0 {
        return Vec::new();
    }
    let slice = &mut buf[..n * 4];
    let lut = whiten_background_core(slice, w, h);
    let (m, _) = clean_paper_and_ink_mask_in_place(slice, w, h, lut.as_ref());
    find_all_formulas_from_mask(&m, w, h, gap_k)
}

/// Złączony potok wykrywania wszystkich wzorów na stronie bez modyfikowania wejścia `src`.
pub fn detect_all_formulas(src: &[u8], w: usize, h: usize, gap_k: f64) -> Vec<Rect> {
    let n = w * h;
    if n == 0 {
        return Vec::new();
    }
    let mut buf = src[..n * 4].to_vec();
    detect_all_formulas_in_place(&mut buf, w, h, gap_k)
}

/// Wyznacza kolumnę `cut_end`, do której należy wybielić etykietę podpunktu przy lewym brzegu obrazu
/// (np. „(a)”, „a)”, „(d)”, „1.” albo szeroki numer „6.106.” przy `label_h = 3.0`), albo `None`.
pub fn strip_left_label_cut(src: &[u8], w: usize, h: usize, label_h: f64) -> Option<usize> {
    if w < 20 || h < 8 || !label_h.is_finite() || label_h <= 0.0 {
        return None;
    }
    let thr = stretched_threshold_x1000(src, 200.0);
    let mut x0 = w;
    let mut y0 = h;
    let mut x1: i32 = -1;
    let mut y1: i32 = -1;
    for y in 0..h {
        let row = &src[y * w * 4..(y + 1) * w * 4];
        for (x, px) in row.chunks_exact(4).enumerate() {
            if luma_x1000(px[0], px[1], px[2]) < thr {
                if x < x0 { x0 = x; }
                if (x as i32) > x1 { x1 = x as i32; }
                if y < y0 { y0 = y; }
                if (y as i32) > y1 { y1 = y as i32; }
            }
        }
    }
    if x1 < 0 {
        return None;
    }
    let x1u = x1 as usize;
    let y1u = y1 as usize;
    let bw = x1u - x0 + 1;
    let bh = y1u - y0 + 1;
    let bwf = bw as f64;
    let bhf = bh as f64;
    if bwf < 2.2 * bhf {
        return None;
    }

    let mut col = vec![0_u8; bw];
    for y in y0..=y1u {
        let row = &src[(y * w + x0) * 4..(y * w + x0 + bw) * 4];
        for (c, px) in col.iter_mut().zip(row.chunks_exact(4)) {
            if *c == 0 && luma_x1000(px[0], px[1], px[2]) < thr {
                *c = 1;
            }
        }
    }

    let gap_min = (js_round(0.14 * bhf) as usize).max(4);
    let max_label_w = (js_round(0.28 * bwf) as usize).min(js_round(label_h * bhf) as usize);
    let mut cut_end: Option<usize> = None;
    let mut x = 0;
    while x < bw {
        while x < bw && col[x] != 0 { x += 1; }
        let gs = x;
        while x < bw && col[x] == 0 { x += 1; }
        let ge = x;
        if gs > max_label_w {
            break;
        }
        if ge < bw && gs >= 3 && ge - gs >= gap_min {
            cut_end = Some(x0 + ge);
            break;
        }
    }
    let ce = cut_end?;
    let rest_w = (x1u + 1 - ce) as f64;
    if rest_w < 0.55 * bwf || rest_w < 1.5 * bhf {
        return None;
    }
    Some(ce)
}

/// Odróżnia numer listy „5. 2x²” / „12. x+1” od ułamka dziesiętnego „5.2x²” po geometrii przerw wokół kropki.
/// Zwraca kolumnę `cut_end` do wybielenia albo `None`.
pub fn strip_leading_num_label_cut(src: &[u8], w: usize, h: usize, digits_len: usize) -> Option<usize> {
    if w < 20 || h < 8 || digits_len < 1 || digits_len > 2 {
        return None;
    }
    let thr = stretched_threshold_x1000(src, 200.0);
    let mut x0 = w;
    let mut y0 = h;
    let mut x1: i32 = -1;
    let mut y1: i32 = -1;
    for y in 0..h {
        let row = &src[y * w * 4..(y + 1) * w * 4];
        for (x, px) in row.chunks_exact(4).enumerate() {
            if luma_x1000(px[0], px[1], px[2]) < thr {
                if x < x0 { x0 = x; }
                if (x as i32) > x1 { x1 = x as i32; }
                if y < y0 { y0 = y; }
                if (y as i32) > y1 { y1 = y as i32; }
            }
        }
    }
    if x1 < 0 {
        return None;
    }
    let x1u = x1 as usize;
    let y1u = y1 as usize;
    let bw = x1u - x0 + 1;
    let bh = y1u - y0 + 1;
    let bwf = bw as f64;
    if bw < 2 * bh {
        return None;
    }

    struct Seg {
        x0: usize,
        x1: usize,
        w: usize,
        ymin: usize,
        h: usize,
    }
    let need = digits_len + 3;
    let mut segs: Vec<Seg> = Vec::with_capacity(need);
    let mut x = 0;
    while x < bw && segs.len() < need {
        let mut ymin = bh;
        let mut ymax: i32 = -1;
        for y in 0..bh {
            let o = ((y0 + y) * w + x0 + x) * 4;
            if luma_x1000(src[o], src[o + 1], src[o + 2]) < thr {
                if y < ymin { ymin = y; }
                if (y as i32) > ymax { ymax = y as i32; }
            }
        }
        if ymax < 0 {
            x += 1;
            continue;
        }
        let sx0 = x;
        x += 1;
        while x < bw {
            let mut any = false;
            for y in 0..bh {
                let o = ((y0 + y) * w + x0 + x) * 4;
                if luma_x1000(src[o], src[o + 1], src[o + 2]) < thr {
                    any = true;
                    if y < ymin { ymin = y; }
                    if (y as i32) > ymax { ymax = y as i32; }
                }
            }
            if !any {
                break;
            }
            x += 1;
        }
        segs.push(Seg {
            x0: sx0,
            x1: x,
            w: x - sx0,
            ymin,
            h: (ymax as usize) - ymin + 1,
        });
    }
    if segs.len() < 2 {
        return None;
    }

    let mut cut_end: Option<usize> = None;
    // Wariant A: osobna kropka przy podstawie po cyfrze/cyfrach numeru + wyraźnie większa przerwa po niej niż przed nią
    let max_d = digits_len.min(segs.len() - 2);
    for d in 1..=max_d {
        let prev = &segs[d - 1];
        let dot = &segs[d];
        let next = &segs[d + 1];
        let dh = prev.h as f64;
        if (dot.h as f64) <= 0.45 * dh
            && (dot.w as f64) <= 0.6 * dh
            && (dot.ymin as f64) >= (prev.ymin as f64) + 0.45 * dh
        {
            let g_before = (dot.x0 as i32 - prev.x1 as i32) as f64;
            let g_after = (next.x0 as i32 - dot.x1 as i32) as f64;
            if g_after >= 0.42 * dh && g_after >= 1.8 * g_before.max(2.0) {
                cut_end = Some(x0 + next.x0);
                break;
            }
        }
    }
    // Wariant B: cyfra sklejona z kropką w jeden szeroki blok (np. „2.”) + szeroka przerwa listy
    if cut_end.is_none() && digits_len == 1 {
        let s0 = &segs[0];
        let s1 = &segs[1];
        let s0h = s0.h as f64;
        if (s0.w as f64) >= 0.7 * s0h && ((s1.x0 as i32 - s0.x1 as i32) as f64) >= 0.60 * s0h {
            cut_end = Some(x0 + s1.x0);
        }
    }
    let ce = cut_end?;
    if ((ce - x0) as f64) > 0.30 * bwf || ((x1u + 1 - ce) as f64) < 0.55 * bwf {
        return None;
    }
    Some(ce)
}

/// Prostokąt tuszu (jasność < 200 po rozciągnięciu) albo `None` — zero alokacji pośrednich!
pub fn ink_box(src: &[u8], w: usize, h: usize) -> Option<Rect> {
    if w == 0 || h == 0 {
        return None;
    }
    let thr = stretched_threshold_x1000(src, 200.0);
    let mut x0 = w;
    let mut y0 = h;
    let mut x1: i32 = -1;
    let mut y1: i32 = -1;
    for y in 0..h {
        let row = &src[y * w * 4..(y + 1) * w * 4];
        for (x, px) in row.chunks_exact(4).enumerate() {
            if luma_x1000(px[0], px[1], px[2]) < thr {
                if x < x0 { x0 = x; }
                if (x as i32) > x1 { x1 = x as i32; }
                if y < y0 { y0 = y; }
                if (y as i32) > y1 { y1 = y as i32; }
            }
        }
    }
    if x1 < 0 {
        None
    } else {
        Some(Rect {
            x: x0 as i32,
            y: y0 as i32,
            w: x1 - (x0 as i32) + 1,
            h: y1 - (y0 as i32) + 1,
        })
    }
}

/// Wariancja laplasjanu 3×3 w podprostokącie `(rx, ry, rw, rh)` obrazu `src`.
/// Sumuje jasność blokowo w czystym `u64` (bez floatów w wewnętrznej pętli).
fn blur_score_subrect(src: &[u8], img_w: usize, rx: usize, ry: usize, rw: usize, rh: usize) -> f64 {
    let k = (512.0 / (rw.max(rh) as f64)).min(1.0);
    let w = (js_round((rw as f64) * k) as usize).max(3);
    let h = (js_round((rh as f64) * k) as usize).max(3);
    let mut g = vec![0.0_f64; w * h];

    let x_bounds: Vec<(usize, usize)> = (0..w)
        .map(|x| {
            let x0 = (x * rw) / w;
            let x1 = (((x + 1) * rw) / w).max(x0 + 1);
            (rx + x0, rx + x1)
        })
        .collect();

    for y in 0..h {
        let y0 = ry + (y * rh) / h;
        let y1 = ry + (((y + 1) * rh) / h).max((y * rh) / h + 1);
        let out_row = &mut g[y * w..(y + 1) * w];
        for (x, &(xx0, xx1)) in x_bounds.iter().enumerate() {
            let mut s: u64 = 0;
            let cnt = (y1 - y0) * (xx1 - xx0);
            for yy in y0..y1 {
                let row_slice = &src[(yy * img_w + xx0) * 4..(yy * img_w + xx1) * 4];
                for px in row_slice.chunks_exact(4) {
                    s += luma_x1000(px[0], px[1], px[2]) as u64;
                }
            }
            out_row[x] = (s as f64) / ((cnt as f64) * 1000.0);
        }
    }

    let mut sum = 0.0_f64;
    let mut sq = 0.0_f64;
    let mut cnt: usize = 0;
    for y in 1..(h - 1) {
        let row = y * w;
        for x in 1..(w - 1) {
            let i = row + x;
            let l = g[i - 1] + g[i + 1] + g[i - w] + g[i + w] - 4.0 * g[i];
            sum += l;
            sq += l * l;
            cnt += 1;
        }
    }
    let nf = cnt as f64;
    let mean = sum / nf;
    sq / nf - mean * mean
}

/// Ostrość całego obrazu (`blurScore`).
pub fn blur_score(src: &[u8], w: usize, h: usize) -> f64 {
    if w == 0 || h == 0 {
        return 0.0;
    }
    blur_score_subrect(src, w, 0, 0, w, h)
}

/// Ostrość samego prostokąta tuszu (`inkBlur`), bez alokowania pośredniej kopii wycinka.
pub fn ink_blur(src: &[u8], w: usize, h: usize) -> f64 {
    match ink_box(src, w, h) {
        None => f64::INFINITY,
        Some(b) => blur_score_subrect(src, w, b.x as usize, b.y as usize, b.w as usize, b.h as usize),
    }
}

#[inline(always)]
fn filter_triangle(x: f64) -> f64 {
    let ax = x.abs();
    if ax < 1.0 { 1.0 - ax } else { 0.0 }
}

#[inline(always)]
fn filter_cubic(x: f64) -> f64 {
    let ax = x.abs();
    if ax < 1.0 {
        ((1.5 * ax - 2.5) * ax) * ax + 1.0
    } else if ax < 2.0 {
        (((-0.5 * ax + 2.5) * ax) - 4.0) * ax + 2.0
    } else {
        0.0
    }
}

/// Jedna oś resamplingu jak w Pillow (znormalizowane wagi `f32` — zero dzieleń w pętli pikselowej + auto-SIMD128).
fn resample_pass(src: &[u8], sw: usize, sh: usize, dst_len: usize, horizontal: bool, use_cubic: bool) -> Vec<u8> {
    let in_len = if horizontal { sw } else { sh };
    let support = if use_cubic { 2.0 } else { 1.0 };
    let scale = (in_len as f64) / (dst_len as f64);
    let fs = scale.max(1.0);
    let sup = support * fs;
    let out_w = if horizontal { dst_len } else { sw };
    let out_h = if horizontal { sh } else { dst_len };
    let mut out = vec![0_u8; out_w * out_h];
    let mut wts: Vec<f32> = Vec::with_capacity(32);

    if horizontal {
        let mut ranges: Vec<(usize, usize, usize)> = Vec::with_capacity(dst_len);
        let mut all_wts: Vec<f32> = Vec::with_capacity(dst_len * 8);
        for o in 0..dst_len {
            let c = (o as f64 + 0.5) * scale;
            let lo = ((c - sup + 0.5).trunc() as i32).max(0) as usize;
            let hi = ((c + sup + 0.5).trunc() as i32).min(in_len as i32).max(0) as usize;
            let w_off = all_wts.len();
            let mut sum = 0.0_f64;
            for k in lo..hi {
                let u = ((k as f64) - c + 0.5) / fs;
                let v = if use_cubic { filter_cubic(u) } else { filter_triangle(u) };
                all_wts.push(v as f32);
                sum += v;
            }
            let inv_sum = (1.0 / sum) as f32;
            for wt in &mut all_wts[w_off..] {
                *wt *= inv_sum;
            }
            ranges.push((lo, hi, w_off));
        }

        for l in 0..sh {
            let src_row = &src[l * sw..(l + 1) * sw];
            let dst_row = &mut out[l * out_w..(l + 1) * out_w];
            for (o, &(lo, hi, w_off)) in ranges.iter().enumerate() {
                let mut acc = 0.0_f32;
                let ws = &all_wts[w_off..w_off + (hi - lo)];
                let pixels = &src_row[lo..hi];
                for (&wt, &p) in ws.iter().zip(pixels.iter()) {
                    acc += wt * (p as f32);
                }
                dst_row[o] = clamp_u8_f32(acc);
            }
        }
    } else {
        let mut acc_row = vec![0.0_f32; sw];
        for o in 0..dst_len {
            let c = (o as f64 + 0.5) * scale;
            let lo = ((c - sup + 0.5).trunc() as i32).max(0) as usize;
            let hi = ((c + sup + 0.5).trunc() as i32).min(in_len as i32).max(0) as usize;
            wts.clear();
            let mut sum = 0.0_f64;
            for k in lo..hi {
                let u = ((k as f64) - c + 0.5) / fs;
                let v = if use_cubic { filter_cubic(u) } else { filter_triangle(u) };
                wts.push(v as f32);
                sum += v;
            }
            let inv_sum = (1.0 / sum) as f32;
            for wt in &mut wts {
                *wt *= inv_sum;
            }
            acc_row.fill(0.0);
            for (idx, k) in (lo..hi).enumerate() {
                let wt = wts[idx];
                let src_row = &src[k * sw..(k + 1) * sw];
                for (a, &p) in acc_row.iter_mut().zip(src_row.iter()) {
                    *a += wt * (p as f32);
                }
            }
            let dst_row = &mut out[o * out_w..(o + 1) * out_w];
            for (d, &a) in dst_row.iter_mut().zip(acc_row.iter()) {
                *d = clamp_u8_f32(a);
            }
        }
    }

    out
}

fn resample(d: Vec<u8>, w: usize, h: usize, nw: usize, nh: usize, use_cubic: bool) -> (Vec<u8>, usize, usize) {
    let mut cur = d;
    let mut cw = w;
    let mut ch = h;
    if nw != cw {
        cur = resample_pass(&cur, cw, ch, nw, true, use_cubic);
        cw = nw;
    }
    if nh != ch {
        cur = resample_pass(&cur, cw, ch, nh, false, use_cubic);
        ch = nh;
    }
    (cur, cw, ch)
}

/// Maska wyostrzająca na szarości: `v + amount * (v - gauss(v, sigma))`.
fn unsharp(d: &[u8], w: usize, h: usize, sigma: f64, amount: f64) -> Vec<u8> {
    let r = (sigma * 3.0).ceil() as i32;
    let klen = (2 * r + 1) as usize;
    let mut k = vec![0.0_f32; klen];
    let mut ks = 0.0_f64;
    let two_s2 = 2.0 * sigma * sigma;
    for i in -r..=r {
        let v = (-((i * i) as f64) / two_s2).exp();
        k[(i + r) as usize] = v as f32;
        ks += v;
    }
    let inv_ks = (1.0 / ks) as f32;
    for v in &mut k {
        *v *= inv_ks;
    }

    let mut t = vec![0.0_f32; w * h];
    let wi = w as i32;
    let ru = r as usize;
    for y in 0..h {
        let src_row = &d[y * w..(y + 1) * w];
        let tmp_row = &mut t[y * w..(y + 1) * w];
        for x in 0..w {
            let mut s = 0.0_f32;
            if x >= ru && x + ru < w {
                let win = &src_row[x - ru..x + ru + 1];
                for (&kv, &pv) in k.iter().zip(win.iter()) {
                    s += kv * (pv as f32);
                }
            } else {
                let xi = x as i32;
                for i in -r..=r {
                    let xx = (xi + i).clamp(0, wi - 1) as usize;
                    s += k[(i + r) as usize] * (src_row[xx] as f32);
                }
            }
            tmp_row[x] = s;
        }
    }

    let amt = amount as f32;
    let mut out = vec![0_u8; w * h];
    let mut acc = vec![0.0_f32; w];
    let hi = h as i32;
    for y in 0..h {
        let yi = y as i32;
        acc.fill(0.0);
        for i in -r..=r {
            let yy = (yi + i).clamp(0, hi - 1) as usize;
            let wt = k[(i + r) as usize];
            let tmp_row = &t[yy * w..(yy + 1) * w];
            for (a, &tv) in acc.iter_mut().zip(tmp_row.iter()) {
                *a += wt * tv;
            }
        }
        let src_row = &d[y * w..(y + 1) * w];
        let dst_row = &mut out[y * w..(y + 1) * w];
        for x in 0..w {
            let dv = src_row[x] as f32;
            dst_row[x] = clamp_u8_f32(dv + amt * (dv - acc[x]));
        }
    }
    out
}

/// Obraz RGBA → tensor `1×1×size×size` (`Vec<f32>`) dla modelu FormulaNet-S.
pub fn to_tensor(
    src: &[u8],
    w: usize,
    h: usize,
    size: usize,
    mean: f64,
    std: f64,
    pad: f64,
    sharpen: f64,
    sigma: f64,
) -> Vec<f32> {
    let (x0, y0, x1, y1) = match ink_box(src, w, h) {
        Some(b) => (b.x as usize, b.y as usize, (b.x + b.w) as usize, (b.y + b.h) as usize),
        None => (0, 0, w, h),
    };

    let cw = x1 - x0;
    let ch = y1 - y0;
    let mut g = vec![0_u8; cw * ch];
    for y in 0..ch {
        let src_off = ((y + y0) * w + x0) * 4;
        let dst_row = &mut g[y * cw..(y + 1) * cw];
        for (dst, px) in dst_row.iter_mut().zip(src[src_off..src_off + cw * 4].chunks_exact(4)) {
            // Odwrócone wagi celowo (cv2 BGR2GRAY na tablicy RGB, jak w run.py), w czystej arytmetyce całkowitej
            // z dokładnym zaokrągleniem round-half-to-even.
            let sum = (px[0] as u32) * 114 + (px[1] as u32) * 587 + (px[2] as u32) * 299;
            let q = sum / 1000;
            let rem = sum - q * 1000;
            *dst = (q + ((rem > 500 || (rem == 500 && (q & 1) == 1)) as u32)) as u8;
        }
    }

    let (nw, nh) = if cw <= ch {
        (size, ((size as f64) * (ch as f64) / (cw as f64)).trunc() as usize)
    } else {
        (((size as f64) * (cw as f64) / (ch as f64)).trunc() as usize, size)
    };
    let (mut rd, mut rw, mut rh) = resample(g, cw, ch, nw.max(1), nh.max(1), false);

    if rw > size || rh > size {
        let aspect = (rw as f64) / (rh as f64);
        let mut tw = size;
        let mut th = size;
        let rnd = |n_val: f64, key: &dyn Fn(f64) -> f64| -> usize {
            let fl = n_val.floor();
            let cl = n_val.ceil();
            let pick = if key(fl) <= key(cl) { fl } else { cl };
            (pick as i32).max(1) as usize
        };
        if 1.0 >= aspect {
            let sf = size as f64;
            tw = rnd(sf * aspect, &|n_v| (aspect - n_v / sf).abs());
        } else {
            let sf = size as f64;
            th = rnd(sf / aspect, &|n_v| if n_v == 0.0 { 0.0 } else { (aspect - sf / n_v).abs() });
        }
        (rd, rw, rh) = resample(rd, rw, rh, tw, th, true);
    }

    if sharpen > 0.0 {
        let sig = if sigma > 0.0 { sigma } else { 1.5 };
        rd = unsharp(&rd, rw, rh, sig, sharpen);
    }

    if pad > 0.0 {
        let pw = (js_round((rw as f64) * (1.0 - pad)) as usize).max(1);
        let ph = (js_round((rh as f64) * (1.0 - pad)) as usize).max(1);
        (rd, rw, rh) = resample(rd, rw, rh, pw, ph, false);
    }

    // Tablica LUT 256 wartości f32 — eliminuje `rw * rh` dzieleń w końcowej normalizacji!
    let mut norm_lut = [0.0_f32; 256];
    for v in 0..256 {
        norm_lut[v] = (((v as f64) / 255.0 - mean) / std) as f32;
    }

    let bg_val = norm_lut[0];
    let mut out = vec![bg_val; size * size];
    let ox = (size.saturating_sub(rw)) / 2;
    let oy = (size.saturating_sub(rh)) / 2;
    for y in 0..rh {
        let src_row = &rd[y * rw..(y + 1) * rw];
        let dst_row = &mut out[(y + oy) * size + ox..(y + oy) * size + ox + rw];
        for (dst, &v) in dst_row.iter_mut().zip(src_row.iter()) {
            *dst = norm_lut[v as usize];
        }
    }
    out
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Cienka warstwa ABI dla WebAssembly (jedyny blok z `unsafe`)
// ─────────────────────────────────────────────────────────────────────────────

#[cfg(target_arch = "wasm32")]
mod wasm_abi {
    use super::*;
    use std::cell::UnsafeCell;

    struct Scratch {
        input: Vec<u8>,
        out_u8: Vec<u8>,
        out_f32: Vec<f32>,
        out_i32: Vec<i32>,
    }

    struct GlobalScratch(UnsafeCell<Scratch>);
    unsafe impl Sync for GlobalScratch {}

    static SCRATCH: GlobalScratch = GlobalScratch(UnsafeCell::new(Scratch {
        input: Vec::new(),
        out_u8: Vec::new(),
        out_f32: Vec::new(),
        out_i32: Vec::new(),
    }));

    #[inline(always)]
    fn scratch_mut() -> &'static mut Scratch {
        unsafe { &mut *SCRATCH.0.get() }
    }

    #[no_mangle]
    pub extern "C" fn wasm_input_ptr(len: usize) -> *mut u8 {
        let s = scratch_mut();
        if s.input.len() != len {
            s.input.resize(len, 0);
        }
        s.input.as_mut_ptr()
    }

    #[no_mangle]
    pub extern "C" fn wasm_out_u8_ptr() -> *const u8 {
        scratch_mut().out_u8.as_ptr()
    }

    #[no_mangle]
    pub extern "C" fn wasm_out_u8_len() -> usize {
        scratch_mut().out_u8.len()
    }

    #[no_mangle]
    pub extern "C" fn wasm_out_f32_ptr() -> *const f32 {
        scratch_mut().out_f32.as_ptr()
    }

    #[no_mangle]
    pub extern "C" fn wasm_out_f32_len() -> usize {
        scratch_mut().out_f32.len()
    }

    #[no_mangle]
    pub extern "C" fn wasm_out_i32_ptr() -> *const i32 {
        scratch_mut().out_i32.as_ptr()
    }

    #[no_mangle]
    pub extern "C" fn wasm_whiten_background(w: usize, h: usize) -> usize {
        let s = scratch_mut();
        let len = w * h * 4;
        if len == 0 {
            s.out_u8.clear();
            return 0;
        }
        whiten_background_in_place(&mut s.input[..len], w, h);
        std::mem::swap(&mut s.input, &mut s.out_u8);
        s.out_u8.truncate(len);
        len
    }

    #[no_mangle]
    pub extern "C" fn wasm_clean_paper(w: usize, h: usize) -> usize {
        let s = scratch_mut();
        let len = w * h * 4;
        if len == 0 || !clean_paper_in_place(&mut s.input[..len], w, h) {
            return 0;
        }
        std::mem::swap(&mut s.input, &mut s.out_u8);
        s.out_u8.truncate(len);
        len
    }

    #[no_mangle]
    pub extern "C" fn wasm_ink_on_white(w: usize, h: usize) -> usize {
        let s = scratch_mut();
        let len = w * h * 4;
        if len == 0 || !ink_on_white_in_place(&mut s.input[..len], w, h) {
            return 0;
        }
        std::mem::swap(&mut s.input, &mut s.out_u8);
        s.out_u8.truncate(len);
        len
    }

    #[no_mangle]
    pub extern "C" fn wasm_deskew(w: usize, h: usize) -> f64 {
        let s = scratch_mut();
        let res = deskew(&s.input[..w * h * 4], w, h);
        if res.angle == 0.0 {
            return 0.0;
        }
        s.out_i32.clear();
        s.out_i32.push(res.width as i32);
        s.out_i32.push(res.height as i32);
        s.out_u8 = res.data;
        res.angle
    }

    #[no_mangle]
    pub extern "C" fn wasm_trim_edge_blobs(w: usize, h: usize) {
        let s = scratch_mut();
        let (top, bot) = trim_edge_blobs_bounds(&s.input[..w * h * 4], w, h);
        s.out_i32.clear();
        s.out_i32.push(top as i32);
        s.out_i32.push(bot as i32);
    }

    #[no_mangle]
    pub extern "C" fn wasm_line_candidates(w: usize, h: usize, aim_y: f64) -> usize {
        let s = scratch_mut();
        let ranges = line_candidate_ranges(&s.input[..w * h * 4], w, h, aim_y);
        s.out_i32.clear();
        for (a, b) in &ranges {
            s.out_i32.push(*a as i32);
            s.out_i32.push(*b as i32);
        }
        ranges.len()
    }

    #[no_mangle]
    pub extern "C" fn wasm_find_formula_at(w: usize, h: usize, px: f64, py: f64, gap_k: f64) -> i32 {
        let s = scratch_mut();
        match find_formula_at_with_gap(&s.input[..w * h * 4], w, h, px, py, gap_k) {
            None => 0,
            Some(r) => {
                s.out_i32.clear();
                s.out_i32.extend_from_slice(&[r.x, r.y, r.w, r.h]);
                1
            }
        }
    }

    #[no_mangle]
    pub extern "C" fn wasm_find_all_formulas(w: usize, h: usize, gap_k: f64) -> usize {
        let s = scratch_mut();
        let rects = find_all_formulas_with_gap(&s.input[..w * h * 4], w, h, gap_k);
        s.out_i32.clear();
        for r in &rects {
            s.out_i32.extend_from_slice(&[r.x, r.y, r.w, r.h]);
        }
        rects.len()
    }

    #[no_mangle]
    pub extern "C" fn wasm_detect_formula_at(w: usize, h: usize, px: f64, py: f64, gap_k: f64) -> i32 {
        let s = scratch_mut();
        let len = w * h * 4;
        match detect_formula_at_in_place(&mut s.input[..len], w, h, px, py, gap_k) {
            None => 0,
            Some(r) => {
                s.out_i32.clear();
                s.out_i32.extend_from_slice(&[r.x, r.y, r.w, r.h]);
                1
            }
        }
    }

    #[no_mangle]
    pub extern "C" fn wasm_detect_all_formulas(w: usize, h: usize, gap_k: f64) -> usize {
        let s = scratch_mut();
        let len = w * h * 4;
        let rects = detect_all_formulas_in_place(&mut s.input[..len], w, h, gap_k);
        s.out_i32.clear();
        for r in &rects {
            s.out_i32.extend_from_slice(&[r.x, r.y, r.w, r.h]);
        }
        rects.len()
    }

    #[no_mangle]
    pub extern "C" fn wasm_strip_left_label(w: usize, h: usize, label_h: f64) -> i32 {
        let s = scratch_mut();
        match strip_left_label_cut(&s.input[..w * h * 4], w, h, label_h) {
            None => -1,
            Some(cut) => cut as i32,
        }
    }

    #[no_mangle]
    pub extern "C" fn wasm_strip_leading_num_label(w: usize, h: usize, digits_len: usize) -> i32 {
        let s = scratch_mut();
        match strip_leading_num_label_cut(&s.input[..w * h * 4], w, h, digits_len) {
            None => -1,
            Some(cut) => cut as i32,
        }
    }

    #[no_mangle]
    pub extern "C" fn wasm_blur_score(w: usize, h: usize) -> f64 {
        let s = scratch_mut();
        blur_score(&s.input[..w * h * 4], w, h)
    }

    #[no_mangle]
    pub extern "C" fn wasm_ink_box(w: usize, h: usize) -> i32 {
        let s = scratch_mut();
        match ink_box(&s.input[..w * h * 4], w, h) {
            None => 0,
            Some(r) => {
                s.out_i32.clear();
                s.out_i32.extend_from_slice(&[r.x, r.y, r.w, r.h]);
                1
            }
        }
    }

    #[no_mangle]
    pub extern "C" fn wasm_ink_blur(w: usize, h: usize) -> f64 {
        let s = scratch_mut();
        ink_blur(&s.input[..w * h * 4], w, h)
    }

    #[no_mangle]
    pub extern "C" fn wasm_to_tensor(
        w: usize,
        h: usize,
        size: usize,
        mean: f64,
        std: f64,
        pad: f64,
        sharpen: f64,
        sigma: f64,
    ) -> usize {
        let s = scratch_mut();
        s.out_f32 = to_tensor(&s.input[..w * h * 4], w, h, size, mean, std, pad, sharpen, sigma);
        s.out_f32.len()
    }

    #[no_mangle]
    pub extern "C" fn wasm_release() {
        let s = scratch_mut();
        s.input = Vec::new();
        s.out_u8 = Vec::new();
        s.out_f32 = Vec::new();
        s.out_i32 = Vec::new();
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Testy jednostkowe samego Rusta (`cargo test`)
// ─────────────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    fn blank(w: usize, h: usize, v: u8) -> Vec<u8> {
        let mut d = vec![v; w * h * 4];
        for px in d.chunks_exact_mut(4) {
            px[3] = 255;
        }
        d
    }

    fn draw_rect(d: &mut [u8], w: usize, x0: usize, y0: usize, rw: usize, rh: usize, v: u8) {
        for y in y0..(y0 + rh) {
            for x in x0..(x0 + rw) {
                let o = (y * w + x) * 4;
                d[o] = v;
                d[o + 1] = v;
                d[o + 2] = v;
                d[o + 3] = 255;
            }
        }
    }

    #[test]
    fn test_clean_paper_pure_bw_returns_none() {
        let mut im = blank(100, 40, 255);
        draw_rect(&mut im, 100, 10, 10, 40, 8, 0);
        assert!(clean_paper(&im, 100, 40).is_none());
    }

    #[test]
    fn test_trim_edge_blobs_top_sliver() {
        let mut im = blank(100, 40, 255);
        draw_rect(&mut im, 100, 20, 0, 10, 5, 0);
        draw_rect(&mut im, 100, 60, 15, 10, 10, 0);
        assert_eq!(trim_edge_blobs_bounds(&im, 100, 40), (5, 0));
    }

    #[test]
    fn test_whiten_background_gradient() {
        let mut im = blank(300, 90, 255);
        for y in 0..90 {
            for x in 0..300 {
                let v = (115.0 + 64.0 * (x as f64) / 299.0).round() as u8;
                let o = (y * 300 + x) * 4;
                im[o] = v;
                im[o + 1] = v;
                im[o + 2] = v;
            }
        }
        draw_rect(&mut im, 300, 30, 30, 40, 4, 20);
        let r = whiten_background(&im, 300, 90);
        assert!(r[(5 * 300 + 5) * 4] >= 240);
        assert!(r[(32 * 300 + 50) * 4] <= 60);
    }

    #[test]
    fn test_to_tensor_size() {
        let mut im = blank(200, 60, 255);
        draw_rect(&mut im, 200, 40, 20, 120, 8, 0);
        let t = to_tensor(&im, 200, 60, 384, 0.7931, 0.1738, 0.0, 0.0, 1.5);
        assert_eq!(t.len(), 384 * 384);
    }

    #[test]
    fn test_line_candidates_edge_sliver_returns_single_range() {
        let mut im = blank(200, 100, 255);
        draw_rect(&mut im, 200, 50, 1, 70, 7, 10);
        draw_rect(&mut im, 200, 20, 35, 160, 45, 10);
        assert_eq!(line_candidate_ranges(&im, 200, 100, 0.5), vec![(35, 80)]);
    }

    #[test]
    fn test_line_candidates_aim_y_picks_targeted_line() {
        let mut im = blank(200, 120, 255);
        draw_rect(&mut im, 200, 20, 10, 160, 24, 10);
        draw_rect(&mut im, 200, 20, 56, 160, 38, 10);
        assert_eq!(line_candidate_ranges(&im, 200, 120, 0.18)[0], (10, 34));
        assert_eq!(line_candidate_ranges(&im, 200, 120, 0.7)[0], (56, 94));
    }

    #[test]
    fn test_strip_left_label_cut() {
        let mut im = blank(420, 80, 255);
        draw_rect(&mut im, 420, 10, 20, 18, 36, 0);
        draw_rect(&mut im, 420, 30, 16, 10, 44, 0);
        draw_rect(&mut im, 420, 76, 10, 320, 60, 0);
        assert_eq!(strip_left_label_cut(&im, 420, 80, 1.5), Some(76));

        let mut num = blank(500, 60, 255);
        draw_rect(&mut num, 500, 10, 15, 12, 30, 0);
        draw_rect(&mut num, 500, 24, 40, 4, 5, 0);
        draw_rect(&mut num, 500, 30, 15, 12, 30, 0);
        draw_rect(&mut num, 500, 44, 15, 12, 30, 0);
        draw_rect(&mut num, 500, 58, 15, 12, 30, 0);
        draw_rect(&mut num, 500, 72, 40, 4, 5, 0);
        draw_rect(&mut num, 500, 92, 10, 390, 40, 0);
        assert_eq!(strip_left_label_cut(&num, 500, 60, 1.5), None);
        assert_eq!(strip_left_label_cut(&num, 500, 60, 3.0), Some(92));
    }

    #[test]
    fn test_strip_leading_num_label_cut() {
        let mut list = blank(320, 60, 255);
        draw_rect(&mut list, 320, 10, 14, 20, 32, 0);
        draw_rect(&mut list, 320, 34, 41, 6, 5, 0);
        draw_rect(&mut list, 320, 58, 14, 200, 32, 0);
        assert_eq!(strip_leading_num_label_cut(&list, 320, 60, 1), Some(58));

        let mut dec = blank(320, 60, 255);
        draw_rect(&mut dec, 320, 10, 14, 20, 32, 0);
        draw_rect(&mut dec, 320, 35, 41, 6, 5, 0);
        draw_rect(&mut dec, 320, 46, 14, 200, 32, 0);
        assert_eq!(strip_leading_num_label_cut(&dec, 320, 60, 1), None);

        let mut two = blank(360, 60, 255);
        draw_rect(&mut two, 360, 10, 14, 14, 32, 0);
        draw_rect(&mut two, 360, 28, 14, 18, 32, 0);
        draw_rect(&mut two, 360, 50, 41, 6, 5, 0);
        draw_rect(&mut two, 360, 74, 14, 220, 32, 0);
        assert_eq!(strip_leading_num_label_cut(&two, 360, 60, 2), Some(74));
    }

    #[test]
    fn test_find_formula_at_with_gap() {
        // Dwa bloki w linii z przerwą 24 px przy wysokości 40 px (0.6*lh = 24, więc przy 0.5 rozdzielone, przy 0.8 sklejone)
        let mut im = blank(300, 80, 255);
        draw_rect(&mut im, 300, 20, 20, 80, 40, 0);
        draw_rect(&mut im, 300, 124, 20, 80, 40, 0);
        let split = find_formula_at_with_gap(&im, 300, 80, 60.0, 40.0, 0.5).unwrap();
        let merged = find_formula_at_with_gap(&im, 300, 80, 60.0, 40.0, 0.8).unwrap();
        assert!(split.x + split.w < 120);
        assert!(merged.x + merged.w >= 200);
    }

    fn notebook_scene(w: usize, h: usize) -> Vec<u8> {
        let mut d = vec![0_u8; w * h * 4];
        for y in 0..h {
            for x in 0..w {
                let o = (y * w + x) * 4;
                let shade = 145.0 + (x as f64 / w as f64) * 65.0 + (y as f64 / h as f64) * 20.0;
                let (mut r, mut g, mut b) = (shade + 6.0, shade + 2.0, shade - 8.0);
                if x % 28 == 0 || y % 28 == 0 {
                    r = 168.0;
                    g = 198.0;
                    b = 235.0;
                }
                d[o] = clamp_u8(r);
                d[o + 1] = clamp_u8(g);
                d[o + 2] = clamp_u8(b);
                d[o + 3] = 255;
            }
        }
        let row_h = h / 4;
        for k in 0..3 {
            let y0 = ((k as f64 + 0.5) * row_h as f64) as usize;
            draw_rect(&mut d, w, w / 10, y0, w / 3, 10, 18);
            draw_rect(&mut d, w, w / 12, y0 + 16, (w * 38) / 100, 3, 15);
            draw_rect(&mut d, w, w / 8, y0 + 24, w / 3, 10, 22);
            draw_rect(&mut d, w, (w * 6) / 10, y0 + 6, w / 4, 18, 20);
        }
        for y in (14..h - 2).step_by(37) {
            for x in (14..w - 2).step_by(37) {
                draw_rect(&mut d, w, x, y, 2, 2, 195);
            }
        }
        d
    }

    /// Zdjęcie zeszytu: szara kratka (każdy kolor, nie tylko niebieski), dwie linijki pisane ciasno (6 px przerwy),
    /// okruchy między nimi i ukośna krawędź kartki przez całe okno — stuknięcie bierze jedną linijkę.
    #[test]
    fn test_photo_grid_tight_lines_single_line() {
        let (w, h) = (600, 400);
        let mut d = blank(w, h, 245);
        for k in (10..h).step_by(30) {
            draw_rect(&mut d, w, 0, k, w, 2, 175);
        }
        for k in (10..w).step_by(30) {
            draw_rect(&mut d, w, k, 0, 2, h, 175);
        }
        for (y0, gh) in [(100usize, 40usize), (146, 40)] {
            for x in (100..400).step_by(18) {
                draw_rect(&mut d, w, x, y0, 4, gh, 30);
                draw_rect(&mut d, w, x, y0 + gh / 2, 12, 4, 30);
            }
        }
        for x in (120..380).step_by(40) {
            draw_rect(&mut d, w, x, 143, 1, 1, 60); // okruch w przerwie między linijkami
        }
        for y in 0..h {
            draw_rect(&mut d, w, 40 + y / 8, y, 4, 1, 40); // krawędź kartki
        }
        let r = detect_formula_at(&d, w, h, 250.0, 120.0, GAP_K).expect("linijka");
        assert!(r.y >= 90 && r.y + r.h <= 146 && r.x >= 90 && r.x + r.w <= 420, "jedna linijka, bez sąsiedniej i krawędzi: {r:?}");
        let r2 = detect_formula_at(&d, w, h, 250.0, 168.0, GAP_K).expect("druga linijka");
        assert!(r2.y >= 141 && r2.y + r2.h <= 195, "druga linijka osobno: {r2:?}");
    }

    /// Bez kratki (druk, zrzut, wycinek przycięty do wzoru) maska zostaje jak w ścieżce krokowej: kreska ułamka przez 96%
    /// szerokości, wysoka ∫ i klamra przez całą wysokość nie znikają jako „krawędź kartki” (recenzja PR #14).
    #[test]
    fn test_no_grid_long_strokes_stay() {
        let check = |d: &[u8], w: usize, h: usize, px: f64, py: f64, what: &str| {
            let clean = { let wh = whiten_background(d, w, h); clean_paper(&wh, w, h).unwrap_or(wh) };
            let fused = detect_formula_at(d, w, h, px, py, GAP_K);
            assert_eq!(fused, find_formula_at_with_gap(&clean, w, h, px, py, GAP_K), "{what}: jak ścieżka krokowa");
            assert_eq!(detect_all_formulas(d, w, h, GAP_K), find_all_formulas_with_gap(&clean, w, h, GAP_K), "{what}: podpowiedzi");
            fused.expect(what)
        };
        for (w, h) in [(160usize, 110usize), (400, 240)] {
            let mut d = blank(w, h, 250);
            let (bar_y, gh) = (h / 2, h / 4);
            draw_rect(&mut d, w, w / 50, bar_y, w * 96 / 100, 2, 20); // kreska ułamka 96% szerokości
            for x in (w / 4..3 * w / 4).step_by(w / 10) {
                draw_rect(&mut d, w, x, bar_y - gh - 4, 3, gh, 20); // licznik
                draw_rect(&mut d, w, x, bar_y + 6, 3, gh, 20); // mianownik
            }
            let r = check(&d, w, h, w as f64 / 2.0, (bar_y - gh / 2) as f64, "ułamek");
            assert!(r.y as usize <= bar_y - gh - 4 && (r.y + r.h) as usize >= bar_y + 6 + gh, "cały ułamek {w}x{h}: {r:?}");
        }
        let (w, h) = (300usize, 200usize);
        let mut d = blank(w, h, 250);
        for y in 0..h {
            draw_rect(&mut d, w, 20 + (y as f64 * 0.15) as usize, y, 3, 1, 20); // ∫ / klamra przez całą wysokość
        }
        for x in (60..260).step_by(20) {
            draw_rect(&mut d, w, x, 80, 4, 40, 20);
        }
        check(&d, w, h, 150.0, 100.0, "∫");
    }

    /// Ołówek albo półmrok: tusz blady (kontrast ~70) na kratce (~40) — próg idzie za tuszem tego zdjęcia, tusz zostaje.
    #[test]
    fn test_faint_ink_on_grid_stays() {
        let (w, h) = (600, 400);
        let mut d = blank(w, h, 235);
        for k in (10..h).step_by(30) {
            draw_rect(&mut d, w, 0, k, w, 2, 200);
        }
        for k in (10..w).step_by(30) {
            draw_rect(&mut d, w, k, 0, 2, h, 200);
        }
        for x in (100..400).step_by(18) {
            draw_rect(&mut d, w, x, 100, 4, 40, 165);
            draw_rect(&mut d, w, x, 120, 12, 4, 165);
        }
        let r = detect_formula_at(&d, w, h, 250.0, 120.0, GAP_K).expect("blady tusz");
        assert!(r.x <= 100 && r.x + r.w >= 400 && r.y <= 100 && r.y + r.h >= 140, "cała blada linijka: {r:?}");
    }

    /// Ścieżka krokowa potoku zdjęcia: maska z czystego obrazu + to, co złączony potok robi dalej (kontrast, krawędzie, okruchy).
    fn stepped_photo_mask(clean: &[u8], w: usize, h: usize) -> Vec<u8> {
        let mut m = ink_mask(clean, w, h);
        let mut hist = [0u32; 256];
        let l: Vec<u8> = clean.chunks_exact(4).map(|p| { let u = ((luma_x1000(p[0], p[1], p[2]) + 500) / 1000) as u8; hist[u as usize] += 1; u }).collect();
        if contrast_cut(&mut m, &l, &hist, w, h) {
            remove_edges_and_specks(&mut m, w, h);
        }
        m
    }
    fn stepped_at(clean: &[u8], w: usize, h: usize, px: f64, py: f64, gk: f64) -> Option<Rect> {
        find_formula_at_from_mask(&mut stepped_photo_mask(clean, w, h), w, h, px, py, gk)
    }
    fn stepped_all(clean: &[u8], w: usize, h: usize, gk: f64) -> Vec<Rect> {
        find_all_formulas_from_mask(&stepped_photo_mask(clean, w, h), w, h, gk)
    }

    #[test]
    fn test_fused_detect_matches_stepped_pipeline() {
        // 1) Jasny zeszyt z cieniem, niebieską kratką, ułamkami i bladymi kropkami
        let (w, h) = (480, 320);
        let photo = notebook_scene(w, h);
        let step_clean = {
            let wh = whiten_background(&photo, w, h);
            clean_paper(&wh, w, h).unwrap_or(wh)
        };

        let mut in_place_buf = photo.clone();
        whiten_background_in_place(&mut in_place_buf, w, h);
        clean_paper_in_place(&mut in_place_buf, w, h);
        assert_eq!(in_place_buf, step_clean, "in-place whiten+clean musi być bitowo identyczne ze ścieżką krokową");

        // Złączona maska tuszu (clean_paper + ink_mask + kontrast/krawędzie/okruchy) musi być bitowo identyczna dla wszystkich gałęzi (lo/hi)
        let mut mask_buf = photo.clone();
        let lut = whiten_background_core(&mut mask_buf, w, h);
        let (fused_mask, _) = clean_paper_and_ink_mask_in_place(&mut mask_buf, w, h, lut.as_ref());
        assert_eq!(fused_mask, stepped_photo_mask(&step_clean, w, h), "maska tuszu złączonego potoku musi być bitowo identyczna");

        for &(px, py, gk) in &[
            (120.0, 50.0, GAP_K),
            (330.0, 130.0, GAP_K),
            (120.0, 210.0, 0.45),
            (460.0, 300.0, GAP_K),
        ] {
            let expected = stepped_at(&step_clean, w, h, px, py, gk);
            let fused = detect_formula_at(&photo, w, h, px, py, gk);
            assert_eq!(fused, expected, "detect_formula_at mismatch at ({px}, {py}, {gk})");
        }
        assert!(detect_formula_at(&photo, w, h, 120.0, 50.0, GAP_K).is_some());

        let expected_all = stepped_all(&step_clean, w, h, GAP_K);
        let fused_all = detect_all_formulas(&photo, w, h, GAP_K);
        assert_eq!(fused_all, expected_all);
        assert!(!fused_all.is_empty());

        // 2) Ciemny motyw (białe wzory na ciemnym tle — testuje negatyw w miejscu)
        let mut dark = blank(320, 160, 22);
        draw_rect(&mut dark, 320, 40, 30, 110, 26, 240);
        draw_rect(&mut dark, 320, 40, 100, 140, 28, 235);
        let dark_step = {
            let wh = whiten_background(&dark, 320, 160);
            clean_paper(&wh, 320, 160).unwrap_or(wh)
        };
        assert_eq!(
            detect_formula_at(&dark, 320, 160, 90.0, 42.0, GAP_K),
            stepped_at(&dark_step, 320, 160, 90.0, 42.0, GAP_K)
        );
        assert_eq!(
            detect_all_formulas(&dark, 320, 160, GAP_K),
            stepped_all(&dark_step, 320, 160, GAP_K)
        );

        // 3) Pusta kartka z bladymi kropkami → brak wzorów w obu ścieżkach
        let mut dots = blank(200, 120, 255);
        for y in (10..115).step_by(24) {
            for x in (10..195).step_by(24) {
                draw_rect(&mut dots, 200, x, y, 2, 2, 195);
            }
        }
        let dots_step = {
            let wh = whiten_background(&dots, 200, 120);
            clean_paper(&wh, 200, 120).unwrap_or(wh)
        };
        assert_eq!(detect_formula_at(&dots, 200, 120, 50.0, 50.0, GAP_K), None);
        assert_eq!(
            detect_formula_at(&dots, 200, 120, 50.0, 50.0, GAP_K),
            stepped_at(&dots_step, 200, 120, 50.0, 50.0, GAP_K)
        );
        assert_eq!(detect_all_formulas(&dots, 200, 120, GAP_K), Vec::new());

        // 4) Czysty biało-czarny obraz (clean_paper zwraca None)
        let mut bw = blank(240, 100, 255);
        draw_rect(&mut bw, 240, 30, 30, 160, 24, 0);
        let bw_step = {
            let wh = whiten_background(&bw, 240, 100);
            clean_paper(&wh, 240, 100).unwrap_or(wh)
        };
        assert_eq!(
            detect_formula_at(&bw, 240, 100, 100.0, 42.0, GAP_K),
            stepped_at(&bw_step, 240, 100, 100.0, 42.0, GAP_K)
        );
        assert_eq!(
            detect_all_formulas(&bw, 240, 100, GAP_K),
            stepped_all(&bw_step, 240, 100, GAP_K)
        );
    }
}

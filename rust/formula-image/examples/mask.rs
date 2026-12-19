// Diagnostyka: surowy RGBA (w h plik) -> maska tuszu potoku stuknięcia jako PGM.
use std::io::{Read, Write};
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let (w, h): (usize, usize) = (a[1].parse().unwrap(), a[2].parse().unwrap());
    let mut src = Vec::new();
    std::fs::File::open(&a[3]).unwrap().read_to_end(&mut src).unwrap();
    let (m, buf) = formula_image::debug_detect_mask(&src, w, h);
    std::fs::write(&a[5], &buf).unwrap();
    let mut f = std::fs::File::create(&a[4]).unwrap();
    write!(f, "P5\n{} {}\n255\n", w, h).unwrap();
    f.write_all(&m.iter().map(|&v| if v != 0 { 0 } else { 255 }).collect::<Vec<u8>>()).unwrap();
}

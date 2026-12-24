//! Draws the names at the top of the two pages: BP and PRESSURE in Anton's capitals and the drop from blood-lang.org, with their
//! edges bled like printed ink.
//!   cargo run --release --manifest-path tools/wordmark/Cargo.toml      from the repo root; writes web/name.svg, web/pressure.svg, web/drop.svg and docs/bp.svg

use std::f64::consts::TAU;
use ttf_parser::{Face, OutlineBuilder};

type Point = (f64, f64);

/// Units in one em of the drawings.
const EM: f64 = 1000.0;
/// Room around a drawing for the ink that bleeds out.
const PAD: f64 = 30.0;

fn hash(i: i64, j: i64, k: i64) -> f64 {
    let n = (i * 374761393 + j * 668265263 + k * 2147483647) & 0xffff_ffff;
    let n = ((n ^ (n >> 13)) * 1274126177) & 0xffff_ffff;
    ((n ^ (n >> 16)) & 0xffff) as f64 / 65535.0
}

/// Smooth noise from -0.5 to 0.5.
fn noise(x: f64, y: f64, k: i64) -> f64 {
    let ease = |t: f64| t * t * (3.0 - 2.0 * t);
    let (u, v) = (ease(x - x.floor()), ease(y - y.floor()));
    let (i, j) = (x.floor() as i64, y.floor() as i64);
    let row = |j| (1.0 - u) * hash(i, j, k) + u * hash(i + 1, j, k);
    (1.0 - v) * row(j) + v * row(j + 1) - 0.5
}

/// Moves a point of the edge: wide bites, and a fine tooth at a third of their depth.
fn bleed((x, y): Point, seed: f64) -> Point {
    let (deep, wide, fine) = (EM * 0.052, EM * 0.05, EM * 0.017);
    let tooth = |k| 0.35 * noise(x / fine, y / fine + seed * 5.0, k);
    (
        x + deep * (noise(x / wide + seed * 9.0, y / wide, 1) + tooth(2)),
        y + deep * (noise(x / wide, y / wide + seed * 9.0, 3) + tooth(4)),
    )
}

/// A glyph's outline as closed loops of points, with each curve cut into eight.
struct Loops {
    loops: Vec<Vec<Point>>,
    scale: f64,
}

impl OutlineBuilder for Loops {
    fn move_to(&mut self, x: f32, y: f32) {
        self.loops.push(vec![(x as f64 * self.scale, y as f64 * self.scale)]);
    }
    fn line_to(&mut self, x: f32, y: f32) {
        self.loops.last_mut().unwrap().push((x as f64 * self.scale, y as f64 * self.scale));
    }
    fn quad_to(&mut self, cx: f32, cy: f32, x: f32, y: f32) {
        let of = |x: f32, y: f32| (x as f64 * self.scale, y as f64 * self.scale);
        let (mid, to) = (of(cx, cy), of(x, y));
        let points = self.loops.last_mut().unwrap();
        let from = *points.last().unwrap();
        for t in (1..=8).map(|t| t as f64 / 8.0) {
            let at = |a: f64, b: f64, c: f64| (1.0 - t) * (1.0 - t) * a + 2.0 * t * (1.0 - t) * b + t * t * c;
            points.push((at(from.0, mid.0, to.0), at(from.1, mid.1, to.1)));
        }
    }
    fn curve_to(&mut self, _: f32, _: f32, _: f32, _: f32, _: f32, _: f32) {
        unreachable!("Anton is a TrueType font: its curves are quadratic")
    }
    fn close(&mut self) {}
}

/// Bleeds one loop and writes it as path data, `right` units along, with y down from the top of the capitals.
fn ink(points: &[Point], seed: f64, right: f64, top: f64) -> String {
    let mut data = String::new();
    let mut last = (0, 0);
    for (i, &(x, y)) in points.iter().enumerate() {
        let (nx, ny) = points[(i + 1) % points.len()];
        let cuts = (((nx - x).hypot(ny - y) / (EM * 0.011)) as usize).max(1);
        for t in (0..cuts).map(|t| t as f64 / cuts as f64) {
            let (px, py) = bleed((x + (nx - x) * t, y + (ny - y) * t), seed);
            let at = ((px + right).round() as i32, (top - py).round() as i32);
            if data.is_empty() {
                data = format!("M{} {}l", at.0, at.1);
            } else if at != last {
                data += &format!("{} {} ", at.0 - last.0, at.1 - last.1);
            }
            last = at;
        }
    }
    data.trim_end().to_string() + "z"
}

fn save(file: &str, width: f64, height: f64, data: &str) {
    let (w, h) = (width + 2.0 * PAD, height + 2.0 * PAD);
    let svg = format!("<svg viewBox=\"{} {} {w:.0} {h:.0}\" aria-hidden=\"true\"><path d=\"{data}\"/></svg>", -PAD, -PAD);
    std::fs::write(file, &svg).unwrap();
    println!("{file}: {w:.0} by {h:.0}, {} bytes", svg.len());
}

fn main() {
    let packed = std::fs::read("web/fonts/anton-latin-400-normal.woff2").expect("run this from the repo root");
    let font = wuff::decompress_woff2(&packed).expect("a WOFF2 font");
    let face = Face::parse(&font, 0).unwrap();
    let scale = EM / face.units_per_em() as f64;
    let top = face.capital_height().unwrap() as f64 * scale;

    let mut names = vec![];
    for (name, file) in [("BP", "web/name.svg"), ("PRESSURE", "web/pressure.svg")] {
        let (mut data, mut right) = (String::new(), 0.0);
        for (seed, letter) in name.chars().enumerate() {
            let glyph = face.glyph_index(letter).unwrap();
            let mut outline = Loops { loops: vec![], scale };
            face.outline_glyph(glyph, &mut outline);
            for points in &outline.loops {
                data += &ink(points, seed as f64, right, top);
            }
            right += face.glyph_hor_advance(glyph).unwrap() as f64 * scale;
        }
        save(file, right, top, &data);
        names.push((right, data));
    }

    // The drop, in the site's own units: a round foot of radius 158 about (512, 590), and a blunt tip at the top.
    let k = top / 450.54;
    let (cx, cy, r) = (512.0f64, 590.0f64, 158.0f64);
    let mut drop: Vec<Point> = vec![(494.75, 307.36)];
    drop.extend([-0.9f64, -0.45, 0.0, 0.45, 0.9].map(|t| (512.0 + 20.0 * t.sin(), 317.48 - 20.0 * t.cos())));
    drop.extend([(529.25, 307.36), (648.24, 510.0)]);
    let from = (510.0 - cy).atan2(648.24 - cx);
    let to = (510.0 - cy).atan2(375.76 - cx) + TAU;
    drop.extend((1..60).map(|t| from + (to - from) * t as f64 / 60.0).map(|a| (cx + r * a.cos(), cy + r * a.sin())));
    drop.push((375.76, 510.0));
    let drop: Vec<Point> = drop.iter().map(|&(x, y)| ((x - 354.0) * k, (748.02 - y) * k)).collect();
    let drop = ink(&drop, 7.0, 0.0, top);
    save("web/drop.svg", 316.0 * k, top, &drop);

    // Both together in red, for the README.
    let (step, (wide, name)) = (316.0 * k + 40.0, &names[0]);
    let (w, h) = (step + wide + 2.0 * PAD, top + 2.0 * PAD);
    let svg = format!("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"{} {} {w:.0} {h:.0}\" fill=\"#dc1f3a\"><path d=\"{drop}\"/><path transform=\"translate({step:.0} 0)\" d=\"{name}\"/></svg>\n", -PAD, -PAD);
    std::fs::write("docs/bp.svg", svg).unwrap();
}

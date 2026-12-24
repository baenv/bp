//! `time DIR [NAME] [RUNS]`: steps every exported scene with Rapier. The columns are those of `build/bench`.
use rapier_side::Side;
use std::time::Instant;

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let only = args.get(1).filter(|s| *s != "all");
    let runs: usize = args.get(2).map_or(5, |s| s.parse().unwrap());
    let mut files: Vec<_> = std::fs::read_dir(&args[0]).unwrap().map(|f| f.unwrap().path()).collect();
    files.sort();
    for f in files {
        let stem = f.file_stem().unwrap().to_str().unwrap().to_string();
        let (name, steps) = stem.split_once('.').unwrap();
        if only.is_some_and(|o| o != name) {
            continue;
        }
        let ops: Vec<f32> = std::fs::read(&f).unwrap().chunks_exact(4).map(|b| f32::from_le_bytes(b.try_into().unwrap())).collect();
        // Every run does the same work, so the least time of a step is the step without the rest of the machine.
        let mut least = vec![u64::MAX; steps.parse().unwrap()];
        let mut last = None;
        for _ in 0..runs {
            let mut side = Side::load(&ops, false);
            for t in &mut least {
                let from = Instant::now();
                side.world.step();
                *t = (*t).min(from.elapsed().as_nanos() as u64);
            }
            last = Some(side);
        }
        let side = last.unwrap();
        let mean = least.iter().sum::<u64>() / least.len() as u64;
        let (mut low, mut high, mut wide) = (f32::MAX, f32::MIN, 0f32);
        for b in &side.bodies {
            let p = side.world.bodies[*b].translation();
            (low, high, wide) = (low.min(p.y), high.max(p.y), wide.max(p.x.abs()));
        }
        println!("{name} {} {} {} {} {low:.3} {high:.3} {wide:.3}", mean / 1000, least.iter().max().unwrap() / 1000, side.bodies.len(), side.touching());
    }
}

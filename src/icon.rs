//! The picture of the IDE: a piece of chocolate with an X on it.

/// Red, green, blue and see-through for every point, from the top.
pub fn draw(size: u32) -> Vec<u8> {
    const STEPS: u32 = 4;
    let n = size as f32;
    let mut px = Vec::with_capacity((size * size * 4) as usize);
    for y in 0..size {
        for x in 0..size {
            // Every point is the mean of 16 smaller ones, so that the edges look smooth.
            let (mut color, mut cover) = ([0f32; 3], 0f32);
            for i in 0..STEPS * STEPS {
                let at = |p: u32, k: u32| (p as f32 + (k as f32 + 0.5) / STEPS as f32) / n;
                let (u, v) = (at(x, i % STEPS), at(y, i / STEPS));
                let (dx, dy) = ((u - u.clamp(0.22, 0.78)).abs(), (v - v.clamp(0.22, 0.78)).abs());
                if dx * dx + dy * dy > 0.22 * 0.22 {
                    continue;
                }
                let letter = (0.27..0.73).contains(&u) && (0.25..0.75).contains(&v) && ((u - 0.5) * 1.12).abs() - (v - 0.5).abs() < 0.075 && ((u - 0.5) * 1.12).abs() - (v - 0.5).abs() > -0.075;
                let c = if letter { [255.0, 226.0, 178.0] } else { [160.0 - 66.0 * v, 98.0 - 44.0 * v, 52.0 - 20.0 * v] };
                (0..3).for_each(|k| color[k] += c[k]);
                cover += 1.0;
            }
            let part = cover / (STEPS * STEPS) as f32;
            px.extend(color.map(|c| if cover > 0.0 { (c / cover) as u8 } else { 0 }));
            px.push((part * 255.0) as u8);
        }
    }
    px
}

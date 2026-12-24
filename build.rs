//! Puts everything in `web/` inside the program.
use std::fmt::Write;
use std::path::Path;

#[path = "src/icon.rs"]
mod icon;

fn walk(dir: &Path, base: &Path, out: &mut String) {
    let mut all: Vec<_> = std::fs::read_dir(dir).unwrap().map(|e| e.unwrap().path()).collect();
    all.sort();
    for p in all {
        if p.is_dir() {
            walk(&p, base, out);
        } else {
            let name = p.strip_prefix(base).unwrap().to_string_lossy().replace('\\', "/");
            writeln!(out, "({name:?}, include_bytes!({:?})),", p.to_string_lossy()).unwrap();
        }
    }
}

fn main() {
    println!("cargo:rerun-if-changed=web");
    let base = Path::new(&std::env::var("CARGO_MANIFEST_DIR").unwrap()).join("web");
    let mut out = String::from("pub static FILES: &[(&str, &[u8])] = &[\n");
    walk(&base, &base, &mut out);
    out += "];\n";
    std::fs::write(Path::new(&std::env::var("OUT_DIR").unwrap()).join("web.rs"), out).unwrap();
    if std::env::var("CARGO_CFG_TARGET_OS").is_ok_and(|o| o == "windows") {
        let file = Path::new(&std::env::var("OUT_DIR").unwrap()).join("xoco.ico");
        std::fs::write(&file, ico(&[16, 24, 32, 48, 64, 128])).unwrap();
        let made = winresource::WindowsResource::new().set_icon(&file.to_string_lossy()).set("ProductName", "Xoco IDE").set("FileDescription", "Xoco IDE").compile();
        if let Err(e) = made {
            // Without the Windows tools for it, the program only has no picture.
            println!("cargo:warning=no icon: {e}");
        }
    }
}

/// An .ico file with the picture in these sizes.
fn ico(sizes: &[u32]) -> Vec<u8> {
    let (mut head, mut body) = (vec![0, 0, 1, 0, sizes.len() as u8, 0], vec![]);
    for &n in sizes {
        let (rgba, mask) = (icon::draw(n), n.div_ceil(32) * 4 * n);
        let mut one = vec![];
        for v in [40, n, n * 2, 1 | 32 << 16, 0, n * n * 4 + mask, 0, 0, 0, 0] {
            one.extend(v.to_le_bytes());
        }
        // From the last row up, and blue first.
        for row in rgba.chunks((n * 4) as usize).rev() {
            row.chunks(4).for_each(|p| one.extend([p[2], p[1], p[0], p[3]]));
        }
        one.resize(one.len() + mask as usize, 0);
        head.extend([n as u8, n as u8, 0, 0, 1, 0, 32, 0]);
        head.extend((one.len() as u32).to_le_bytes());
        head.extend((6 + 16 * sizes.len() as u32 + body.len() as u32).to_le_bytes());
        body.extend(one);
    }
    head.extend(body);
    head
}

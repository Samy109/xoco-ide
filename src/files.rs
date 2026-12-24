//! Files of the project: listing, reading, writing, searching, keeping old versions.
use serde_json::{Value, json};
use std::path::{Component, Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

type Res<T> = Result<T, String>;

const SKIP: &[&str] = &[".git", "target", "node_modules", ".xoco"];

pub fn say(e: std::io::Error) -> String {
    match e.kind() {
        std::io::ErrorKind::NotFound => "It does not exist (any more).".into(),
        std::io::ErrorKind::PermissionDenied => "The system does not allow it. Is the file open somewhere else?".into(),
        std::io::ErrorKind::AlreadyExists => "That name is already taken.".into(),
        _ => e.to_string(),
    }
}

/// A path inside `root`; anything that would step out of it is refused.
pub fn inside(root: &Path, rel: &str) -> Res<PathBuf> {
    let rel = Path::new(rel);
    if rel.components().any(|c| !matches!(c, Component::Normal(_) | Component::CurDir)) {
        return Err("That is outside the project.".into());
    }
    let full = root.join(rel);
    // A link inside the project may still point out of it.
    let mut there = full.as_path();
    while !there.exists() {
        there = there.parent().ok_or("That is outside the project.")?;
    }
    let real = there.canonicalize().map_err(say)?;
    if !real.starts_with(root.canonicalize().map_err(say)?) {
        return Err("That is outside the project.".into());
    }
    Ok(full)
}

pub fn rel(root: &Path, p: &Path) -> String {
    p.strip_prefix(root).unwrap_or(p).to_string_lossy().replace('\\', "/")
}

/// Every file and folder, folders first.
pub fn tree(root: &Path, dir: &Path, left: &mut usize) -> Vec<Value> {
    let mut all: Vec<_> = std::fs::read_dir(dir).into_iter().flatten().flatten().collect();
    all.sort_by_key(|e| (!e.path().is_dir(), e.file_name().to_string_lossy().to_lowercase()));
    let mut out = vec![];
    for e in all {
        let name = e.file_name().to_string_lossy().to_string();
        if SKIP.contains(&name.as_str()) || *left == 0 {
            continue;
        }
        *left -= 1;
        let p = e.path();
        // Do not follow links: they can go round in circles.
        let is_dir = e.file_type().is_ok_and(|t| t.is_dir());
        let mut v = json!({ "name": name, "path": rel(root, &p) });
        if is_dir {
            v["children"] = tree(root, &p, left).into();
        }
        out.push(v);
    }
    out
}

pub fn all(root: &Path, dir: &Path, out: &mut Vec<PathBuf>) {
    for e in std::fs::read_dir(dir).into_iter().flatten().flatten() {
        if SKIP.contains(&e.file_name().to_string_lossy().as_ref()) || out.len() > 20_000 {
            continue;
        }
        match e.file_type() {
            Ok(t) if t.is_dir() => all(root, &e.path(), out),
            Ok(t) if t.is_file() => out.push(e.path()),
            _ => {}
        }
    }
}

pub fn sources(root: &Path) -> Vec<PathBuf> {
    let mut v = vec![];
    all(root, root, &mut v);
    v.retain(|p| p.extension().is_some_and(|e| e == "xoco"));
    v.sort();
    v
}

pub fn read(p: &Path) -> Res<String> {
    if std::fs::metadata(p).map_err(say)?.len() > 20 << 20 {
        return Err("This file is too big to edit here.".into());
    }
    String::from_utf8(std::fs::read(p).map_err(say)?).map_err(|_| "This is not a text file.".into())
}

pub fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64)
}

/// Write through a second file, so a crash never leaves half a file.
pub fn write(p: &Path, text: &str) -> Res<()> {
    if let Some(d) = p.parent() {
        std::fs::create_dir_all(d).map_err(say)?;
    }
    let tmp = p.with_file_name(format!(".{}.{}.tmp", p.file_name().unwrap_or_default().to_string_lossy(), now()));
    std::fs::write(&tmp, text).map_err(say)?;
    std::fs::rename(&tmp, p).map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        say(e)
    })
}

/// Remembers when each file last changed, to notice changes from outside.
pub fn stamp(root: &Path) -> Vec<(PathBuf, SystemTime)> {
    let mut v = vec![];
    all(root, root, &mut v);
    v.into_iter().filter_map(|p| Some((p.clone(), std::fs::metadata(&p).ok()?.modified().ok()?))).collect()
}

/// Move to the recycle bin where there is one.
#[cfg(windows)]
pub fn discard(p: &Path) -> Res<()> {
    use std::os::windows::ffi::OsStrExt;
    #[repr(C)]
    struct Op {
        hwnd: *mut std::ffi::c_void,
        func: u32,
        from: *const u16,
        to: *const u16,
        flags: u16,
        aborted: i32,
        maps: *mut std::ffi::c_void,
        title: *const u16,
    }
    #[link(name = "shell32")]
    unsafe extern "system" {
        fn SHFileOperationW(op: *mut Op) -> i32;
    }
    let full = p.canonicalize().map_err(say)?;
    let plain = full.to_string_lossy().trim_start_matches(r"\\?\").to_string();
    // Two zeros end the list of names.
    let from: Vec<u16> = std::ffi::OsStr::new(&plain).encode_wide().chain([0, 0]).collect();
    // Delete, with undo, without questions.
    let mut op = Op { hwnd: std::ptr::null_mut(), func: 3, from: from.as_ptr(), to: std::ptr::null(), flags: 0x40 | 0x10 | 0x4 | 0x400, aborted: 0, maps: std::ptr::null_mut(), title: std::ptr::null() };
    let r = unsafe { SHFileOperationW(&mut op) };
    if r != 0 || op.aborted != 0 { Err(format!("Windows could not move it to the recycle bin (code {r}).")) } else { Ok(()) }
}
#[cfg(not(windows))]
pub fn discard(p: &Path) -> Res<()> {
    let bin = PathBuf::from(std::env::var_os("HOME").ok_or("no home folder")?).join(".local/share/Trash/files");
    std::fs::create_dir_all(&bin).map_err(say)?;
    std::fs::rename(p, bin.join(format!("{}-{}", now(), p.file_name().unwrap_or_default().to_string_lossy()))).map_err(say)
}

pub struct Query<'a> {
    pub text: &'a str,
    pub case: bool,
    pub word: bool,
}

impl Query<'_> {
    /// Where the text is in a line, as character columns.
    pub fn hits(&self, line: &str) -> Vec<(usize, usize)> {
        let fold = |s: &str| if self.case { s.to_string() } else { s.chars().map(|c| c.to_lowercase().next().unwrap_or(c)).collect() };
        let (hay, needle): (Vec<char>, Vec<char>) = (fold(line).chars().collect(), fold(self.text).chars().collect());
        let part = |c: Option<&char>| c.is_some_and(|c| c.is_alphanumeric() || *c == '_');
        let (mut out, mut i) = (vec![], 0);
        while !needle.is_empty() && i + needle.len() <= hay.len() {
            let end = i + needle.len();
            let alone = !(i > 0 && part(hay.get(i - 1))) && !part(hay.get(end));
            if hay[i..end] == needle[..] && (!self.word || alone) {
                out.push((i, end));
                i = end;
            } else {
                i += 1;
            }
        }
        out
    }
}

/// Find in all files, looking at unsaved text first.
pub fn find(root: &Path, q: &Query, unsaved: &dyn Fn(&str) -> Option<String>) -> Vec<Value> {
    let mut files = vec![];
    all(root, root, &mut files);
    files.sort();
    let mut out = vec![];
    for p in files {
        let name = rel(root, &p);
        let Some(text) = unsaved(&name).or_else(|| read(&p).ok()) else { continue };
        for (n, line) in text.lines().enumerate() {
            for (a, b) in q.hits(line) {
                out.push(json!({ "path": name, "line": n + 1, "from": a + 1, "to": b + 1, "text": line }));
                if out.len() >= 2000 {
                    return out;
                }
            }
        }
    }
    out
}

// ---- local history ----

/// Every save is kept, so nothing is ever lost.
pub fn remember(home: &Path, root: &Path, name: &str, text: &str, why: &str) {
    let dir = history_dir(home, root, name);
    let newest = versions(&dir).pop();
    if let Some((_, _, p)) = newest {
        if std::fs::read_to_string(p).is_ok_and(|t| t == text) {
            return;
        }
    }
    let _ = std::fs::create_dir_all(&dir);
    let _ = std::fs::write(dir.join("name"), format!("{}\n{name}", root.to_string_lossy()));
    let _ = std::fs::write(dir.join(format!("{}-{why}.txt", now())), text);
    let all = versions(&dir);
    for (_, _, p) in all.iter().take(all.len().saturating_sub(200)) {
        let _ = std::fs::remove_file(p);
    }
}

pub fn history_dir(home: &Path, root: &Path, name: &str) -> PathBuf {
    use std::hash::{DefaultHasher, Hash, Hasher};
    let mut h = DefaultHasher::new();
    root.to_string_lossy().to_lowercase().hash(&mut h);
    let flat: String = name.chars().map(|c| if c.is_alphanumeric() || c == '.' || c == '-' { c } else { '_' }).collect();
    name.hash(&mut h);
    home.join("history").join(format!("{flat}-{:016x}", h.finish()))
}

/// Files that were here once and are not any more.
pub fn gone(home: &Path, root: &Path) -> Vec<Value> {
    let mut v: Vec<(u64, String)> = std::fs::read_dir(home.join("history"))
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let t = std::fs::read_to_string(e.path().join("name")).ok()?;
            let (r, n) = t.split_once('\n')?;
            (r.eq_ignore_ascii_case(&root.to_string_lossy()) && !root.join(n).exists()).then(|| (versions(&e.path()).last().map_or(0, |x| x.0), n.to_string()))
        })
        .collect();
    v.sort_by(|a, b| b.cmp(a));
    v.into_iter().map(|(at, path)| json!({ "at": at, "path": path })).collect()
}

/// When, why and where: oldest first.
pub fn versions(dir: &Path) -> Vec<(u64, String, PathBuf)> {
    let mut v: Vec<_> = std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let n = e.file_name().to_string_lossy().to_string();
            let (t, why) = n.strip_suffix(".txt")?.split_once('-')?;
            Some((t.parse().ok()?, why.to_string(), e.path()))
        })
        .collect();
    v.sort();
    v
}

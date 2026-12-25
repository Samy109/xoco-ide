//! What the screen can ask for.
use crate::files;
use serde_json::{Value, json};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{Receiver, Sender, channel};
use std::sync::{Arc, Mutex};

pub type Res<T> = Result<T, String>;

/// A lock that a crashed request had is still good for the next one.
pub trait Hold<T> {
    fn hold(&self) -> std::sync::MutexGuard<'_, T>;
}

impl<T> Hold<T> for Mutex<T> {
    fn hold(&self) -> std::sync::MutexGuard<'_, T> {
        self.lock().unwrap_or_else(|e| e.into_inner())
    }
}

pub struct App {
    pub key: String,
    /// Settings, plugins and old versions live here.
    pub home: PathBuf,
    root: Mutex<Option<PathBuf>>,
    /// Text in the editor that is not on disk yet, by path.
    pub unsaved: Mutex<HashMap<String, String>>,
    listeners: Mutex<Vec<Sender<String>>>,
    /// Checked programs, by file, with the state of the folder they were made for.
    pub cache: Mutex<HashMap<String, (u64, Arc<xoco::driver::Front>)>>,
    /// Goes up when files come or go.
    pub tree_rev: std::sync::atomic::AtomicU64,
    /// Lines and names that the project's code uses, and how often.
    pub habits: Mutex<(HashMap<String, u32>, HashMap<String, u32>)>,
    /// Closes the window, when there is one.
    pub quit: Mutex<Option<Box<dyn Fn() + Send>>>,
    /// Programs that run now.
    pub sessions: Mutex<HashMap<u64, Arc<crate::run::Session>>>,
    pub testing: Mutex<HashMap<u64, (Arc<Mutex<Option<std::process::Child>>>, Arc<std::sync::atomic::AtomicBool>)>>,
}

fn random_key() -> String {
    use std::hash::{BuildHasher, Hasher, RandomState};
    (0..4).map(|_| format!("{:016x}", RandomState::new().build_hasher().finish())).collect()
}

fn home_dir() -> PathBuf {
    let var = |n: &str| std::env::var_os(n).filter(|v| !v.is_empty()).map(PathBuf::from);
    var("XOCO_IDE_HOME")
        .or_else(|| xoco::driver::carried().map(|d| d.join("ide")))
        .or_else(|| var("APPDATA").map(|p| p.join("xoco-ide")))
        .or_else(|| var("HOME").map(|p| p.join(".config/xoco-ide")))
        .unwrap_or_else(|| std::env::temp_dir().join("xoco-ide"))
}

/// Open a web page or folder with whatever the user has for it.
pub fn open_outside(what: &str) {
    if !(what.starts_with("https://") || what.starts_with("http://") || Path::new(what).exists()) {
        return;
    }
    let tool = if cfg!(windows) { "explorer.exe" } else if cfg!(target_os = "macos") { "open" } else { "xdg-open" };
    let _ = std::process::Command::new(tool).arg(what).spawn();
}

pub fn text<'a>(a: &'a Value, name: &str) -> Res<&'a str> {
    a[name].as_str().ok_or_else(|| format!("missing `{name}`"))
}

pub fn read_json(p: &Path) -> Value {
    std::fs::read_to_string(p).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or(Value::Null)
}
pub fn write_json(p: &Path, v: &Value) -> Res<()> {
    files::write(p, &serde_json::to_string_pretty(v).unwrap())
}

/// Folder names without the `\\?\` that Windows puts in front.
pub fn plain(p: &Path) -> PathBuf {
    let s = p.to_string_lossy();
    PathBuf::from(s.strip_prefix(r"\\?\").filter(|r| !r.starts_with("UNC")).unwrap_or(&s).to_string())
}

impl App {
    pub fn new(folder: Option<PathBuf>, home: Option<PathBuf>) -> Arc<App> {
        let app = Arc::new(App {
            // A test build has a fixed key, so that a test can find its way in.
            key: if cfg!(debug_assertions) { "test".into() } else { random_key() },
            home: home.unwrap_or_else(home_dir),
            root: Mutex::new(None),
            unsaved: Mutex::default(),
            listeners: Mutex::default(),
            cache: Mutex::default(),
            tree_rev: Default::default(),
            habits: Mutex::default(),
            sessions: Mutex::default(),
            testing: Mutex::default(),
            quit: Mutex::default(),
        });
        if let Some(f) = folder {
            let _ = app.open(&f);
        }
        let weak = Arc::downgrade(&app);
        std::thread::spawn(move || {
            let mut before: Option<(PathBuf, Vec<(PathBuf, std::time::SystemTime)>)> = None;
            while let Some(app) = weak.upgrade() {
                let root = app.root.hold().clone();
                if let Some(root) = root {
                    let mut now = files::stamp(&root);
                    now.sort();
                    if let Some((r, old)) = &before {
                        if *r == root && *old != now {
                            let changed: Vec<String> = now.iter().filter(|x| !old.contains(x)).map(|x| files::rel(&root, &x.0)).collect();
                            app.tree_rev.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                            app.tell(json!({ "type": "files", "changed": changed }));
                        }
                    }
                    before = Some((root, now));
                }
                drop(app);
                std::thread::sleep(std::time::Duration::from_millis(1200));
            }
        });
        app
    }

    pub fn listen(&self) -> Receiver<String> {
        let (tx, rx) = channel();
        self.listeners.hold().push(tx);
        rx
    }
    /// Send news to the screen.
    pub fn tell(&self, v: Value) {
        let s = v.to_string();
        self.listeners.hold().retain(|l| l.send(s.clone()).is_ok());
    }

    pub fn root(&self) -> Res<PathBuf> {
        self.root.hold().clone().ok_or_else(|| "No project is open.".into())
    }
    pub fn path(&self, a: &Value) -> Res<PathBuf> {
        files::inside(&self.root()?, text(a, "path")?)
    }

    fn open(&self, folder: &Path) -> Res<()> {
        let mut folder = plain(&folder.canonicalize().map_err(files::say)?);
        if folder.is_file() {
            folder.pop();
        }
        self.unsaved.hold().clear();
        self.cache.hold().clear();
        *self.habits.hold() = Default::default();
        let shown = folder.to_string_lossy().to_string();
        *self.root.hold() = Some(folder);
        let list = self.home.join("recent.json");
        let mut recent: Vec<Value> = read_json(&list).as_array().cloned().unwrap_or_default();
        recent.retain(|r| r.as_str() != Some(&shown));
        recent.insert(0, shown.into());
        recent.truncate(20);
        write_json(&list, &recent.into())
    }

    fn state(&self) -> Value {
        let root = self.root.hold().clone();
        let project = root.as_ref().map(|r| {
            json!({
                "name": r.file_name().map_or(r.to_string_lossy(), |n| n.to_string_lossy()),
                "path": r.to_string_lossy(),
                "settings": read_json(&r.join(".xoco/project.json")),
                "tree": files::tree(r, r, &mut 20_000),
            })
        });
        let recent: Vec<Value> = read_json(&self.home.join("recent.json")).as_array().cloned().unwrap_or_default();
        let recent: Vec<Value> = recent.into_iter().filter(|r| r.as_str().is_some_and(|r| Path::new(r).is_dir())).collect();
        json!({
            "version": env!("CARGO_PKG_VERSION"),
            "home": self.home.to_string_lossy(),
            "settings": read_json(&self.home.join("settings.json")),
            "project": project,
            "recent": recent,
            "user": std::env::var("USERPROFILE").or_else(|_| std::env::var("HOME")).unwrap_or_default(),
        })
    }

    pub fn call(self: &Arc<Self>, name: &str, a: &Value) -> Res<Value> {
        if matches!(name, "create" | "move" | "delete") {
            self.tree_rev.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        }
        Ok(match name {
            "state" => self.state(),
            "openProject" => {
                self.stop_all();
                self.open(Path::new(text(a, "path")?))?;
                self.state()
            }
            "quit" => {
                if let Some(f) = &*self.quit.hold() {
                    f();
                }
                Value::Null
            }
            "closeProject" => {
                self.stop_all();
                *self.root.hold() = None;
                self.unsaved.hold().clear();
                self.state()
            }
            "forgetProject" => {
                let list = self.home.join("recent.json");
                let mut recent: Vec<Value> = read_json(&list).as_array().cloned().unwrap_or_default();
                recent.retain(|r| r != &a["path"]);
                write_json(&list, &recent.into())?;
                Value::Null
            }
            "newProject" => {
                let dir = Path::new(text(a, "path")?);
                if std::fs::read_dir(dir).is_ok_and(|mut d| d.next().is_some()) {
                    return Err("That folder is not empty. Pick another name, or open it instead.".into());
                }
                std::fs::create_dir_all(dir).map_err(files::say)?;
                for f in a["files"].as_array().into_iter().flatten() {
                    files::write(&files::inside(dir, text(f, "path")?)?, text(f, "text")?)?;
                }
                self.open(dir)?;
                self.state()
            }
            // Only folders, for choosing one.
            "folders" => {
                let at = a["path"].as_str().unwrap_or("");
                if at.is_empty() {
                    let drives: Vec<Value> = if cfg!(windows) {
                        (b'A'..=b'Z').map(|c| format!("{}:\\", c as char)).filter(|d| Path::new(d).is_dir()).map(|d| json!({ "name": d, "path": d })).collect()
                    } else {
                        vec![json!({ "name": "/", "path": "/" })]
                    };
                    return Ok(json!({ "path": "", "parent": null, "folders": drives }));
                }
                let dir = plain(&Path::new(at).canonicalize().map_err(files::say)?);
                let mut v: Vec<Value> = vec![];
                for e in std::fs::read_dir(&dir).map_err(files::say)?.flatten() {
                    let n = e.file_name().to_string_lossy().to_string();
                    if e.path().is_dir() && !n.starts_with(['.', '$']) {
                        let xoco = std::fs::read_dir(e.path()).into_iter().flatten().flatten().take(300).any(|f| f.path().extension().is_some_and(|x| x == "xoco"));
                        v.push(json!({ "name": n, "path": e.path().to_string_lossy(), "xoco": xoco }));
                    }
                }
                v.sort_by_key(|x| x["name"].as_str().unwrap().to_lowercase());
                json!({ "path": dir.to_string_lossy(), "parent": dir.parent().map_or("".into(), |p| p.to_string_lossy()), "folders": v })
            }
            "tree" => {
                let r = self.root()?;
                files::tree(&r, &r, &mut 20_000).into()
            }
            "read" => match xoco::driver::own_text(text(a, "path")?.as_ref()) {
                Some(t) => json!({ "text": t, "readOnly": true }),
                None => json!({ "text": files::read(&self.path(a)?)? }),
            },
            "edit" => {
                // The newest text of an open file, before it is saved.
                let mut u = self.unsaved.hold();
                match a["text"].as_str() {
                    Some(t) => u.insert(text(a, "path")?.into(), t.into()),
                    None => u.remove(text(a, "path")?),
                };
                Value::Null
            }
            "write" => {
                let (p, t) = (self.path(a)?, text(a, "text")?);
                let (root, name) = (self.root()?, text(a, "path")?);
                if let Ok(old) = files::read(&p) {
                    files::remember(&self.home, &root, name, &old, "before");
                }
                files::write(&p, t)?;
                files::remember(&self.home, &root, name, t, "saved");
                self.unsaved.hold().remove(name);
                Value::Null
            }
            "create" => {
                let p = self.path(a)?;
                if p.exists() {
                    return Err("That name is already taken.".into());
                }
                if a["folder"] == true { std::fs::create_dir_all(&p).map_err(files::say)? } else { files::write(&p, a["text"].as_str().unwrap_or(""))? }
                Value::Null
            }
            "move" => {
                let (from, to) = (self.path(a)?, files::inside(&self.root()?, text(a, "to")?)?);
                // `Dog.xoco` to `dog.xoco` is the same file on Windows.
                let same = from.to_string_lossy().to_lowercase() == to.to_string_lossy().to_lowercase();
                if to.exists() && !same {
                    return Err("That name is already taken.".into());
                }
                if let Some(d) = to.parent() {
                    std::fs::create_dir_all(d).map_err(files::say)?;
                }
                std::fs::rename(&from, &to).map_err(files::say)?;
                Value::Null
            }
            "delete" => {
                let (root, p) = (self.root()?, self.path(a)?);
                if p == root || text(a, "path")?.trim_matches(['.', '/']).is_empty() {
                    return Err("The project folder itself cannot be deleted here.".into());
                }
                let mut all = vec![];
                if p.is_dir() { files::all(&root, &p, &mut all) } else { all.push(p.clone()) }
                for f in all {
                    if let Ok(t) = files::read(&f) {
                        files::remember(&self.home, &root, &files::rel(&root, &f), &t, "deleted");
                    }
                }
                files::discard(&p)?;
                Value::Null
            }
            "find" => {
                let root = self.root()?;
                let u = self.unsaved.hold().clone();
                let q = files::Query { text: text(a, "text")?, case: a["case"] == true, word: a["word"] == true };
                files::find(&root, &q, &|n| u.get(n).cloned()).into()
            }
            "saveSettings" => {
                write_json(&self.home.join("settings.json"), &a["settings"])?;
                Value::Null
            }
            "saveProject" => {
                write_json(&self.root()?.join(".xoco/project.json"), &a["settings"])?;
                Value::Null
            }
            "reveal" => {
                let p = if a["path"].is_null() { self.root()? } else { self.path(a)? };
                open_outside(&if p.is_dir() { p } else { p.parent().unwrap().to_path_buf() }.to_string_lossy());
                Value::Null
            }
            "openLink" => {
                let u = text(a, "url")?;
                if u.starts_with("https://") {
                    open_outside(u);
                }
                Value::Null
            }
            _ => return self.running(name, a).or_else(|| self.git(name, a)).or_else(|| self.extra(name, a)).or_else(|| self.lang(name, a)).unwrap_or_else(|| Err(format!("unknown request `{name}`"))),
        })
    }
}

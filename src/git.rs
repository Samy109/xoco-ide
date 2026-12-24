//! Git, through the `git` program that the user has, and the local history.
use crate::app::{App, Res, text};
use crate::files;
use serde_json::{Value, json};
use std::io::Write;
use std::path::Path;
use std::process::{Command, Stdio};

fn command(dir: &Path) -> Command {
    let mut c = Command::new("git");
    xoco::driver::quiet(&mut c);
    // Ask nothing in a terminal that nobody sees; the password window of Git itself still works.
    c.current_dir(dir).args(["-c", "core.quotepath=off", "-c", "color.ui=false"]).env("GIT_TERMINAL_PROMPT", "0").env("GIT_OPTIONAL_LOCKS", "0").env("GIT_EDITOR", "true").env("LC_ALL", "C.UTF-8");
    c
}
fn run(dir: &Path, args: &[&str], input: Option<&str>) -> Res<Vec<u8>> {
    run_at(dir, args, input, None)
}
/// `index`: another index file than the usual one.
fn run_at(dir: &Path, args: &[&str], input: Option<&str>, index: Option<&Path>) -> Res<Vec<u8>> {
    let mut c = command(dir);
    if let Some(i) = index {
        c.env("GIT_INDEX_FILE", i);
    }
    c.args(args).stdin(if input.is_some() { Stdio::piped() } else { Stdio::null() }).stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut p = c.spawn().map_err(|e| if e.kind() == std::io::ErrorKind::NotFound { "Git is not installed. Get it from https://git-scm.com and start the IDE again.".to_string() } else { e.to_string() })?;
    let feed = input.map(|t| (p.stdin.take().unwrap(), t.to_string())).map(|(mut i, t)| std::thread::spawn(move || i.write_all(t.as_bytes())));
    let o = p.wait_with_output().map_err(|e| e.to_string())?;
    if let Some(f) = feed {
        let _ = f.join();
    }
    if o.status.success() {
        return Ok(o.stdout);
    }
    let (e, s) = (String::from_utf8_lossy(&o.stderr).trim().to_string(), String::from_utf8_lossy(&o.stdout).trim().to_string());
    Err(if e.is_empty() { s } else if s.is_empty() { e } else { format!("{s}\n{e}") })
}
fn git(dir: &Path, args: &[&str]) -> Res<String> {
    run(dir, args, None).map(|b| String::from_utf8_lossy(&b).to_string())
}
/// Names from the screen are never read as options.
fn name(a: &Value, what: &str) -> Res<String> {
    let n = text(a, what)?.trim();
    if n.is_empty() || n.starts_with('-') { Err(format!("`{n}` is not a usable name.")) } else { Ok(n.into()) }
}
fn paths(a: &Value) -> Res<Vec<String>> {
    let v: Vec<String> = a["paths"].as_array().into_iter().flatten().filter_map(|p| p.as_str().map(String::from)).collect();
    if v.is_empty() { Err("Choose at least one file.".into()) } else { Ok(v) }
}

fn state(root: &Path) -> Value {
    let Ok(prefix) = git(root, &["rev-parse", "--show-prefix"]) else {
        return json!({ "repo": false, "git": git(root, &["--version"]).is_ok() });
    };
    let prefix = prefix.trim().to_string();
    let raw = git(root, &["status", "--porcelain=v2", "--branch", "-z", "--untracked-files=all", "--", "."]).unwrap_or_default();
    let mut v = json!({ "repo": true, "git": true, "ahead": 0, "behind": 0, "upstream": null, "branch": "", "born": true });
    let mut list = vec![];
    let cut = |p: &str| p.strip_prefix(&prefix).unwrap_or(p).to_string();
    let mut parts = raw.split('\0');
    while let Some(l) = parts.next() {
        if let Some(h) = l.strip_prefix("# ") {
            match h.split_once(' ') {
                Some(("branch.head", b)) => v["branch"] = b.into(),
                Some(("branch.oid", b)) => {
                    v["born"] = (b != "(initial)").into();
                    v["head"] = b.into();
                }
                Some(("branch.upstream", b)) => v["upstream"] = b.into(),
                Some(("branch.ab", b)) => {
                    let mut n = b.split(' ').map(|x| x[1..].parse::<u32>().unwrap_or(0));
                    v["ahead"] = n.next().into();
                    v["behind"] = n.next().into();
                }
                _ => {}
            }
            continue;
        }
        let f: Vec<&str> = l.splitn(2, ' ').collect();
        let entry = |xy: &str, p: &str, from: Option<&str>| {
            let k = xy.chars().find(|c| *c != '.').unwrap_or('M');
            json!({ "path": cut(p), "kind": match k { 'A' => "A", 'D' => "D", 'R' | 'C' => "R", _ => "M" }, "from": from.map(cut) })
        };
        match f[..] {
            ["1", r] => {
                let p: Vec<&str> = r.splitn(8, ' ').collect();
                if let [xy, .., p] = p[..] { list.push(entry(xy, p, None)) }
            }
            ["2", r] => {
                let p: Vec<&str> = r.splitn(9, ' ').collect();
                let from = parts.next();
                if let [xy, .., p] = p[..] { list.push(entry(xy, p, from)) }
            }
            ["u", r] => {
                let p: Vec<&str> = r.splitn(10, ' ').collect();
                if let [.., p] = p[..] { list.push(json!({ "path": cut(p), "kind": "C" })) }
            }
            ["?", p] => list.push(json!({ "path": cut(p), "kind": "U" })),
            _ => {}
        }
    }
    // The IDE's own folder keeps screen layout, and is not worth a commit by itself.
    list.retain(|f| !f["path"].as_str().unwrap().starts_with(".xoco/"));
    v["files"] = list.into();
    let dir = git(root, &["rev-parse", "--absolute-git-dir"]).unwrap_or_default();
    let dir = Path::new(dir.trim());
    let busy = [("MERGE_HEAD", "merge"), ("rebase-merge", "rebase"), ("rebase-apply", "rebase"), ("CHERRY_PICK_HEAD", "cherry-pick"), ("REVERT_HEAD", "revert")].iter().find(|x| dir.join(x.0).exists());
    v["busy"] = busy.map(|b| b.1).into();
    v["stashes"] = git(root, &["stash", "list", "--format=%gd%x09%s"]).unwrap_or_default().lines().map(|l| l.split_once('\t').unwrap_or((l, ""))).map(|(id, s)| json!({ "id": id, "text": s })).collect();
    v["remotes"] = git(root, &["remote"]).unwrap_or_default().lines().map(Value::from).collect();
    v
}

fn log(root: &Path, a: &Value) -> Res<Value> {
    let n = a["n"].as_u64().unwrap_or(200).to_string();
    let mut args = vec!["log", "--topo-order", "-n", &n, "--format=%H%x1f%P%x1f%an%x1f%ae%x1f%at%x1f%D%x1f%s%x1f%b%x1e"];
    let (branch, find, path) = (a["branch"].as_str().unwrap_or(""), a["find"].as_str().unwrap_or(""), a["path"].as_str().unwrap_or(""));
    let grep = format!("--grep={find}");
    if !find.is_empty() {
        args.extend(["-i", "--fixed-strings", &grep]);
    }
    if a["all"] == true { args.extend(["--branches", "--remotes", "--tags"]) } else if !branch.is_empty() && !branch.starts_with('-') { args.push(branch) }
    args.push("--");
    if !path.is_empty() {
        args.insert(1, "--follow");
        args.push(path);
    }
    let raw = match git(root, &args) {
        Ok(r) => r,
        Err(e) if e.contains("does not have any commits") || e.contains("bad revision") => String::new(),
        Err(e) => return Err(e),
    };
    Ok(raw
        .split('\u{1e}')
        .filter_map(|c| {
            let f: Vec<&str> = c.trim_start_matches('\n').split('\u{1f}').collect();
            let [hash, parents, who, mail, at, refs, title, body] = f[..] else { return None };
            Some(json!({ "hash": hash, "parents": parents.split(' ').filter(|p| !p.is_empty()).collect::<Vec<_>>(), "who": who, "mail": mail, "at": at.parse::<u64>().unwrap_or(0) * 1000, "refs": refs.split(", ").filter(|r| !r.is_empty()).collect::<Vec<_>>(), "title": title, "body": body.trim() }))
        })
        .collect())
}

/// Which lines are new, changed or gone: start, count, old start, old count (from 1).
pub fn hunks(old: &str, new: &str) -> Vec<[usize; 4]> {
    let (a, b): (Vec<&str>, Vec<&str>) = (old.lines().collect(), new.lines().collect());
    let same = a.iter().zip(&b).take_while(|(x, y)| x == y).count();
    let tail = a[same..].iter().rev().zip(b[same..].iter().rev()).take_while(|(x, y)| x == y).count();
    let (x, y) = (&a[same..a.len() - tail], &b[same..b.len() - tail]);
    if x.is_empty() && y.is_empty() {
        return vec![];
    }
    // Too different to be worth looking at line by line.
    if x.len() * y.len() > 16_000_000 {
        return vec![[same + 1, y.len(), same + 1, x.len()]];
    }
    let w = y.len() + 1;
    let mut t = vec![0u32; (x.len() + 1) * w];
    for i in (0..x.len()).rev() {
        for j in (0..y.len()).rev() {
            t[i * w + j] = if x[i] == y[j] { t[(i + 1) * w + j + 1] + 1 } else { t[(i + 1) * w + j].max(t[i * w + j + 1]) };
        }
    }
    let (mut i, mut j, mut out) = (0, 0, vec![]);
    while i < x.len() || j < y.len() {
        if i < x.len() && j < y.len() && x[i] == y[j] {
            i += 1;
            j += 1;
            continue;
        }
        let (si, sj) = (i, j);
        while (i < x.len() || j < y.len()) && !(i < x.len() && j < y.len() && x[i] == y[j]) {
            if j == y.len() || (i < x.len() && t[(i + 1) * w + j] >= t[i * w + j + 1]) { i += 1 } else { j += 1 }
        }
        out.push([same + sj + 1, j - sj, same + si + 1, i - si]);
    }
    out
}

impl App {
    /// Commit only some of the changes in a file: `parts` has the text that each file should get.
    /// It is put together in an index of its own, so the files on disk stay as they are.
    fn commit_parts(&self, root: &Path, parts: &[Value], a: &Value, args: &[&str], message: &str) -> Res<String> {
        let dir = git(root, &["rev-parse", "--absolute-git-dir"])?;
        let index = Path::new(dir.trim()).join("xoco-index");
        let _ = std::fs::remove_file(&index);
        let g = |args: &[&str], input: Option<&str>| run_at(root, args, input, Some(&index)).map(|b| String::from_utf8_lossy(&b).to_string());
        let whole = a["paths"].as_array().is_some_and(|p| !p.is_empty()).then(|| paths(a)).transpose()?.unwrap_or_default();
        let prefix = git(root, &["rev-parse", "--show-prefix"])?.trim().to_string();
        let r = (|| {
            g(&["read-tree", "HEAD"], None)?;
            if !whole.is_empty() {
                let mut add = vec!["add", "-A", "--"];
                add.extend(whole.iter().map(|x| x.as_str()));
                g(&add, None)?;
            }
            for p in parts {
                let (path, t) = (text(p, "path")?, text(p, "text")?);
                let hash = g(&["hash-object", "-w", "--path", path, "--stdin"], Some(t))?;
                let mode = g(&["ls-files", "-s", "--", path], None)?.split(' ').next().filter(|m| !m.is_empty()).unwrap_or("100644").to_string();
                g(&["update-index", "--add", "--cacheinfo", &format!("{mode},{},{prefix}{path}", hash.trim())], None)?;
            }
            g(args, Some(message))
        })();
        let _ = std::fs::remove_file(&index);
        let out = r?;
        // The usual index has to know about the new commit too.
        let mut reset = vec!["reset", "-q", "--"];
        reset.extend(whole.iter().map(|x| x.as_str()));
        reset.extend(parts.iter().filter_map(|p| p["path"].as_str()));
        git(root, &reset)?;
        Ok(out)
    }
    fn git_do(&self, a: &Value) -> Res<Value> {
        let what = text(a, "what")?;
        if what == "clone" {
            let (url, dir) = (name(a, "url")?, text(a, "dir")?);
            if std::fs::read_dir(dir).is_ok_and(|mut d| d.next().is_some()) {
                return Err("That folder is not empty. Pick another one.".into());
            }
            let parent = Path::new(dir).parent().ok_or("Pick a folder.")?;
            std::fs::create_dir_all(parent).map_err(files::say)?;
            return git(parent, &["clone", "--", &url, dir]).map(Value::from);
        }
        let root = self.root()?;
        let g = |args: &[&str]| git(&root, args);
        let out = match what {
            "init" => {
                let r = g(&["init"])?;
                let ignore = root.join(".gitignore");
                if !ignore.exists() {
                    files::write(&ignore, "# Made by Xoco\n/.xoco/\n*.exe\n")?;
                }
                r
            }
            "commit" => {
                let message = text(a, "message")?;
                if message.trim().is_empty() {
                    return Err("Say what you changed.".into());
                }
                let mut args = vec!["commit", "-F", "-"];
                if a["amend"] == true {
                    args.push("--amend");
                }
                if let Some(parts) = a["parts"].as_array().filter(|p| !p.is_empty()) {
                    return self.commit_parts(&root, parts, a, &args, message).map(Value::from);
                }
                let p = if a["amend"] == true && a["paths"].as_array().is_none_or(|p| p.is_empty()) { vec![] } else { paths(a)? };
                if !p.is_empty() {
                    // A file that is new to Git has to be added first.
                    let mut add = vec!["add", "-A", "--"];
                    add.extend(p.iter().map(|x| x.as_str()));
                    g(&add)?;
                }
                if a["merging"] != true {
                    args.push("--only");
                    args.push("--");
                    args.extend(p.iter().map(|x| x.as_str()));
                    if p.is_empty() {
                        args.truncate(args.len() - 1);
                    }
                }
                String::from_utf8_lossy(&run(&root, &args, Some(message))?).to_string()
            }
            "user" => {
                g(&["config", if a["global"] == true { "--global" } else { "--local" }, "user.name", &name(a, "name")?])?;
                g(&["config", if a["global"] == true { "--global" } else { "--local" }, "user.email", &name(a, "email")?])?
            }
            "push" => {
                let b = g(&["branch", "--show-current"])?.trim().to_string();
                let r = g(&["remote"])?.lines().next().map(String::from).ok_or("There is no server for this project yet. Add its address first.")?;
                match (g(&["rev-parse", "--abbrev-ref", "@{u}"]).is_ok(), a["force"] == true) {
                    (false, _) => g(&["push", "-u", &r, &b])?,
                    // Refused if somebody else pushed in the meantime.
                    (_, true) => g(&["push", "--force-with-lease"])?,
                    _ => g(&["push"])?,
                }
            }
            "pull" => g(&["pull", if a["rebase"] == true { "--rebase" } else { "--no-rebase" }])?,
            "fetch" => g(&["fetch", "--all", "--prune"])?,
            "remote" => {
                let u = name(a, "url")?;
                if g(&["remote"])?.lines().any(|l| l == "origin") { g(&["remote", "set-url", "origin", &u])? } else { g(&["remote", "add", "origin", &u])? }
            }
            "switch" => {
                let n = name(a, "name")?;
                // A branch of the server gets a local one with the same name.
                match n.split_once('/').filter(|_| a["remote"] == true) {
                    Some((_, local)) if g(&["rev-parse", "--verify", "-q", &format!("refs/heads/{local}")]).is_err() => g(&["switch", "-c", local, "--track", &n])?,
                    Some((_, local)) => g(&["switch", local])?,
                    None => g(&["switch", &n])?,
                }
            }
            "look" => g(&["switch", "--detach", &name(a, "name")?])?,
            "branch" => {
                let n = name(a, "name")?;
                match a["from"].as_str().filter(|f| !f.starts_with('-')) {
                    Some(f) => g(&["switch", "-c", &n, f])?,
                    None => g(&["switch", "-c", &n])?,
                }
            }
            "renameBranch" => g(&["branch", "-m", &name(a, "name")?, &name(a, "to")?])?,
            "deleteBranch" => g(&["branch", if a["force"] == true { "-D" } else { "-d" }, &name(a, "name")?])?,
            "merge" => g(&["merge", "--no-edit", &name(a, "name")?])?,
            "rebase" => g(&["rebase", &name(a, "name")?])?,
            "pick" => g(&["cherry-pick", &name(a, "name")?])?,
            "undoCommit" => g(&["revert", "--no-edit", &name(a, "name")?])?,
            "reset" => g(&["reset", "--soft", &name(a, "name")?])?,
            "tag" => g(&["tag", &name(a, "name")?, &name(a, "at")?])?,
            "abort" => g(&[text(a, "busy").ok().filter(|b| ["merge", "rebase", "cherry-pick", "revert"].contains(b)).ok_or("nothing to stop")?, "--abort"])?,
            "continue" => g(&[text(a, "busy").ok().filter(|b| ["merge", "rebase", "cherry-pick", "revert"].contains(b)).ok_or("nothing to continue")?, "--continue"])?,
            "resolved" => {
                let p = paths(a)?;
                g(&["add", "--", &p[0]])?
            }
            "side" => {
                // Take one of the two versions of a file that both changed.
                let p = paths(a)?;
                g(&["checkout", if a["theirs"] == true { "--theirs" } else { "--ours" }, "--", &p[0]])?;
                g(&["add", "--", &p[0]])?
            }
            "stash" => g(&["stash", "push", "--include-untracked", "-m", a["message"].as_str().filter(|m| !m.is_empty()).unwrap_or("Set aside in Xoco IDE")])?,
            "unstash" => g(&["stash", "pop", &name(a, "id")?])?,
            "dropStash" => g(&["stash", "drop", &name(a, "id")?])?,
            "revert" => {
                for p in paths(a)? {
                    let full = files::inside(&root, &p)?;
                    if let Ok(t) = files::read(&full) {
                        files::remember(&self.home, &root, &p, &t, "undone");
                    }
                    if g(&["cat-file", "-e", &format!("HEAD:./{p}")]).is_ok() {
                        g(&["checkout", "HEAD", "--", &p])?;
                    } else {
                        let _ = g(&["rm", "--cached", "-q", "--", &p]);
                        files::discard(&full)?;
                    }
                }
                String::new()
            }
            _ => return Err(format!("unknown Git action `{what}`")),
        };
        Ok(out.into())
    }

    pub fn git(&self, called: &str, a: &Value) -> Option<Res<Value>> {
        let old = |p: &str, rev: &str| -> Res<String> {
            if rev.starts_with('-') {
                return Err("not a version".into());
            }
            git(&self.root()?, &["show", &format!("{rev}:./{p}")]).map(|t| t.replace("\r\n", "\n"))
        };
        Some(match called {
            "git.state" => self.root().map(|r| state(&r)),
            "git.do" => {
                let r = self.git_do(a);
                self.tree_rev.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                r
            }
            "git.log" => self.root().and_then(|r| log(&r, a)),
            "git.branches" => self.root().and_then(|r| git(&r, &["for-each-ref", "--sort=-committerdate", "--format=%(refname)%09%(HEAD)%09%(upstream:short)%09%(upstream:track,nobracket)%09%(committerdate:unix)%09%(contents:subject)", "refs/heads", "refs/remotes", "refs/tags"])).map(|t| {
                t.lines().filter_map(|l| {
                    let f: Vec<&str> = l.splitn(6, '\t').collect();
                    let [n, head, up, track, at, s] = f[..] else { return None };
                    let (kind, n) = n.strip_prefix("refs/heads/").map(|n| ("local", n)).or_else(|| n.strip_prefix("refs/remotes/").map(|n| ("remote", n))).or_else(|| n.strip_prefix("refs/tags/").map(|n| ("tag", n)))?;
                    (!n.ends_with("/HEAD")).then(|| json!({ "name": n, "kind": kind, "current": head == "*", "upstream": up, "track": track, "at": at.parse::<u64>().unwrap_or(0) * 1000, "title": s }))
                }).collect()
            }),
            "git.show" => (|| {
                let (root, h) = (self.root()?, name(a, "hash")?);
                let raw = git(&root, &["show", "-m", "--first-parent", "--format=", "--name-status", "--relative", "-M", "-z", &h])?;
                let mut p = raw.split('\0');
                let mut list = vec![];
                while let Some(k) = p.next().filter(|k| !k.is_empty()) {
                    let Some(f) = p.next() else { break };
                    list.push(if k.starts_with(['R', 'C']) { json!({ "kind": "R", "from": f, "path": p.next() }) } else { json!({ "kind": k, "path": f }) });
                }
                Ok(list.into())
            })(),
            "git.old" => (|| Ok(json!({ "text": old(text(a, "path")?, a["rev"].as_str().unwrap_or("HEAD")).unwrap_or_default() })))(),
            "git.marks" => (|| {
                let p = text(a, "path")?;
                let Ok(was) = old(p, "HEAD") else { return Ok(json!({ "new": true })) };
                let now = match a["text"].as_str() { Some(t) => t.to_string(), None => self.now(p)? };
                Ok(json!({ "hunks": hunks(&was, &now), "old": was }))
            })(),
            "git.blame" => (|| {
                let (root, p) = (self.root()?, text(a, "path")?);
                let now = self.now(p)?;
                let raw = String::from_utf8_lossy(&run(&root, &["blame", "--line-porcelain", "--contents", "-", "--", p], Some(&now))?).to_string();
                let (mut out, mut c) = (vec![], json!({}));
                for l in raw.lines() {
                    if l.starts_with('\t') {
                        out.push(std::mem::replace(&mut c, json!({})));
                    } else if let Some((k, v)) = l.split_once(' ') {
                        match k {
                            "author" => c["who"] = v.into(),
                            "author-time" => c["at"] = (v.parse::<u64>().unwrap_or(0) * 1000).into(),
                            "summary" => c["title"] = v.into(),
                            _ if k.len() == 40 && c["hash"].is_null() => c["hash"] = v.split(' ').next().map_or(k, |_| k).into(),
                            _ => {}
                        }
                    }
                }
                Ok(out.into())
            })(),
            "git.last" => self.root().and_then(|r| git(&r, &["log", "-1", "--format=%B"])).map(|t| t.trim().into()),
            "git.user" => self.root().map(|r| json!({ "name": git(&r, &["config", "user.name"]).unwrap_or_default().trim(), "email": git(&r, &["config", "user.email"]).unwrap_or_default().trim() })),
            // ---- local history ----
            "history" => (|| {
                let root = self.root()?;
                let v = files::versions(&files::history_dir(&self.home, &root, text(a, "path")?));
                Ok(v.iter().rev().map(|(at, why, p)| json!({ "at": at, "why": why, "id": p.file_name().unwrap().to_string_lossy() })).collect())
            })(),
            "historyText" => (|| {
                let dir = files::history_dir(&self.home, &self.root()?, text(a, "path")?);
                Ok(json!({ "text": files::read(&files::inside(&dir, text(a, "id")?)?)? }))
            })(),
            "historyLabel" => (|| {
                let (root, p) = (self.root()?, text(a, "path")?);
                files::remember(&self.home, &root, p, &self.now(p)?, &format!("label {}", text(a, "label")?.replace(|c: char| !c.is_alphanumeric() && !" _.,".contains(c), " ")));
                Ok(Value::Null)
            })(),
            "historyGone" => self.root().map(|root| files::gone(&self.home, &root).into()),
            _ => return None,
        })
    }
}

#[cfg(test)]
#[test]
fn hunks_are_right() {
    assert_eq!(hunks("a\nb\nc", "a\nx\nc"), [[2, 1, 2, 1]]);
    assert_eq!(hunks("a\nb\nc", "a\nc"), [[2, 0, 2, 1]]);
    assert_eq!(hunks("a\nc", "a\nb\nc\nd"), [[2, 1, 2, 0], [4, 1, 3, 0]]);
    assert!(hunks("a\r\nb", "a\nb\n").is_empty());
}

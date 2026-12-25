//! What the editor asks about the code itself, answered by the compiler.
use crate::app::Hold;
use crate::app::{App, Res, text};
use crate::files;
use serde_json::{Value, json};
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::Arc;
use xoco::check::Sym;
use xoco::diag::{Diag, Severity, Span};
use xoco::driver::{Ask, Front, front};
use xoco::ide::{self, Node, Offer, Offers, Place};
use xoco::lexer::{self, Tok};

/// Between bytes and the lines and columns of the editor, which counts in UTF-16.
pub struct Lines<'a> {
    pub text: &'a str,
    starts: Vec<usize>,
}

impl<'a> Lines<'a> {
    pub fn new(text: &'a str) -> Lines<'a> {
        let starts = std::iter::once(0).chain(text.match_indices('\n').map(|x| x.0 + 1)).collect();
        Lines { text, starts }
    }
    pub fn pos(&self, at: usize) -> (usize, usize) {
        let mut at = at.min(self.text.len());
        while !self.text.is_char_boundary(at) {
            at -= 1;
        }
        let l = self.starts.partition_point(|s| *s <= at) - 1;
        (l + 1, self.text[self.starts[l]..at].encode_utf16().count() + 1)
    }
    pub fn byte(&self, line: usize, col: usize) -> usize {
        let Some(&start) = self.starts.get(line.max(1) - 1) else { return self.text.len() };
        let end = self.starts.get(line.max(1)).map_or(self.text.len(), |e| e - 1);
        let mut left = col.max(1) - 1;
        let l = self.text[start..end].trim_end_matches('\r');
        for (i, c) in l.char_indices() {
            if left == 0 {
                return start + i;
            }
            left = left.saturating_sub(c.len_utf16());
        }
        start + l.len()
    }
    /// The whole line around a place, without its end.
    pub fn line(&self, line: usize) -> &'a str {
        let start = self.starts[line - 1];
        let end = self.starts.get(line).map_or(self.text.len(), |e| e - 1);
        self.text[start..end].trim_end_matches('\r')
    }
    pub fn range(&self, lo: usize, hi: usize) -> Value {
        let (a, b) = (self.pos(lo), self.pos(hi));
        json!([a.0, a.1, b.0, b.1])
    }
}

/// What stands above something. A field between the `( )` of a class does not take the words about the class.
fn above(t: &str, lo: usize, field: bool) -> String {
    // While something is half typed, places near the end can lie behind it.
    let Some(before) = t.get(..lo) else { return String::new() };
    let line = &before[before.rfind('\n').map_or(0, |i| i + 1)..];
    if field && line.contains("class ") { String::new() } else { ide::doc_above(t, lo) }
}

pub fn wordy(c: char) -> bool {
    c.is_alphanumeric() || c == '_'
}

/// The order that the screen knows them by.
const KINDS: &[&str] = &["namespace", "class", "enum", "interface", "typeParameter", "function", "method", "parameter", "variable", "property", "enumMember", "constant", "builtin"];

/// A change to a file: from byte to byte.
#[derive(Clone, Debug)]
pub struct Edit {
    pub path: String,
    pub lo: usize,
    pub hi: usize,
    pub text: String,
}

pub fn apply(text: &str, edits: &[&Edit]) -> String {
    let mut es: Vec<&&Edit> = edits.iter().collect();
    es.sort_by_key(|e| std::cmp::Reverse((e.lo, e.hi)));
    let mut out = text.to_string();
    for e in es {
        out.replace_range(e.lo..e.hi, &e.text);
    }
    out
}

thread_local! {
    /// The texts of all open files at the moment when this request came.
    static SEEN: std::cell::RefCell<Option<Arc<HashMap<String, String>>>> = const { std::cell::RefCell::new(None) };
}
struct Forget;
impl Drop for Forget {
    fn drop(&mut self) {
        SEEN.set(None);
    }
}

/// Modules that come with Xoco, and where they seem to be.
pub const OWN_AT: &str = "<xoco>/";
const OWN: &[(&str, &str)] = &[
    ("collections", "`Queue`, `Stack`, `PriorityQueue`, `SortedMap` and `SortedSet`"),
    ("time", "`Date` and `DateTime`, the calendar and the clock"),
    ("ui", "`Window` with buttons and fields, `Canvas` for 2D, `World` for 3D"),
];

impl App {
    fn texts(&self) -> Arc<HashMap<String, String>> {
        SEEN.with_borrow(|s| s.clone()).unwrap_or_else(|| Arc::new(self.unsaved.hold().clone()))
    }
    /// The current text of a file: what is in the editor, or else what is on disk.
    pub fn now(&self, rel: &str) -> Res<String> {
        if let Some(t) = self.texts().get(rel) {
            return Ok(t.clone());
        }
        if let Some(t) = xoco::driver::own_text(rel.as_ref()) {
            return Ok(t.into());
        }
        files::read(&files::inside(&self.root()?, rel)?)
    }
    /// The name of a file of a checked program inside the project.
    pub fn rel_of(&self, f: &Front, file: u16) -> String {
        let root = self.root().unwrap_or_default();
        files::rel(&root, &PathBuf::from(&f.file(file).name))
    }
    pub fn sources(&self) -> Res<Vec<String>> {
        let root = self.root()?;
        Ok(files::sources(&root).iter().map(|p| files::rel(&root, p)).collect())
    }

    /// Check a file as it is now. Unchanged programs are remembered.
    pub fn look(&self, rel: &str) -> Res<Arc<Front>> {
        let old = self.cache.hold().get(rel).cloned();
        let tree = self.tree_rev.load(std::sync::atomic::Ordering::Relaxed);
        if let Some((rev, f)) = old {
            let fresh = |i: u16| self.now(&self.rel_of(&f, i)).is_ok_and(|t| t == f.file(i).text);
            if rev == tree && (1..f.files.len() as u16).all(fresh) {
                return Ok(f);
            }
        }
        let f = Arc::new(self.fresh(rel, None, &HashMap::new())?);
        self.cache.hold().insert(rel.into(), (tree, f.clone()));
        Ok(f)
    }
    /// Check a file with some texts replaced, by name inside the project.
    pub fn fresh(&self, rel: &str, hole: Option<usize>, other: &HashMap<String, String>) -> Res<Front> {
        let root = self.root()?;
        let mut texts: HashMap<PathBuf, String> = self.texts().iter().map(|(p, t)| (root.join(p), t.clone())).collect();
        texts.extend(other.iter().map(|(p, t)| (root.join(p), t.clone())));
        let get = |p: &std::path::Path| texts.get(p).cloned();
        let entry = if xoco::driver::own_text(rel.as_ref()).is_some() { PathBuf::from(rel) } else { root.join(rel) };
        front(&entry, &Ask { text: Some(&get), marks: true, mend: true, hole, tests: false })
    }

    fn spot(&self, a: &Value) -> Res<(String, String, usize)> {
        let rel = text(a, "path")?.to_string();
        let t = self.now(&rel)?;
        let at = Lines::new(&t).byte(a["line"].as_u64().unwrap_or(1) as usize, a["col"].as_u64().unwrap_or(1) as usize);
        Ok((rel, t, at))
    }

    pub fn place_of(&self, f: &Front, at: Span) -> Value {
        let t = Lines::new(&f.file(at.file).text);
        let (a, b) = (t.pos(at.lo as usize), t.pos(at.hi as usize));
        json!({ "path": self.rel_of(f, at.file), "line": a.0, "col": a.1, "endLine": b.0, "end": b.1, "text": t.line(a.0) })
    }

    // ---- problems, colors, hints ----
    pub fn problem(&self, f: &Front, d: &Diag) -> Value {
        let l = Lines::new(&f.file(d.span.file).text);
        let hi = d.span.hi.max(d.span.lo + 1) as usize;
        json!({
            "at": l.range(d.span.lo as usize, hi),
            "sev": if d.sev == Severity::Error { "error" } else { "warning" },
            "code": d.code, "msg": ide::without_hole(&d.msg), "label": d.label, "help": d.help,
            "notes": d.notes.iter().map(|(s, m)| { let mut p = self.place_of(f, *s); p["msg"] = json!(m); p }).collect::<Vec<_>>(),
        })
    }
    /// What the compiler does not mind, but a person would like to know.
    pub fn extra_problems(&self, f: &Front) -> Vec<Diag> {
        let mut out = vec![];
        if f.mended {
            return out;
        }
        let names = f.names(1);
        let Some((_, o)) = f.modules.iter().find(|m| m.0 == 1) else { return out };
        let used: HashSet<u16> = names.iter().filter_map(|(at, s)| if o.imports.iter().any(|i| i.1.lo <= at.lo && at.hi <= i.1.hi) { None } else { Some(f.def(s)?.file) }).collect();
        for (name, at) in &o.imports {
            let last = Span { lo: at.hi - name.rsplit('.').next().unwrap().len() as u32, ..*at };
            let file = f.cx.marks.as_ref().and_then(|m| m.refs.iter().find_map(|(s, y)| match y {
                Sym::Module(x) if *s == last => Some(*x),
                _ => None,
            }));
            if file.is_some_and(|x| !used.contains(&x) && x != 1) {
                out.push(Diag::warning("unused", *at, format!("nothing from `{name}` is used here")).help("remove the import"));
            }
        }
        // Private functions and values that nothing in the file mentions.
        let mut uses: HashMap<Span, usize> = HashMap::new();
        for (at, s) in &names {
            if let Some(d) = f.def(s).filter(|d| d != at) {
                *uses.entry(d).or_default() += 1;
            }
        }
        fn walk(ns: &[Node], out: &mut Vec<Node>) {
            for n in ns {
                if n.private && !matches!(n.kind, "case") {
                    out.push(n.clone());
                }
                walk(&n.kids, out);
            }
        }
        let mut hidden = vec![];
        walk(&o.items, &mut hidden);
        for n in hidden {
            if !uses.contains_key(&n.at) && !n.name.starts_with('_') {
                out.push(Diag::warning("unused", n.at, format!("`{}` is private, and never used", n.name)).help("remove it"));
            }
        }
        out
    }

    fn check(&self, a: &Value) -> Res<Value> {
        let rel = text(a, "path")?;
        let f = self.look(rel)?;
        let l = Lines::new(&f.file(1).text);
        let mut problems: Vec<Value> = vec![];
        let mut elsewhere: HashMap<u16, usize> = HashMap::new();
        for d in f.diags.iter().chain(&self.extra_problems(&f)) {
            if d.span.file == 1 {
                problems.push(self.problem(&f, d));
            } else if d.sev == Severity::Error {
                *elsewhere.entry(d.span.file).or_default() += 1;
            }
        }
        for (file, n) in elsewhere {
            let name = self.rel_of(&f, file);
            let at = f.cx.marks.as_ref().and_then(|m| m.refs.iter().find(|(s, y)| s.file == 1 && *y == Sym::Module(file)).map(|r| r.0)).unwrap_or(Span { file: 1, lo: 0, hi: 1 });
            problems.push(json!({ "at": l.range(at.lo as usize, at.hi as usize), "sev": "error", "code": "import", "msg": format!("`{name}` has {n} mistake{}", if n == 1 { "" } else { "s" }), "help": "open that file to fix it", "notes": [], "open": name }));
        }
        let names = f.names(1);
        let mut tokens: Vec<usize> = vec![];
        let (mut pl, mut pc) = (1, 1);
        for (at, s) in &names {
            if matches!(f.name(s).as_str(), "this") {
                continue;
            }
            let (line, col) = l.pos(at.lo as usize);
            if line < pl || (line == pl && col < pc) {
                continue;
            }
            let kind = KINDS.iter().position(|k| *k == f.kind(s)).unwrap();
            let len = f.file(1).text[at.lo as usize..at.hi as usize].encode_utf16().count();
            tokens.extend([line - pl, if line == pl { col - pc } else { col - 1 }, len, kind, f.mutable(s) as usize]);
            (pl, pc) = (line, col);
        }
        let hints: Vec<Value> = f.hints(1).iter().map(|h| { let p = l.pos(h.at as usize); json!([p.0, p.1, h.text, h.kind]) }).collect();
        let toks = lexer::lex(l.text, 1).unwrap_or_default();
        let o = f.modules.iter().find(|m| m.0 == 1).map(|m| &m.1);
        let outline: Vec<Value> = o.map_or(vec![], |o| o.items.iter().map(|n| self.node(&l, &toks, n)).collect());
        Ok(json!({
            "problems": problems, "tokens": tokens, "hints": hints, "outline": outline, "mended": f.mended,
            "script": o.is_some_and(|o| o.script), "marks": self.over_marks(&f, &l),
            "main": o.is_some_and(|o| o.script || o.items.iter().any(|n| n.name == "main" && n.kind == "function")),
        }))
    }
    fn node(&self, l: &Lines, toks: &[lexer::Token], n: &Node) -> Value {
        let (lo, hi) = ide::extent(l.text, toks, n.at);
        json!({ "name": n.name, "kind": n.kind, "detail": n.detail, "at": l.range(n.at.lo as usize, n.at.hi as usize), "all": l.range(lo, hi.max(n.at.hi as usize)), "private": n.private,
            "kids": n.kids.iter().map(|k| self.node(l, toks, k)).collect::<Vec<_>>() })
    }
    /// Lines with a function that replaces another, or that is replaced.
    fn over_marks(&self, f: &Front, l: &Lines) -> Vec<Value> {
        let mut out = vec![];
        let p = f.p();
        let mine = (0..p.fns.len()).filter(|i| p.fns[*i].span.file == 1 && !p.fns[*i].name.starts_with('$')).map(Sym::Fn);
        let types = (0..p.adts.len()).filter(|i| p.adts[*i].span.file == 1).map(Sym::Adt).chain((0..p.ifaces.len()).filter(|i| p.ifaces[*i].span.file == 1).map(Sym::Iface));
        for s in mine.chain(types) {
            let Some(at) = f.def(&s) else { continue };
            let line = l.pos(at.lo as usize).0;
            let up = if matches!(s, Sym::Fn(_)) { f.above(&s) } else { vec![] };
            let down = f.below(&s);
            let owner = |s: &Sym| match s {
                Sym::Fn(x) => match p.fns[*x].owner {
                    xoco::hir::Owner::Adt(a) => p.adts[a].name.clone(),
                    xoco::hir::Owner::Iface(i) => p.ifaces[i].name.clone(),
                    _ => String::new(),
                },
                s => f.name(s),
            };
            if let Some(u) = up.first() {
                out.push(json!({ "line": line, "kind": "over", "name": f.name(&s), "from": owner(u) }));
            }
            if !down.is_empty() {
                out.push(json!({ "line": line, "kind": "child", "name": f.name(&s), "in": down.iter().map(owner).collect::<Vec<_>>() }));
            }
        }
        out
    }

    // ---- one name ----
    fn hover(&self, a: &Value) -> Res<Value> {
        let (rel, _, at) = self.spot(a)?;
        let f = self.look(&rel)?;
        let l = Lines::new(&f.file(1).text);
        let Some((span, s)) = f.at(1, at as u32) else { return Ok(Value::Null) };
        let head = f.describe(&s);
        let mut more = self.doc_of(&f, &s, span);
        if let Sym::Local(id) = s {
            let v = &f.p().locals[id];
            if v.mode == xoco::ast::Mode::Read && v.kind == xoco::hir::LocalKind::Param && more.is_empty() {
                more = "A parameter. The function can read it, but not change it.".into();
            }
        }
        let from = f.def(&s).filter(|d| d.file != 1 || d.lo != span.lo).map(|d| self.place_of(&f, d));
        // The value's type here can be more exact than where it was declared.
        let here = f.type_at(1, span.lo, span.hi).filter(|t| t.0.hi == span.hi).map(|t| f.show(t.1));
        Ok(json!({ "at": l.range(span.lo as usize, span.hi as usize), "code": head, "doc": more, "from": from, "type": here }))
    }
    /// What the author wrote above it, or the built-in help.
    pub fn doc_of(&self, f: &Front, s: &Sym, _at: Span) -> String {
        if let Some(d) = f.def(s) {
            if matches!(s, Sym::Local(_) | Sym::Param(..) | Sym::Module(_)) {
                return String::new();
            }
            return above(&f.file(d.file).text, d.lo as usize, matches!(s, Sym::Field(..)));
        }
        crate::help::find(&self.key_of(f, s)).unwrap_or_default()
    }
    /// The name that help and the memory of what was used know it by.
    pub fn key_of(&self, f: &Front, s: &Sym) -> String {
        let p = f.p();
        match s {
            Sym::Fn(i) => {
                let d = &p.fns[*i];
                let n = f.name(s);
                match (&d.recv, d.owner) {
                    (Some(xoco::hir::Ty::Param(_)), _) => format!("Any.{n}"),
                    (Some(t), _) => format!("{}.{n}", f.show(t).split(['<', '?']).next().unwrap()),
                    (_, xoco::hir::Owner::Adt(a)) => format!("{}.{n}", p.adts[a].name),
                    (_, xoco::hir::Owner::Iface(a)) => format!("{}.{n}", p.ifaces[a].name),
                    _ => n,
                }
            }
            Sym::Field(a, _, _) => format!("{}.{}", p.adts[*a].name, f.name(s)),
            Sym::Op(n) => format!("List.{n}"),
            Sym::Basic(n) => format!("type.{n}"),
            s => f.name(s),
        }
    }

    fn places(&self, f: &Front, ss: Vec<Sym>) -> Value {
        let mut v: Vec<Value> = ss.iter().filter_map(|s| Some((s, f.def(s)?))).map(|(s, d)| { let mut p = self.place_of(f, d); p["what"] = json!(f.describe(s)); p }).collect();
        v.dedup();
        v.into()
    }
    fn definition(&self, a: &Value) -> Res<Value> {
        let (rel, _, at) = self.spot(a)?;
        let f = self.look(&rel)?;
        let Some((span, s)) = f.at(1, at as u32) else { return Ok(json!({ "places": [] })) };
        let l = Lines::new(&f.file(1).text);
        let here = f.def(&s).is_some_and(|d| d.file == 1 && d.lo == span.lo);
        Ok(json!({ "at": l.range(span.lo as usize, span.hi as usize), "name": f.name(&s), "places": self.places(&f, vec![s.clone()]), "here": here, "builtIn": f.def(&s).is_none() }))
    }
    /// The declaration of the type that a value has.
    fn type_place(&self, a: &Value) -> Res<Value> {
        let (rel, _, at) = self.spot(a)?;
        let f = self.look(&rel)?;
        let Some((_, t)) = f.type_at(1, at as u32, at as u32) else { return Ok(json!({ "places": [] })) };
        fn find(t: &xoco::hir::Ty) -> Option<Sym> {
            use xoco::hir::Ty::*;
            match t {
                Adt(a, _) => Some(Sym::Adt(*a)),
                Iface(i, _) => Some(Sym::Iface(*i)),
                List(t) | Set(t) | Nullable(t) | Handle(_, t) => find(t),
                Map(k, v) => find(v).or_else(|| find(k)),
                _ => None,
            }
        }
        Ok(json!({ "name": f.show(t), "places": find(t).map_or(json!([]), |s| self.places(&f, vec![s])) }))
    }
    /// Functions and classes further down (or up), in the whole project.
    fn relatives(&self, a: &Value, down: bool) -> Res<Value> {
        let (rel, _, at) = self.spot(a)?;
        let f = self.look(&rel)?;
        let mut s = f.at(1, at as u32).map(|x| x.1);
        // Not on a name: the function or class around the cursor.
        if !matches!(s, Some(Sym::Fn(_) | Sym::Adt(_) | Sym::Iface(_))) {
            s = self.around(&f, at);
        }
        let Some(s) = s else { return Ok(json!({ "places": [] })) };
        if !down {
            return Ok(json!({ "name": f.name(&s), "places": self.places(&f, f.above(&s)) }));
        }
        let Some(def) = f.def(&s) else { return Ok(json!({ "places": [] })) };
        let key = (self.rel_of(&f, def.file), def.lo);
        let mut out: Vec<Value> = vec![];
        for r in self.sources()? {
            let Ok(g) = self.look(&r) else { continue };
            let Some(t) = self.same_in(&g, &key) else { continue };
            let below = g.below(&t).into_iter().filter(|x| g.def(x).is_some_and(|d| d.file == 1)).collect();
            out.extend(self.places(&g, below).as_array().cloned().unwrap());
        }
        out.dedup();
        Ok(json!({ "name": f.name(&s), "places": out }))
    }
    /// The function or class whose code this place is in.
    pub fn around(&self, f: &Front, at: usize) -> Option<Sym> {
        let toks = lexer::lex(&f.file(1).text, 1).ok()?;
        let p = f.p();
        let all = (0..p.fns.len()).map(Sym::Fn).chain((0..p.adts.len()).map(Sym::Adt)).chain((0..p.ifaces.len()).map(Sym::Iface));
        all.filter_map(|s| {
            let d = f.def(&s).filter(|d| d.file == 1)?;
            let (lo, hi) = ide::extent(&f.file(1).text, &toks, d);
            (lo <= at && at <= hi).then_some((hi - lo, s))
        })
        .min_by_key(|x| x.0)
        .map(|x| x.1)
    }
    /// The same thing, as another checked program numbers it.
    pub fn same_in(&self, g: &Front, key: &(String, u32)) -> Option<Sym> {
        let file = (1..g.files.len() as u16).find(|i| self.rel_of(g, *i) == key.0)?;
        g.names(file).into_iter().find(|(at, s)| at.lo == key.1 && g.def(s).is_some_and(|d| d.lo == key.1 && d.file == file)).map(|x| x.1)
    }

    /// Every place in the project where the thing at the cursor is mentioned:
    /// file, start, end, and whether it is the declaration.
    pub fn uses_of(&self, rel: &str, at: usize) -> Res<Option<(String, &'static str, Vec<(String, usize, usize, bool)>)>> {
        let f = self.look(rel)?;
        let Some((_, s)) = f.at(1, at as u32) else { return Ok(None) };
        let (name, kind) = (f.name(&s), f.kind(&s));
        if f.def(&s).is_none() {
            return Ok(Some((name, "builtin", vec![])));
        }
        let mut keys: HashSet<(String, u32)> = f.family(&s).iter().map(|d| (self.rel_of(&f, d.file), d.lo)).collect();
        let local = matches!(s, Sym::Local(l) if f.p().locals[l].kind != xoco::hir::LocalKind::Param);
        let mut all = if local { vec![] } else { self.sources()? };
        if !all.iter().any(|r| r == rel) { all.push(rel.to_string()) }
        let fronts: Vec<(String, Arc<Front>)> = all.into_iter().filter_map(|r| Some((r.clone(), self.look(&r).ok()?))).collect();
        // Other files can add more overrides of the same function.
        for (_, g) in &fronts {
            for k in keys.clone() {
                if let Some(t) = self.same_in(g, &k) {
                    keys.extend(g.family(&t).iter().map(|d| (self.rel_of(g, d.file), d.lo)));
                }
            }
        }
        let mut out = vec![];
        for (r, g) in &fronts {
            for (at, t) in g.names(1) {
                if let Some(d) = g.def(&t) {
                    if keys.contains(&(self.rel_of(g, d.file), d.lo)) {
                        out.push((r.clone(), at.lo as usize, at.hi as usize, d.file == 1 && d.lo == at.lo));
                    }
                }
            }
        }
        out.dedup();
        Ok(Some((name, kind, out)))
    }
    fn usages(&self, a: &Value) -> Res<Value> {
        let (rel, _, at) = self.spot(a)?;
        let Some((name, kind, uses)) = self.uses_of(&rel, at)? else { return Ok(json!({ "places": [] })) };
        let mut out = vec![];
        for (r, lo, hi, decl) in uses {
            let t = self.now(&r)?;
            let l = Lines::new(&t);
            let (p, q) = (l.pos(lo), l.pos(hi));
            let g = self.look(&r)?;
            let inside = self.around(&g, lo).filter(|s| g.def(s).is_some_and(|d| d.lo as usize != lo)).map(|s| g.name(&s));
            out.push(json!({ "path": r, "line": p.0, "from": p.1, "col": p.1, "to": q.1, "endLine": q.0, "end": q.1, "text": l.line(p.0), "decl": decl, "in": inside }));
        }
        Ok(json!({ "name": name, "kind": kind, "places": out }))
    }
    /// How often the declarations of a file are used, by line.
    fn counts(&self, a: &Value) -> Res<Value> {
        let rel = text(a, "path")?;
        if xoco::driver::own_text(rel.as_ref()).is_some() {
            return Ok(json!([]));
        }
        let f = self.look(rel)?;
        let mut n: HashMap<u32, usize> = HashMap::new();
        for r in self.sources()? {
            let Ok(g) = self.look(&r) else { continue };
            for (at, s) in g.names(1) {
                if let Some(d) = g.def(&s).filter(|d| !(d.file == 1 && d.lo == at.lo)) {
                    if self.rel_of(&g, d.file) == rel {
                        *n.entry(d.lo).or_default() += 1;
                    }
                }
            }
        }
        let l = Lines::new(&f.file(1).text);
        fn walk(ns: &[Node], out: &mut Vec<(Span, &'static str, String)>) {
            for x in ns {
                if !matches!(x.kind, "field" | "case" | "constant" | "type" | "property") {
                    out.push((x.at, x.kind, x.name.clone()));
                }
                walk(&x.kids, out);
            }
        }
        let mut all = vec![];
        if let Some(m) = f.modules.iter().find(|m| m.0 == 1) {
            walk(&m.1.items, &mut all);
        }
        Ok(all.into_iter().map(|(at, kind, name)| { let p = l.pos(at.lo as usize); json!({ "line": p.0, "col": p.1, "kind": kind, "name": name, "n": n.get(&at.lo).copied().unwrap_or(0) }) }).collect::<Vec<_>>().into())
    }

    /// Everything declared in the project.
    fn symbols(&self) -> Res<Value> {
        let mut out = vec![];
        for r in self.sources()? {
            let Ok(f) = self.look(&r) else { continue };
            let l = Lines::new(&f.file(1).text);
            fn walk(ns: &[Node], inside: &str, r: &str, l: &Lines, out: &mut Vec<Value>) {
                for n in ns {
                    let p = l.pos(n.at.lo as usize);
                    out.push(json!({ "name": n.name, "kind": n.kind, "detail": n.detail, "in": inside, "path": r, "line": p.0, "col": p.1 }));
                    walk(&n.kids, &n.name, r, l, out);
                }
            }
            if let Some(m) = f.modules.iter().find(|m| m.0 == 1) {
                walk(&m.1.items, "", &r, &l, &mut out);
            }
        }
        Ok(out.into())
    }
    fn check_all(&self) -> Res<Value> {
        let mut out = vec![];
        for r in self.sources()? {
            let f = self.look(&r)?;
            let ps: Vec<Value> = f.diags.iter().chain(&self.extra_problems(&f)).filter(|d| d.span.file == 1).map(|d| self.problem(&f, d)).collect();
            if !ps.is_empty() {
                out.push(json!({ "path": r, "problems": ps }));
            }
        }
        Ok(out.into())
    }
    /// A class with everything above and below it, or a function with who calls it.
    fn hierarchy(&self, a: &Value) -> Res<Value> {
        let (rel, _, at) = self.spot(a)?;
        let f = self.look(&rel)?;
        let s = f.at(1, at as u32).map(|x| x.1).filter(|s| matches!(s, Sym::Fn(_) | Sym::Adt(_) | Sym::Iface(_)) && f.def(s).is_some()).or_else(|| self.around(&f, at));
        let Some(s) = s else { return Ok(Value::Null) };
        let entry = |g: &Front, s: &Sym| {
            let mut p = g.def(s).map_or(json!({}), |d| self.place_of(g, d));
            p["name"] = json!(match s {
                Sym::Fn(i) => match g.p().fns[*i].owner {
                    xoco::hir::Owner::Adt(a) => format!("{}.{}", g.p().adts[a].name, g.name(s)),
                    _ => g.name(s),
                },
                s => g.name(s),
            });
            p["kind"] = json!(match g.kind(s) { "method" => "method", k => k });
            p
        };
        if let Sym::Fn(_) = s {
            let def = f.def(&s).unwrap();
            let (rel, lo) = (self.rel_of(&f, def.file), def.lo as usize);
            let mut callers: Vec<Value> = vec![];
            for (r, lo, _, decl) in self.uses_of(&rel, lo)?.map_or(vec![], |x| x.2) {
                let g = self.look(&r)?;
                if decl {
                    continue;
                }
                let mut e = match self.around(&g, lo) {
                    Some(c) => entry(&g, &c),
                    None => json!({ "name": r, "kind": "function", "path": r, "line": Lines::new(&g.file(1).text).pos(lo).0, "col": 1 }),
                };
                let p = Lines::new(&g.file(1).text).pos(lo);
                e["use"] = json!({ "path": r, "line": p.0, "col": p.1 });
                if !callers.iter().any(|c| c["path"] == e["path"] && c["line"] == e["line"] && c["name"] == e["name"]) {
                    callers.push(e);
                }
            }
            return Ok(json!({ "kind": "calls", "root": entry(&f, &s), "kids": callers }));
        }
        fn tree(f: &Front, s: &Sym, entry: &dyn Fn(&Front, &Sym) -> Value) -> Value {
            let mut e = entry(f, s);
            let all = f.below(s);
            let direct: Vec<Value> = all.iter().filter(|x| f.above(x).contains(s)).map(|x| tree(f, x, entry)).collect();
            e["kids"] = direct.into();
            e
        }
        let mut up = vec![];
        let mut now = f.above(&s);
        while let Some(x) = now.first().cloned() {
            up.push(entry(&f, &x));
            now.remove(0);
            now.extend(f.above(&x));
            if up.len() > 30 {
                break;
            }
        }
        // Subclasses can be in any file that imports this one: ask the file that knows most.
        let def = f.def(&s).unwrap();
        let key = (self.rel_of(&f, def.file), def.lo);
        let mut best = tree(&f, &s, &entry);
        let mut most = f.below(&s).len();
        for r in self.sources()? {
            let Ok(g) = self.look(&r) else { continue };
            if let Some(t) = self.same_in(&g, &key) {
                let n = g.below(&t).len();
                if n > most {
                    (best, most) = (tree(&g, &t, &entry), n);
                }
            }
        }
        Ok(json!({ "kind": "types", "root": best, "up": up }))
    }

    // ---- writing ----
    fn signature(&self, a: &Value) -> Res<Value> {
        let (rel, t, at) = self.spot(a)?;
        let Some((lo, hi, arg)) = ide::call_around(&t, at) else { return Ok(Value::Null) };
        let f = self.fresh(&rel, Some(at), &HashMap::new())?;
        // The marker stands behind the name, so nothing before it has moved.
        let here = |s: &Span| s.file == 1 && s.lo as usize == lo && s.hi as usize == hi;
        let up = f.cx.marks.iter().flat_map(|m| &m.ups).find(|x| here(&x.0)).map(|x| (x.0, Sym::Adt(x.1)));
        let Some((_, s)) = up.or_else(|| f.names(1).into_iter().rfind(|x| here(&x.0))) else {
            // Built-in operations and lambdas.
            return Ok(Value::Null);
        };
        let p = f.p();
        let show = |name: &str, ps: Vec<String>, ret: String, doc: String| json!({ "name": name, "params": ps, "ret": ret, "doc": doc });
        let of = |i: usize| {
            let d = &p.fns[i];
            let ps = d.params.iter().map(|x| f.param(x)).collect();
            let ret = d.ret.as_ref().map(|t| f.show(t)).filter(|t| t != "Unit" && t != "_").unwrap_or_default();
            show(&f.name(&Sym::Fn(i)), ps, ret, self.doc_of(&f, &Sym::Fn(i), Span::default()))
        };
        let list: Vec<Value> = match &s {
            Sym::Fn(i) => {
                let all = f.cx.alternatives(*i, None);
                if all.is_empty() { vec![of(*i)] } else { all.into_iter().map(of).collect() }
            }
            Sym::Adt(i) => {
                let make = |ps: &[xoco::hir::ParamDef]| show(&p.adts[*i].name, ps.iter().map(|x| f.param(x).trim_start_matches("own ").to_string()).collect(), String::new(), self.doc_of(&f, &s, Span::default()));
                let others = p.fns.iter().filter(|d| d.owner == xoco::hir::Owner::Adt(*i) && xoco::check::base(&d.name) == "$new");
                let mut all: Vec<Value> = [make(&p.adts[*i].params)].into_iter().chain(others.map(|d| make(&d.params))).collect();
                all.dedup();
                all
            }
            Sym::Variant(i, v) => vec![show(&f.name(&s), p.adts[*i].variants[*v].fields.iter().map(|x| format!("{}: {}", x.name, f.show(&x.ty))).collect(), String::new(), String::new())],
            Sym::Local(i) => match &p.locals[*i].ty {
                xoco::hir::Ty::Fn(ps, r) => vec![show(&f.name(&s), ps.iter().map(|t| f.show(t)).collect(), f.show(r), String::new())],
                _ => return Ok(Value::Null),
            },
            _ => return Ok(Value::Null),
        };
        let fits = list.iter().position(|x| x["params"].as_array().unwrap().len() > arg).unwrap_or(0);
        Ok(json!({ "list": list, "arg": arg, "best": fits }))
    }

    fn complete(&self, a: &Value) -> Res<Value> {
        let (rel, t, at) = self.spot(a)?;
        let start = t[..at].char_indices().rev().take_while(|(_, c)| wordy(*c)).last().map_or(at, |x| x.0);
        let end = at + t[at..].chars().take_while(|c| wordy(*c)).map(char::len_utf8).sum::<usize>();
        let typed = &t[start..at];
        if typed.starts_with(|c: char| c.is_ascii_digit()) && !t[..start].ends_with('.') {
            return Ok(json!({ "items": [] }));
        }
        let line_start = t[..at].rfind('\n').map_or(0, |i| i + 1);
        let before = t[line_start..start].trim_start();
        let l = Lines::new(&t);
        let reply = |f: Option<&Front>, o: Offers, words: Vec<Value>| -> Value {
            let mut items: Vec<Value> = o.items.iter().map(|o| self.offer(f, o)).collect();
            items.extend(words);
            json!({ "from": l.pos(start).1, "to": l.pos(at).1, "end": l.pos(end).1, "line": l.pos(at).0, "kind": o.kind, "want": o.want, "of": o.of, "items": items })
        };
        if before.starts_with("import ") {
            return Ok(reply(None, Offers::default(), self.importable(&rel, before.trim_start_matches("import ").trim())?));
        }
        let place = ide::place(&t, start);
        if place == Place::Text {
            return Ok(json!({ "items": [] }));
        }
        let mut words = keywords(place, before);
        if let Place::Body(kind) = place {
            let mut out = self.to_override(&rel, start, before)?;
            if kind == "enum" {
                words.push(word("CASE", "Name of a new case", "", 10));
                words.pop();
            }
            out.extend(words);
            return Ok(reply(None, Offers::default(), out));
        }
        // A name for something new needs no suggestions of old ones.
        let prev = before.split_whitespace().last().unwrap_or("");
        if matches!(prev, "val" | "var" | "fun" | "function" | "class" | "interface" | "object" | "enum" | "typealias") {
            return Ok(reply(None, Offers::default(), new_names(prev, typed, &t[at..])));
        }
        let mut code = t.clone();
        code.replace_range(at..end, "");
        // At the start of a line in a `switch`, look at what could stand behind `case `.
        let mut look = at;
        if place == Place::Switch(false) {
            code.replace_range(start..at, "case ");
            look = start + 5;
        }
        let f = self.fresh(&rel, Some(look), &HashMap::from([(rel.clone(), code)]))?;
        let mut o = f.cx.marks.as_ref().and_then(|m| m.offers.clone()).unwrap_or_default();
        if prev == "new" {
            words.clear();
            o.items.retain(|x| x.kind == "class");
        } else if o.kind == "types" && matches!(prev, "extends" | "implements") {
            o.items.retain(|x| x.kind == if prev == "extends" && !before.contains("interface ") { "class" } else { "interface" });
        }
        if t[..start].ends_with('.') && !t[..start].ends_with("..") {
            words.clear();
            if o.kind != "members" {
                o = Offers::default();
            }
        }
        let switch = place == Place::Switch(false);
        if o.kind == "cases" && (switch || before.trim_start().starts_with("case ")) {
            as_cases(&mut o, switch);
            words.retain(|w| switch && w["label"] != "case");
        } else if matches!(o.kind, "types" | "cases" | "members") {
            words.clear();
        }
        // Names from files that are not imported yet.
        if matches!(o.kind, "names" | "types") && !typed.is_empty() && a["imports"] != false {
            words.extend(self.elsewhere(&rel, &t, typed, o.kind == "types")?);
        }
        Ok(reply(Some(&f), o, words))
    }
    fn offer(&self, f: Option<&Front>, o: &Offer) -> Value {
        // What somebody wrote above it comes before the help for something built in.
        let doc = match (f, o.def.filter(|d| d.file != 0)) {
            (Some(f), Some(d)) if !matches!(o.kind, "variable" | "parameter" | "module") => above(&f.file(d.file).text, d.lo as usize, o.kind == "field"),
            _ => crate::help::find(&o.key).unwrap_or_default(),
        };
        json!({ "label": o.label, "kind": o.kind, "detail": o.detail, "type": o.ty, "insert": o.insert, "key": o.key, "score": o.score, "fits": o.fits, "safe": o.safe,
            "doc": doc, "used": self.used(&o.key) })
    }
    fn importable(&self, rel: &str, typed: &str) -> Res<Vec<Value>> {
        let here = rel.rsplit_once('/').map_or("", |x| x.0);
        let mut out = vec![];
        if !typed.contains('.') {
            for (n, about) in OWN {
                out.push(json!({ "label": n, "kind": "module", "detail": "", "type": "comes with Xoco", "insert": n, "key": "", "score": 40, "doc": about }));
            }
        }
        for s in self.sources()? {
            if s == rel {
                continue;
            }
            let from = s.strip_prefix(here).map(|x| x.trim_start_matches('/')).filter(|_| !here.is_empty()).unwrap_or(&s);
            let name = from.trim_end_matches(".xoco").replace('/', ".");
            let done = typed.rfind('.').map_or("", |i| &typed[..i + 1]);
            if let Some(rest) = name.strip_prefix(done) {
                out.push(json!({ "label": rest, "kind": "module", "detail": "", "type": s, "insert": rest, "key": "", "score": 60, "doc": "" }));
            }
        }
        Ok(out)
    }
    /// How another file is written after `import` in this one.
    pub fn import_name(&self, rel: &str, other: &str) -> String {
        let here = rel.rsplit_once('/').map_or(String::new(), |x| format!("{}/", x.0));
        let other = other.strip_prefix(OWN_AT).unwrap_or(other);
        other.strip_prefix(&here).unwrap_or(other).trim_end_matches(".xoco").replace('/', ".")
    }
    /// Where a new `import` line goes, and what to write there.
    pub fn import_edit(&self, rel: &str, t: &str, other: &str) -> Edit {
        let name = self.import_name(rel, other);
        let mut at = 0;
        let mut any = false;
        let mut pos = 0;
        for l in t.split_inclusive('\n') {
            pos += l.len();
            if l.starts_with("import ") {
                (at, any) = (pos, true);
            }
        }
        let nl = if t.contains("\r\n") { "\r\n" } else { "\n" };
        let text = if any && !t[..at].ends_with('\n') { format!("{nl}import {name}") } else if any { format!("import {name}{nl}") } else { format!("import {name}{nl}{nl}") };
        // Below a comment that opens the file.
        if !any {
            for l in t.split_inclusive('\n') {
                if l.starts_with("//") { at += l.len() } else { break }
            }
            if at > 0 {
                return Edit { path: rel.into(), lo: at, hi: at, text: format!("import {name}{nl}") };
            }
        }
        Edit { path: rel.into(), lo: at, hi: at, text }
    }
    fn elsewhere(&self, rel: &str, t: &str, typed: &str, types: bool) -> Res<Vec<Value>> {
        let f = self.look(rel)?;
        let mut have: HashSet<String> = (0..f.files.len() as u16).map(|i| self.rel_of(&f, i)).collect();
        // Files that this one cannot see directly, although it was read for another.
        let direct: HashSet<u16> = f.cx.imports.get(&1).into_iter().flatten().map(|x| x.1).chain([0, 1]).collect();
        have.retain(|h| (0..f.files.len() as u16).any(|i| direct.contains(&i) && self.rel_of(&f, i) == *h));
        let q = typed.to_lowercase();
        let mut out = vec![];
        for s in self.sources()?.into_iter().chain(OWN.iter().map(|m| format!("{OWN_AT}{}.xoco", m.0))) {
            if have.contains(&s) || s == rel {
                continue;
            }
            let g = self.look(&s)?;
            let Some(m) = g.modules.iter().find(|m| m.0 == 1).filter(|m| !m.1.script) else { continue };
            for n in &m.1.items {
                let class = matches!(n.kind, "class" | "enum" | "interface" | "object" | "type");
                if n.private || n.name == "main" || n.name.contains('.') || (types && !class) || !n.name.to_lowercase().starts_with(&q[..q.chars().next().unwrap().len_utf8()]) {
                    continue;
                }
                let e = self.import_edit(rel, t, &s);
                let p = Lines::new(t).pos(e.lo);
                let call = !types && matches!(n.kind, "class" | "function");
                let insert = if !call { n.name.clone() } else if n.detail.starts_with("()") { format!("{}()", n.name) } else { format!("{}($0)", n.name) };
                out.push(json!({ "label": n.name, "kind": n.kind, "detail": if types { "" } else { &n.detail }, "type": self.import_name(rel, &s), "insert": insert, "key": n.name, "score": 28, "doc": if s.starts_with(OWN_AT) { format!("From `{}`, which comes with Xoco and will be imported.", self.import_name(rel, &s)) } else { format!("From `{s}`, which will be imported.") }, "also": { "at": [p.0, p.1, p.0, p.1], "text": e.text } }));
            }
        }
        Ok(out)
    }

    /// Functions of parents and interfaces that a class could write itself.
    pub fn stubs(&self, f: &Front, a: usize) -> Vec<Stub> {
        use xoco::hir::{Owner, Ty};
        let p = f.p();
        let d = &p.adts[a];
        let own: HashSet<String> = d.methods.iter().filter(|m| p.fns[**m].owner == Owner::Adt(a)).map(|m| p.fns[*m].name.clone()).chain(d.variants.iter().filter(|_| !d.is_enum).flat_map(|v| v.fields.iter().filter(|x| x.from == a).map(|x| x.name.clone()))).collect();
        let mut out: Vec<Stub> = vec![];
        let mut add = |m: usize, from: &[usize], to: &[Ty], inherited: bool| {
            let x = &p.fns[m];
            let name = f.name(&Sym::Fn(m));
            if own.contains(&x.name) || x.name.starts_with('$') || x.is_static || x.private || out.iter().any(|o| o.id == x.name) || x.ast.as_ref().is_some_and(|a| a.is_final) {
                return;
            }
            let body = !matches!(x.ast.as_ref().map(|a| &a.body), Some(xoco::ast::FnBody::None));
            let ty = |t: &Ty| f.show(&t.subst(from, to));
            let ps: Vec<String> = x.params.iter().map(|q| format!("{}{}: {}", match q.mode { xoco::ast::Mode::Mut => "mutate ", xoco::ast::Mode::Own => "own ", _ => "" }, q.name, ty(&q.ty))).collect();
            let ret = x.ret.as_ref().map(ty).filter(|t| t != "Unit");
            let mode = match x.self_mode { xoco::ast::Mode::Mut => "mutate ", xoco::ast::Mode::Own => "own ", _ => "" };
            let head = if x.getter {
                format!("override val {name}: {} get()", ret.clone().unwrap_or_default())
            } else {
                format!("override {mode}function {name}({}){}{}", ps.join(", "), ret.as_ref().map_or(String::new(), |r| format!(": {r}")), x.throws.as_ref().map_or(String::new(), |t| format!(" throws {}", ty(t))))
            };
            let call = format!("super.{name}({})", x.params.iter().map(|q| q.name.clone()).collect::<Vec<_>>().join(", "));
            let value = match (body && inherited && !x.getter, &ret) {
                (true, _) => call,
                (_, Some(r)) => start_value(r),
                _ => String::new(),
            };
            let owner = match x.owner { Owner::Adt(o) => p.adts[o].name.clone(), Owner::Iface(i) => p.ifaces[i].name.clone(), _ => String::new() };
            out.push(Stub { id: x.name.clone(), name, head, value, returns: ret.is_some(), needed: !body, from: owner });
        };
        if let Some(q) = d.parent {
            for m in p.adts[q].methods.clone() {
                let Owner::Adt(from) = p.fns[m].owner else { continue };
                let to = p.up_args(a, &p.own_args(a), from);
                add(m, &p.adts[from].tparams.clone(), &to, true);
            }
        }
        for (i, args) in d.ifaces.clone() {
            for (i, args) in p.iface_all(i, &args) {
                for m in p.ifaces[i].methods.clone() {
                    add(m, &p.ifaces[i].tparams.clone(), &args, false);
                }
            }
        }
        out.sort_by_key(|s| !s.needed);
        out
    }
    /// The class whose body this place is in.
    pub fn class_at(&self, f: &Front, at: usize) -> Option<usize> {
        let toks = lexer::lex(&f.file(1).text, 1).ok()?;
        (0..f.p().adts.len())
            .filter(|a| f.p().adts[*a].span.file == 1 && !f.p().adts[*a].name.starts_with('$'))
            .filter_map(|a| {
                let (lo, hi) = ide::extent(&f.file(1).text, &toks, f.p().adts[a].span);
                (lo <= at && at <= hi).then_some((hi - lo, a))
            })
            .min()
            .map(|x| x.1)
    }
    fn to_override(&self, rel: &str, at: usize, before: &str) -> Res<Vec<Value>> {
        let f = self.look(rel)?;
        let Some(a) = self.class_at(&f, at) else { return Ok(vec![]) };
        let said = before.trim();
        Ok(self
            .stubs(&f, a)
            .into_iter()
            .filter_map(|s| {
                // Go on from the words that are there already.
                let rest = if said.is_empty() { s.head.as_str() } else { s.head.strip_prefix(said)?.trim_start() };
                let body = if s.returns { format!(" {{\n    return ${{1:{}}}$0\n}}", s.value.replace(['$', '}'], "")) } else { format!(" {{\n    {}$0\n}}", s.value) };
                Some(json!({ "label": s.name, "kind": "method", "detail": s.head.split_once(&s.name).map_or("", |x| x.1), "type": s.from, "insert": format!("{rest}{body}"), "filter": format!("{} {}", s.name, s.head), "key": "", "score": if s.needed { 95 } else { 60 }, "fits": s.needed, "doc": if s.needed { "This class still needs it." } else { "Replaces the version it has now." } }))
            })
            .collect())
    }

    // ---- what is used most, for putting likely choices first ----
    pub fn used(&self, key: &str) -> u32 {
        self.habits.hold().1.get(key).copied().unwrap_or(0)
    }
    /// Count what the project's code uses. Only ever kept in memory.
    fn learn(&self) -> Res<()> {
        let mut n: HashMap<String, u32> = HashMap::new();
        let mut lines: HashMap<String, u32> = HashMap::new();
        for r in self.sources()?.into_iter().take(400) {
            let Ok(f) = self.look(&r) else { continue };
            for (_, s) in f.names(1) {
                if !matches!(s, Sym::Local(_)) {
                    *n.entry(self.key_of(&f, &s)).or_default() += 1;
                }
            }
            for l in f.file(1).text.lines() {
                let l = l.trim();
                if l.len() > 5 && !l.starts_with("//") {
                    *lines.entry(l.into()).or_default() += 1;
                }
            }
        }
        *self.habits.hold() = (lines, n);
        Ok(())
    }
    /// The rest of the line, guessed from the code around it and from lines written before.
    fn rest(&self, a: &Value) -> Res<Value> {
        let (rel, t, at) = self.spot(a)?;
        let start = t[..at].rfind('\n').map_or(0, |i| i + 1);
        let end = t[at..].find('\n').map_or(t.len(), |i| at + i);
        let (so_far, after) = (t[start..at].trim_start(), t[at..end].trim());
        if !(after.is_empty() || after == ")" || after == "}") {
            return Ok(Value::Null);
        }
        Ok(crate::guess::rest(self, &rel, &t, at, so_far)?.filter(|g| !g.is_empty() && g != after).map_or(Value::Null, |g| json!({ "text": g, "over": after.len() })))
    }

    pub fn lang(self: &Arc<Self>, name: &str, a: &Value) -> Option<Res<Value>> {
        if let (Some(p), Some(t)) = (a["path"].as_str(), a["text"].as_str()) {
            if matches!(name, "check" | "hover" | "definition" | "typePlace" | "usages" | "above" | "below" | "complete" | "signature" | "rest" | "counts" | "fixes" | "format" | "rename" | "refactor" | "hierarchy" | "generate" | "imports") {
                self.unsaved.hold().insert(p.into(), t.into());
            }
        }
        // The user goes on typing. One answer has to be about one text.
        SEEN.set(Some(Arc::new(self.unsaved.hold().clone())));
        let _forget = Forget;
        Some(match name {
            "check" => self.check(a),
            "hover" => self.hover(a),
            "definition" => self.definition(a),
            "typePlace" => self.type_place(a),
            "above" => self.relatives(a, false),
            "below" => self.relatives(a, true),
            "usages" => self.usages(a),
            "counts" => self.counts(a),
            "symbols" => self.symbols(),
            "checkAll" => self.check_all(),
            "hierarchy" => self.hierarchy(a),
            "signature" => self.signature(a),
            "complete" => self.complete(a),
            "rest" => self.rest(a),
            "learn" => self.learn().map(|_| Value::Null),
            "help" => Ok(crate::help::all()),
            _ => return self.change(name, a),
        })
    }
}

/// A function of a parent that is still to be written.
pub struct Stub {
    pub id: String,
    pub name: String,
    pub head: String,
    pub value: String,
    pub returns: bool,
    pub needed: bool,
    pub from: String,
}

/// Something of this type to begin with.
pub fn start_value(t: &str) -> String {
    match t {
        "Int" => "0".into(),
        "Float" => "0.0".into(),
        "Bool" => "false".into(),
        "String" => "\"\"".into(),
        "Char" => "' '".into(),
        "Unit" => String::new(),
        t if t.ends_with('?') => "null".into(),
        t if t.starts_with("List<") => "[]".into(),
        t if t.starts_with("Map<") => "[:]".into(),
        _ => "panic(\"not written yet\")".into(),
    }
}

fn word(label: &str, doc: &str, insert: &str, score: i32) -> Value {
    json!({ "label": label, "kind": "keyword", "detail": "", "type": "", "insert": if insert.is_empty() { label } else { insert }, "key": format!("word.{label}"), "score": score, "doc": if doc.is_empty() { crate::help::find(&format!("word.{label}")).unwrap_or_default() } else { doc.into() } })
}

/// The cases of a `when`, written for a `switch`.
fn as_cases(o: &mut Offers, whole: bool) {
    o.items.retain(|x| x.label != "else");
    for x in &mut o.items {
        if let Some(n) = x.label.strip_prefix("is ").map(String::from) {
            let low = n.chars().next().map_or(String::new(), |c| c.to_lowercase().collect());
            (x.insert, x.label) = (format!("{n} ${{1:{low}}} -> $0"), n);
        } else if !x.insert.contains("->") {
            x.insert += " -> $0";
        }
        if whole {
            (x.insert, x.label) = (format!("case {}", x.insert), format!("case {}", x.label));
        }
    }
}

fn keywords(place: Place, before: &str) -> Vec<Value> {
    let list: &[(&str, &str, i32)] = match place {
        Place::Top => &[("function", "function ", 60), ("class", "class ", 58), ("val", "val ", 62), ("var", "var ", 55), ("import", "import ", 50), ("interface", "interface ", 45), ("enum", "enum ", 46), ("object", "object ", 40), ("data class", "data class ", 47), ("abstract class", "abstract class ", 40), ("sealed class", "sealed class ", 35), ("sealed interface", "sealed interface ", 35), ("typealias", "typealias ", 25), ("private", "private ", 35), ("async function", "async function ", 30), ("native class", "native class ", 8), ("native function", "native function ", 8), ("infix function", "infix function ", 15), ("void", "void ", 34), ("int", "int ", 33), ("boolean", "boolean ", 33), ("double", "double ", 32), ("record", "record ", 22), ("test", "test \"$1\" {\n    $0\n}", 44), ("if", "if ($1) {\n    $0\n}", 50), ("for", "for ($1 in $2) {\n    $0\n}", 50), ("while", "while ($1) {\n    $0\n}", 45), ("when", "when ($1) {\n    $0\n}", 45), ("switch", "switch ($1) {\n    case $0\n}", 36), ("try", "try {\n    $1\n} catch (e) {\n    $0\n}", 30)],
        Place::Body(k) => match k {
            "interface" => &[("function", "function ", 60), ("val", "val ", 50), ("mutate function", "mutate function ", 45), ("void", "void ", 34), ("int", "int ", 33), ("boolean", "boolean ", 33), ("double", "double ", 32), ("mutate void", "mutate void ", 31), ("static", "static ", 20)],
            _ => &[("function", "function ", 60), ("override", "override ", 58), ("val", "val ", 57), ("var", "var ", 56), ("private", "private ", 50), ("mutate function", "mutate function ", 52), ("void", "void ", 34), ("int", "int ", 33), ("boolean", "boolean ", 33), ("double", "double ", 32), ("mutate void", "mutate void ", 31), ("public", "public ", 10), ("own function", "own function ", 12), ("protected", "protected ", 30), ("static", "static ", 40), ("abstract", "abstract ", 30), ("final", "final ", 12), ("init", "init {\n    $0\n}", 35), ("init throws", "init throws $1 {\n    $0\n}", 9), ("late var", "late var $1: $0", 14), ("constructor", "constructor($1) : this($0)", 25), ("class", "class ", 20), ("record", "record ", 12), ("inner class", "inner class ", 18), ("enum", "enum ", 20), ("async function", "async function ", 18), ("val by lazy", "val $1: $2 by lazy { $0 }", 16)],
        },
        Place::Statement => &[("val", "val ", 62), ("var", "var ", 60), ("if", "if ($1) {\n    $0\n}", 61), ("for", "for ($1 in $2) {\n    $0\n}", 59), ("while", "while ($1) {\n    $0\n}", 55), ("when", "when ($1) {\n    $0\n}", 56), ("switch", "switch ($1) {\n    case $0\n}", 46), ("return", "return ", 58), ("break", "break", 40), ("continue", "continue", 40), ("throw", "throw ", 40), ("yield", "yield ", 24), ("int", "int ", 20), ("boolean", "boolean ", 20), ("double", "double ", 19), ("await", "await ", 26), ("try", "try {\n    $1\n} catch (e) {\n    $0\n}", 42), ("do", "do {\n    $0\n} while ($1)", 25), ("function", "function ", 25), ("true", "true", 12), ("false", "false", 12), ("null", "null", 12)],
        Place::Case => &[("else", "else -> $0", 50), ("is", "is ", 40), ("in", "in ", 40), ("null", "null -> $0", 25)],
        Place::Switch(false) => &[("case", "case ", 60), ("default", "default -> $0", 50)],
        Place::Switch(true) => &[("case", "case ", 50), ("default", "default:\n    $0", 45), ("break", "break;", 60), ("return", "return ", 40), ("if", "if ($1) {\n    $0\n}", 40), ("for", "for ($1 in $2) {\n    $0\n}", 35), ("val", "val ", 35), ("var", "var ", 34)],
        _ => &[("if", "if ($1) $2 else $0", 42), ("when", "when ($1) {\n    $0\n}", 41), ("switch", "switch ($1) {\n    case $0\n}", 30), ("new", "new ", 28), ("instanceof", "instanceof ", 14), ("true", "true", 40), ("false", "false", 40), ("null", "null", 38), ("try", "try ", 30), ("in", "in ", 20), ("is", "is ", 20), ("as", "as ", 18), ("own", "own ", 15), ("mutate", "mutate ", 15), ("else", "else ", 35), ("await", "await ", 30), ("object :", "object : $1 {\n    $0\n}", 12)],
    };
    // After `private ` a class body goes on with `function`, `val`, ...
    let said: Vec<&str> = before.split_whitespace().collect();
    let modified = matches!(place, Place::Body(_) | Place::Top) && !said.is_empty();
    list.iter().filter(|w| !modified || (matches!(w.0, "function" | "val" | "var" | "class" | "mutate function" | "void" | "int" | "boolean" | "double" | "mutate void" | "enum" | "interface" | "object" | "async function" | "inner class" | "native class" | "native function") && !said.contains(&w.0))).map(|w| word(w.0, "", w.1, w.2)).collect()
}

/// `val dogList|` : names made from the type or value behind it.
fn new_names(after: &str, typed: &str, rest: &str) -> Vec<Value> {
    if !matches!(after, "val" | "var") || !typed.is_empty() {
        return vec![];
    }
    let rest = rest.lines().next().unwrap_or("").trim_start().trim_start_matches('=').trim();
    name_for(rest).into_iter().enumerate().map(|(i, n)| json!({ "label": n, "kind": "variable", "detail": "", "type": "", "insert": n, "key": "", "score": 50 - i, "doc": "" })).collect()
}
/// A good name for a value, from how it is made.
pub fn name_for(code: &str) -> Vec<String> {
    let low = |s: &str| { let mut c = s.chars(); c.next().map_or(String::new(), |f| f.to_lowercase().collect::<String>() + c.as_str()) };
    let head = code.split(['(', '[', '{', '<']).next().unwrap_or("").trim();
    let last = head.rsplit(['.', ' ']).next().unwrap_or("").trim_matches(|c: char| !wordy(c));
    let mut out = vec![];
    for p in ["get", "to", "find", "make", "create", "read", "load", "compute", "is"] {
        if let Some(r) = last.strip_prefix(p).filter(|r| r.starts_with(|c: char| c.is_uppercase())) {
            out.push(low(r));
        }
    }
    if !last.is_empty() && last.starts_with(|c: char| c.is_alphabetic()) {
        out.push(low(last));
    }
    if code.starts_with('"') { out.push("text".into()) } else if code.starts_with('[') { out.push(if code.starts_with("[:") { "map" } else { "items" }.into()) } else if code.starts_with(|c: char| c.is_ascii_digit()) { out.push("number".into()) }
    if out.is_empty() { out.push("value".into()) }
    let mut seen = HashSet::new();
    out.retain(|n| seen.insert(n.clone()) && !lexer::lex(n, 1).is_ok_and(|t| matches!(t[0].tok, Tok::Kw(_))));
    if out.is_empty() { vec!["value".into()] } else { out }
}

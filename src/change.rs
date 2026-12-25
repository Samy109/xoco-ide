//! Changing code: quick fixes, refactorings and writing the usual parts.
//! Whatever can be, is tried out first: a fix is only offered if it helps.
use crate::app::{App, Res, text};
use crate::lang::{Edit, Lines, apply, name_for, start_value, wordy};
use serde_json::{Value, json};
use std::collections::HashMap;
use std::sync::Arc;
use xoco::check::Sym;
use xoco::diag::{Diag, Severity, Span};
use xoco::driver::Front;
use xoco::hir::{LocalKind, Owner, Ty};
use xoco::ide;
use xoco::lexer::{self, Tok, Token};

struct Fix {
    title: String,
    edits: Vec<Edit>,
    /// Try it out, and leave it out if it does not help.
    test: bool,
    best: bool,
}

/// Where the type starts that stands in front of a name, as in `List<int> ages`.
fn type_before(toks: &[Token], name: usize) -> Option<usize> {
    let (mut at, mut deep) = (name, 0);
    while at > 0 {
        match &toks[at - 1].tok {
            Tok::Sym(">" | ")" | "]") => deep += 1,
            Tok::Sym(">>") => deep += 2,
            Tok::Sym("<" | "(" | "[") if deep > 0 => deep -= 1,
            Tok::Sym("?" | ".") => {}
            Tok::Sym("," | "->") if deep > 0 => {}
            Tok::Ident(w) if w != "final" && (deep > 0 || at == name || !matches!(toks[at].tok, Tok::Ident(_))) => {}
            _ => break,
        }
        at -= 1;
    }
    Some(at).filter(|s| *s < name)
}

fn is_name(s: &str) -> bool {
    matches!(lexer::lex(s, 1).as_deref(), Ok([Token { tok: Tok::Ident(n), .. }, _]) if n == s)
}
/// The spaces in front of the line that this place is on.
fn indent_at(t: &str, at: usize) -> String {
    let start = t[..at].rfind('\n').map_or(0, |i| i + 1);
    t[start..].chars().take_while(|c| *c == ' ' || *c == '\t').collect()
}
fn line_start(t: &str, at: usize) -> usize {
    t[..at].rfind('\n').map_or(0, |i| i + 1)
}
fn line_end(t: &str, at: usize) -> usize {
    t[at..].find('\n').map_or(t.len(), |i| at + i + 1)
}
/// The names in backticks in a message.
fn ticks(s: &str) -> Vec<&str> {
    s.split('`').skip(1).step_by(2).collect()
}
/// The arguments between the brackets behind a name: where each one is, and where the `)` is.
fn args_after(toks: &[Token], name_lo: u32) -> Option<(Vec<(usize, usize)>, usize, usize)> {
    let mut i = toks.iter().position(|t| t.span.lo == name_lo)? + 1;
    if toks[i].tok == Tok::Sym("<") {
        while i < toks.len() && toks[i].tok != Tok::Sym(">") {
            i += 1;
        }
        i += 1;
    }
    if toks.get(i)?.tok != Tok::Sym("(") {
        return None;
    }
    let open = toks[i].span.hi as usize;
    let (mut deep, mut out, mut from): (i32, Vec<(usize, usize)>, Option<usize>) = (0, vec![], None);
    let mut last = open;
    for t in &toks[i + 1..] {
        match t.tok {
            Tok::Sym(")" | "," | "]" | "}") if deep == 0 => {
                if let Some(f) = from.take() {
                    out.push((f, last));
                }
                if t.tok != Tok::Sym(",") {
                    return Some((out, open, t.span.lo as usize));
                }
                continue;
            }
            Tok::Sym("(" | "[" | "{") => deep += 1,
            Tok::Sym(")" | "]" | "}") => deep -= 1,
            _ => {}
        }
        from.get_or_insert(t.span.lo as usize);
        last = t.span.hi as usize;
    }
    None
}

impl App {
    fn errors(f: &Front) -> usize {
        f.diags.iter().filter(|d| d.sev == Severity::Error).count()
    }
    /// How a file looks to the compiler after these edits.
    fn after(&self, rel: &str, edits: &[Edit]) -> Res<Front> {
        self.fresh(rel, None, &self.edited(edits)?)
    }
    fn edited(&self, edits: &[Edit]) -> Res<HashMap<String, String>> {
        let mut by: HashMap<String, Vec<&Edit>> = HashMap::new();
        edits.iter().for_each(|e| by.entry(e.path.clone()).or_default().push(e));
        by.into_iter().map(|(p, es)| Ok((p.clone(), apply(&self.now(&p).unwrap_or_default(), &es)))).collect()
    }
    /// The first new mistake that a change would cause, anywhere in the project.
    fn trouble(&self, edits: &[Edit]) -> Res<Vec<String>> {
        let new = self.edited(edits)?;
        let mut out = vec![];
        for r in self.sources()? {
            let old = self.look(&r)?;
            if !(1..old.files.len() as u16).any(|i| new.contains_key(&self.rel_of(&old, i))) {
                continue;
            }
            let f = self.fresh(&r, None, &new)?;
            if Self::errors(&f) > Self::errors(&old) {
                let had: Vec<&str> = old.diags.iter().map(|d| d.msg.as_str()).collect();
                if let Some(d) = f.diags.iter().find(|d| d.sev == Severity::Error && d.span.file == 1 && !had.contains(&d.msg.as_str())) {
                    out.push(format!("{r}, line {}: {}", Lines::new(&f.file(1).text).pos(d.span.lo as usize).0, d.msg));
                }
            }
        }
        Ok(out)
    }
    pub fn edits_json(&self, edits: &[Edit]) -> Res<Value> {
        let mut texts: HashMap<&str, String> = HashMap::new();
        for e in edits {
            texts.entry(&e.path).or_insert(self.now(&e.path).unwrap_or_default());
        }
        Ok(edits.iter().map(|e| json!({ "path": e.path, "at": Lines::new(&texts[e.path.as_str()]).range(e.lo, e.hi), "text": e.text })).collect::<Vec<_>>().into())
    }

    // ---- quick fixes ----
    fn fixes(&self, a: &Value) -> Res<Value> {
        let rel = text(a, "path")?;
        let f = self.look(rel)?;
        let t = &f.file(1).text;
        let l = Lines::new(t);
        let n = |k: &str, d: u64| a[k].as_u64().unwrap_or(d) as usize;
        let lo = l.byte(n("line", 1), n("col", 1));
        let hi = l.byte(n("endLine", n("line", 1) as u64), n("endCol", n("col", 1) as u64)).max(lo);
        let toks = lexer::lex(t, 1).unwrap_or_default();
        let mut out: Vec<Value> = vec![];
        let extra = self.extra_problems(&f);
        let line = l.pos(lo).0;
        let mut hit: Vec<&Diag> = f.diags.iter().chain(&extra).filter(|d| d.span.file == 1 && ((d.span.lo as usize) <= hi && lo <= d.span.hi as usize)).collect();
        if hit.is_empty() && lo == hi {
            hit = f.diags.iter().chain(&extra).filter(|d| d.span.file == 1 && l.pos(d.span.lo as usize).0 == line).collect();
        }
        let old = Self::errors(&f);
        for d in hit {
            let mut done: Vec<String> = vec![];
            for x in self.fixes_for(rel, &f, &toks, d)? {
                if done.contains(&x.title) || done.len() > 7 {
                    continue;
                }
                if x.test && !f.mended {
                    let g = self.after(rel, &x.edits)?;
                    // A sign in the wrong place hides all other mistakes: that is not a repair.
                    if g.mended || g.diags.iter().any(|e| e.code == "syntax") {
                        continue;
                    }
                    let gone = if d.sev == Severity::Error { Self::errors(&g) < old } else { Self::errors(&g) <= old && g.diags.len() < f.diags.len() };
                    if !gone && !(Self::errors(&g) == old && old > 0 && g.diags.iter().all(|e| e.msg != d.msg)) {
                        continue;
                    }
                } else if x.test {
                    let g = self.after(rel, &x.edits)?;
                    if g.diags.iter().any(|e| e.msg == d.msg && e.span.lo == d.span.lo) {
                        continue;
                    }
                }
                done.push(x.title.clone());
                out.push(json!({ "title": x.title, "edits": self.edits_json(&x.edits)?, "kind": "quickfix", "best": x.best, "code": d.code, "msg": d.msg }));
            }
            // The same small thing everywhere in the file.
            if matches!(d.code, "unused" | "needless-var" | "needless-null-check" | "needless-try" | "needs-mutate" | "needs-own" | "needs-override") {
                let all: Vec<&Diag> = f.diags.iter().chain(&extra).filter(|o| o.span.file == 1 && o.code == d.code).collect();
                if all.len() > 1 {
                    let mut edits: Vec<Edit> = vec![];
                    for o in all {
                        if let Some(x) = self.fixes_for(rel, &f, &toks, o)?.into_iter().next() {
                            if x.edits.iter().all(|e| !edits.iter().any(|o| e.lo < o.hi && o.lo < e.hi || e.lo == o.lo)) {
                                edits.extend(x.edits);
                            }
                        }
                    }
                    if edits.len() > 1 {
                        out.push(json!({ "title": "Fix all of these in this file", "edits": self.edits_json(&edits)?, "kind": "quickfix", "code": d.code, "msg": d.msg }));
                    }
                }
            }
        }
        for x in self.ideas(rel, &f, &toks, lo, hi)? {
            if !x.test || Self::errors(&self.after(rel, &x.edits)?) <= old {
                out.push(json!({ "title": x.title, "edits": self.edits_json(&x.edits)?, "kind": "refactor" }));
            }
        }
        Ok(out.into())
    }

    fn fixes_for(&self, rel: &str, f: &Front, toks: &[Token], d: &Diag) -> Res<Vec<Fix>> {
        let t = &f.file(1).text;
        let nl = if t.contains("\r\n") { "\r\n" } else { "\n" };
        let (lo, hi) = (d.span.lo as usize, (d.span.hi as usize).min(t.len()));
        let here = t.get(lo..hi).unwrap_or("");
        let help = d.help.as_deref().unwrap_or("");
        let mut out: Vec<Fix> = vec![];
        let ed = |lo: usize, hi: usize, s: &str| Edit { path: rel.into(), lo, hi, text: s.into() };
        let mut add = |title: String, edits: Vec<Edit>, test: bool, best: bool| out.push(Fix { title, edits, test, best });
        let tok_at = |at: usize| toks.iter().position(|t| t.span.lo as usize == at);
        // "did you mean `x`?"
        if let Some(s) = help.strip_prefix("did you mean `").and_then(|s| s.split('`').next()) {
            let bad = ticks(&d.msg).into_iter().rev().find(|b| here.contains(*b) && is_name(b)).unwrap_or(here);
            if let Some(i) = here.rfind(bad).filter(|_| !bad.is_empty()) {
                add(format!("Change to `{s}`"), vec![ed(lo + i, lo + i + bad.len(), s)], false, true);
            }
        }
        let decl_start = |name_lo: usize| {
            let i = tok_at(name_lo)?;
            (0..=i).rev().find(|j| *j == 0 || toks[*j].nl || matches!(toks[*j - 1].tok, Tok::Sym("{" | "}" | ";"))).map(|j| toks[j].span.lo as usize)
        };
        match d.code {
            "unused" => {
                if help.contains("import") {
                    add("Remove the import".into(), vec![ed(line_start(t, lo), line_end(t, lo), "")], false, true);
                } else if d.msg.contains("private") {
                    let (a, b) = ide::extent(t, toks, d.span);
                    add(format!("Remove `{here}`"), vec![ed(line_start(t, a), line_end(t, b), "")], false, true);
                } else {
                    // A plain `val x = 5` can go; a call may do something, so it stays.
                    let start = decl_start(lo);
                    let eq = tok_at(lo).and_then(|i| toks[i..].iter().position(|t| t.tok == Tok::Sym("=")).map(|j| i + j));
                    if let (Some(s), Some(e)) = (start, eq) {
                        let end = line_end(t, toks[e].span.hi as usize);
                        let value = t[toks[e].span.hi as usize..end].trim();
                        if t[s..].starts_with("val") || t[s..].starts_with("var") {
                            if !value.contains(['(', '{']) {
                                add(format!("Remove `{here}`"), vec![ed(line_start(t, s), end, "")], true, true);
                            } else {
                                add(format!("Remove `{here}`, keep the call"), vec![ed(s, toks[e + 1].span.lo as usize, "")], true, false);
                            }
                        }
                    }
                    add(format!("Call it `_{here}`"), vec![ed(lo, hi, &format!("_{here}"))], true, false);
                }
            }
            "needless-var" => {
                if let Some(i) = tok_at(lo).and_then(|i| toks[..i].iter().rposition(|t| t.tok == Tok::Kw("var"))) {
                    add("Change `var` to `val`".into(), vec![ed(toks[i].span.lo as usize, toks[i].span.hi as usize, "val")], true, true);
                }
            }
            "not-changeable" => {
                for (at, _) in d.notes.iter().filter(|n| n.0.file == 1) {
                    let Some(i) = tok_at(at.lo as usize) else { continue };
                    let name = &t[at.lo as usize..at.hi as usize];
                    if let Some(j) = (i.saturating_sub(3)..i).rev().find(|j| toks[*j].tok == Tok::Kw("val")) {
                        add(format!("Make `{name}` a `var`"), vec![ed(toks[j].span.lo as usize, toks[j].span.hi as usize, "var")], true, true);
                    }
                    // `int age`: the word goes in front of the type, or takes the place of `final`.
                    if let Some(s) = type_before(toks, i) {
                        let front = toks[s].span.lo as usize;
                        if help.contains("`mutate ") {
                            add(format!("Let the function change `{name}` for its caller"), vec![ed(front, front, "mutate ")], true, false);
                        } else {
                            let last = s.checked_sub(1).filter(|j| toks[*j].tok == Tok::Ident("final".into())).map(|j| toks[j].span.lo as usize);
                            add(format!("Let `{name}` change"), vec![ed(last.unwrap_or(front), front, if last.is_some() { "" } else { "var " })], true, true);
                        }
                        continue;
                    }
                    // A function is not a value.
                    if toks.get(i + 1).is_none_or(|x| x.tok != Tok::Sym("(")) {
                        add(format!("Make `{name}` a `var`"), vec![ed(at.lo as usize, at.lo as usize, "var ")], true, true);
                        add(format!("Let the function change `{name}` for its caller"), vec![ed(at.lo as usize, at.lo as usize, "mutate ")], true, false);
                    }
                    if let Some(s) = decl_start(at.lo as usize) {
                        // In front of `fun`, or of the type in `void grow()`.
                        let skip = |x: &Tok| matches!(x, Tok::Kw("private" | "static")) || matches!(x, Tok::Ident(w) if ["public", "protected", "override", "abstract", "final", "infix", "native", "async"].contains(&w.as_str()));
                        let fun = toks.iter().find(|x| x.span.lo as usize >= s && !skip(&x.tok)).map_or(s, |x| x.span.lo as usize);
                        add("Mark the function with `mutate`".into(), vec![ed(fun, fun, "mutate ")], true, true);
                    }
                }
                add("Loop with `mutate`".into(), tok_at(lo).and_then(|i| toks[..i].iter().rposition(|t| t.tok == Tok::Kw("for"))).map(|j| toks[j + 2].span.lo as usize).map(|p| vec![ed(p, p, "mutate ")]).unwrap_or_default(), true, true);
            }
            "needs-mutate" => add("Write `mutate` in front".into(), vec![ed(lo, lo, "mutate ")], true, true),
            "needs-own" => {
                add("Give it away with `own`".into(), vec![ed(lo, lo, "own ")], true, true);
                add("Pass a copy with `.clone()`".into(), vec![ed(hi, hi, ".clone()")], true, false);
            }
            "needless-mode" => {
                let w = if help.contains("write `own`") { "own " } else { "" };
                for m in ["mutate ", "own "] {
                    if here.starts_with(m) {
                        add(if w.is_empty() { format!("Remove `{}`", m.trim()) } else { "Write `own` instead".into() }, vec![ed(lo, lo + m.len(), w)], true, true);
                    } else if t[..lo].ends_with(m) {
                        add(if w.is_empty() { format!("Remove `{}`", m.trim()) } else { "Write `own` instead".into() }, vec![ed(lo - m.len(), lo, w)], true, true);
                    }
                }
            }
            "use-after-move" | "borrowed" | "in-use" => {
                let mut spots: Vec<(usize, usize)> = d.notes.iter().filter(|n| n.0.file == 1).map(|n| (n.0.lo as usize, n.0.hi as usize)).collect();
                spots.push((lo, hi));
                for (a, b) in spots {
                    let own = if t[..a].ends_with("own ") { Some(a - 4) } else { None };
                    let mut e = vec![ed(b, b, ".clone()")];
                    add("Give away a copy with `.clone()`".into(), e.clone(), true, true);
                    if let Some(o) = own {
                        e.push(ed(o, a, ""));
                        add("Give away a copy with `.clone()`".into(), e, true, true);
                    }
                }
                add("Move it out with `.take()`".into(), vec![ed(hi, hi, ".take()")], true, false);
            }
            "unhandled-error" => {
                add("Pass the error on with `try`".into(), vec![ed(lo, lo, "try ")], true, true);
                // `throws` for the function around it, and `try` in one go.
                if let Some(Sym::Fn(i)) = self.around(f, lo) {
                    let fd = &f.p().fns[i];
                    let shown = ticks(help).into_iter().find_map(|x| x.strip_prefix("throws ")).map(String::from).or_else(|| ticks(&d.msg).get(1).map(|s| s.to_string()));
                    if let (Some(kind), true, Some((_, _, close))) = (shown, fd.throws.is_none(), args_after(toks, fd.span.lo)) {
                        // Behind the result type.
                        let k = toks.iter().position(|x| x.span.lo as usize == close).unwrap();
                        let end = toks[k + 1..].iter().find(|x| matches!(x.tok, Tok::Sym("{" | "="))).map_or(close + 1, |x| x.span.lo as usize);
                        let end = t[..end].trim_end().len();
                        let mut es = vec![ed(end, end, &format!(" throws {kind}"))];
                        if !here.starts_with("try ") && !here.starts_with("throw") {
                            es.push(ed(lo, lo, "try "));
                        }
                        add(format!("Add `throws {kind}` to `{}`", f.name(&Sym::Fn(i))), es, true, false);
                    }
                }
                let (s, e) = (line_start(t, lo), line_end(t, hi));
                let pad = indent_at(t, lo);
                let code = t[s..e].trim_end();
                if !code.trim().starts_with("val ") && !code.trim().starts_with("}") && !code.trim_end().ends_with('{') {
                    let inner = code.replacen(here, &format!("try {here}"), if here.starts_with("try ") { 0 } else { 1 });
                    add("Handle it with `try { } catch`".into(), vec![ed(s, e, &format!("{pad}try {{{nl}    {inner}{nl}{pad}}} catch (e) {{{nl}{pad}    println(\"Something went wrong: $e\"){nl}{pad}}}{nl}"))], true, false);
                } else if code.trim().starts_with("val ") {
                    let ty = f.type_at(1, d.span.lo, d.span.hi).map(|x| f.show(x.1)).unwrap_or_default();
                    let v = start_value(&ty);
                    add("Handle it and use another value".into(), vec![ed(lo, hi, &format!("try {{ try {here} }} catch (e) {{ {v} }}"))], true, false);
                }
            }
            "maybe-null" => {
                if let Some(dot) = here.rfind('.').map(|i| lo + i) {
                    let name_lo = t[lo..].find(&format!(".{}", ticks(help).first().map_or("", |x| x.trim_start_matches("?.").split('(').next().unwrap()))).map_or(dot, |i| lo + i);
                    add("Use `?.`, which gives `null` when there is nothing".into(), vec![ed(name_lo, name_lo + 1, "?.")], true, true);
                    let recv = &t[lo..name_lo];
                    add("Stop the program if it is `null` (`!!`)".into(), vec![ed(name_lo, name_lo, "!!")], true, false);
                    if is_name(recv) {
                        let (s, e) = (line_start(t, lo), line_end(t, hi));
                        let pad = indent_at(t, lo);
                        let code = t[s..e].trim_end();
                        if !code.trim().starts_with("val ") && !code.ends_with('{') {
                            add(format!("Only if `{recv}` is not `null`"), vec![ed(s, e, &format!("{pad}if ({recv} != null) {{{nl}    {code}{nl}{pad}}}{nl}"))], true, false);
                        }
                        add(format!("Leave the function if `{recv}` is `null`"), vec![ed(s, s, &format!("{pad}if ({recv} == null) return{nl}"))], true, false);
                    }
                }
            }
            "missing-case" => {
                // Ask the compiler again until nothing is missing.
                if let Some(i) = tok_at(lo) {
                    let open = toks[i..].iter().position(|x| x.tok == Tok::Sym("{")).map(|k| i + k);
                    if let Some(o) = open {
                        let mut deep = 0;
                        let close = toks[o..].iter().position(|x| { match x.tok { Tok::Sym("{") => deep += 1, Tok::Sym("}") => deep -= 1, _ => {} } deep == 0 }).map(|k| toks[o + k].span.lo as usize);
                        if let Some(c) = close {
                            let pad = indent_at(t, lo) + "    ";
                            // All on one line, as in `when (l) { Red -> "stop" }`.
                            let one = !t[..c].trim_end().ends_with('{') && !t[line_start(t, c)..c].trim().is_empty();
                            let at = if one { t[..c].trim_end().len() } else if t[..c].trim_end().ends_with('{') { c } else { line_start(t, c) };
                            let first = if at == c && !one { nl.to_string() } else { String::new() };
                            let ty = tok_at(lo).and_then(|_| f.type_at(1, d.span.lo, d.span.hi)).map(|x| f.show(x.1)).unwrap_or_default();
                            let body = if ty.is_empty() || ty == "Unit" || ty == "_" { "{ }".to_string() } else { start_value(&ty) };
                            let case = |m: &str| if one { format!(", {m} -> {body}") } else { format!("{pad}{m} -> {body}{nl}") };
                            let mut lines = String::new();
                            let mut miss = ticks(&d.msg).get(1).map(|s| s.to_string());
                            for _ in 0..40 {
                                let Some(m) = miss.take().filter(|m| !lines.contains(&case(m))) else { break };
                                lines += &case(&m);
                                let g = self.after(rel, &[ed(at, at, &format!("{first}{lines}"))])?;
                                miss = g.diags.iter().find(|e| e.code == "missing-case" && e.span.lo == d.span.lo).and_then(|e| ticks(&e.msg).get(1).map(|s| s.to_string()));
                            }
                            if !lines.is_empty() {
                                add("Add the missing cases".into(), vec![ed(at, at, &format!("{first}{lines}"))], true, true);
                            }
                            add("Add an `else`".into(), vec![ed(at, at, &format!("{first}{}", case("else")))], true, false);
                        }
                    }
                }
            }
            "missing-method" => {
                if let Some(a) = (0..f.p().adts.len()).find(|a| f.p().adts[*a].span == d.span) {
                    if let Some(e) = self.write_stubs(rel, f, toks, a, &|s| s.needed) {
                        add("Write the missing functions".into(), vec![e], true, true);
                    }
                    if d.code != "abstract" && !f.p().adts[a].is_enum {
                        if let Some(s) = decl_start(lo) {
                            add("Make the class `abstract`".into(), vec![ed(s, s, "abstract ")], true, false);
                        }
                    }
                }
            }
            "abstract" => {
                if let Some(a) = (0..f.p().adts.len()).find(|a| f.p().adts[*a].span == d.span) {
                    if let Some(e) = self.write_stubs(rel, f, toks, a, &|s| s.needed) {
                        add("Write the missing functions".into(), vec![e], true, true);
                    }
                    if let Some(s) = decl_start(lo) {
                        add("Make the class `abstract`".into(), vec![ed(s, s, "abstract ")], true, false);
                    }
                }
            }
            "needs-override" => {
                if let Some(s) = decl_start(lo) {
                    add("Add `override`".into(), vec![ed(s, s, "override ")], true, true);
                }
            }
            "needless-override" => {
                if let Some(s) = decl_start(lo) {
                    if let Some(i) = t[s..lo].find("override ") {
                        add("Remove `override`".into(), vec![ed(s + i, s + i + 9, "")], true, true);
                    }
                }
            }
            "needless-try" => {
                if here.starts_with("try ") && !here.starts_with("try {") {
                    add("Remove `try`".into(), vec![ed(lo, lo + 4, "")], true, true);
                }
            }
            "needless-null-check" => {
                if d.msg.contains("`!!`") && here.ends_with("!!") {
                    add("Remove `!!`".into(), vec![ed(hi - 2, hi, "")], true, true);
                } else if d.msg.contains("`.` is enough") {
                    if let Some(i) = here.rfind("?.") {
                        add("Change `?.` to `.`".into(), vec![ed(lo + i, lo + i + 1, "")], true, true);
                    }
                } else if d.msg.contains("`?:`") {
                    let end = toks.iter().find(|x| x.span.lo as usize >= hi && x.tok == Tok::Sym("?:")).map(|x| x.span.lo as usize);
                    if let Some(e) = end {
                        let stop = t[e..].find(['\n', ')', ',']).map_or(t.len(), |i| e + i);
                        add("Remove what comes after it".into(), vec![ed(t[..e].trim_end().len(), stop, "")], true, true);
                    }
                }
            }
            "unused-value" => {
                if let Some(i) = here.find("==") {
                    add("Assign with a single `=`".into(), vec![ed(lo + i, lo + i + 2, "=")], true, true);
                }
                add("Print it".into(), vec![ed(lo, lo, "println("), ed(hi, hi, ")")], true, false);
                let name = name_for(here).remove(0);
                add("Give it a name".into(), vec![ed(lo, lo, &format!("val {name} = "))], false, false);
            }
            "missing-else" => add("Add an `else`".into(), vec![ed(hi, hi, &format!(" else {}", f.type_at(1, d.span.lo, d.span.lo + 3).map_or("null".into(), |x| { let v = start_value(&f.show(x.1)); if v.is_empty() || v.starts_with("panic") { "null".into() } else { v } })))], true, true),
            "missing-body" => add("Add a body".into(), {
                let e = line_end(t, hi);
                let e = t[..e].trim_end().len();
                vec![ed(e, e, &format!(" {{{nl}{}    {nl}{}}}", indent_at(t, lo), indent_at(t, lo)))]
            }, true, true),
            "unknown-name" | "unknown-type" | "not-callable" => {
                let name = here.split(['(', '<', '.', ' ']).next().unwrap_or("").to_string();
                if is_name(&name) && d.code != "not-callable" {
                    // Another file has it.
                    for s in self.sources()? {
                        if s == rel {
                            continue;
                        }
                        let g = self.look(&s)?;
                        if g.modules.iter().any(|m| m.0 == 1 && !m.1.script && m.1.items.iter().any(|n| n.name == name && !n.private)) {
                            add(format!("Import `{}`", self.import_name(rel, &s)), vec![self.import_edit(rel, t, &s)], true, true);
                        }
                    }
                    self.make_new(rel, f, toks, lo, &name, d.code == "unknown-type", &mut |title, edits| add(title, edits, false, false));
                }
            }
            "unknown-method" | "unknown-field" => {
                if let Some(name) = ticks(&d.msg).last().filter(|n| is_name(n)).map(|s| s.to_string()) {
                    let at = here.rfind(&name).map_or(lo, |i| lo + i);
                    // The class of what stands in front of the `.`.
                    let dot = t[..at].trim_end_matches(['.', '?']).len() as u32;
                    let recv = f.cx.marks.as_ref().and_then(|m| m.types.iter().rev().filter(|(s, _)| s.file == 1 && s.hi == dot).min_by_key(|x| x.0.lo).map(|x| f.cx.zonk(&x.1)));
                    let recv = if let Some(Ty::Nullable(x)) = recv { Some(*x) } else { recv };
                    if let Some(Ty::Adt(a, _)) = recv {
                        let ad = &f.p().adts[a];
                        if ad.span.file != 0 {
                            let call = args_after(toks, at as u32);
                            let owner = self.rel_of(f, ad.span.file);
                            let ot = f.file(ad.span.file).text.clone();
                            let otoks = lexer::lex(&ot, 1).unwrap_or_default();
                            let (s, e) = ide::extent(&ot, &otoks, Span { file: 1, ..ad.span });
                            let pad = indent_at(&ot, s);
                            let (code, what) = match &call {
                                Some((args, _, _)) => (format!("function {name}({}) {{{nl}{pad}        {nl}{pad}    }}", self.params_for(f, t, args)), "function"),
                                None => (format!("var {name}: Int = 0"), "property"),
                            };
                            let edit = match ot[..e].ends_with('}') && ot[s..e].contains('{') {
                                true => { let c = e - 1; let at = line_start(&ot, c); let gap = if ot[..c].trim_end().ends_with('{') { "" } else { nl }; if at > s { Edit { path: owner, lo: at, hi: at, text: format!("{gap}{pad}    {code}{nl}") } } else { Edit { path: owner, lo: c, hi: c, text: format!("{nl}{pad}    {code}{nl}{pad}") } } }
                                false => Edit { path: owner, lo: e, hi: e, text: format!(" {{{nl}{pad}    {code}{nl}{pad}}}") },
                            };
                            add(format!("Make a {what} `{name}` in `{}`", ad.name), vec![edit], false, false);
                        }
                    }
                }
            }
            "type-mismatch" | "missing-return" | "not-comparable" | "argument-count" | "bad-assignment" => {}
            _ => {}
        }
        // Small additions that often are all that is missing. Only what helps is shown.
        if matches!(d.code, "type-mismatch" | "unknown-method" | "bad-assignment" | "maybe-null") {
            let simple = here.chars().all(|c| wordy(c) || matches!(c, '.' | '(' | ')' | '[' | ']' | '"' | ',')) && !here.is_empty();
            let wrap = |s: &str| if simple { vec![ed(hi, hi, s)] } else { vec![ed(lo, lo, "("), ed(hi, hi, &format!("){s}"))] };
            for (s, title) in [(".toFloat()", "Turn it into a Float"), (".toInt()", "Turn it into an Int"), (".toString()", "Turn it into text"), (".roundToInt()", "Round it to an Int"), (".toList()", "Turn it into a list"), (".toInt() ?: 0", "Read it as a number, or 0"), (" ?: 0", "Use 0 when it is `null`"), (" ?: \"\"", "Use empty text when it is `null`"), (" ?: []", "Use an empty list when it is `null`"), ("!!", "Stop the program if it is `null` (`!!`)")] {
                add(format!("{title}: `{}`", s.trim()), if s.starts_with(' ') { vec![ed(hi, hi, s)] } else { wrap(s) }, true, false);
            }
            // Inside a sum: the Int next to a Float.
            for (at, ty) in f.cx.marks.iter().flat_map(|m| &m.types).filter(|(s, _)| s.file == 1 && s.lo >= d.span.lo && s.hi <= d.span.hi && *s != d.span) {
                if f.cx.zonk(ty) == Ty::Int {
                    add(format!("Turn `{}` into a Float", &t[at.lo as usize..at.hi as usize]), vec![ed(at.hi as usize, at.hi as usize, ".toFloat()")], true, false);
                }
            }
            if here.starts_with('"') && here.len() == 3 {
                add("Write one character with '".into(), vec![ed(lo, hi, &format!("'{}'", &here[1..2]))], true, false);
            }
            // The declared type is what is wrong.
            if let Some(i) = tok_at(lo) {
                if let (Some(eq), Some((_, ty))) = (i.checked_sub(1).filter(|j| toks[*j].tok == Tok::Sym("=")), f.type_at(1, d.span.lo, d.span.hi)) {
                    if let Some(colon) = toks[..eq].iter().rposition(|x| x.tok == Tok::Sym(":")).filter(|c| eq - c < 12) {
                        let s = f.show(ty);
                        if !s.contains('_') {
                            add(format!("Change the type to `{s}`"), vec![ed(toks[colon + 1].span.lo as usize, toks[eq - 1].span.hi as usize, &s)], true, false);
                        }
                    }
                }
            }
        }
        // `write `x`` with something that fits exactly.
        if let Some(s) = help.strip_prefix("write `").and_then(|s| s.split('`').next()).filter(|s| !s.contains("...") && out.is_empty() && !here.contains('\n')) {
            out.push(Fix { title: format!("Write `{s}`"), edits: vec![ed(lo, hi, s)], test: true, best: true });
        }
        if d.code == "syntax" && out.is_empty() {
            for (s, at) in [(")", hi), (")", lo), ("}", hi), ("]", hi), (",", lo), ("=", lo), (" {", hi), ("\"", hi)] {
                out.push(Fix { title: format!("Add `{}`", s.trim()), edits: vec![ed(at, at, s)], test: true, best: false });
            }
            for s in [";", "new ", "then", "let ", "const "] {
                if here.trim() == s.trim() {
                    out.push(Fix { title: format!("Remove `{}`", s.trim()), edits: vec![ed(lo, line_end(t, lo).min(hi + 1), "")], test: true, best: true });
                }
            }
        }
        out.retain(|x| !x.edits.is_empty());
        Ok(out)
    }

    /// `name: Type` for arguments that are already written.
    fn params_for(&self, f: &Front, t: &str, args: &[(usize, usize)]) -> String {
        let mut names: Vec<String> = vec![];
        args.iter()
            .map(|(a, b)| {
                let code = &t[*a..*b];
                let ty = f.cx.marks.as_ref().and_then(|m| m.types.iter().rev().find(|(s, _)| s.file == 1 && s.lo as usize == *a && s.hi as usize == *b).map(|x| f.show(&x.1))).filter(|s| !s.contains('_')).unwrap_or_else(|| lexer::lex(code, 1).ok().and_then(|k| match (&k[0].tok, k.len()) {
                    (Tok::Int(_), 2) => Some("Int"),
                    (Tok::Float(_), 2) => Some("Float"),
                    (Tok::Str(_), 2) => Some("String"),
                    (Tok::Char(_), 2) => Some("Char"),
                    (Tok::Kw("true" | "false"), 2) => Some("Bool"),
                    _ => None,
                }).unwrap_or("Int").to_string());
                let mut n = name_for(code).remove(0);
                while names.contains(&n) {
                    n.push('2');
                }
                names.push(n.clone());
                format!("{n}: {ty}")
            })
            .collect::<Vec<_>>()
            .join(", ")
    }
    /// Declare a name that does not exist yet.
    fn make_new(&self, rel: &str, f: &Front, toks: &[Token], lo: usize, name: &str, is_type: bool, add: &mut dyn FnMut(String, Vec<Edit>)) {
        let t = &f.file(1).text;
        let nl = if t.contains("\r\n") { "\r\n" } else { "\n" };
        let ed = |at: usize, s: String| Edit { path: rel.into(), lo: at, hi: at, text: s };
        let end = t.trim_end().len();
        let call = args_after(toks, lo as u32);
        let upper = name.starts_with(|c: char| c.is_uppercase());
        if is_type || upper {
            let ps = call.as_ref().map_or(String::new(), |c| self.params_for(f, t, &c.0));
            add(format!("Make a class `{name}`"), vec![ed(end, format!("{nl}{nl}class {name}({ps}) {{{nl}}}"))]);
            if is_type {
                add(format!("Make an enum `{name}`"), vec![ed(end, format!("{nl}{nl}enum {name} {{ First, Second }}"))]);
                add(format!("Make an interface `{name}`"), vec![ed(end, format!("{nl}{nl}interface {name} {{{nl}}}"))]);
            }
            return;
        }
        if let Some((args, _, _)) = &call {
            let ret = toks.iter().position(|x| x.span.lo as usize == lo).and_then(|i| i.checked_sub(1)).map(|i| &toks[i].tok).is_some_and(|x| matches!(x, Tok::Sym("=" | "(" | "+" | "-" | "*" | "," | "==" | "<" | ">") | Tok::Kw("return")));
            let body = if ret { format!(": Int {{{nl}    return 0{nl}}}") } else { format!(" {{{nl}    {nl}}}") };
            add(format!("Make a function `{name}`"), vec![ed(end, format!("{nl}{nl}function {name}({}){body}", self.params_for(f, t, args)))]);
        } else {
            let s = line_start(t, lo);
            let pad = indent_at(t, lo);
            add(format!("Make a variable `{name}`"), vec![ed(s, format!("{pad}var {name} = 0{nl}"))]);
            if let Some(Sym::Fn(i)) = self.around(f, lo) {
                if let Some((args, _, close)) = args_after(toks, f.p().fns[i].span.lo) {
                    add(format!("Make a parameter `{name}`"), vec![ed(close, format!("{}{name}: Int", if args.is_empty() { "" } else { ", " }))]);
                }
            }
        }
    }
    /// Write functions of parents into a class.
    fn write_stubs(&self, rel: &str, f: &Front, toks: &[Token], a: usize, want: &dyn Fn(&crate::lang::Stub) -> bool) -> Option<Edit> {
        let t = &f.file(1).text;
        let nl = if t.contains("\r\n") { "\r\n" } else { "\n" };
        let (s, e) = ide::extent(t, toks, f.p().adts[a].span);
        let pad = indent_at(t, s) + "    ";
        let all: Vec<String> = self
            .stubs(f, a)
            .iter()
            .filter(|s| want(s))
            .map(|s| {
                let body = if s.returns { format!("return {}", s.value) } else { s.value.clone() };
                format!("{pad}{} {{{nl}{pad}    {body}{nl}{pad}}}{nl}", s.head)
            })
            .collect();
        (!all.is_empty()).then(|| self.into_class(rel, t, s, e, &all.join(nl)))
    }
    /// Put code at the end of a class body, or give the class a body.
    fn into_class(&self, rel: &str, t: &str, s: usize, e: usize, code: &str) -> Edit {
        let nl = if t.contains("\r\n") { "\r\n" } else { "\n" };
        let pad = indent_at(t, s);
        if !t[..e].ends_with('}') {
            return Edit { path: rel.into(), lo: e, hi: e, text: format!(" {{{nl}{code}{pad}}}") };
        }
        let c = e - 1;
        let at = line_start(t, c);
        let empty = t[..c].trim_end().ends_with('{');
        if at > s && t[at..c].trim().is_empty() {
            Edit { path: rel.into(), lo: at, hi: at, text: format!("{}{code}", if empty { "" } else { nl }) }
        } else {
            Edit { path: rel.into(), lo: t[..c].trim_end().len(), hi: c, text: format!("{nl}{}{code}{pad}", if empty { "" } else { nl }) }
        }
    }

    /// Changes that are not needed, but may be wanted.
    fn ideas(&self, rel: &str, f: &Front, toks: &[Token], lo: usize, hi: usize) -> Res<Vec<Fix>> {
        let t = &f.file(1).text;
        let nl = if t.contains("\r\n") { "\r\n" } else { "\n" };
        let mut out = vec![];
        if toks.is_empty() {
            return Ok(out);
        }
        let ed = |lo: usize, hi: usize, s: &str| Edit { path: rel.into(), lo, hi, text: s.into() };
        let mut add = |title: &str, edits: Vec<Edit>| out.push(Fix { title: title.into(), edits, test: true, best: false });
        let i = toks.partition_point(|x| (x.span.hi as usize) < lo.max(1)).min(toks.len() - 1);
        let name = f.at(1, lo as u32);
        let pos = |i: usize| (toks[i].span.lo as usize, toks[i].span.hi as usize);
        // The type of a `val`.
        if let Some((at, Sym::Local(l))) = &name {
            let v = &f.p().locals[*l];
            if v.span == *at && v.kind == LocalKind::Let {
                let ty = f.show(&v.ty);
                let k = toks.iter().position(|x| x.span == Span { file: 1, ..*at }).unwrap_or(0);
                if toks.get(k + 1).is_some_and(|x| x.tok == Tok::Sym(":")) {
                    if let Some(eq) = toks[k..].iter().position(|x| x.tok == Tok::Sym("=")) {
                        add("Leave out the type", vec![ed(pos(k).1, toks[k + eq].span.lo as usize, " ")]);
                    }
                } else if !ty.contains('_') {
                    add(&format!("Write the type: `{ty}`"), vec![ed(pos(k).1, pos(k).1, &format!(": {ty}"))]);
                }
                if let Some(w) = k.checked_sub(1).filter(|w| toks[*w].tok == Tok::Kw("val")) {
                    add("Change `val` to `var`", vec![ed(pos(w).0, pos(w).1, "var")]);
                }
            }
        }
        // `fun f() = x` and `fun f() { return x }`
        if let Some(Sym::Fn(id)) = name.as_ref().map(|x| &x.1).filter(|s| f.def(s).is_some_and(|d| d.lo == name.as_ref().unwrap().0.lo && d.file == 1)) {
            let d = &f.p().fns[*id];
            let (s, e) = ide::extent(t, toks, d.span);
            if let Some((_, _, close)) = args_after(toks, d.span.lo) {
                let k = toks.iter().position(|x| x.span.lo as usize == close).unwrap();
                let ret = d.ret.as_ref().map_or("Unit".into(), |r| f.show(r));
                if let Some(b) = toks[k..].iter().position(|x| matches!(x.tok, Tok::Sym("=" | "{"))).map(|b| b + k).filter(|b| (toks[*b].span.lo as usize) < e) {
                    let pad = indent_at(t, s);
                    if toks[b].tok == Tok::Sym("=") {
                        let value = t[pos(b).1..e].trim();
                        let typed = toks[k + 1].tok == Tok::Sym(":") || ret == "Unit";
                        let head = if typed { String::new() } else { format!(": {ret}") };
                        let word = if ret == "Unit" { "" } else { "return " };
                        add("Write the body between `{ }`", vec![ed(t[..pos(b).0].trim_end().len(), e, &format!("{head} {{{nl}{pad}    {word}{value}{nl}{pad}}}"))]);
                    } else {
                        let inner = t[pos(b).1..e - 1].trim();
                        if let Some(v) = inner.strip_prefix("return ").filter(|v| !v.contains('\n')) {
                            add("Write the body after `=`", vec![ed(pos(b).0, e, &format!("= {v}"))]);
                        }
                    }
                }
            }
            if let Some(w) = decl_words(toks, d.span.lo) {
                let has = toks[w].tok == Tok::Kw("private");
                if has {
                    add("Make it public", vec![ed(pos(w).0, pos(w + 1).0, "")]);
                } else if !matches!(d.owner, Owner::Iface(_)) {
                    add("Make it private", vec![ed(pos(w).0, pos(w).0, "private ")]);
                }
            }
        }
        // `if (a) x else y`: turn it around.
        if toks[i].tok == Tok::Kw("if") {
            if let Some((args, open, close)) = args_after(toks, toks[i].span.lo) {
                let cond = &t[open..close];
                let block = |from: usize| -> Option<(usize, usize)> {
                    let b = toks.iter().position(|x| x.span.lo as usize >= from)?;
                    if toks[b].tok != Tok::Sym("{") { return None; }
                    let mut deep = 0;
                    for x in &toks[b..] {
                        match x.tok { Tok::Sym("{") => deep += 1, Tok::Sym("}") => deep -= 1, _ => {} }
                        if deep == 0 { return Some((toks[b].span.lo as usize, x.span.hi as usize)); }
                    }
                    None
                };
                if let (1, Some(a)) = (args.len(), block(close + 1)) {
                    if let Some(b) = toks.iter().find(|x| x.span.lo as usize >= a.1).filter(|x| x.tok == Tok::Kw("else")).and_then(|x| block(x.span.hi as usize)) {
                        add("Turn the condition around", vec![ed(open, close, &negate(cond)), ed(a.0, a.1, &t[b.0..b.1]), ed(b.0, b.1, &t[a.0..a.1])]);
                    }
                }
            }
        }
        // `"a" + b` is `"a$b"`.
        if let (Tok::Str(_), true) | (Tok::Sym("+"), true) = (&toks[i].tok, lo <= hi) {
            let part = |x: &Token| matches!(x.tok, Tok::Str(_) | Tok::Ident(_));
            let (mut a, mut b) = (i, i);
            while a >= 2 && toks[a - 1].tok == Tok::Sym("+") && part(&toks[a - 2]) && !matches!(toks.get(a.wrapping_sub(3)).map(|x| &x.tok), Some(Tok::Sym("." | "*" | "-" | "/"))) { a -= 2 }
            if toks[i].tok == Tok::Sym("+") && i > 0 && part(&toks[i - 1]) { a = i - 1 }
            if toks[a].tok != Tok::Sym("+") {
                b = a;
                while b + 2 < toks.len() && toks[b + 1].tok == Tok::Sym("+") && part(&toks[b + 2]) && !matches!(toks[b + 3].tok, Tok::Sym("." | "(" | "[" | "*" | "/" | "?.")) { b += 2 }
            }
            if b > a && (a..=b).step_by(2).any(|k| matches!(toks[k].tok, Tok::Str(_))) {
                let mut s = String::from("\"");
                let mut ident = false;
                for k in (a..=b).step_by(2) {
                    let raw = &t[pos(k).0..pos(k).1];
                    match &toks[k].tok {
                        Tok::Str(_) => {
                            let inner = &raw[1..raw.len() - 1];
                            if ident && inner.starts_with(wordy) {
                                let at = s.rfind('$').unwrap();
                                s = format!("{}${{{}}}", &s[..at], &s[at + 1..]);
                            }
                            s += inner;
                            ident = false;
                        }
                        _ => {
                            s += &format!("${raw}");
                            ident = true;
                        }
                    }
                }
                s.push('"');
                add("Join into one text with `$`", vec![ed(pos(a).0, pos(b).1, &s)]);
            }
        }
        // Names in front of the arguments.
        if let Some((_, _)) = name.as_ref().filter(|(at, s)| matches!(s, Sym::Fn(_) | Sym::Adt(_) | Sym::Variant(..)) && toks.get(toks.partition_point(|x| x.span.lo <= at.lo)).is_some_and(|x| x.tok == Tok::Sym("("))) {
            let at = name.as_ref().unwrap().0;
            if let Some((args, open, close)) = args_after(toks, at.lo) {
                let known: Vec<Edit> = f.cx.marks.iter().flat_map(|m| &m.args).filter(|(s, _)| s.file == 1 && args.iter().any(|a| a.0 == s.lo as usize || (t[a.0..].starts_with("mut ") || t[a.0..].starts_with("mutate ")) || t[a.0..].starts_with("own ")) && s.lo as usize >= open && (s.hi as usize) <= close).map(|(s, n)| ed(args.iter().rfind(|a| a.0 <= s.lo as usize).map_or(s.lo as usize, |a| a.0), args.iter().rfind(|a| a.0 <= s.lo as usize).map_or(s.lo as usize, |a| a.0), &format!("{n} = "))).collect();
                let mut one: Vec<Edit> = vec![];
                known.into_iter().for_each(|e| if !one.iter().any(|o| o.lo == e.lo) { one.push(e) });
                if !one.is_empty() && one.len() == args.len() {
                    add("Write the parameter names", one);
                }
            }
        }
        // `a < b` is `b > a`.
        if let Tok::Sym(s @ ("<" | ">" | "<=" | ">=" | "==" | "!=")) = toks[i].tok {
            let simple = |x: &Token| matches!(x.tok, Tok::Ident(_) | Tok::Int(_) | Tok::Float(_) | Tok::Str(_));
            if i > 0 && i + 1 < toks.len() && simple(&toks[i - 1]) && simple(&toks[i + 1]) {
                let o = match s { "<" => ">", ">" => "<", "<=" => ">=", ">=" => "<=", x => x };
                add(&format!("Turn it around with `{o}`"), vec![ed(pos(i - 1).0, pos(i + 1).1, &format!("{} {o} {}", &t[pos(i + 1).0..pos(i + 1).1], &t[pos(i - 1).0..pos(i - 1).1]))]);
            }
        }
        Ok(out)
    }

    // ---- refactoring ----
    fn rename(&self, a: &Value) -> Res<Value> {
        let (rel, new) = (text(a, "path")?, text(a, "name")?);
        let t = self.now(rel)?;
        let at = Lines::new(&t).byte(a["line"].as_u64().unwrap_or(1) as usize, a["col"].as_u64().unwrap_or(1) as usize);
        let Some((old, kind, uses)) = self.uses_of(rel, at)? else { return Err("There is no name here to change.".into()) };
        if kind == "builtin" {
            return Err(format!("`{old}` belongs to the language, so it keeps its name."));
        }
        let f = self.look(rel)?;
        if f.at(1, at as u32).and_then(|x| f.def(&x.1)).is_some_and(|d| self.rel_of(&f, d.file).starts_with(crate::lang::OWN_AT)) {
            return Err(format!("`{old}` comes with Xoco, so it keeps its name."));
        }
        if kind == "namespace" {
            return Err("This is the name of a file. Rename it in the project tree.".into());
        }
        if !is_name(new) {
            return Err(format!("`{new}` cannot be a name. Use letters, digits and _, and start with a letter."));
        }
        let edits: Vec<Edit> = uses.iter().map(|u| Edit { path: u.0.clone(), lo: u.1, hi: u.2, text: new.into() }).collect();
        let warn = if old == new { vec![] } else { self.trouble(&edits)? };
        Ok(json!({ "old": old, "kind": kind, "edits": self.edits_json(&edits)?, "warn": warn, "files": uses.iter().map(|u| &u.0).collect::<std::collections::HashSet<_>>().len() }))
    }

    /// The expression that is selected, or around the cursor.
    fn picked(&self, f: &Front, lo: usize, hi: usize) -> Option<(usize, usize, String)> {
        let t = &f.file(1).text;
        let (mut lo, mut hi) = (lo, hi);
        while lo < hi && t[lo..].starts_with(char::is_whitespace) { lo += 1 }
        while hi > lo && t[..hi].ends_with(char::is_whitespace) { hi -= 1 }
        let m = f.cx.marks.as_ref()?;
        let real = |s: &Span| s.file == 1 && t.get(s.lo as usize..s.hi as usize).is_some_and(|x| !x.is_empty() && !x.starts_with('{'));
        if lo == hi {
            // The largest expression that starts or ends at the cursor on this line, but not a whole call statement.
            let (s, ty) = m.types.iter().filter(|(s, _)| real(s) && s.lo as usize <= lo && hi <= s.hi as usize && !t[s.lo as usize..s.hi as usize].contains('\n')).min_by_key(|x| x.0.hi - x.0.lo)?;
            return Some((s.lo as usize, s.hi as usize, f.show(ty)));
        }
        // Brackets around it may or may not be part of the expression.
        let inner = |a: usize, b: usize| m.types.iter().rev().find(|(s, _)| s.file == 1 && s.lo as usize == a && s.hi as usize == b).map(|x| f.show(&x.1));
        inner(lo, hi).or_else(|| t[lo..hi].starts_with('(').then(|| inner(lo + 1, hi - 1)).flatten()).map(|s| (lo, hi, s))
    }
    fn refactor(&self, a: &Value) -> Res<Value> {
        let rel = text(a, "path")?;
        let f = self.look(rel)?;
        let t = f.file(1).text.clone();
        let nl = if t.contains("\r\n") { "\r\n" } else { "\n" };
        let l = Lines::new(&t);
        let n = |k: &str, d: usize| a[k].as_u64().map_or(d, |x| x as usize);
        let lo = l.byte(n("line", 1), n("col", 1));
        let hi = l.byte(n("endLine", n("line", 1)), n("endCol", n("col", 1))).max(lo);
        let toks = lexer::lex(&t, 1).map_err(|d| format!("First fix this: {}", d.msg))?;
        let ed = |lo: usize, hi: usize, s: String| Edit { path: rel.into(), lo, hi, text: s };
        if f.mended {
            return Err("First fix the mistakes in this file.".into());
        }
        match text(a, "what")? {
            what @ ("val" | "const") => {
                let (s, e, ty) = self.picked(&f, lo, hi).ok_or("Select a value first.")?;
                if ty == "Unit" || ty == "_" {
                    return Err("This has no value that could get a name.".into());
                }
                let code = &t[s..e];
                let mut name = name_for(code).remove(0);
                if what == "const" {
                    name = a["name"].as_str().map_or_else(|| name.chars().flat_map(|c| if c.is_uppercase() { vec!['_', c] } else { c.to_uppercase().collect() }).collect(), String::from);
                } else if let Some(x) = a["name"].as_str() {
                    name = x.into();
                }
                let taken: Vec<String> = f.names(1).iter().map(|x| f.name(&x.1)).collect();
                if a["name"].is_null() {
                    let base = name.clone();
                    let mut k = 2;
                    while taken.contains(&name) { name = format!("{base}{k}"); k += 1 }
                }
                // Every same expression in the same function.
                let (from, to) = if what == "const" { (0, t.len()) } else { self.around(&f, s).and_then(|x| f.def(&x)).map_or((0, t.len()), |d| ide::extent(&t, &toks, d)) };
                let same: Vec<(usize, usize)> = f.cx.marks.iter().flat_map(|m| &m.types).filter(|(x, _)| x.file == 1 && x.lo as usize >= from.max(if what == "const" { 0 } else { s }) && x.hi as usize <= to && t.get(x.lo as usize..x.hi as usize) == Some(code)).map(|x| (x.0.lo as usize, x.0.hi as usize)).collect();
                let mut spots = if a["all"] == true { same.clone() } else { vec![(s, e)] };
                spots.sort();
                spots.dedup();
                let count = { let mut v = same; v.sort(); v.dedup(); v.len() };
                let mut edits: Vec<Edit> = spots.iter().map(|(x, y)| ed(*x, *y, name.clone())).collect();
                if what == "const" {
                    let at = { let mut at = 0; let mut pos = 0; for l in t.split_inclusive('\n') { pos += l.len(); if l.starts_with("import ") { at = pos } } at };
                    edits.push(ed(at, at, format!("{}val {name} = {code}{nl}{}", if at > 0 { nl } else { "" }, if t[at..].starts_with(['\n', '\r']) { "" } else { nl })));
                } else {
                    // In front of the statement, which may itself be the body of an `if`.
                    let mut at = line_start(&t, spots[0].0);
                    let mut k = toks.partition_point(|x| (x.span.lo as usize) < spots[0].0);
                    let mut deep = 0;
                    while k > 0 {
                        match toks[k - 1].tok {
                            Tok::Sym(")" | "]" | "}") => deep += 1,
                            Tok::Sym("(" | "[") if deep == 0 => {}
                            Tok::Sym("{") if deep == 0 => break,
                            Tok::Sym("(" | "[" | "{") => deep -= 1,
                            _ => {}
                        }
                        k -= 1;
                        if toks[k].nl && deep == 0 && !matches!(toks[k].tok, Tok::Sym("." | "?." | "?:" | "&&" | "||" | "+" | ")" | "]")) && !matches!(toks.get(k.wrapping_sub(1)).map(|x| &x.tok), Some(Tok::Sym("(" | "[" | "," | "=" | "+" | "&&" | "||" | "->" | "."))) {
                            break;
                        }
                    }
                    let first = toks[k].span.lo as usize;
                    if toks[k].nl || k == 0 { at = line_start(&t, first) }
                    let pad = indent_at(&t, first);
                    if t.get(at..first).is_some_and(|x| x.trim().is_empty()) {
                        edits.push(ed(at, at, format!("{pad}val {name} = {code}{nl}")));
                    } else {
                        edits.push(ed(first, first, format!("val {name} = {code}; ")));
                    }
                }
                self.done(edits, json!({ "name": name, "count": count, "type": ty }))
            }
            "fun" => self.extract_fun(rel, &f, &toks, lo, hi, a["name"].as_str().unwrap_or("newFunction")),
            "inline" => {
                let Some((_, s)) = f.at(1, lo as u32) else { return Err("Put the cursor on a name first.".into()) };
                let def = f.def(&s).filter(|d| d.file == 1).ok_or("This was not made in this file.")?;
                let Some((name, _, uses)) = self.uses_of(rel, def.lo as usize)? else { return Err("Nothing uses this.".into()) };
                if uses.iter().filter(|u| !u.3).count() == 0 {
                    return Err(format!("Nothing uses `{name}`."));
                }
                let k = toks.iter().position(|x| x.span.lo == def.lo).ok_or("This cannot be put in place.")?;
                let (s0, e0) = ide::extent(&t, &toks, def);
                let whole = ed(line_start(&t, s0), line_end(&t, e0), String::new());
                let wrap = |v: &str| {
                    let plain = lexer::lex(v, 1).is_ok_and(|x| { let mut d = 0; !x.iter().any(|y| { match y.tok { Tok::Sym("(" | "[" | "{") => d += 1, Tok::Sym(")" | "]" | "}") => d -= 1, _ => {} } d == 0 && matches!(y.tok, Tok::Sym("+" | "-" | "*" | "/" | "%" | "<" | ">" | "==" | "!=" | "<=" | ">=" | "&&" | "||" | "?:" | ".." | "..<") | Tok::Kw("if" | "when" | "in" | "is" | "try")) }) });
                    if plain { v.to_string() } else { format!("({v})") }
                };
                let mut edits = vec![];
                match &s {
                    Sym::Local(_) | Sym::Global(_) => {
                        // Not a loop's name, a parameter, or a part of `val (a, b)`.
                        let own = k > 0 && matches!(toks[k - 1].tok, Tok::Kw("val" | "var"));
                        let eq = toks[k..].iter().position(|x| x.tok == Tok::Sym("=")).map(|i| i + k).filter(|i| own && toks[*i].span.hi as usize <= e0).ok_or("This has no value of its own.")?;
                        let v = t[toks[eq].span.hi as usize..e0].trim();
                        if matches!(&s, Sym::Local(l) if f.mutated.contains(l)) {
                            return Err(format!("`{name}` changes later, so its value cannot be put in place."));
                        }
                        for (p, a, b, decl) in &uses {
                            if *decl { continue; }
                            let text = self.now(p)?;
                            // `"$name"` becomes `"${value}"`.
                            let templ = text[..*a].ends_with('$');
                            edits.push(Edit { path: p.clone(), lo: *a, hi: *b, text: if templ { if is_name(v) { v.into() } else { format!("{{{v}}}") } } else { wrap(v) } });
                        }
                    }
                    Sym::Fn(i) => {
                        let d = &f.p().fns[*i];
                        let (_, _, close) = args_after(&toks, def.lo).ok_or("This cannot be put in place.")?;
                        let c = toks.iter().position(|x| x.span.lo as usize == close).unwrap();
                        let b = toks[c..].iter().position(|x| matches!(x.tok, Tok::Sym("=" | "{"))).map(|b| b + c).filter(|b| toks[*b].span.hi as usize <= e0).ok_or("This function has no body.")?;
                        let mut body = t[toks[b].span.hi as usize..e0].trim().to_string();
                        let mut from = toks[b].span.hi as usize + (t[toks[b].span.hi as usize..].len() - t[toks[b].span.hi as usize..].trim_start().len());
                        if toks[b].tok == Tok::Sym("{") {
                            body = body.trim_end_matches('}').trim().to_string();
                            if let Some(r) = body.strip_prefix("return ") {
                                from += 7;
                                body = r.trim().into();
                            }
                            if body.contains('\n') || body.starts_with("val ") || body.starts_with("var ") {
                                return Err("Only functions with a single line can be put in place.".into());
                            }
                        }
                        if d.name.starts_with("main") || matches!(d.owner, Owner::Iface(_)) {
                            return Err("This function cannot be put in place.".into());
                        }
                        // Where the body mentions each parameter.
                        let names = f.names(1);
                        let mut holes: Vec<(usize, usize, usize)> = vec![];
                        for (at, x) in &names {
                            if at.lo as usize >= from && (at.hi as usize) <= from + body.len() {
                                if let Some(pd) = f.def(x) {
                                    if let Some(j) = d.params.iter().position(|q| q.span == pd) {
                                        holes.push((at.lo as usize - from, at.hi as usize - from, j));
                                    }
                                }
                            }
                        }
                        for (p, a, _, decl) in &uses {
                            if *decl { continue; }
                            let text = self.now(p)?;
                            let tk = lexer::lex(&text, 1).map_err(|d| d.msg)?;
                            let (args, _, close) = args_after(&tk, *a as u32).ok_or("It is also used without being called.")?;
                            if args.len() != d.params.len() {
                                return Err("Some calls leave out parameters.".into());
                            }
                            let mut v = body.clone();
                            for (x, y, j) in holes.iter().rev() {
                                let mut arg = text[args[*j].0..args[*j].1].trim_start_matches("mut ").trim_start_matches("mutate ").trim_start_matches("own ").to_string();
                                if let Some(r) = arg.strip_prefix(&format!("{} = ", d.params[*j].name)) { arg = r.into() }
                                let templ = v[..*x].ends_with('$');
                                v.replace_range(*x..*y, &if templ { if is_name(&arg) { arg } else { format!("{{{arg}}}") } } else { wrap(&arg) });
                            }
                            // `dog.bark()` speaks of `dog` inside.
                            let mut start = *a;
                            if text[..*a].ends_with('.') {
                                return Err("Functions called on an object cannot be put in place yet; move the code by hand.".into());
                            }
                            start = start.min(*a);
                            edits.push(Edit { path: p.clone(), lo: start, hi: close + 1, text: wrap(&v) });
                        }
                    }
                    _ => return Err("Only values and functions can be put in place.".into()),
                }
                edits.push(whole);
                self.done(edits, json!({ "name": name }))
            }
            "safeDelete" => {
                let Some((_, s)) = f.at(1, lo as u32) else { return Err("Put the cursor on a name first.".into()) };
                let def = f.def(&s).filter(|d| d.file == 1).ok_or("This was not made in this file.")?;
                let uses = self.uses_of(rel, def.lo as usize)?.map_or(vec![], |x| x.2);
                let left: Vec<Value> = uses.iter().filter(|u| !u.3).map(|u| { let t = self.now(&u.0).unwrap_or_default(); let l = Lines::new(&t); let p = l.pos(u.1); json!({ "path": u.0, "line": p.0, "from": p.1, "to": p.1 + u.2 - u.1, "text": l.line(p.0) }) }).collect();
                let (s0, e0) = match s {
                    Sym::Local(_) | Sym::Param(..) if f.p().locals.iter().any(|x| x.span == def && x.kind == LocalKind::Param) => {
                        return Err("Use “Change signature” to remove a parameter.".into());
                    }
                    _ => ide::extent(&t, &toks, def),
                };
                // The explanation above it goes too.
                let mut start = line_start(&t, s0);
                while start > 0 && t[line_start(&t, start - 1)..start].trim_start().starts_with("//") { start = line_start(&t, start - 1) }
                let mut end = line_end(&t, e0);
                if t[..start].ends_with(&format!("{nl}{nl}")) && t[end..].starts_with(nl) { end += nl.len() }
                let edits = vec![ed(start, end, String::new())];
                Ok(json!({ "edits": self.edits_json(&edits)?, "uses": left, "name": f.name(&s) }))
            }
            "signatureOf" => {
                let s = f.at(1, lo as u32).map(|x| x.1).filter(|s| matches!(s, Sym::Fn(_) | Sym::Adt(_)) && f.def(s).is_some()).or_else(|| self.around(&f, lo)).ok_or("Put the cursor on a function first.")?;
                let def = f.def(&s).unwrap();
                let text = &f.file(def.file).text;
                let tk = lexer::lex(text, 1).map_err(|d| d.msg)?;
                let (args, _, _) = args_after(&tk, def.lo).ok_or("This has no parameters.")?;
                let ps: Vec<Value> = args.iter().map(|(a, b)| split_param(&text[*a..*b])).collect();
                let l = Lines::new(text);
                let p = l.pos(def.lo as usize);
                Ok(json!({ "name": f.name(&s), "params": ps, "path": self.rel_of(&f, def.file), "line": p.0, "col": p.1, "class": matches!(s, Sym::Adt(_)) }))
            }
            "signature" => {
                let Some((_, s)) = f.at(1, lo as u32) else { return Err("Put the cursor on a function first.".into()) };
                let def = f.def(&s).filter(|d| !self.rel_of(&f, d.file).starts_with(crate::lang::OWN_AT)).ok_or("This is built in.")?;
                let new = a["params"].as_array().ok_or("missing `params`")?;
                let uses = self.uses_of(rel, lo)?.map_or(vec![], |x| x.2);
                let old = args_after(&toks, def.lo).ok_or("This has no parameters.")?.0.len();
                let mut edits = vec![];
                let owned: Vec<Value> = args_after(&toks, def.lo).unwrap().0.iter().map(|(a, b)| split_param(&t[*a..*b])).collect();
                for (p, a0, _, decl) in &uses {
                    let text = self.now(p)?;
                    let tk = lexer::lex(&text, 1).map_err(|d| d.msg)?;
                    let Some((args, open, close)) = args_after(&tk, *a0 as u32) else { continue };
                    let is_decl = *decl || tk.iter().position(|x| x.span.lo as usize == *a0).is_some_and(|i| i > 0 && matches!(tk[i - 1].tok, Tok::Kw("fun" | "class")));
                    let mut parts: Vec<String> = vec![];
                    for q in new {
                        let from = q["old"].as_u64().map(|x| x as usize);
                        let (name, ty) = (q["name"].as_str().unwrap_or("x"), q["type"].as_str().unwrap_or("Int"));
                        if is_decl {
                            let words = q["words"].as_str().unwrap_or("");
                            let d = q["default"].as_str().unwrap_or("");
                            parts.push(format!("{}{name}: {ty}{}", if words.is_empty() { String::new() } else { format!("{words} ") }, if d.is_empty() { String::new() } else { format!(" = {d}") }));
                            continue;
                        }
                        let named = |x: &str| owned.iter().position(|o| x.strip_prefix(o["name"].as_str().unwrap()).is_some_and(|r| r.trim_start().starts_with('=') && !r.trim_start().starts_with("==")));
                        let given = from.and_then(|i| args.iter().find(|a| named(&text[a.0..a.1]) == Some(i)).or_else(|| args.get(i).filter(|a| named(&text[a.0..a.1]).is_none())));
                        match given {
                            Some(x) => {
                                let mut v = text[x.0..x.1].to_string();
                                if let Some(i) = named(&v) {
                                    let on = owned[i]["name"].as_str().unwrap();
                                    v = format!("{name}{}", &v[on.len()..]);
                                }
                                parts.push(v);
                            }
                            // Left out before: stays left out when there is a default.
                            None if from.is_none() && q["default"].as_str().unwrap_or("").is_empty() => parts.push(q["value"].as_str().filter(|v| !v.is_empty()).map_or_else(|| start_value(ty), String::from)),
                            None => {}
                        }
                    }
                    edits.push(Edit { path: p.clone(), lo: open, hi: close, text: parts.join(", ") });
                }
                // The new names inside of the function itself.
                for q in new {
                    let (Some(i), Some(name)) = (q["old"].as_u64().map(|x| x as usize), q["name"].as_str()) else { continue };
                    if i >= old || owned[i]["name"] == name { continue }
                    let (args, _, _) = args_after(&toks, def.lo).unwrap();
                    let at = args[i].0 + t[args[i].0..args[i].1].find(owned[i]["name"].as_str().unwrap()).unwrap_or(0);
                    for (p, a, b, _) in self.uses_of(rel, at)?.map_or(vec![], |x| x.2) {
                        let covered = edits.iter().any(|e| e.path == p && e.lo <= a && b <= e.hi);
                        if !covered { edits.push(Edit { path: p, lo: a, hi: b, text: name.into() }) }
                    }
                }
                self.done(edits, json!({}))
            }
            "move" => {
                let to = text(a, "to")?;
                let Some((_, s)) = f.at(1, lo as u32).filter(|x| f.def(&x.1).is_some_and(|d| d.file == 1)).or_else(|| self.around(&f, lo).map(|s| (Span::default(), s))) else { return Err("Put the cursor on a class or function first.".into()) };
                let def = f.def(&s).unwrap();
                let name = f.name(&s);
                let top = f.modules.iter().any(|m| m.0 == 1 && m.1.items.iter().any(|n| n.at.lo == def.lo));
                if !top || name == "main" { return Err("Only classes, functions and constants outside of everything can move.".into()) }
                if to == rel { return Err("It is in that file already.".into()) }
                let (s0, e0) = ide::extent(&t, &toks, def);
                let mut start = line_start(&t, s0);
                while start > 0 && t[line_start(&t, start - 1)..start].trim_start().starts_with("//") { start = line_start(&t, start - 1) }
                let mut end = line_end(&t, e0);
                while t[end..].starts_with(nl) && t[..start].ends_with(&format!("{nl}{nl}")) { end += nl.len() }
                let code = t[start..e0].to_string();
                let there = self.now(to).unwrap_or_default();
                let mut edits = vec![ed(start, end, String::new())];
                let base = there.trim_end().len();
                edits.push(Edit { path: to.into(), lo: base, hi: there.len(), text: format!("{}{code}{nl}", if base == 0 { String::new() } else { format!("{nl}{nl}") }) });
                // Who used it needs the new file now.
                for p in self.uses_of(rel, def.lo as usize)?.map_or(vec![], |x| x.2).iter().filter(|u| !(u.0 == rel && u.1 >= start && u.2 <= end)).map(|u| u.0.clone()).collect::<std::collections::BTreeSet<_>>() {
                    let text = self.now(&p)?;
                    if p != to && !text.lines().any(|l| l.trim() == format!("import {}", self.import_name(&p, to))) {
                        edits.push(self.import_edit(&p, &text, to));
                    }
                }
                // And what it uses itself has to be imported over there.
                let mut need: std::collections::BTreeSet<String> = Default::default();
                for (at, x) in f.names(1).iter().filter(|x| x.0.lo as usize >= start && x.0.hi as usize <= e0) {
                    let _ = at;
                    if let Some(d) = f.def(x).filter(|d| d.file != 1 || (d.lo as usize) < start || d.lo as usize > e0) { need.insert(self.rel_of(&f, d.file)); }
                }
                for p in need.iter().filter(|p| *p != to) {
                    if !there.lines().any(|l| l.trim() == format!("import {}", self.import_name(to, p))) {
                        let e = self.import_edit(to, &there, p);
                        if there.trim().is_empty() { edits[1].text = format!("{}{}", e.text, edits[1].text) } else { edits.push(e) }
                    }
                }
                self.done(edits, json!({ "name": name }))
            }
            x => Err(format!("unknown change `{x}`")),
        }
    }
    fn done(&self, edits: Vec<Edit>, mut more: Value) -> Res<Value> {
        more["warn"] = json!(self.trouble(&edits)?);
        more["edits"] = self.edits_json(&edits)?;
        Ok(more)
    }

    /// Whole lines become a function of their own.
    fn extract_fun(&self, rel: &str, f: &Front, toks: &[Token], lo: usize, hi: usize, name: &str) -> Res<Value> {
        let t = &f.file(1).text;
        let nl = if t.contains("\r\n") { "\r\n" } else { "\n" };
        let (mut lo, mut hi) = (lo, hi);
        while lo < hi && t[lo..].starts_with(char::is_whitespace) { lo += 1 }
        while hi > lo && t[..hi].ends_with(char::is_whitespace) { hi -= 1 }
        if lo == hi {
            return Err("Select the lines that should become a function.".into());
        }
        let inside = |s: &Span| s.file == 1 && s.lo as usize >= lo && s.hi as usize <= hi;
        let Some(around) = self.around(f, lo) else { return Err("Select code inside a function.".into()) };
        let host = f.def(&around).unwrap();
        let (hs, he) = ide::extent(t, toks, host);
        let names = f.names(1);
        let value = self.picked(f, lo, hi).filter(|x| x.0 == lo && x.1 == hi && !t[lo..hi].contains('\n') && x.2 != "Unit" && x.2 != "_");
        for x in toks.iter().filter(|x| inside(&x.span)) {
            if matches!(x.tok, Tok::Kw("return")) {
                return Err("The selected code has a `return`, which would then only leave the new function.".into());
            }
        }
        // What it needs from outside, in the order it is mentioned.
        let mut need: Vec<usize> = vec![];
        let mut makes: Vec<usize> = vec![];
        let mut object = false;
        for (at, s) in &names {
            match s {
                Sym::Local(l) if inside(at) => {
                    let v = &f.p().locals[*l];
                    if v.kind == LocalKind::This { object = true } else if inside(&v.span) { if v.span == *at { makes.push(*l) } } else if !need.contains(l) { need.push(*l) }
                }
                Sym::Field(..) | Sym::Fn(_) if inside(at) && !t[..at.lo as usize].ends_with('.') => {
                    if matches!(s, Sym::Field(..)) || matches!(s, Sym::Fn(i) if matches!(f.p().fns[*i].owner, Owner::Adt(_)) && !f.p().fns[*i].is_static) { object = true }
                }
                _ => {}
            }
        }
        let later: Vec<usize> = makes.iter().copied().filter(|l| names.iter().any(|(at, s)| *s == Sym::Local(*l) && at.lo as usize >= hi)).collect();
        let host_owner = if let Sym::Fn(i) = around { f.p().fns[i].owner } else { Owner::None };
        let member = matches!(host_owner, Owner::Adt(_)) && object;
        let body = &t[lo..hi];
        let ty = |l: &usize| f.show(&f.p().locals[*l].ty);
        let (ret, tail) = match (&value, &later[..]) {
            (Some(v), _) => (Some(v.2.clone()), None),
            (_, []) => (None, None),
            (_, [one]) => (Some(ty(one)), Some(f.p().locals[*one].name.clone())),
            (_, many) => (Some(format!("({})", many.iter().map(ty).collect::<Vec<_>>().join(", "))), Some(format!("({})", many.iter().map(|l| f.p().locals[*l].name.clone()).collect::<Vec<_>>().join(", ")))),
        };
        let pad = if member { indent_at(t, hs) } else { String::new() };
        let old_pad = indent_at(t, lo);
        let base = Self::errors(f);
        // Read-only first; then what has to change or be kept, until the compiler agrees.
        let mut modes: Vec<&str> = vec![""; need.len()];
        let mut mode = if member { vec!["", "mutate "] } else { vec![""] };
        let mut last: Vec<Edit> = vec![];
        let mut good = false;
        'all: for fm in mode.drain(..) {
            modes.iter_mut().for_each(|m| *m = "");
            for _ in 0..=need.len() * 2 {
                let make = |modes: &[&str]| {
                    let ps: Vec<String> = need.iter().zip(modes).map(|(l, m)| format!("{m}{}: {}", f.p().locals[*l].name, ty(l))).collect();
                    let args: Vec<String> = need.iter().zip(modes).map(|(l, m)| format!("{m}{}", f.p().locals[*l].name)).collect();
                    let r = ret.as_ref().map_or(String::new(), |r| format!(": {r}"));
                    let fails = toks.iter().any(|x| inside(&x.span) && x.tok == Tok::Kw("throw"));
                    let throws = match around { Sym::Fn(i) if fails || body.contains("try ") => f.p().fns[i].throws.as_ref().map_or(String::new(), |t| format!(" throws {}", f.show(t))), _ => String::new() };
                    let code = if value.is_some() {
                        format!("{pad}{fm}function {name}({}){r}{throws} = {body}", ps.join(", "))
                    } else {
                        let lines: Vec<String> = body.lines().enumerate().map(|(i, l)| { let l = if i == 0 { l } else { l.strip_prefix(old_pad.as_str()).unwrap_or(l.trim_start()) }; if l.trim().is_empty() { String::new() } else { format!("{pad}    {}", l.trim_end()) } }).collect();
                        let tail = tail.as_ref().map_or(String::new(), |x| format!("{pad}    return {x}{nl}"));
                        format!("{pad}{fm}function {name}({}){r}{throws} {{{nl}{}{nl}{tail}{pad}}}", ps.join(", "), lines.join(nl))
                    };
                    let tr = if throws.is_empty() { "" } else { "try " };
                    let call = match &tail {
                        Some(x) => format!("{} {x} = {tr}{name}({})", if later.iter().any(|l| f.mutated.contains(l)) { "var" } else { "val" }, args.join(", ")),
                        None => format!("{tr}{name}({})", args.join(", ")),
                    };
                    vec![Edit { path: rel.into(), lo, hi, text: call }, Edit { path: rel.into(), lo: he, hi: he, text: format!("{nl}{nl}{code}") }]
                };
                let e = make(&modes);
                let g = self.after(rel, &e)?;
                last = e;
                if Self::errors(&g) <= base {
                    good = true;
                    break 'all;
                }
                // Which parameter is it about?
                let mut moved = false;
                for d in g.diags.iter().filter(|d| d.sev == Severity::Error) {
                    for (i, l) in need.iter().enumerate() {
                        let n = &f.p().locals[*l].name;
                        if d.msg.contains(&format!("`{n}`")) || d.msg.contains(&format!("`{n}.")) || d.msg.contains(&format!("`{n}[")) {
                            let next = match (d.code, modes[i]) { ("not-changeable", "") => "mutate ", ("borrowed" | "needs-own" | "use-after-move", "") => "own ", _ => continue };
                            modes[i] = next;
                            moved = true;
                        }
                    }
                    if moved { break }
                }
                if !moved { break }
            }
        }
        let mut r = self.done(last, json!({ "name": name }))?;
        if good { r["warn"] = json!([]) }
        Ok(r)
    }

    // ---- writing usual parts ----
    fn generate(&self, a: &Value) -> Res<Value> {
        let rel = text(a, "path")?;
        let f = self.look(rel)?;
        let t = f.file(1).text.clone();
        let nl = if t.contains("\r\n") { "\r\n" } else { "\n" };
        let l = Lines::new(&t);
        let at = l.byte(a["line"].as_u64().unwrap_or(1) as usize, a["col"].as_u64().unwrap_or(1) as usize);
        let toks = lexer::lex(&t, 1).unwrap_or_default();
        let ad = self.class_at(&f, at);
        let p = f.p();
        if let (Some(names), Some(a)) = (a["override"].as_array(), ad) {
            let want: Vec<&str> = names.iter().filter_map(|n| n.as_str()).collect();
            let e = self.write_stubs(rel, &f, &toks, a, &|s| want.contains(&s.id.as_str())).ok_or("Pick a function first.")?;
            return Ok(json!({ "edits": self.edits_json(&[e])? }));
        }
        let mut out: Vec<Value> = vec![];
        let mut stubs: Vec<Value> = vec![];
        if let Some(a) = ad {
            let d = &p.adts[a];
            stubs = self.stubs(&f, a).iter().map(|s| json!({ "id": s.id, "name": s.name, "head": s.head, "needed": s.needed, "from": s.from })).collect();
            let (s, e) = ide::extent(&t, &toks, d.span);
            let pad = indent_at(&t, s) + "    ";
            let has = |n: &str| d.methods.iter().any(|m| f.name(&Sym::Fn(*m)) == n);
            let fields: Vec<&xoco::hir::FieldDef> = if d.is_enum { vec![] } else { d.variants[0].fields.iter().filter(|x| !x.name.starts_with('$')).collect() };
            let out = std::cell::RefCell::new(&mut out);
            let put = |title: String, code: String| -> Res<()> {
                let e = self.into_class(rel, &t, s, e, &format!("{}{nl}", code.lines().map(|l| if l.is_empty() { String::new() } else { format!("{pad}{l}") }).collect::<Vec<_>>().join(nl)));
                if Self::errors(&self.after(rel, std::slice::from_ref(&e))?) <= Self::errors(&f) {
                    out.borrow_mut().push(json!({ "title": title, "edits": self.edits_json(&[e])? }));
                }
                Ok(())
            };
            if !fields.is_empty() && !has("toString") {
                put("`toString` with all values".into(), format!("function toString(): String = \"{}({})\"", d.name, fields.iter().map(|x| format!("{}=${}", x.name, x.name)).collect::<Vec<_>>().join(", ")))?;
            }
            if !has("compareTo") && !d.is_enum {
                for x in fields.iter().filter(|x| matches!(x.ty, Ty::Int | Ty::Float | Ty::Str)).take(4) {
                    put(format!("Order by `{}` (`compareTo`)", x.name), format!("function compareTo(other: {}): Int {{\n    if ({0} == other.{0}) return 0\n    return if ({0} < other.{0}) -1 else 1\n}}", d.name).replace("{0}", &x.name))?;
                }
            }
            for x in fields.iter().filter(|x| x.mutable && x.from == a) {
                let cap = { let mut c = x.name.chars(); c.next().unwrap().to_uppercase().collect::<String>() + c.as_str() };
                if !has(&format!("change{cap}")) {
                    put(format!("A function that changes `{}`", x.name), format!("mutate function change{cap}(value: {}) {{\n    {} = value\n}}", f.show(&x.ty), x.name))?;
                }
            }
            if !d.data && !d.is_enum && !d.is_abstract && !d.object && d.parent.is_none() && !p.extended(a) {
                if let Some(w) = decl_words(&toks, d.span.lo) {
                    let e = Edit { path: rel.into(), lo: toks[w].span.lo as usize, hi: toks[w].span.lo as usize, text: "data ".into() };
                    if Self::errors(&self.after(rel, std::slice::from_ref(&e))?) <= Self::errors(&f) {
                        out.borrow_mut().push(json!({ "title": "Make it a `data class` (equality and `copy`)", "edits": self.edits_json(&[e])? }));
                    }
                }
            }
            if !d.is_enum && !d.object {
                put("A block that runs for every new object (`init`)".into(), "init {\n    \n}".into())?;
            }
        }
        // A test for the function or class here.
        if let Some(s) = self.around(&f, at) {
            let n = f.name(&s);
            if n != "main" {
                let call = match &s {
                    Sym::Fn(i) if p.fns[*i].owner == Owner::None => Some(format!("{n}({})", p.fns[*i].params.iter().map(|x| start_value(&f.show(&x.ty))).collect::<Vec<_>>().join(", "))),
                    _ => None,
                };
                let body = call.map_or("assert(true)".into(), |c| format!("assert({c} == {})", match &s { Sym::Fn(i) => p.fns[*i].ret.as_ref().map(|r| start_value(&f.show(r))).filter(|v| !v.is_empty()).unwrap_or("true".into()), _ => "true".into() }));
                let end = t.trim_end().len();
                let e = Edit { path: rel.into(), lo: end, hi: t.len(), text: format!("{nl}{nl}test \"{n} works\" {{{nl}    {body}{nl}}}{nl}") };
                out.push(json!({ "title": format!("A test for `{n}`"), "edits": self.edits_json(&[e])? }));
            }
            let def = f.def(&s).unwrap();
            let (lo, _) = ide::extent(&t, &toks, def);
            if ide::doc_above(&t, def.lo as usize).is_empty() {
                let e = Edit { path: rel.into(), lo: line_start(&t, lo), hi: line_start(&t, lo), text: format!("{}// What `{n}` is for.{nl}", indent_at(&t, lo)) };
                out.push(json!({ "title": format!("An explanation above `{n}`"), "edits": self.edits_json(&[e])? }));
            }
        }
        Ok(json!({ "class": ad.map(|a| p.adts[a].name.clone()), "stubs": stubs, "parts": out }))
    }

    /// Imports in order, without the ones that nothing uses.
    fn imports(&self, a: &Value) -> Res<Value> {
        let rel = text(a, "path")?;
        let f = self.look(rel)?;
        let t = &f.file(1).text;
        let nl = if t.contains("\r\n") { "\r\n" } else { "\n" };
        let idle: Vec<Span> = self.extra_problems(&f).iter().filter(|d| d.msg.starts_with("nothing from")).map(|d| d.span).collect();
        let Some((_, o)) = f.modules.iter().find(|m| m.0 == 1).filter(|m| !m.1.imports.is_empty()) else { return Ok(json!({ "edits": [] })) };
        let mut keep: Vec<&str> = o.imports.iter().filter(|i| !idle.contains(&i.1)).map(|i| i.0.as_str()).collect();
        keep.sort();
        keep.dedup();
        let lo = line_start(t, o.imports[0].1.lo as usize);
        let hi = line_end(t, o.imports.last().unwrap().1.hi as usize);
        // Something else stands between them: leave it alone.
        if t[lo..hi].lines().any(|l| !l.trim().is_empty() && !l.starts_with("import ")) {
            return Ok(json!({ "edits": [] }));
        }
        let mut new: String = keep.iter().map(|k| format!("import {k}{nl}")).collect();
        let mut end = hi;
        if keep.is_empty() {
            while t[end..].starts_with(nl) { end += nl.len() }
        } else if t[hi..].is_empty() { new = new.trim_end().into() }
        let e = Edit { path: rel.into(), lo, hi: end, text: new };
        if t[lo..end] == e.text { return Ok(json!({ "edits": [] })) }
        Ok(json!({ "edits": self.edits_json(&[e])?, "removed": idle.len() }))
    }

    pub fn change(self: &Arc<Self>, name: &str, a: &Value) -> Option<Res<Value>> {
        Some(match name {
            "fixes" => self.fixes(a),
            "rename" => self.rename(a),
            "refactor" => self.refactor(a),
            "generate" => self.generate(a),
            "imports" => self.imports(a),
            "format" => (|| {
                let t = match a["code"].as_str() { Some(c) => c.to_string(), None => self.now(text(a, "path")?)? };
                let new = xoco::format::format_with(&t, a["width"].as_u64().unwrap_or(4) as usize);
                let bad = lexer::lex(&t, 1).is_err();
                Ok(json!({ "text": new, "same": new == t, "broken": bad }))
            })(),
            _ => return None,
        })
    }
}

/// The first word of a declaration, such as `private` or `fun`.
fn decl_words(toks: &[Token], name_lo: u32) -> Option<usize> {
    let i = toks.iter().position(|t| t.span.lo == name_lo)?;
    (0..=i).rev().find(|j| *j == 0 || toks[*j].nl || matches!(toks[*j - 1].tok, Tok::Sym("{" | "}" | ";")))
}

fn split_param(s: &str) -> Value {
    let (head, default) = match s.split_once('=') { Some((h, d)) => (h.trim(), d.trim()), None => (s.trim(), "") };
    let (left, ty) = head.split_once(':').map_or((head, ""), |x| (x.0.trim(), x.1.trim()));
    let (words, name) = left.rsplit_once(' ').unwrap_or(("", left));
    json!({ "words": words, "name": name, "type": ty, "default": default })
}

fn negate(c: &str) -> String {
    let c = c.trim();
    let toks = lexer::lex(c, 1).unwrap_or_default();
    if let Some(r) = c.strip_prefix('!').filter(|_| toks.len() <= 6 && !toks.iter().any(|t| matches!(t.tok, Tok::Sym("&&" | "||")))) {
        return r.trim_start_matches('(').trim_end_matches(')').to_string() + if r.ends_with("()") { "()" } else { "" };
    }
    let mut deep = 0;
    let ops: Vec<&Token> = toks.iter().filter(|t| { match t.tok { Tok::Sym("(" | "[" | "{") => deep += 1, Tok::Sym(")" | "]" | "}") => deep -= 1, _ => {} } deep == 0 && matches!(t.tok, Tok::Sym("==" | "!=" | "<" | ">" | "<=" | ">=" | "&&" | "||")) }).collect();
    if let [o] = ops[..] {
        let new = match o.tok { Tok::Sym("==") => "!=", Tok::Sym("!=") => "==", Tok::Sym("<") => ">=", Tok::Sym(">") => "<=", Tok::Sym("<=") => ">", Tok::Sym(">=") => "<", _ => "" };
        if !new.is_empty() {
            return format!("{}{new}{}", &c[..o.span.lo as usize], &c[o.span.hi as usize..]);
        }
    }
    if ops.is_empty() && !c.contains(' ') { format!("!{c}") } else { format!("!({c})") }
}

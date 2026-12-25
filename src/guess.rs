//! The grey suggestion for the rest of a line. Every guess is checked by the
//! compiler first, so what is shown always fits.
use crate::app::Hold;
use crate::app::{App, Res};
use crate::lang::{Lines, wordy};
use std::collections::HashMap;
use xoco::ide::Offer;

/// `dogs` -> `dog`, `boxes` -> `box`, `cities` -> `city`
pub fn one_of(n: &str) -> String {
    let n = n.rsplit('.').next().unwrap();
    let cut = |k: usize| n[..n.len() - k].to_string();
    match n {
        "children" => "child".into(),
        "people" => "person".into(),
        _ if n.ends_with("ies") && n.len() > 4 => cut(3) + "y",
        _ if ["ses", "xes", "ches", "shes"].iter().any(|e| n.ends_with(e)) => cut(2),
        _ if n.ends_with('s') && !n.ends_with("ss") && n.len() > 2 => cut(1),
        _ if n.ends_with("List") => cut(4),
        _ => "item".into(),
    }
}

fn close(line: &str) -> String {
    let mut open = vec![];
    let mut text = false;
    for c in line.chars() {
        match c {
            '"' => text = !text,
            _ if text => {}
            '(' => open.push(')'),
            '[' => open.push(']'),
            ')' | ']' => drop(open.pop()),
            _ => {}
        }
    }
    open.iter().rev().collect()
}

pub fn rest(app: &App, rel: &str, t: &str, at: usize, so_far: &str) -> Res<Option<String>> {
    if so_far.len() < 2 || so_far.starts_with("//") || so_far.starts_with("import") {
        return Ok(None);
    }
    let mut tries: Vec<String> = vec![];
    // The same start was written before: in this file, or anywhere in the project.
    let mut near: Vec<(&str, usize)> = vec![];
    let here = Lines::new(t).pos(at).0;
    for (i, l) in t.lines().enumerate() {
        let l = l.trim();
        if i + 1 != here && l.len() > so_far.len() && l.starts_with(so_far) {
            near.push((l, here.abs_diff(i + 1)));
        }
    }
    near.sort_by_key(|x| x.1);
    if so_far.len() > 3 {
        tries.extend(near.iter().take(2).map(|x| x.0[so_far.len()..].to_string()));
        let habits = app.habits.hold();
        let mut old: Vec<(&String, &u32)> = habits.0.iter().filter(|(l, n)| **n > 1 && l.len() > so_far.len() && l.starts_with(so_far)).collect();
        old.sort_by_key(|x| std::cmp::Reverse(x.1));
        tries.extend(old.iter().take(1).map(|x| x.0[so_far.len()..].to_string()));
    }
    // What the compiler knows about this place.
    let start = t[..at].char_indices().rev().take_while(|(_, c)| wordy(*c)).last().map_or(at, |x| x.0);
    let typed = &t[start..at];
    let f = app.fresh(rel, Some(at), &HashMap::new())?;
    let offers = f.cx.marks.as_ref().and_then(|m| m.offers.clone()).unwrap_or_default();
    let vars: Vec<&Offer> = offers.items.iter().filter(|o| matches!(o.kind, "variable" | "parameter" | "field") && o.label != "this").collect();
    let lists: Vec<&&Offer> = vars.iter().filter(|o| ["List<", "Set<", "Map<"].iter().any(|p| o.ty.starts_with(p))).collect();
    let each = |o: &Offer| if o.ty.starts_with("Map<") { format!("(key, value) in {}) {{", o.label) } else { format!("{} in {}) {{", one_of(&o.label), o.label) };
    let used = |name: &str| so_far.contains(name);
    if so_far == "for (" {
        tries.extend(lists.iter().take(1).map(|o| each(o)));
        tries.push("i in 1..10) {".into());
    } else if let Some(v) = so_far.strip_prefix("for (").and_then(|r| r.strip_suffix(" in ")) {
        tries.extend(lists.iter().filter(|o| one_of(&o.label) == v).chain(lists.iter()).take(2).map(|o| format!("{}) {{", o.label)));
    } else if so_far.ends_with("println(") {
        tries.extend(vars.iter().take(1).map(|o| if o.ty == "String" { format!("{})", o.label) } else { format!("\"{}: ${}\")", o.label, o.label) }));
    } else if so_far == "while (" {
        tries.extend(vars.iter().find(|o| o.ty == "Int").map(|o| format!("{} > 0) {{", o.label)));
    } else if matches!(so_far, "when (" | "switch (") {
        tries.extend(vars.first().map(|o| format!("{}) {{", o.label)));
    } else if so_far == "if (" || so_far.ends_with("else if (") {
        tries.extend(vars.iter().take(3).filter_map(|o| match o.ty.as_str() {
            "Bool" => Some(format!("{}) {{", o.label)),
            x if x.ends_with('?') => Some(format!("{} != null) {{", o.label)),
            x if x.starts_with("List<") => Some(format!("{}.isEmpty()) {{", o.label)),
            _ => None,
        }));
    } else if offers.kind == "names" && offers.want.is_some() {
        // The value that fits best, with everything closed behind it.
        let mut fit: Vec<&Offer> = offers.items.iter().filter(|o| o.fits && !used(&o.label) && o.label.starts_with(typed) && !o.insert.contains('$') && o.label.len() > typed.len()).collect();
        fit.sort_by_key(|o| std::cmp::Reverse(o.score + (app.used(&o.key).min(9) as i32)));
        tries.extend(fit.iter().filter(|o| matches!(o.kind, "variable" | "parameter" | "field" | "case" | "property")).take(1).map(|o| { let r = &o.insert[typed.len()..]; format!("{r}{}", close(so_far)) }));
    } else if offers.kind == "members" && !typed.is_empty() {
        let mut fit: Vec<(u32, &Offer)> = offers.items.iter().filter(|o| o.label.starts_with(typed) && !o.insert.contains('$') && !o.safe).map(|o| (app.used(&o.key), o)).filter(|x| x.0 > 1).collect();
        fit.sort_by_key(|x| std::cmp::Reverse(x.0));
        tries.extend(fit.iter().take(1).map(|x| format!("{}{}", &x.1.insert[typed.len().min(x.1.insert.len())..], close(so_far))));
    }
    // Keep the first one that the compiler has nothing against.
    let end = t[at..].find('\n').map_or(t.len(), |i| at + i);
    let before = app.look(rel)?;
    let line = |f: &xoco::driver::Front| {
        let l = Lines::new(&f.file(1).text);
        f.diags.iter().filter(|d| d.span.file == 1 && d.sev == xoco::diag::Severity::Error && l.pos(d.span.lo as usize).0 == here).count()
    };
    let _ = before;
    let mut done = vec![];
    for g in tries {
        let g = g.trim_end().to_string();
        if g.is_empty() || done.contains(&g) || done.len() > 4 {
            continue;
        }
        let block = if g.ends_with('{') { format!("{g}\n}}") } else { g.clone() };
        let mut new = t.to_string();
        new.replace_range(at..end, &block);
        let n = app.fresh(rel, None, &HashMap::from([(rel.to_string(), new)]))?;
        if line(&n) == 0 {
            return Ok(Some(g));
        }
        done.push(g);
    }
    Ok(None)
}

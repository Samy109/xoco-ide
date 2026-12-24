//! Help for everything that is built into the language, with an example each.
use serde_json::{Map, Value, json};
use std::collections::HashMap;
use std::sync::LazyLock;

static ALL: LazyLock<HashMap<&'static str, (&'static str, &'static str)>> = LazyLock::new(|| {
    include_str!("help.txt").lines().filter_map(|l| {
        let (key, rest) = l.split_once('|')?;
        Some((key, rest.split_once('|').unwrap_or((rest, ""))))
    }).collect()
});

fn text(e: &(&str, &str)) -> String {
    if e.1.is_empty() { e.0.to_string() } else { format!("{}\n\n```xoco\n{}\n```", e.0, e.1.replace("\\n\"", "\u{1}").replace("\\n", "\n").replace('\u{1}', "\\n\"")) }
}

/// `String.map` is explained at `List.map` when it has no words of its own.
pub fn find(key: &str) -> Option<String> {
    let e = ALL.get(key).or_else(|| {
        let (_, n) = key.split_once('.')?;
        ALL.get(format!("List.{n}").as_str()).filter(|_| !key.starts_with("local.") && !key.starts_with("word.") && !key.starts_with("param.")).or_else(|| ALL.get(format!("Any.{n}").as_str()))
    })?;
    Some(text(e))
}

pub fn all() -> Value {
    let mut m = Map::new();
    for l in include_str!("help.txt").lines() {
        if let Some((k, _)) = l.split_once('|') {
            m.insert(k.into(), json!({ "text": ALL[k].0, "code": text(&ALL[k]).split_once("```xoco\n").map_or("", |x| x.1.trim_end_matches("\n```")) }));
        }
    }
    m.into()
}

//! The Xoco IDE: a window on a small local server, with the Xoco compiler inside.
#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]
mod app;
mod change;
mod debug;
mod extra;
mod files;
mod git;
mod guess;
mod help;
mod http;
mod icon;
mod lang;
mod pty;
mod run;

use crate::app::Hold;
use app::App;
use http::{Reply, Request};
use std::net::TcpListener;
use std::path::PathBuf;
use std::sync::Arc;

mod web {
    include!(concat!(env!("OUT_DIR"), "/web.rs"));
}

fn kind(path: &str) -> &'static str {
    match path.rsplit('.').next().unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "svg" => "image/svg+xml",
        "ttf" => "font/ttf",
        "png" => "image/png",
        _ => "application/octet-stream",
    }
}

fn page(path: &str) -> Reply {
    let name = if path == "/" { "index.html" } else { path.trim_start_matches('/') };
    // While working on the IDE itself, a reload of the page is enough.
    if cfg!(debug_assertions) && !name.contains("..") {
        if let Ok(data) = std::fs::read(PathBuf::from(concat!(env!("CARGO_MANIFEST_DIR"), "/web")).join(name)) {
            return Reply::Bytes(kind(name), data);
        }
    }
    match web::FILES.iter().find(|f| f.0 == name) {
        Some(f) => Reply::Bytes(kind(name), f.1.to_vec()),
        None => Reply::Error(404, "not here".into()),
    }
}

fn handle(app: &Arc<App>, r: Request) -> Reply {
    if r.path == "/events" {
        if r.query != format!("key={}", app.key) {
            return Reply::Error(403, "wrong key".into());
        }
        return Reply::Events(app.listen());
    }
    if let Some(p) = r.path.strip_prefix("/plugins/") {
        let file = files::inside(&app.home.join("plugins"), p).and_then(|f| std::fs::read(f).map_err(files::say));
        return file.map_or_else(|e| Reply::Error(404, e), |d| Reply::Bytes(kind(p), d));
    }
    let Some(name) = r.path.strip_prefix("/api/") else { return page(&r.path) };
    if r.key != app.key {
        return Reply::Error(403, "wrong key".into());
    }
    let args = serde_json::from_slice(&r.body).unwrap_or(serde_json::Value::Null);
    // A mistake in the IDE must not take the window, or the user's text, with it.
    let done = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| app.call(name, &args)));
    match done.unwrap_or_else(|_| Err(format!("Something went wrong inside the IDE ({name}). Your files are safe."))) {
        Ok(v) => Reply::Bytes("application/json", v.to_string().into_bytes()),
        Err(e) => Reply::Error(400, e),
    }
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let flag = |n: &str| args.iter().any(|a| a == n);
    let value = |n: &str| args.iter().position(|a| a == n).and_then(|i| args.get(i + 1)).cloned();
    let port: u16 = value("--port").and_then(|p| p.parse().ok()).unwrap_or(0);
    let listener = TcpListener::bind(("127.0.0.1", port)).expect("a free port");
    let port = listener.local_addr().unwrap().port();
    let used = [value("--port"), value("--home")];
    let folder = args.iter().find(|a| !a.starts_with("--") && !used.contains(&Some(a.to_string()))).map(PathBuf::from);
    let app = App::new(folder, value("--home").map(PathBuf::from));
    let url = format!("http://127.0.0.1:{port}/#{}", app.key);
    let serving = app.clone();
    let run = move || http::serve(listener, Arc::new(move |r| handle(&serving, r)));
    if flag("--no-window") {
        println!("{url}");
        return run();
    }
    std::thread::spawn(run);
    window(&url, &app);
}

enum Say {
    Title(String),
    /// The page is there, and will ask about unsaved text itself.
    Asking,
    Quit,
}

/// Where the window was last time.
#[derive(Default)]
struct Place {
    at: Option<(i32, i32, u32, u32)>,
    big: bool,
}

fn place(app: &App) -> Place {
    let v = std::fs::read(app.home.join("window.json")).ok().and_then(|t| serde_json::from_slice::<serde_json::Value>(&t).ok());
    let Some(v) = v else { return Place { at: None, big: true } };
    let n = |k: &str| v[k].as_i64().map(|n| n as i32);
    let at = (|| Some((n("x")?, n("y")?, n("w")?.max(400) as u32, n("h")?.max(300) as u32)))();
    Place { at, big: v["big"] == true }
}

fn window(url: &str, app: &Arc<App>) {
    use tao::dpi::{LogicalSize, PhysicalPosition, PhysicalSize};
    use tao::event::{Event, WindowEvent};
    use tao::event_loop::{ControlFlow, EventLoopBuilder};
    let events = EventLoopBuilder::<Say>::with_user_event().build();
    let mut place = place(app);
    let window = tao::window::WindowBuilder::new()
        .with_title("Xoco IDE")
        .with_inner_size(LogicalSize::new(1440.0, 900.0))
        .with_min_inner_size(LogicalSize::new(800.0, 500.0))
        .with_window_icon(tao::window::Icon::from_rgba(icon::draw(64), 64, 64).ok())
        .with_background_color((30, 31, 34, 255))
        .with_visible(false)
        .build(&events)
        .expect("a window");
    if let Some((x, y, w, h)) = place.at {
        // A screen can be gone since last time.
        let seen = window.available_monitors().any(|m| {
            let (p, s) = (m.position(), m.size());
            x + 80 < p.x + s.width as i32 && x + w as i32 > p.x + 80 && y >= p.y - 20 && y + 40 < p.y + s.height as i32
        });
        if seen {
            window.set_inner_size(PhysicalSize::new(w, h));
            window.set_outer_position(PhysicalPosition::new(x, y));
        }
    }
    window.set_maximized(place.big);
    window.set_visible(true);
    // Its own folder, so it shares nothing with the user's browser.
    let mut data = wry::WebContext::new(Some(app.home.join("window")));
    let home = url.split('#').next().unwrap().to_string();
    let (title, quit) = (events.create_proxy(), events.create_proxy());
    let quit = std::sync::Mutex::new(quit);
    *app.quit.hold() = Some(Box::new(move || {
        let _ = quit.hold().send_event(Say::Quit);
    }));
    let builder = wry::WebViewBuilder::new_with_web_context(&mut data)
        .with_url(url)
        .with_background_color((30, 31, 34, 255))
        .with_clipboard(true)
        .with_hotkeys_zoom(false)
        .with_document_title_changed_handler(move |t| {
            let _ = title.send_event(Say::Title(t));
        })
        // The window shows the IDE and nothing else; links open in the browser.
        .with_navigation_handler(move |to| to.starts_with(&home))
        .with_new_window_req_handler(|to, _| {
            app::open_outside(&to);
            wry::NewWindowResponse::Deny
        });
    // F5, Ctrl+F and the like belong to the IDE.
    #[cfg(windows)]
    let builder = wry::WebViewBuilderExtWindows::with_browser_accelerator_keys(builder, false);
    let view = match builder.build(&window) {
        Ok(v) => v,
        Err(_) => {
            // No WebView2 on this computer: use the normal browser.
            window.set_visible(false);
            app::open_outside(url);
            loop {
                std::thread::park();
            }
        }
    };
    let (app, proxy) = (app.clone(), events.create_proxy());
    let (mut pressed, mut asking) = (false, false);
    events.run(move |event, _, flow| {
        *flow = ControlFlow::Wait;
        let mut end = false;
        match event {
            Event::UserEvent(Say::Title(t)) => window.set_title(&t),
            Event::UserEvent(Say::Asking) => asking = true,
            Event::UserEvent(Say::Quit) => end = true,
            Event::WindowEvent { event: WindowEvent::Moved(_) | WindowEvent::Resized(_), .. } => {
                place.big = window.is_maximized();
                if !place.big && !window.is_minimized() {
                    if let Ok(p) = window.outer_position() {
                        let s = window.inner_size();
                        place.at = Some((p.x, p.y, s.width, s.height));
                    }
                }
            }
            Event::WindowEvent { event: WindowEvent::CloseRequested, .. } => {
                let proxy = proxy.clone();
                let asked = view.evaluate_script_with_callback("window.leaveIde ? (window.leaveIde(), 1) : 0", move |r| {
                    let _ = proxy.send_event(if r == "1" { Say::Asking } else { Say::Quit });
                });
                // A page that does not answer must not keep the window open.
                end = asked.is_err() || pressed && !asking;
                (pressed, asking) = (true, false);
            }
            _ => {}
        }
        if end {
            let mut v = serde_json::json!({ "big": place.big });
            if let Some((x, y, w, h)) = place.at {
                (v["x"], v["y"], v["w"], v["h"]) = (x.into(), y.into(), w.into(), h.into());
            }
            let _ = std::fs::write(app.home.join("window.json"), v.to_string());
            app.stop_all();
            *flow = ControlFlow::Exit;
        }
    });
}

//! A very small web server for the window: this computer only, and only with the key.
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::Arc;

pub struct Request {
    pub path: String,
    pub query: String,
    pub key: String,
    pub body: Vec<u8>,
}

pub enum Reply {
    Bytes(&'static str, Vec<u8>),
    Error(u16, String),
    /// Keep the line open and send whatever arrives.
    Events(std::sync::mpsc::Receiver<String>),
}

pub fn serve(listener: TcpListener, handler: Arc<dyn Fn(Request) -> Reply + Send + Sync>) {
    let port = listener.local_addr().unwrap().port();
    for stream in listener.incoming().flatten() {
        let handler = handler.clone();
        // Checking a deeply nested program needs a deep stack.
        let _ = std::thread::Builder::new().stack_size(256 << 20).spawn(move || {
            let _ = talk(stream, port, &*handler);
        });
    }
}

fn talk(stream: TcpStream, port: u16, handler: &(dyn Fn(Request) -> Reply + Send + Sync)) -> std::io::Result<()> {
    stream.set_nodelay(true)?;
    let mut out = stream.try_clone()?;
    let mut input = BufReader::new(stream);
    loop {
        let mut line = String::new();
        if input.by_ref().take(16 << 10).read_line(&mut line)? == 0 {
            return Ok(());
        }
        let mut parts = line.split_whitespace();
        let (_, target) = (parts.next(), parts.next().unwrap_or("/").to_string());
        let (mut size, mut key, mut host) = (0usize, String::new(), String::new());
        loop {
            let mut h = String::new();
            if input.by_ref().take(16 << 10).read_line(&mut h)? == 0 || h.trim().is_empty() {
                break;
            }
            let Some((name, value)) = h.split_once(':') else { continue };
            match name.to_ascii_lowercase().as_str() {
                "content-length" => size = value.trim().parse().unwrap_or(0),
                "x-xoco-key" => key = value.trim().into(),
                "host" => host = value.trim().into(),
                _ => {}
            }
        }
        // Another website must not be able to reach us through a made-up name.
        if host != format!("127.0.0.1:{port}") && host != format!("localhost:{port}") {
            return send(&mut out, 403, "text/plain", b"wrong host");
        }
        if size > 64 << 20 {
            return send(&mut out, 413, "text/plain", b"too big");
        }
        let mut body = vec![0; size];
        input.read_exact(&mut body)?;
        let (path, query) = target.split_once('?').map_or((target.clone(), String::new()), |(p, q)| (p.into(), q.into()));
        match handler(Request { path, query, key, body }) {
            Reply::Bytes(kind, data) => send(&mut out, 200, kind, &data)?,
            Reply::Error(code, text) => send(&mut out, code, "text/plain; charset=utf-8", text.as_bytes())?,
            Reply::Events(rx) => {
                out.write_all(b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-store\r\n\r\n")?;
                loop {
                    match rx.recv_timeout(std::time::Duration::from_secs(15)) {
                        Ok(e) => write!(out, "data: {e}\n\n")?,
                        Err(std::sync::mpsc::RecvTimeoutError::Timeout) => out.write_all(b": still here\n\n")?,
                        Err(_) => return Ok(()),
                    }
                    out.flush()?;
                }
            }
        }
    }
}

fn send(out: &mut TcpStream, code: u16, kind: &str, body: &[u8]) -> std::io::Result<()> {
    write!(
        out,
        "HTTP/1.1 {code} -\r\nContent-Type: {kind}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n\r\n",
        body.len()
    )?;
    out.write_all(body)?;
    out.flush()
}

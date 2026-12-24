//! Programs that run in a terminal of their own. On Windows that is a
//! pseudo console, elsewhere `script` gives a program a real terminal.
use crate::app::Hold;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::Path;

pub struct Pty {
    pub input: Box<dyn Write + Send>,
    pub output: Option<Box<dyn Read + Send>>,
    pub inner: Inner,
}

/// What to start: a program, its arguments, a folder and extra variables.
pub struct Start<'a> {
    pub program: &'a str,
    pub args: &'a [String],
    pub dir: &'a Path,
    pub env: &'a HashMap<String, String>,
    pub size: (i16, i16),
}

#[cfg(windows)]
pub use win::*;
#[cfg(windows)]
mod win {
    use super::*;
    use std::ffi::c_void;
    use std::os::windows::ffi::OsStrExt;
    use std::os::windows::io::{FromRawHandle, RawHandle};

    type Handle = *mut c_void;
    #[repr(C)]
    struct StartupInfo {
        cb: u32,
        reserved: *mut u16,
        desktop: *mut u16,
        title: *mut u16,
        numbers: [u32; 8],
        show: u16,
        reserved2: u16,
        reserved3: *mut u8,
        std: [Handle; 3],
        list: *mut c_void,
    }
    #[repr(C)]
    struct ProcessInfo {
        process: Handle,
        thread: Handle,
        pid: u32,
        tid: u32,
    }
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn CreatePipe(r: *mut Handle, w: *mut Handle, sec: *const c_void, size: u32) -> i32;
        fn CreatePseudoConsole(size: u32, input: Handle, output: Handle, flags: u32, out: *mut Handle) -> i32;
        fn ResizePseudoConsole(pc: Handle, size: u32) -> i32;
        fn ClosePseudoConsole(pc: Handle);
        fn InitializeProcThreadAttributeList(list: *mut c_void, n: u32, flags: u32, size: *mut usize) -> i32;
        fn UpdateProcThreadAttribute(list: *mut c_void, flags: u32, what: usize, value: *const c_void, size: usize, prev: *mut c_void, ret: *mut usize) -> i32;
        fn DeleteProcThreadAttributeList(list: *mut c_void);
        fn CreateProcessW(app: *const u16, line: *mut u16, pa: *const c_void, ta: *const c_void, inherit: i32, flags: u32, env: *const c_void, dir: *const u16, si: *mut StartupInfo, pi: *mut ProcessInfo) -> i32;
        fn CloseHandle(h: Handle) -> i32;
        fn WaitForSingleObject(h: Handle, ms: u32) -> u32;
        fn GetExitCodeProcess(h: Handle, code: *mut u32) -> i32;
        fn CreateJobObjectW(sec: *const c_void, name: *const u16) -> Handle;
        fn AssignProcessToJobObject(job: Handle, process: Handle) -> i32;
        fn TerminateJobObject(job: Handle, code: u32) -> i32;
        fn SetInformationJobObject(job: Handle, class: i32, info: *const c_void, size: u32) -> i32;
        fn ResumeThread(t: Handle) -> u32;
    }

    pub struct Inner {
        console: std::sync::Mutex<Option<usize>>,
        process: usize,
        job: usize,
    }

    /// One argument, the way Windows programs take a command line apart.
    pub fn quote(a: &str) -> String {
        if !a.is_empty() && !a.contains([' ', '\t', '"', '\n']) {
            return a.into();
        }
        let mut s = String::from("\"");
        let mut slashes = 0;
        for c in a.chars() {
            match c {
                '\\' => slashes += 1,
                '"' => {
                    s.push_str(&"\\".repeat(slashes + 1));
                    slashes = 0;
                }
                _ => slashes = 0,
            }
            s.push(c);
        }
        s + &"\\".repeat(slashes) + "\""
    }
    fn wide(s: &std::ffi::OsStr) -> Vec<u16> {
        s.encode_wide().chain([0]).collect()
    }
    fn err(what: &str) -> String {
        format!("{what}: {}", std::io::Error::last_os_error())
    }

    pub fn start(s: &Start) -> Result<Pty, String> {
        unsafe {
            let null = std::ptr::null_mut();
            let (mut in_r, mut in_w, mut out_r, mut out_w): (Handle, Handle, Handle, Handle) = (null, null, null, null);
            if CreatePipe(&mut in_r, &mut in_w, null, 0) == 0 || CreatePipe(&mut out_r, &mut out_w, null, 0) == 0 {
                return Err(err("cannot open a terminal"));
            }
            let size = (s.size.0.max(2) as u32) | (s.size.1.max(2) as u32) << 16;
            let mut console: Handle = null;
            let made = CreatePseudoConsole(size, in_r, out_w, 0, &mut console);
            CloseHandle(in_r);
            CloseHandle(out_w);
            if made != 0 {
                return Err("this Windows is too old for terminals inside of the IDE".into());
            }
            let mut need = 0usize;
            InitializeProcThreadAttributeList(null, 1, 0, &mut need);
            let mut list = vec![0usize; need.div_ceil(size_of::<usize>())];
            let list_p = list.as_mut_ptr() as *mut c_void;
            const PSEUDO_CONSOLE: usize = 0x20016;
            if InitializeProcThreadAttributeList(list_p, 1, 0, &mut need) == 0 || UpdateProcThreadAttribute(list_p, 0, PSEUDO_CONSOLE, console, size_of::<Handle>(), null, std::ptr::null_mut()) == 0 {
                return Err(err("cannot prepare the terminal"));
            }
            // USESTDHANDLES without handles: do not pass on those of the IDE.
            let mut si = StartupInfo { cb: size_of::<StartupInfo>() as u32, reserved: null as _, desktop: null as _, title: null as _, numbers: [0, 0, 0, 0, 0, 0, 0, 0x100], show: 0, reserved2: 0, reserved3: null as _, std: [null; 3], list: list_p };
            let mut line: Vec<u16> = wide(std::iter::once(quote(s.program)).chain(s.args.iter().map(|a| quote(a))).collect::<Vec<_>>().join(" ").as_ref());
            let mut vars: Vec<(String, String)> = std::env::vars().filter(|(k, _)| !s.env.keys().any(|e| e.eq_ignore_ascii_case(k))).collect();
            vars.extend(s.env.iter().map(|(k, v)| (k.clone(), v.clone())));
            vars.sort_by_key(|x| x.0.to_uppercase());
            let mut env: Vec<u16> = vars.iter().flat_map(|(k, v)| format!("{k}={v}\0").encode_utf16().collect::<Vec<_>>()).collect();
            env.push(0);
            let dir = wide(s.dir.as_os_str());
            let mut pi = ProcessInfo { process: null, thread: null, pid: 0, tid: 0 };
            // Extended start info, unicode variables, and stopped until it is in its job.
            let ok = CreateProcessW(std::ptr::null(), line.as_mut_ptr(), null, null, 0, 0x80000 | 0x400 | 0x4, env.as_ptr() as _, dir.as_ptr(), &mut si, &mut pi);
            let why = err(&format!("cannot start {}", s.program));
            DeleteProcThreadAttributeList(list_p);
            if ok == 0 {
                ClosePseudoConsole(console);
                CloseHandle(in_w);
                CloseHandle(out_r);
                return Err(why);
            }
            // The job ends everything the program starts, also when the IDE is gone.
            let job = CreateJobObjectW(null, std::ptr::null());
            let mut limit = [0u8; 144];
            limit[16..20].copy_from_slice(&0x2000u32.to_le_bytes());
            SetInformationJobObject(job, 9, limit.as_ptr() as _, limit.len() as u32);
            AssignProcessToJobObject(job, pi.process);
            ResumeThread(pi.thread);
            CloseHandle(pi.thread);
            Ok(Pty {
                input: Box::new(std::fs::File::from_raw_handle(in_w as RawHandle)),
                output: Some(Box::new(std::fs::File::from_raw_handle(out_r as RawHandle))),
                inner: Inner { console: std::sync::Mutex::new(Some(console as usize)), process: pi.process as usize, job: job as usize },
            })
        }
    }

    impl Inner {
        pub fn resize(&self, cols: i16, rows: i16) {
            if let Some(c) = *self.console.hold() {
                unsafe { ResizePseudoConsole(c as Handle, (cols.max(2) as u32) | (rows.max(2) as u32) << 16) };
            }
        }
        pub fn kill(&self) {
            unsafe { TerminateJobObject(self.job as Handle, 1) };
        }
        /// Wait for the end, close the terminal and tell how it went.
        pub fn wait(&self) -> i32 {
            unsafe {
                WaitForSingleObject(self.process as Handle, u32::MAX);
                let mut code = 0u32;
                GetExitCodeProcess(self.process as Handle, &mut code);
                // Closing it also sends the last output on its way.
                if let Some(c) = self.console.hold().take() {
                    ClosePseudoConsole(c as Handle);
                }
                code as i32
            }
        }
    }
    impl Drop for Inner {
        fn drop(&mut self) {
            unsafe {
                CloseHandle(self.process as Handle);
                CloseHandle(self.job as Handle);
            }
        }
    }
}

#[cfg(not(windows))]
pub use other::*;
#[cfg(not(windows))]
mod other {
    use super::*;
    use std::process::{Child, Command, Stdio};
    pub struct Inner(std::sync::Mutex<Child>);
    fn quote(a: &str) -> String {
        format!("'{}'", a.replace('\'', "'\\''"))
    }
    pub fn start(s: &Start) -> Result<Pty, String> {
        let line = std::iter::once(quote(s.program)).chain(s.args.iter().map(|a| quote(a))).collect::<Vec<_>>().join(" ");
        let mut c = Command::new("script");
        if cfg!(target_os = "macos") { c.args(["-q", "/dev/null", "sh", "-c", &line]) } else { c.args(["-qefc", &line, "/dev/null"]) };
        let mut child = c.current_dir(s.dir).envs(s.env).env("COLUMNS", s.size.0.to_string()).env("LINES", s.size.1.to_string()).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().map_err(|e| format!("cannot start {}: {e}", s.program))?;
        let (i, o) = (child.stdin.take().unwrap(), child.stdout.take().unwrap());
        Ok(Pty { input: Box::new(i), output: Some(Box::new(o)), inner: Inner(std::sync::Mutex::new(child)) })
    }
    impl Inner {
        pub fn resize(&self, _: i16, _: i16) {}
        pub fn kill(&self) {
            let _ = self.0.hold().kill();
        }
        pub fn wait(&self) -> i32 {
            loop {
                if let Ok(Some(s)) = self.0.hold().try_wait() {
                    return s.code().unwrap_or(1);
                }
                std::thread::sleep(std::time::Duration::from_millis(30));
            }
        }
    }
}

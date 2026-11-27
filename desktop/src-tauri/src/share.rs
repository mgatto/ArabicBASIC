//! The folder the installers put next to the app: `examples/` (the sample programs) and `docs/`
//! (the user guide, as HTML). The command-line program looks in the same places
//! (`ShareDirectory.java`); change the two together.
//!
//! Where it is, per installer:
//!
//! - macOS: `ArabicBASIC.app/Contents/Resources`, next to `Contents/MacOS`
//! - Windows: beside the executable
//! - Linux: `/usr/share/arabicbasic`, next to `/usr/bin`
//!
//! The environment variable `ARABICBASIC_SHARE` overrides all of them, which is also how a
//! development build (`npm run dev`) can be pointed at a staged folder.

use std::path::{Path, PathBuf};

pub const ENVIRONMENT_VARIABLE: &str = "ARABICBASIC_SHARE";

/// The places to look, best first, given where the executable is.
pub fn candidates(environment: Option<&str>, executable: Option<&Path>) -> Vec<PathBuf> {
    let mut found = Vec::new();
    if let Some(value) = environment.filter(|value| !value.trim().is_empty()) {
        found.push(PathBuf::from(value));
    }
    if let Some(directory) = executable.and_then(Path::parent) {
        found.push(directory.to_path_buf());
        found.push(directory.join("..").join("Resources"));
        found.push(directory.join("..").join("share").join("arabicbasic"));
    }
    found
}

/// A folder counts as the shared folder when it has an `examples` folder.
pub fn is_share_directory(directory: &Path) -> bool {
    directory.join("examples").is_dir()
}

pub fn locate(environment: Option<&str>, executable: Option<&Path>) -> Option<PathBuf> {
    candidates(environment, executable)
        .into_iter()
        .find(|directory| is_share_directory(directory))
}

/// The shared folder of this running app, if the installer put one there.
pub fn locate_here() -> Option<PathBuf> {
    let environment = std::env::var(ENVIRONMENT_VARIABLE).ok();
    let executable = std::env::current_exe().ok().and_then(|path| path.canonicalize().ok());
    locate(environment.as_deref(), executable.as_deref())
}

pub fn examples(share: &Path) -> PathBuf {
    share.join("examples")
}

/// The guide's first page, if the guide is there.
pub fn documentation(share: &Path) -> Option<PathBuf> {
    let index = share.join("docs").join("index.html");
    index.is_file().then_some(index)
}

/// Opens a local file in the default program, which for the guide is the web browser.
pub fn open_in_default_program(file: &Path) -> std::io::Result<()> {
    use std::process::{Command, Stdio};
    let mut command = if cfg!(target_os = "macos") {
        Command::new("open")
    } else if cfg!(target_os = "windows") {
        Command::new("explorer")
    } else {
        Command::new("xdg-open")
    };
    command
        .arg(file)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map(|_| ())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    /// A scratch folder that removes itself.
    struct Temp(PathBuf);

    impl Temp {
        fn new(name: &str) -> Self {
            let path = std::env::temp_dir().join(format!("arabicbasic-share-{name}-{}", std::process::id()));
            let _ = fs::remove_dir_all(&path);
            fs::create_dir_all(&path).unwrap();
            Temp(path)
        }
    }

    impl Drop for Temp {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn share_at(path: &Path) -> PathBuf {
        fs::create_dir_all(path.join("examples")).unwrap();
        path.to_path_buf()
    }

    #[test]
    fn beside_the_executable_on_windows() {
        let dir = Temp::new("windows");
        let share = share_at(&dir.0.join("ArabicBASIC"));

        let found = locate(None, Some(&share.join("arabicbasic-desktop.exe")));

        assert_eq!(found, Some(share));
    }

    #[test]
    fn in_contents_resources_of_the_macos_app() {
        let dir = Temp::new("macos");
        let contents = dir.0.join("ArabicBASIC.app").join("Contents");
        fs::create_dir_all(contents.join("MacOS")).unwrap();
        let resources = share_at(&contents.join("Resources"));

        let found = locate(None, Some(&contents.join("MacOS").join("arabicbasic-desktop")));

        assert_eq!(
            found.map(|p| p.canonicalize().unwrap()),
            Some(resources.canonicalize().unwrap())
        );
    }

    #[test]
    fn in_usr_share_for_the_linux_package() {
        let dir = Temp::new("linux");
        fs::create_dir_all(dir.0.join("usr").join("bin")).unwrap();
        let shared = share_at(&dir.0.join("usr").join("share").join("arabicbasic"));

        let found = locate(None, Some(&dir.0.join("usr").join("bin").join("arabicbasic-desktop")));

        assert_eq!(
            found.map(|p| p.canonicalize().unwrap()),
            Some(shared.canonicalize().unwrap())
        );
    }

    #[test]
    fn the_environment_variable_wins() {
        let dir = Temp::new("env");
        let chosen = share_at(&dir.0.join("chosen"));
        let beside = share_at(&dir.0.join("bin"));

        let found = locate(chosen.to_str(), Some(&beside.join("app")));

        assert_eq!(found, Some(chosen));
    }

    #[test]
    fn nothing_is_found_when_nothing_was_installed() {
        let dir = Temp::new("none");

        assert_eq!(locate(None, Some(&dir.0.join("app"))), None);
        assert_eq!(locate(None, None), None);
        assert_eq!(locate(Some("  "), None), None);
    }

    #[test]
    fn the_guide_is_only_there_when_its_first_page_is() {
        let dir = Temp::new("docs");
        let share = share_at(&dir.0);
        assert_eq!(documentation(&share), None);

        fs::create_dir_all(share.join("docs")).unwrap();
        fs::write(share.join("docs").join("index.html"), "<html>").unwrap();

        assert_eq!(documentation(&share), Some(share.join("docs").join("index.html")));
    }
}

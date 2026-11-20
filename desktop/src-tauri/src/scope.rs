//! What the web view may read and write. It never gets a path of its own choosing: the user grants
//! access by picking a folder or a file in a native dialog, and every later request is checked
//! against those grants.

use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;

/// The largest file the editor will open.
pub const MAX_FILE_BYTES: u64 = 10 * 1024 * 1024;

#[derive(Default)]
struct Grants {
    folders: Vec<PathBuf>,
    files: Vec<PathBuf>,
}

/// The folders and files the user has granted, shared by all commands.
#[derive(Default)]
pub struct Scope {
    grants: Mutex<Grants>,
}

/// Resolves `path` as far as it exists: a file that is about to be created has no canonical form
/// yet, so its folder is resolved and the name added back. Symbolic links are followed, so a link
/// inside a granted folder that leads out of it does not pass.
fn resolve(path: &Path) -> Option<PathBuf> {
    if path.components().any(|part| part == Component::ParentDir) {
        return None;
    }
    if let Ok(real) = path.canonicalize() {
        return Some(real);
    }
    let name = path.file_name()?;
    let parent = path.parent()?;
    let mut real = parent.canonicalize().ok()?;
    real.push(name);
    Some(real)
}

impl Scope {
    pub fn new() -> Self {
        Self::default()
    }

    /// The user picked a folder: it is now the only granted folder.
    pub fn grant_folder(&self, folder: &Path) -> Option<PathBuf> {
        let real = folder.canonicalize().ok()?;
        if !real.is_dir() {
            return None;
        }
        self.grants.lock().unwrap().folders = vec![real.clone()];
        Some(real)
    }

    /// The user picked or saved a file.
    pub fn grant_file(&self, file: &Path) -> Option<PathBuf> {
        let real = resolve(file)?;
        let mut grants = self.grants.lock().unwrap();
        if !grants.files.contains(&real) {
            grants.files.push(real.clone());
        }
        Some(real)
    }

    /// The real path to use for `path`, if it is a granted file or inside a granted folder.
    pub fn check(&self, path: &Path) -> Option<PathBuf> {
        let real = resolve(path)?;
        let grants = self.grants.lock().unwrap();
        let allowed = grants.files.contains(&real)
            || grants.folders.iter().any(|folder| real.starts_with(folder));
        allowed.then_some(real)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    /// A scratch folder that removes itself.
    struct Temp(PathBuf);

    impl Temp {
        fn new(name: &str) -> Self {
            let path = std::env::temp_dir().join(format!("arabicbasic-scope-{name}-{}", std::process::id()));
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

    #[test]
    fn nothing_is_allowed_before_a_grant() {
        let dir = Temp::new("none");
        fs::write(dir.0.join("a.bas"), "x").unwrap();

        assert!(Scope::new().check(&dir.0.join("a.bas")).is_none());
    }

    #[test]
    fn a_granted_folder_allows_what_is_inside_it() {
        let dir = Temp::new("folder");
        fs::create_dir(dir.0.join("sub")).unwrap();
        fs::write(dir.0.join("sub/a.bas"), "x").unwrap();
        let scope = Scope::new();
        scope.grant_folder(&dir.0).unwrap();

        assert!(scope.check(&dir.0.join("sub/a.bas")).is_some());
        assert!(scope.check(&dir.0.join("sub")).is_some());
    }

    #[test]
    fn a_new_file_in_a_granted_folder_is_allowed() {
        let dir = Temp::new("new");
        let scope = Scope::new();
        scope.grant_folder(&dir.0).unwrap();

        assert!(scope.check(&dir.0.join("not-yet.bas")).is_some());
    }

    #[test]
    fn a_new_file_in_a_missing_folder_is_not() {
        let dir = Temp::new("missing");
        let scope = Scope::new();
        scope.grant_folder(&dir.0).unwrap();

        assert!(scope.check(&dir.0.join("nope/not-yet.bas")).is_none());
    }

    #[test]
    fn paths_outside_the_folder_are_refused() {
        let dir = Temp::new("outside");
        let other = Temp::new("outside-other");
        fs::write(other.0.join("secret.txt"), "x").unwrap();
        let scope = Scope::new();
        scope.grant_folder(&dir.0).unwrap();

        assert!(scope.check(&other.0.join("secret.txt")).is_none());
    }

    #[test]
    fn a_folder_whose_name_merely_starts_the_same_is_outside() {
        let parent = Temp::new("prefix");
        let granted = parent.0.join("work");
        let lookalike = parent.0.join("work-private");
        fs::create_dir(&granted).unwrap();
        fs::create_dir(&lookalike).unwrap();
        fs::write(lookalike.join("a.bas"), "x").unwrap();
        let scope = Scope::new();
        scope.grant_folder(&granted).unwrap();

        assert!(scope.check(&lookalike.join("a.bas")).is_none());
    }

    #[test]
    fn dot_dot_is_refused_outright() {
        let dir = Temp::new("dotdot");
        let other = Temp::new("dotdot-other");
        fs::write(other.0.join("secret.txt"), "x").unwrap();
        let scope = Scope::new();
        scope.grant_folder(&dir.0).unwrap();
        let sneaky = dir.0.join("..").join(other.0.file_name().unwrap()).join("secret.txt");

        assert!(scope.check(&sneaky).is_none());
    }

    #[cfg(unix)]
    #[test]
    fn a_link_leading_out_of_the_folder_is_refused() {
        let dir = Temp::new("link");
        let other = Temp::new("link-other");
        fs::write(other.0.join("secret.txt"), "x").unwrap();
        std::os::unix::fs::symlink(&other.0, dir.0.join("out")).unwrap();
        let scope = Scope::new();
        scope.grant_folder(&dir.0).unwrap();

        assert!(scope.check(&dir.0.join("out/secret.txt")).is_none());
    }

    #[test]
    fn a_granted_file_allows_only_itself() {
        let dir = Temp::new("file");
        fs::write(dir.0.join("a.bas"), "x").unwrap();
        fs::write(dir.0.join("b.bas"), "x").unwrap();
        let scope = Scope::new();
        scope.grant_file(&dir.0.join("a.bas")).unwrap();

        assert!(scope.check(&dir.0.join("a.bas")).is_some());
        assert!(scope.check(&dir.0.join("b.bas")).is_none());
    }

    #[test]
    fn a_new_granted_folder_replaces_the_old_one() {
        let first = Temp::new("first");
        let second = Temp::new("second");
        fs::write(first.0.join("a.bas"), "x").unwrap();
        fs::write(second.0.join("b.bas"), "x").unwrap();
        let scope = Scope::new();
        scope.grant_folder(&first.0).unwrap();
        scope.grant_folder(&second.0).unwrap();

        assert!(scope.check(&first.0.join("a.bas")).is_none());
        assert!(scope.check(&second.0.join("b.bas")).is_some());
    }

    #[test]
    fn a_file_cannot_be_granted_as_a_folder() {
        let dir = Temp::new("notdir");
        fs::write(dir.0.join("a.bas"), "x").unwrap();

        assert!(Scope::new().grant_folder(&dir.0.join("a.bas")).is_none());
    }
}

//! La mise à jour automatique : le jeu télécharge la dernière version publiée, vérifie son empreinte et prend sa place.
//!
//! Le MSI installe le jeu dans le dossier de la personne, où il a le droit d'écrire. Windows interdit d'effacer un
//! programme qui tourne mais permet de le renommer : l'ancien devient `Hexaeon.exe.1.0.1.old`, le nouveau prend son
//! nom, et le lancement suivant fait le ménage. Sans Internet, il ne se passe rien.

use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Arc, Mutex};
use std::thread::sleep;
use std::time::Duration;

use anyhow::{Context, Result, ensure};
use semver::Version;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use ureq::Agent;

#[derive(Clone, PartialEq, Eq, Debug, Default)]
pub enum Update {
    /// Rien de neuf, ou pas de réseau pour le savoir.
    #[default]
    None,
    /// Elle se télécharge. `part` : pour cent.
    Coming { version: String, part: u8 },
    /// Elle est en place : il ne reste qu'à relancer le jeu.
    Ready { version: String },
    /// Elle existe, mais n'a pas pu s'installer : à prendre soi-même sur `PAGE`.
    Manual { version: String },
}

pub const PAGE: &str = "https://github.com/Wifsimster/hexaeon/releases/latest";
/// Le programme seul, publié à côté du MSI.
const PROGRAM: &str = "Hexaeon.exe";
const HEAVIEST: u64 = 400 << 20;

/// Où en est la mise à jour, à consulter quand on veut.
#[derive(Clone, Default)]
pub struct Updates(Arc<Mutex<Update>>);

impl Updates {
    pub fn now(&self) -> Update {
        self.0.lock().map(|u| u.clone()).unwrap_or_default()
    }

    fn tell(&self, update: Update) {
        if let Ok(mut now) = self.0.lock() {
            *now = update;
        }
    }
}

struct Source {
    latest: String,
    /// Le téléchargement doit commencer par là, sinon on n'en veut pas.
    files: String,
    https: bool,
    /// Deux jeux ouverts sur la même machine n'installent pas en même temps.
    lock: PathBuf,
}

impl Default for Source {
    fn default() -> Self {
        Self {
            latest: "https://api.github.com/repos/Wifsimster/hexaeon/releases/latest".into(),
            files: "https://github.com/Wifsimster/hexaeon/releases/download/".into(),
            https: true,
            lock: std::env::temp_dir().join("hexaeon-update.lock"),
        }
    }
}

/// Le programme en cours : son fichier, sa version.
struct Me {
    exe: PathBuf,
    version: Version,
}

impl Me {
    fn beside(&self, end: &str) -> PathBuf {
        let mut name = self.exe.file_name().unwrap_or_default().to_owned();
        name.push(format!(".{end}"));
        self.exe.with_file_name(name)
    }

    fn fresh(&self) -> PathBuf {
        self.beside("new")
    }

    fn old(&self) -> PathBuf {
        self.beside(&format!("{}.old", self.version))
    }
}

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    assets: Vec<Asset>,
}

#[derive(Deserialize)]
struct Asset {
    name: String,
    size: u64,
    digest: Option<String>,
    browser_download_url: String,
}

/// Cherche une version plus récente et l'installe. Sans `search`, range seulement ce que la précédente a laissé.
pub fn update(version: &str, search: bool) -> Updates {
    let news = Updates::default();
    if let (Ok(version), Ok(exe)) = (Version::parse(version), std::env::current_exe()) {
        let tell = news.clone();
        let body = move || {
            if let Err(e) = run(&Source::default(), &Me { exe, version }, search, &tell) {
                tracing::warn!("mise à jour : {e:#}");
            }
        };
        if let Err(e) = std::thread::Builder::new().name("mise à jour".into()).spawn(body) {
            tracing::warn!("mise à jour : {e}");
        }
    }
    news
}

/// Lance la version installée ; à l'appelant de fermer celle-ci.
pub fn relaunch() -> io::Result<()> {
    Command::new(std::env::current_exe()?).spawn().map(drop)
}

/// Ouvre la page de téléchargement dans le navigateur.
pub fn browse() -> io::Result<()> {
    // Par son chemin complet : sinon, un `explorer.exe` déposé à côté du jeu passerait devant.
    let windows = std::env::var_os("SystemRoot").unwrap_or_else(|| r"C:\Windows".into());
    Command::new(Path::new(&windows).join("explorer.exe")).arg(PAGE).spawn().map(drop)
}

fn run(source: &Source, me: &Me, search: bool, tell: &Updates) -> Result<()> {
    let agent: Agent = Agent::config_builder()
        .https_only(source.https)
        .user_agent("game-updater")
        .timeout_connect(Some(Duration::from_secs(10)))
        .timeout_recv_response(Some(Duration::from_secs(30)))
        .build()
        .into();
    let latest = if search { Some(latest(&agent, source)) } else { None };
    // Le second jeu ouvert attend que le premier ait fini, et trouve le travail fait.
    let lock = File::options().write(true).create(true).truncate(false).open(&source.lock)?;
    lock.lock()?;
    sweep(me);
    let Some(latest) = latest else { return Ok(()) };
    let (release, version) = latest?;
    if version <= me.version {
        return Ok(());
    }
    let version = version.to_string();
    if me.old().exists() {
        tell.tell(if me.exe.exists() { Update::Ready { version } } else { Update::Manual { version } });
        return Ok(());
    }
    let done = bring(&agent, source, me, &release, &version, tell);
    let _ = fs::remove_file(me.fresh());
    tell.tell(if done.is_ok() { Update::Ready { version } } else { Update::Manual { version } });
    done
}

fn latest(agent: &Agent, source: &Source) -> Result<(Release, Version)> {
    let text = agent.get(&source.latest).call()?.body_mut().read_to_string()?;
    let release: Release = serde_json::from_str(&text).context("réponse illisible")?;
    let version = Version::parse(release.tag_name.trim_start_matches('v'))?;
    Ok((release, version))
}

/// Télécharge, vérifie, installe.
fn bring(agent: &Agent, source: &Source, me: &Me, release: &Release, version: &str, tell: &Updates) -> Result<()> {
    let asset = release.assets.iter().find(|a| a.name == PROGRAM).context("programme absent")?;
    let digest = asset.digest.as_deref().and_then(|d| d.strip_prefix("sha256:")).context("programme sans empreinte")?;
    ensure!(asset.browser_download_url.starts_with(&source.files), "programme venu d'ailleurs");
    ensure!((1..=HEAVIEST).contains(&asset.size), "taille anormale");
    let mut fresh = File::create(me.fresh()).context("dossier protégé")?;
    let mut answer = agent.get(&asset.browser_download_url).call()?;
    let mut body = answer.body_mut().as_reader();
    let (mut hash, mut got, mut bit) = (Sha256::new(), 0u64, vec![0; 64 << 10]);
    loop {
        let n = body.read(&mut bit)?;
        if n == 0 {
            break;
        }
        got += n as u64;
        ensure!(got <= asset.size, "programme plus long qu'annoncé");
        hash.update(&bit[..n]);
        fresh.write_all(&bit[..n])?;
        tell.tell(Update::Coming { version: version.into(), part: (got * 100 / asset.size) as u8 });
    }
    let found: String = hash.finalize().iter().map(|b| format!("{b:02x}")).collect();
    ensure!(found == digest, "empreinte différente");
    fresh.sync_all()?;
    drop(fresh);
    Ok(swap(&me.exe, &me.fresh(), &me.old())?)
}

/// Le nouveau prend la place du programme, qui devient l'ancien. En cas d'échec, tout revient comme avant.
fn swap(exe: &Path, fresh: &Path, old: &Path) -> io::Result<()> {
    patient(|| {
        fs::rename(exe, old)?;
        fs::rename(fresh, exe).inspect_err(|_| {
            if let Err(e) = patient(|| fs::rename(old, exe)) {
                tracing::error!("le jeu s'appelle maintenant {} : {e}", old.display());
            }
        })
    })
}

/// Un antivirus tient souvent un fichier tout neuf pendant un instant : on insiste un peu.
fn patient<T>(mut act: impl FnMut() -> io::Result<T>) -> io::Result<T> {
    for _ in 0..12 {
        match act() {
            Err(e) if e.kind() != io::ErrorKind::NotFound => sleep(Duration::from_millis(400)),
            done => return done,
        }
    }
    act()
}

/// Efface ce que la mise à jour d'avant a laissé.
fn sweep(me: &Me) {
    let _ = fs::remove_file(me.fresh());
    let (Some(dir), Some(name)) = (me.exe.parent(), me.exe.file_name().and_then(|n| n.to_str())) else { return };
    for file in fs::read_dir(dir).into_iter().flatten().flatten() {
        let ours = |n: &str| {
            let version = n.strip_prefix(name).and_then(|end| end.strip_prefix('.')?.strip_suffix(".old"));
            version.is_some_and(|v| Version::parse(v).is_ok())
        };
        if file.file_name().to_str().is_some_and(ours)
            && let Err(e) = patient(|| fs::remove_file(file.path()))
        {
            tracing::info!("{} reste là : {e}", file.path().display());
        }
    }
}

#[cfg(test)]
mod tests {
    use std::net::TcpListener;
    use std::sync::atomic::{AtomicU32, Ordering};

    use super::*;

    fn dir() -> PathBuf {
        static NEXT: AtomicU32 = AtomicU32::new(0);
        let k = NEXT.fetch_add(1, Ordering::Relaxed);
        let dir = std::env::temp_dir().join(format!("hexaeon-test-{}-{k}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn game() -> Me {
        let dir = dir();
        fs::write(dir.join("Game.exe"), "ancien").unwrap();
        Me { exe: dir.join("Game.exe"), version: Version::new(1, 0, 1) }
    }

    fn files(me: &Me) -> Vec<String> {
        let dir = fs::read_dir(me.exe.parent().unwrap()).unwrap();
        let mut all: Vec<_> = dir.map(|f| f.unwrap().file_name().into_string().unwrap()).collect();
        all.sort();
        all
    }

    /// Un faux GitHub qui annonce cette version, et envoie `sent` octets du programme.
    fn github(tag: &str, sent: usize, lie: bool) -> Source {
        const NEW: &[u8] = b"nouveau programme";
        let door = TcpListener::bind("127.0.0.1:0").unwrap();
        let home = format!("http://{}", door.local_addr().unwrap());
        let truth = if lie { b"autre chose" } else { NEW };
        let digest: String = Sha256::digest(truth).iter().map(|b| format!("{b:02x}")).collect();
        let about = format!(
            r#"{{"tag_name":"{tag}","assets":[{{"name":"{PROGRAM}","size":{},"digest":"sha256:{digest}","browser_download_url":"{home}/files/x"}}]}}"#,
            NEW.len()
        );
        std::thread::spawn(move || {
            for stream in door.incoming() {
                let mut stream = stream.unwrap();
                let mut asked = [0; 2048];
                let n = stream.read(&mut asked).unwrap();
                let latest = asked[..n].starts_with(b"GET /latest");
                let (body, size) = if latest { (about.as_bytes(), about.len()) } else { (&NEW[..sent], NEW.len()) };
                let _ = write!(stream, "HTTP/1.1 200 OK\r\nContent-Length: {size}\r\nConnection: close\r\n\r\n");
                let _ = stream.write_all(body);
            }
        });
        Source { latest: format!("{home}/latest"), files: format!("{home}/files/"), https: false, lock: dir().join("lock") }
    }

    fn go(source: &Source, me: &Me) -> Update {
        let news = Updates::default();
        let _ = run(source, me, true, &news);
        news.now()
    }

    fn read(me: &Me) -> String {
        fs::read_to_string(&me.exe).unwrap()
    }

    #[test]
    fn a_newer_version_takes_the_place_of_the_game() {
        let (source, me) = (github("v1.2.0", 17, false), game());
        assert_eq!(go(&source, &me), Update::Ready { version: "1.2.0".into() });
        assert_eq!((read(&me).as_str(), files(&me)), ("nouveau programme", vec!["Game.exe".into(), "Game.exe.1.0.1.old".into()]));
        // Au lancement suivant, la nouvelle version fait le ménage et ne cherche plus rien.
        let next = Me { version: Version::new(1, 2, 0), ..me };
        assert_eq!(go(&source, &next), Update::None);
        assert_eq!(files(&next), ["Game.exe"]);
    }

    #[test]
    fn a_bad_download_changes_nothing() {
        let mut elsewhere = github("v1.2.0", 17, false);
        elsewhere.files = "https://github.com/".into();
        for (case, source) in
            [("empreinte", github("v1.2.0", 17, true)), ("coupure", github("v1.2.0", 9, false)), ("ailleurs", elsewhere)]
        {
            let me = game();
            assert_eq!(go(&source, &me), Update::Manual { version: "1.2.0".into() }, "{case}");
            assert_eq!((read(&me).as_str(), files(&me)), ("ancien", vec!["Game.exe".to_owned()]), "{case}");
        }
    }

    #[test]
    fn nothing_new_nothing_done() {
        let nobody = Source { latest: "http://127.0.0.1:9/".into(), ..github("v1.2.0", 17, false) };
        let plain = Source { https: true, ..github("v1.2.0", 17, false) };
        for source in [github("v1.0.1", 17, false), github("v0.9.12", 17, false), nobody, plain] {
            let me = game();
            assert_eq!(go(&source, &me), Update::None);
            assert_eq!(read(&me), "ancien");
        }
    }
}

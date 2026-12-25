//! Donne au programme Windows son icône et sa version.

fn main() {
    println!("cargo:rerun-if-changed=icon.ico");
    println!("cargo:rerun-if-env-changed=HEXAEON_VERSION");
    println!("cargo:rerun-if-env-changed=HEXAEON_JOURNAL");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        return;
    }
    // La version vient de semantic-release ; sur le poste de travail, celle de Cargo.toml suffit.
    let version = std::env::var("HEXAEON_VERSION").or_else(|_| std::env::var("CARGO_PKG_VERSION")).expect("une version");
    let mut numbers = version.split(['.', '-']).map(|n| n.parse::<u64>().unwrap_or(0));
    let packed = (0..4).fold(0, |all, _| all << 16 | numbers.next().unwrap_or(0));
    winresource::WindowsResource::new()
        .set_icon("icon.ico")
        .set("ProductName", "Hexaeon")
        .set("FileDescription", "Hexaeon")
        .set("FileVersion", &version)
        .set("ProductVersion", &version)
        .set_version_info(winresource::VersionInfo::FILEVERSION, packed)
        .set_version_info(winresource::VersionInfo::PRODUCTVERSION, packed)
        .compile()
        .expect("les ressources Windows");
}

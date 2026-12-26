//! Media Foundation, le studio de Windows. Certaines éditions ne l'ont pas : ses fonctions se cherchent au moment de s'en
//! servir, sinon le jeu lui-même n'y démarrerait plus.

use std::ffi::{OsString, c_void};
use std::os::windows::ffi::{OsStrExt, OsStringExt};
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::ptr::null_mut;

use anyhow::{Context, Result, ensure};
use windows::Win32::Media::MediaFoundation::*;
use windows::Win32::System::Com::{COINIT_MULTITHREADED, CoInitializeEx, CoTaskMemFree, CoUninitialize};
use windows::Win32::System::LibraryLoader::{GetProcAddress, LOAD_LIBRARY_SEARCH_SYSTEM32, LoadLibraryExW};
use windows::Win32::UI::Shell::{FOLDERID_Videos, KF_FLAG_DEFAULT, SHGetKnownFolderPath};
use windows::core::{GUID, HRESULT, Interface, PCSTR, s, w};

use crate::{EARS, Format, SOUND};

const RATE: u32 = 44_100;
/// Media Foundation compte le temps en dixièmes de microseconde.
const SECOND: u64 = 10_000_000;

type Start = unsafe extern "system" fn(u32, u32) -> HRESULT;
type Stop = unsafe extern "system" fn() -> HRESULT;
type New = unsafe extern "system" fn(*mut *mut c_void) -> HRESULT;
type Sized = unsafe extern "system" fn(*mut *mut c_void, u32) -> HRESULT;
type Buffer = unsafe extern "system" fn(u32, *mut *mut c_void) -> HRESULT;
type Open = unsafe extern "system" fn(*const u16, *mut c_void, *mut c_void, *mut *mut c_void) -> HRESULT;

/// Les fonctions du studio.
struct Studio {
    stop: Stop,
    kind: New,
    sample: New,
    buffer: Buffer,
    attributes: Sized,
    open: Open,
}

/// Cherche une fonction dans une bibliothèque de Windows.
///
/// # Safety
/// `F` doit être le type de cette fonction.
unsafe fn find<F: Copy>(library: &windows::core::PCWSTR, name: PCSTR) -> Result<F> {
    const { assert!(size_of::<F>() == size_of::<usize>()) };
    // SAFETY : la bibliothèque vient du dossier de Windows et n'est jamais rendue ; l'appelant répond du type.
    unsafe {
        let library = LoadLibraryExW(*library, None, LOAD_LIBRARY_SEARCH_SYSTEM32).context("Media Foundation manque")?;
        let found = GetProcAddress(library, name).context("Media Foundation est incomplet")?;
        Ok(std::mem::transmute_copy(&found))
    }
}

/// Ce qu'une de ces fonctions a rendu, dans la forme attendue.
fn made<T: Interface>(by: impl FnOnce(*mut *mut c_void) -> HRESULT) -> Result<T> {
    let mut raw = null_mut();
    by(&mut raw).ok()?;
    ensure!(!raw.is_null(), "Media Foundation n'a rien rendu");
    // SAFETY : la fonction a réussi, et chacune rend l'interface que son appelant nomme.
    Ok(unsafe { T::from_raw(raw) })
}

impl Studio {
    fn open() -> Result<Self> {
        let (platform, files) = (w!("mfplat.dll"), w!("mfreadwrite.dll"));
        // SAFETY : les types sont ceux de la documentation de chaque fonction. COM se quitte dans `drop`.
        unsafe {
            let start: Start = find(&platform, s!("MFStartup"))?;
            let all = Self {
                stop: find(&platform, s!("MFShutdown"))?,
                kind: find(&platform, s!("MFCreateMediaType"))?,
                sample: find(&platform, s!("MFCreateSample"))?,
                buffer: find(&platform, s!("MFCreateMemoryBuffer"))?,
                attributes: find(&platform, s!("MFCreateAttributes"))?,
                open: find(&files, s!("MFCreateSinkWriterFromURL"))?,
            };
            CoInitializeEx(None, COINIT_MULTITHREADED).ok()?;
            if let Err(e) = start(MF_VERSION, MFSTARTUP_LITE).ok() {
                CoUninitialize();
                return Err(e.into());
            }
            Ok(all)
        }
    }

    /// Une description : ce que c'est, puis ses nombres.
    fn kind(&self, major: GUID, minor: GUID, numbers: &[(GUID, u32)], pairs: &[(GUID, (u32, u32))]) -> Result<IMFMediaType> {
        // SAFETY : chaque clé reçoit le type que la documentation lui donne.
        unsafe {
            let kind: IMFMediaType = made(|out| (self.kind)(out))?;
            kind.SetGUID(&MF_MT_MAJOR_TYPE, &major)?;
            kind.SetGUID(&MF_MT_SUBTYPE, &minor)?;
            numbers.iter().try_for_each(|(key, n)| kind.SetUINT32(key, *n))?;
            pairs.iter().try_for_each(|(key, (a, b))| kind.SetUINT64(key, u64::from(*a) << 32 | u64::from(*b)))?;
            Ok(kind)
        }
    }

    /// Ces octets, à donner au film pour cet instant.
    fn sample(&self, data: &[u8], at: u64, long: u64) -> Result<IMFSample> {
        let size = u32::try_from(data.len())?;
        // SAFETY : la mémoire rendue par `Lock` fait la taille demandée, et n'est plus touchée après `Unlock`.
        unsafe {
            let buffer: IMFMediaBuffer = made(|out| (self.buffer)(size, out))?;
            let mut to = null_mut();
            buffer.Lock(&mut to, None, None)?;
            std::ptr::copy_nonoverlapping(data.as_ptr(), to, data.len());
            buffer.Unlock()?;
            buffer.SetCurrentLength(size)?;
            let sample: IMFSample = made(|out| (self.sample)(out))?;
            sample.AddBuffer(&buffer)?;
            sample.SetSampleTime(at as i64)?;
            sample.SetSampleDuration(long as i64)?;
            Ok(sample)
        }
    }
}

impl Drop for Studio {
    fn drop(&mut self) {
        // SAFETY : `open` a ouvert les deux, sur ce fil.
        unsafe {
            let _ = (self.stop)();
            CoUninitialize();
        }
    }
}

pub struct Writer {
    // Avant le studio : il doit être rendu le premier.
    sink: IMFSinkWriter,
    studio: Studio,
    format: Format,
    pictures: u64,
    /// Échantillons de son déjà écrits, par oreille.
    heard: u64,
}

/// Les deux pistes, dans l'ordre où on les ajoute.
const PICTURE: u32 = 0;
const SOUNDS: u32 = 1;

impl Writer {
    pub fn create(file: &Path, format: Format) -> Result<Self> {
        let (w, h) = format.size;
        ensure!(w % 2 == 0 && h % 2 == 0, "la taille d'un film est paire");
        let studio = Studio::open()?;
        let name: Vec<u16> = file.as_os_str().encode_wide().chain([0]).collect();
        let shape = [(MF_MT_FRAME_SIZE, (w, h)), (MF_MT_FRAME_RATE, (format.rate, 1)), (MF_MT_PIXEL_ASPECT_RATIO, (1, 1))];
        let look = [
            (MF_MT_INTERLACE_MODE, MFVideoInterlace_Progressive.0 as u32),
            (MF_MT_YUV_MATRIX, MFVideoTransferMatrix_BT709.0 as u32),
            (MF_MT_VIDEO_PRIMARIES, MFVideoPrimaries_BT709.0 as u32),
            (MF_MT_TRANSFER_FUNCTION, MFVideoTransFunc_709.0 as u32),
            (MF_MT_VIDEO_NOMINAL_RANGE, MFNominalRange_16_235.0 as u32),
        ];
        let ears = [(MF_MT_AUDIO_SAMPLES_PER_SECOND, RATE), (MF_MT_AUDIO_NUM_CHANNELS, EARS), (MF_MT_AUDIO_BITS_PER_SAMPLE, 16)];
        // Il veut un débit même quand la finesse décide : celui-ci ne sert à rien d'autre.
        let packed = [(MF_MT_AVG_BITRATE, 4_000_000), (MF_MT_MPEG2_PROFILE, eAVEncH264VProfile_High.0 as u32)];
        let h264 = studio.kind(MFMediaType_Video, MFVideoFormat_H264, &[&look[..], &packed].concat(), &shape)?;
        let plain = [(MF_MT_DEFAULT_STRIDE, w), (MF_MT_ALL_SAMPLES_INDEPENDENT, 1)];
        let nv12 = studio.kind(MFMediaType_Video, MFVideoFormat_NV12, &[&look[..], &plain].concat(), &shape)?;
        let aac = [&ears[..], &[(MF_MT_AUDIO_AVG_BYTES_PER_SECOND, SOUND)]].concat();
        let aac = studio.kind(MFMediaType_Audio, MFAudioFormat_AAC, &aac, &[])?;
        let whole = [(MF_MT_AUDIO_BLOCK_ALIGNMENT, EARS * 2), (MF_MT_AUDIO_AVG_BYTES_PER_SECOND, RATE * EARS * 2)];
        let pcm = studio.kind(MFMediaType_Audio, MFAudioFormat_PCM, &[&ears[..], &whole].concat(), &[])?;
        // SAFETY : `name` finit par un zéro et vit jusqu'à la fin de l'appel ; les pistes viennent de ce film.
        unsafe {
            let sink: IMFSinkWriter = made(|out| (studio.open)(name.as_ptr(), null_mut(), null_mut(), out))?;
            ensure!(sink.AddStream(&h264)? == PICTURE && sink.AddStream(&aac)? == SOUNDS, "les pistes sont mêlées");
            // La même finesse partout. Quand on lui donne un poids à tenir, ce codeur dépense tout au début, et la suite tombe
            // en petits carrés.
            let care: IMFAttributes = made(|out| (studio.attributes)(out, 5))?;
            care.SetUINT32(&CODECAPI_AVEncCommonRateControlMode, eAVEncCommonRateControlMode_Quality.0 as u32)?;
            care.SetUINT32(&CODECAPI_AVEncCommonQuality, format.fine)?;
            care.SetUINT32(&CODECAPI_AVEncCommonQualityVsSpeed, 100)?;
            care.SetUINT32(&CODECAPI_AVEncMPVDefaultBPictureCount, 2)?;
            care.SetUINT32(&CODECAPI_AVEncMPVGOPSize, format.rate * 4)?;
            sink.SetInputMediaType(PICTURE, &nv12, &care).context("H.264")?;
            sink.SetInputMediaType(SOUNDS, &pcm, None).context("AAC")?;
            sink.BeginWriting()?;
            Ok(Self { sink, studio, format, pictures: 0, heard: 0 })
        }
    }

    pub fn picture(&mut self, data: &[u8]) -> Result<()> {
        let (w, h) = self.format.size;
        ensure!(data.len() == (w * h * 3 / 2) as usize, "cette image n'a pas la taille du film");
        let when = |k: u64| k * SECOND / u64::from(self.format.rate);
        let (at, next) = (when(self.pictures), when(self.pictures + 1));
        let sample = self.studio.sample(data, at, next - at)?;
        self.pictures += 1;
        // SAFETY : la piste existe, et l'échantillon est complet.
        Ok(unsafe { self.sink.WriteSample(PICTURE, &sample) }?)
    }

    pub fn sound(&mut self, data: &[i16]) -> Result<()> {
        let when = |k: u64| k * SECOND / u64::from(RATE);
        let bytes: Vec<u8> = data.iter().flat_map(|v| v.to_le_bytes()).collect();
        let next = self.heard + data.len() as u64 / u64::from(EARS);
        let sample = self.studio.sample(&bytes, when(self.heard), when(next) - when(self.heard))?;
        self.heard = next;
        // SAFETY : comme pour l'image.
        Ok(unsafe { self.sink.WriteSample(SOUNDS, &sample) }?)
    }

    pub fn weight(&self) -> Result<u64> {
        let mut all = MF_SINK_WRITER_STATISTICS { cb: size_of::<MF_SINK_WRITER_STATISTICS>() as u32, ..Default::default() };
        // SAFETY : la structure dit sa taille, comme la documentation le demande.
        unsafe { self.sink.GetStatistics(PICTURE, &mut all) }?;
        Ok(all.qwByteCountProcessed + self.heard * u64::from(SOUND) / u64::from(RATE))
    }

    pub fn finish(self) -> Result<()> {
        // SAFETY : rien ne s'écrit plus après, puisque l'on rend tout.
        Ok(unsafe { self.sink.Finalize() }?)
    }
}

pub fn videos() -> Option<PathBuf> {
    // SAFETY : le texte rendu finit par un zéro ; c'est à nous de le libérer.
    unsafe {
        let name = SHGetKnownFolderPath(&FOLDERID_Videos, KF_FLAG_DEFAULT, None).ok()?;
        let path = OsString::from_wide(name.as_wide());
        CoTaskMemFree(Some(name.0.cast()));
        Some(path.into())
    }
}

pub fn show(file: &Path) {
    // L'explorateur lit sa ligne à sa façon : des guillemets autour du chemin seul. Il rend toujours une erreur.
    let _ = Command::new("explorer.exe").raw_arg(format!("/select,\"{}\"", file.display())).spawn();
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Movie, shrink};

    /// Deux secondes d'un carré qui glisse, avec un la : le fichier est un MP4, ni vide ni énorme.
    #[test]
    fn a_short_movie_is_written() {
        let file = std::env::temp_dir().join(format!("hexaeon-essai-{}.mp4", std::process::id()));
        let (screen, size) = ((640, 360), (320, 180));
        let write = || -> Result<()> {
            let mut movie = Movie::create(&file, Format { size, rate: 30, fine: 40 })?;
            for k in 0..60u32 {
                let point = |i: u32| {
                    let (x, y) = (i % screen.0, i / screen.0);
                    if (x / 80 + k / 10) % 4 == (y / 80) % 4 { [230, 120, 40, 255] } else { [30, 90, 60, 255] }
                };
                let rgba: Vec<u8> = (0..screen.0 * screen.1).flat_map(point).collect();
                movie.picture(&shrink(&rgba, screen, size))?;
                let tone = |i: u32| ((k * 1470 + i) as f32 * 440.0 / RATE as f32 * std::f32::consts::TAU).sin() * 6000.0;
                let ears: Vec<i16> = (0..1470).flat_map(|i| [tone(i) as i16; 2]).collect();
                movie.sound(&ears)?;
            }
            assert!(movie.weight()? > 5_000);
            movie.finish()
        };
        let done = write();
        let bytes = std::fs::read(&file).unwrap_or_default();
        std::fs::remove_file(&file).ok();
        done.unwrap();
        assert!(bytes.get(4..8) == Some(b"ftyp") && (10_000..600_000).contains(&bytes.len()), "{} octets", bytes.len());
    }

    #[test]
    fn the_videos_folder_is_found() {
        assert!(videos().is_some_and(|folder| folder.is_absolute()));
    }
}

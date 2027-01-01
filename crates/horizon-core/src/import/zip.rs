//! Reads a ZIP that nobody trusts. Nothing is written on the disk: each image is opened in memory, then cleaned like
//! any other.

use super::inflate::{Broken, inflate};
use super::{Clean, ImportError, MAX_BYTES, Refused, dropped::is_picture, read};

/// The largest ZIP, in bytes.
pub(super) const MAX_ZIP: usize = 100 * 1024 * 1024;
const MAX_FILES: usize = 20_000;
/// Of all its files together, once they are open.
const MAX_OPENED: usize = 500 * 1024 * 1024;
/// A large image is never packed so tightly.
const MAX_RATIO: usize = 200;
const LARGE: usize = 1024 * 1024;

const FILE: &[u8] = b"PK\x03\x04";
const LISTED: &[u8] = b"PK\x01\x02";
const END: &[u8] = b"PK\x05\x06";
const END_SIZE: usize = 22;
/// The signs after ASCII in the names of old programs.
const OLD_SIGNS: &str = "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u{a0}";

/// A file of the ZIP that is not open yet.
#[derive(Debug)]
pub(super) struct Packed {
    /// With its folders.
    pub(super) name: String,
    at: usize,
    packed: usize,
    size: usize,
    method: usize,
    crc: usize,
    is_locked: bool,
}

#[derive(Debug)]
pub(super) struct Zip<'a> {
    data: &'a [u8],
    pub(super) images: Vec<Packed>,
}

const DAMAGED: ImportError = ImportError::Zip("it is damaged");

fn number(data: &[u8], at: usize, bytes: usize) -> Result<usize, ImportError> {
    let bytes = at.checked_add(bytes).and_then(|end| data.get(at..end));
    let bytes = bytes.ok_or(DAMAGED)?;
    Ok(bytes
        .iter()
        .rev()
        .fold(0, |all, &byte| all << 8 | usize::from(byte)))
}

impl<'a> Zip<'a> {
    /// Reads the list of the files, and checks all of them before one is opened.
    pub(super) fn open(data: &'a [u8]) -> Result<Self, ImportError> {
        if data.len() > MAX_ZIP {
            return Err(ImportError::Zip("it has more than 100 MB"));
        }
        // a comment of any length can follow
        let end = (data.len().saturating_sub(END_SIZE + 0xffff)
            ..=data.len().saturating_sub(END_SIZE))
            .rev()
            .find(|&at| data[at..].starts_with(END))
            .ok_or(ImportError::Zip("it is not a ZIP file"))?;
        let count = number(data, end + 10, 2)?;
        if count > MAX_FILES {
            return Err(ImportError::Zip("it has more than 20,000 files"));
        }
        let mut at = number(data, end + 16, 4)?;
        let mut opened = 0;
        let mut images = Vec::new();
        for _ in 0..count {
            if !data.get(at..).is_some_and(|rest| rest.starts_with(LISTED)) {
                return Err(DAMAGED);
            }
            let name_end = at + 46 + number(data, at + 28, 2)?;
            let name = name_of(data.get(at + 46..name_end).ok_or(DAMAGED)?);
            if leaves(&name) {
                return Err(ImportError::Zip(
                    "one of its files would be written outside its folder",
                ));
            }
            let file = Packed {
                name,
                at: number(data, at + 42, 4)?,
                packed: number(data, at + 20, 4)?,
                size: number(data, at + 24, 4)?,
                method: number(data, at + 10, 2)?,
                crc: number(data, at + 16, 4)?,
                is_locked: number(data, at + 8, 2)? & 1 == 1,
            };
            opened += file.size;
            if opened > MAX_OPENED {
                return Err(ImportError::Zip("its files have more than 500 MB"));
            }
            at = name_end + number(data, at + 30, 2)? + number(data, at + 32, 2)?;
            if is_image(&file.name) {
                if file.size > LARGE && file.size / MAX_RATIO > file.packed {
                    return Err(ImportError::Zip(
                        "one of its files grows too much when it is opened",
                    ));
                }
                images.push(file);
            }
        }
        Ok(Self { data, images })
    }

    pub(super) fn unpack(&self, file: &Packed) -> Result<Vec<u8>, ImportError> {
        let damaged = |why: &str| ImportError::Damaged(why.to_owned());
        if file.is_locked {
            return Err(damaged("it has a password"));
        }
        if file.size > MAX_BYTES {
            return Err(ImportError::TooLarge);
        }
        let data = self.data;
        if !data
            .get(file.at..)
            .is_some_and(|rest| rest.starts_with(FILE))
        {
            return Err(DAMAGED);
        }
        // its name is there a second time, and can have another length
        let start = file.at + 30 + number(data, file.at + 26, 2)? + number(data, file.at + 28, 2)?;
        let packed = data.get(start..start + file.packed).ok_or(DAMAGED)?;
        let opened = match file.method {
            0 if file.packed == file.size => packed.to_vec(),
            8 => inflate(packed, file.size).map_err(|broken| match broken {
                Broken::Endless => {
                    ImportError::Zip("one of its files does not have the size it says")
                }
                Broken::Damaged => damaged("it cannot be opened"),
            })?,
            _ => return Err(damaged("it is packed in a way that Horizon does not know")),
        };
        if crc(&opened) != file.crc {
            return Err(damaged("it changed after it was packed"));
        }
        Ok(opened)
    }
}

/// The images, each with what the caller knows about it, then the files that are none.
type Cleaned<T> = (Vec<(T, Clean)>, Vec<Refused>);

/// Opens and cleans each of these files, which come with what the caller knows about them. `tell` hears how many are
/// done and how many there are, and answers whether to go on.
pub(super) fn clean_all<T>(
    zip: &Zip,
    wanted: Vec<(&Packed, T)>,
    tell: &dyn Fn(u32, u32) -> bool,
) -> Result<Cleaned<T>, ImportError> {
    let total = wanted.len() as u32;
    let mut images = Vec::new();
    let mut refused = Vec::new();
    for (done, (file, about)) in (0..).zip(wanted) {
        if !tell(done, total) {
            return Err(ImportError::Stopped);
        }
        match zip.unpack(file).and_then(read) {
            Ok(image) => images.push((about, image)),
            Err(error @ ImportError::Zip(_)) => return Err(error),
            Err(error) => refused.push(Refused {
                name: file.name.clone(),
                reason: error.to_string(),
            }),
        }
    }
    Ok((images, refused))
}

/// Names are UTF-8, whatever the ZIP says about them. Those of old programs are not.
fn name_of(bytes: &[u8]) -> String {
    let old = || {
        let sign = |&byte: &u8| match byte.checked_sub(128) {
            Some(at) => OLD_SIGNS.chars().nth(at.into()).unwrap_or('_'),
            None => byte.into(),
        };
        bytes.iter().map(sign).collect()
    };
    str::from_utf8(bytes)
        .map_or_else(|_| old(), str::to_owned)
        .replace('\\', "/")
}

/// Whether a name leads out of the folder where the ZIP would be opened.
fn leaves(name: &str) -> bool {
    name.starts_with('/')
        || name.get(1..3) == Some(":/")
        || name.split('/').any(|part| part == "..")
}

/// macOS adds a hidden file beside each one.
fn is_image(name: &str) -> bool {
    is_picture(name.as_ref())
        && !name
            .split('/')
            .any(|part| part.starts_with('.') || part == "__MACOSX")
}

pub(super) fn crc(data: &[u8]) -> usize {
    let crc = data.iter().fold(u32::MAX, |crc, &byte| {
        (0..8).fold(crc ^ u32::from(byte), |crc, _| {
            crc >> 1 ^ (0xedb8_8320 * (crc & 1))
        })
    });
    !crc as usize
}

//! PNG, JPG and WebP: only the pixels are kept. A photo can say where it was taken.

use std::io::Cursor;

use image::codecs::jpeg::JpegEncoder;
use image::error::{LimitError, LimitErrorKind};
use image::imageops::FilterType;
use image::{DynamicImage, ImageDecoder, ImageError, ImageFormat, ImageReader, Limits};

use super::{Clean, ImportError};

/// The longest side of a file, in pixels.
const MAX_SIDE: u32 = 16_384;
/// More than any phone takes. A file of 50 KB can hold more, and would take seconds and all the memory.
const MAX_PIXELS: u64 = 100_000_000;
/// The longest side that is kept. An illustration is 160 px wide: this is still sharp in a PNG at 4×.
const KEPT_SIDE: u32 = 1024;
const QUALITY: u8 = 90;

pub(super) fn is_image(data: &[u8]) -> bool {
    format(data).is_some()
}

fn format(data: &[u8]) -> Option<ImageFormat> {
    image::guess_format(data).ok().filter(|format| {
        matches!(
            format,
            ImageFormat::Png | ImageFormat::Jpeg | ImageFormat::WebP
        )
    })
}

pub(super) fn clean(data: &[u8]) -> Result<Clean, ImportError> {
    let format = format(data).ok_or(ImportError::UnsupportedType)?;
    let image = read(data, format).map_err(|error| match error {
        ImageError::Limits(_) => ImportError::TooComplex,
        _ => ImportError::Damaged("it cannot be read".to_owned()),
    })?;
    let has_alpha = image.color().has_alpha();
    if has_alpha && image.to_rgba8().pixels().all(|pixel| pixel[3] == 0) {
        return Err(ImportError::Damaged("nothing is visible in it".to_owned()));
    }
    write(&image, has_alpha).map_err(|error| ImportError::Damaged(error.to_string()))
}

fn read(data: &[u8], format: ImageFormat) -> image::ImageResult<DynamicImage> {
    let mut reader = ImageReader::with_format(Cursor::new(data), format);
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_SIDE);
    limits.max_image_height = Some(MAX_SIDE);
    reader.limits(limits);
    let mut decoder = reader.into_decoder()?;
    let (width, height) = decoder.dimensions();
    if u64::from(width) * u64::from(height) > MAX_PIXELS {
        let kind = LimitErrorKind::DimensionError;
        return Err(ImageError::Limits(LimitError::from_kind(kind)));
    }
    // a phone writes how to turn the photo, and not a turned photo
    let orientation = decoder.orientation()?;
    let mut image = DynamicImage::from_decoder(decoder)?;
    if image.width().max(image.height()) > KEPT_SIDE {
        image = image.resize(KEPT_SIDE, KEPT_SIDE, FilterType::Triangle);
    }
    image.apply_orientation(orientation);
    Ok(image)
}

/// A photo is much smaller as a JPG, which has no transparency.
fn write(image: &DynamicImage, has_alpha: bool) -> image::ImageResult<Clean> {
    let mut png = Vec::new();
    image.write_to(&mut Cursor::new(&mut png), ImageFormat::Png)?;
    let mut jpg = Vec::new();
    if !has_alpha {
        let encoder = JpegEncoder::new_with_quality(&mut jpg, QUALITY);
        image.to_rgb8().write_with_encoder(encoder)?;
    }
    let is_jpg = !jpg.is_empty() && jpg.len() < png.len();
    Ok(Clean {
        mime: if is_jpg { "image/jpeg" } else { "image/png" },
        data: if is_jpg { jpg } else { png },
        has_other_font: false,
    })
}

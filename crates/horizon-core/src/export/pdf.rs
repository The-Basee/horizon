//! One page of the size of the diagram, with its lines and texts still sharp at every zoom.

use std::collections::HashMap;

use pdf_writer::{Content, Date, Finish, Name, Pdf, Rect, Ref, TextStr};
use resvg::usvg::Tree;
use svg2pdf::{ConversionError, ConversionOptions};

use super::Picture;

/// A pixel of the screen, in points.
const POINT: f32 = 0.75;
/// The longest side that every reader opens, in points.
const MAX_SIDE: f32 = 14_400.0;
/// The shadows are the only pixels: they have no sharp edge.
const SHADOW_SCALE: f32 = 1.5;

/// 1, or less when the page would be too long.
pub(super) fn scale(tree: &Tree) -> f32 {
    let side = tree.size().width().max(tree.size().height()) * POINT;
    (MAX_SIDE / side).min(1.0)
}

/// `now` is in milliseconds since 1970.
pub(super) fn write(picture: &Picture, now: i64) -> Result<Vec<u8>, ConversionError> {
    let Picture { tree, title, .. } = picture;
    let mut next = Ref::new(1);
    let [catalog, pages, page_id, content_id, info] = std::array::from_fn(|_| next.bump());
    let options = ConversionOptions {
        raster_scale: SHADOW_SCALE,
        // an Arabic letter and its dots are two drawings here, and it is copied as another letter: shapes do not lie
        embed_text: !picture.has_arabic,
        ..ConversionOptions::default()
    };
    let (picture, picture_id) = svg2pdf::to_chunk(tree, options)?;
    let mut ids = HashMap::new();
    let picture = picture.renumber(|old| *ids.entry(old).or_insert_with(|| next.bump()));
    let picture_id = *ids.entry(picture_id).or_insert_with(|| next.bump());

    let side = |pixels: f32| pixels * POINT * scale(tree);
    let (width, height) = (side(tree.size().width()), side(tree.size().height()));
    let name = Name(b"D");

    let mut pdf = Pdf::new();
    pdf.catalog(catalog).pages(pages);
    pdf.pages(pages).kids([page_id]).count(1);
    let mut page = pdf.page(page_id);
    page.media_box(Rect::new(0.0, 0.0, width, height))
        .parent(pages)
        .contents(content_id);
    page.resources().x_objects().pair(name, picture_id);
    page.finish();
    let mut content = Content::new();
    // the picture is one point wide and high
    content
        .transform([width, 0.0, 0.0, height, 0.0, 0.0])
        .x_object(name);
    pdf.stream(content_id, &content.finish());
    pdf.extend(&picture);
    // no name of the person and no path: the file is made to be shared
    pdf.document_info(info)
        .title(TextStr(title))
        .creator(TextStr(concat!("Horizon ", env!("CARGO_PKG_VERSION"))))
        .creation_date(date(now));
    Ok(pdf.finish())
}

/// In UTC. The day is counted from March, so that February 29 is the last one of a year.
fn date(milliseconds: i64) -> Date {
    let seconds = milliseconds.div_euclid(1000);
    let (days, second) = (seconds.div_euclid(86_400), seconds.rem_euclid(86_400));
    let days = days + 719_468;
    let (era, day) = (days.div_euclid(146_097), days.rem_euclid(146_097));
    let year = (day - day / 1460 + day / 36_524 - day / 146_096) / 365;
    let day = day - (365 * year + year / 4 - year / 100);
    let month = (5 * day + 2) / 153;
    let first = (153 * month + 2) / 5;
    let (year, month) = match month {
        0..=9 => (year, month + 3),
        _ => (year + 1, month - 9),
    };
    Date::new((era * 400 + year) as u16)
        .month(month as u8)
        .day((day - first + 1) as u8)
        .hour((second / 3600) as u8)
        .minute((second / 60 % 60) as u8)
        .second((second % 60) as u8)
        .utc_offset_hour(0)
}

#[cfg(test)]
mod tests {
    use super::super::Format;
    use super::*;

    fn pdf(svg: &str, now: i64) -> String {
        let picture = Picture::read(svg).unwrap();
        String::from_utf8_lossy(&write(&picture, now).unwrap()).into_owned()
    }

    fn page(width: u32, height: u32) -> String {
        format!(
            r##"<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}"><title>Shop</title><rect width="9" height="9" fill="#fff"/><text y="9" font-family="Inter">Orders</text></svg>"##
        )
    }

    #[test]
    fn page_size() {
        assert!(pdf(&page(400, 200), 0).contains("/MediaBox [0 0 300 150]"));
    }

    #[test]
    fn too_large_is_scaled() {
        assert!(pdf(&page(38_400, 200), 0).contains("/MediaBox [0 0 14400 75]"));
        let scale = |width| {
            Picture::read(&page(width, 200))
                .unwrap()
                .page_scale(Format::Pdf)
        };
        assert_eq!([scale(19_200), scale(38_400)], [1.0, 0.5]);
    }

    #[test]
    fn metadata_has_no_path() {
        let pdf = pdf(&page(40, 20), 0);
        let info = pdf
            .split("/Title")
            .nth(1)
            .unwrap()
            .split("endobj")
            .next()
            .unwrap();
        assert!(info.starts_with(" (Shop)"), "{info}");
        assert!(info.contains(concat!(
            "/Creator (Horizon ",
            env!("CARGO_PKG_VERSION"),
            ")"
        )));
        for private in ["/Author", "/home", "/Users", "\\Users"] {
            assert!(!pdf.contains(private), "{private}");
        }
    }

    #[test]
    fn arabic_text() {
        let has_text = |svg: &str| pdf(svg, 0).contains("/ToUnicode");
        assert!(has_text(&page(400, 200)));
        assert!(!has_text(&page(400, 200).replace("Orders", "خدمة API")));
    }

    #[test]
    fn the_date_is_right() {
        for (seconds, date) in [
            (0, "D:19700101000000Z"),
            (951_827_696, "D:20000229123456Z"),
            (1_798_761_599, "D:20261231235959Z"),
            (1_798_761_600, "D:20270101000000Z"),
        ] {
            let pdf = pdf(&page(9, 9), seconds * 1000);
            let found = pdf.split("/CreationDate (").nth(1).unwrap();
            assert!(found.starts_with(date), "{date}: {}", &found[..30]);
        }
    }
}

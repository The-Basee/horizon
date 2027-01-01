use std::path::PathBuf;

use resvg::tiny_skia::Pixmap;

use super::*;

const DOT: &str = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyMCAyMCI+PGNpcmNsZSBjeD0iMTAiIGN5PSIxMCIgcj0iOSIgZmlsbD0iIzYwYTVmYSIvPjwvc3ZnPg==";

fn page(width: u32, height: u32, content: &str) -> String {
    format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}"><title>A &amp; B</title><desc>One, &lt;two&gt;</desc>{content}</svg>"#
    )
}

fn text(content: &str, weight: u32) -> String {
    let text = format!(
        r##"<text x="10" y="30" font-family="Inter Variable, Inter, Noto Sans Arabic, sans-serif" font-size="24" font-weight="{weight}" fill="#fff">{content}</text>"##
    );
    page(400, 40, &text)
}

fn read(svg: &str) -> Picture {
    Picture::read(svg).unwrap()
}

fn pixels(picture: &Picture, scale: f32) -> Pixmap {
    Pixmap::decode_png(&picture.write(Format::Png, scale).unwrap()).unwrap()
}

fn drawn(picture: &Picture) -> usize {
    let pixels = pixels(picture, 1.0);
    pixels
        .pixels()
        .iter()
        .filter(|pixel| pixel.alpha() > 0)
        .count()
}

/// The pictures that the tests of the interface keep up to date.
fn saved() -> Vec<(String, String)> {
    let folder = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../benchmarks/pictures");
    let files = std::fs::read_dir(folder).unwrap();
    let pictures: Vec<_> = files
        .map(|file| file.unwrap().path())
        .filter(|path| path.extension().is_some_and(|ending| ending == "svg"))
        .map(|path| {
            (
                path.display().to_string(),
                std::fs::read_to_string(path).unwrap(),
            )
        })
        .collect();
    assert!(pictures.len() > 20);
    pictures
}

#[test]
fn every_benchmark_is_drawn_with_all_its_letters() {
    for (name, svg) in saved() {
        let picture = read(&svg);

        assert_eq!(picture.missing(), [' '; 0], "{name}");
        assert!(!picture.title().is_empty(), "{name}");
        assert!(
            picture
                .write(Format::Png, 0.25)
                .unwrap()
                .starts_with(b"\x89PNG")
        );
    }
}

#[test]
fn png_size_is_exact() {
    let picture = read(&page(30, 20, ""));
    for (scale, size) in [(1.0, (30, 20)), (2.0, (60, 40)), (4.0, (120, 80))] {
        let pixels = pixels(&picture, scale);
        assert_eq!((pixels.width(), pixels.height()), size);
    }
    for scale in [0.0, -1.0, f32::NAN, f32::INFINITY] {
        assert!(matches!(
            picture.write(Format::Png, scale),
            Err(ExportError::Scale)
        ));
    }
}

#[test]
fn each_icon_has_a_layer_of_its_own_size() {
    let icon = format!(r#"<image width="20" height="20" href="{DOT}"/>"#);

    let picture = read(&page(4000, 4000, &icon));

    let [usvg::Node::Group(layer)] = picture.tree.root().children() else {
        panic!("{:?}", picture.tree.root().children());
    };
    assert!(layer.isolate());
    assert!(layer.layer_bounding_box().width() <= 20.0);
}

#[test]
fn transparent_background() {
    let corner = |content| {
        pixels(&read(&page(10, 10, content)), 1.0)
            .pixel(0, 0)
            .unwrap()
            .alpha()
    };
    assert_eq!(corner(""), 0);
    assert_eq!(
        corner(r##"<rect width="10" height="10" fill="#0a0a0c"/>"##),
        255
    );
}

#[test]
fn pixels_are_not_darkened_by_their_opacity() {
    let half = r##"<rect width="10" height="5" fill="#ff8040" fill-opacity="0.5"/>"##;

    let Pixels {
        width,
        height,
        rgba,
    } = read(&page(10, 10, half)).pixels(2.0).unwrap();

    assert_eq!((width, height, rgba.len()), (20, 20, 1600));
    let near = |found: u8, wanted: u8| found.abs_diff(wanted) <= 1;
    assert!(
        rgba[..4]
            .iter()
            .zip([255, 128, 64, 128])
            .all(|(&found, wanted)| near(found, wanted)),
        "{:?}",
        &rgba[..4]
    );
    assert_eq!(rgba[1596..], [0, 0, 0, 0]);
}

#[test]
fn too_large_gives_max_scale() {
    let max = |width, height| match read(&page(width, height, "")).write(Format::Png, 4.0) {
        Err(ExportError::TooLarge { max }) => max,
        answer => panic!("{answer:?}"),
    };
    assert_eq!(max(6400, 100), 2.5);
    // each side is short enough, but there are too many pixels
    assert_eq!(max(3500, 3500), 2.8);
}

#[test]
fn svg_has_no_text_or_link() {
    for (name, svg) in saved() {
        let icon = format!(r#"<image width="20" height="20" href="{DOT}"/></svg>"#);
        let file = read(&svg.trim_end().replace("</svg>", &icon))
            .write(Format::Svg, 1.0)
            .unwrap();
        let file = String::from_utf8(file).unwrap();
        let document = Document::parse(&file).unwrap();

        assert_eq!(
            document
                .descendants()
                .filter(|node| node.has_tag_name("text"))
                .count(),
            0
        );
        let title = document.root_element().first_element_child().unwrap();
        assert!(
            title.tag_name().name() == "title" && title.text().is_some(),
            "{name}"
        );
        for link in document
            .descendants()
            .flat_map(|node| node.attributes())
            .filter(|a| a.name() == "href")
        {
            assert!(
                link.value().starts_with("data:") || link.value().starts_with('#'),
                "{name}"
            );
        }
        assert!(file.contains("data:image/svg+xml"));
    }
    let file = String::from_utf8(read(&page(9, 9, "")).write(Format::Svg, 1.0).unwrap()).unwrap();
    assert!(file.contains("<title>A &amp; B</title><desc>One, &lt;two&gt;</desc>"));
}

#[test]
fn a_file_of_the_computer_is_never_read() {
    let icon = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../src-tauri/icons/32x32.png"
    );
    assert!(std::path::Path::new(icon).exists());
    for link in [icon.to_owned(), format!("file://{icon}")] {
        let picture = read(&page(
            40,
            40,
            &format!(r#"<image width="40" height="40" href="{link}"/>"#),
        ));
        assert_eq!(drawn(&picture), 0);
    }
}

#[test]
fn arabic_png() {
    let marked = read(&text("\u{2067}قاعدة البيانات\u{2069}", 600));
    assert_eq!(marked.missing(), [' '; 0]);
    // the marks around it draw nothing
    let plain = drawn(&read(&text("قاعدة البيانات", 600)));
    assert!(plain > 500);
    assert_eq!(drawn(&marked), plain);
}

#[test]
fn each_part_of_the_font_has_each_weight() {
    for letters in [
        "Orders",
        "Łódź",
        "Заказы",
        "Ѣ",
        "Παραγγελίες",
        "Ἀ",
        "Đặt",
        "→",
        "طلب",
    ] {
        let [regular, medium, semibold] = [400, 500, 600].map(|weight| {
            let picture = read(&text(letters, weight));
            assert_eq!(picture.missing(), [' '; 0], "{letters}");
            let pixels = pixels(&picture, 4.0);
            pixels
                .pixels()
                .iter()
                .map(|pixel| u64::from(pixel.alpha()))
                .sum::<u64>()
        });
        assert!(
            regular < medium && medium < semibold,
            "{letters}: {regular} {medium} {semibold}"
        );
    }
}

#[test]
fn a_missing_character_is_named_and_does_not_stop_the_others() {
    let picture = read(&text("API 数据 数 👩\u{200d}💻", 500));
    assert_eq!(picture.missing(), ['数', '据', '👩', '💻']);

    // Arabic letters beside Latin ones or a missing one keep the shapes they have alone
    let alone = drawn(&read(&text("طلب", 500)));
    for other in ["API ", "数", "Ж", "数 API "] {
        let both = drawn(&read(&text(&format!("{other}طلب"), 500)));
        let expected = alone + drawn(&read(&text(other, 500)));
        assert!(
            both.abs_diff(expected) < 40,
            "{other}: {both} and not {expected}"
        );
        assert!(expected > alone + 50, "{other} is not drawn");
    }
}

#[test]
fn what_is_not_an_svg_is_refused() {
    for svg in ["", "hello", "<svg", "<html/>"] {
        assert!(
            matches!(Picture::read(svg), Err(ExportError::Unreadable(_))),
            "{svg}"
        );
    }
}

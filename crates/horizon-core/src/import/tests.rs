use std::fs;
use std::net::TcpListener;
use std::path::PathBuf;

use ::image::{DynamicImage, ImageFormat, Rgba, RgbaImage, load_from_memory};

use super::*;
use crate::kit::tests::Bench;

const SVG: &str = r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="9" height="9" fill="#f00"/></svg>"##;

/// Gives the code of the problem, or the file that would be saved.
fn answer(data: &[u8]) -> Result<String, &'static str> {
    let data = data.to_vec();
    match in_time(TIME, move || clean(&data)) {
        Ok(image) => Ok(String::from_utf8_lossy(&image.data).into_owned()),
        Err(ImportError::UnsupportedType) => Err("type"),
        Err(ImportError::TooLarge) => Err("large"),
        Err(ImportError::TooComplex) => Err("complex"),
        Err(ImportError::Damaged(_)) => Err("damaged"),
        Err(ImportError::Unsafe(_)) => Err("unsafe"),
        Err(ImportError::Timeout) => Err("timeout"),
        Err(ImportError::Project(_)) => Err("project"),
    }
}

fn picture(width: u32, height: u32, format: ImageFormat, alpha: u8) -> Vec<u8> {
    let pixels = RgbaImage::from_fn(width, height, |x, y| {
        Rgba([(x * 7) as u8, (y * 5) as u8, (x ^ y) as u8, alpha])
    });
    let image = DynamicImage::from(pixels);
    let image = if alpha == 255 {
        image.to_rgb8().into()
    } else {
        image
    };
    let mut file = std::io::Cursor::new(Vec::new());
    image.write_to(&mut file, format).unwrap();
    file.into_inner()
}

/// A photo of 40 × 20 that a phone took standing, with the place where it was.
fn phone_photo() -> Vec<u8> {
    let mut exif = b"Exif\0\0II*\0\x08\0\0\0\x02\0".to_vec();
    // orientation: 6, a quarter turn to the right. Then the description
    exif.extend(*b"\x12\x01\x03\0\x01\0\0\0\x06\0\0\0");
    exif.extend(*b"\x0e\x01\x02\0\x10\0\0\0\x26\0\0\0\0\0\0\0GPS 36.75N 3.05E");
    let mut file = b"\xff\xd8\xff\xe1".to_vec();
    file.extend((exif.len() as u16 + 2).to_be_bytes());
    file.extend(exif);
    file.extend(&picture(40, 20, ImageFormat::Jpeg, 255)[2..]);
    file
}

#[test]
fn attacks_are_cleaned_or_refused_and_nothing_is_read_or_sent() {
    let server = TcpListener::bind("127.0.0.1:0").unwrap();
    server.set_nonblocking(true).unwrap();
    let port = server.local_addr().unwrap().port().to_string();
    let secret = tempfile::NamedTempFile::with_suffix(".png").unwrap();
    fs::write(&secret, picture(9, 9, ImageFormat::Png, 255)).unwrap();
    let secret = secret.path().to_str().unwrap().to_owned();

    let folder = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/svg-attacks");
    let mut results: Vec<(String, Result<(), &str>)> = Vec::new();
    for file in fs::read_dir(folder).unwrap() {
        let path = file.unwrap().path();
        let text = fs::read_to_string(&path)
            .unwrap()
            .replace("PORT", &port)
            .replace("FILE", &secret);
        let answer = answer(text.as_bytes());
        if let Ok(saved) = &answer {
            for bad in [
                "script",
                "127.0.0.1",
                " on",
                "foreignObject",
                "<image",
                "import",
                "file:",
            ] {
                assert!(
                    !saved.contains(bad),
                    "{bad} is still in {}: {saved}",
                    path.display()
                );
            }
        }
        let name = path.file_stem().unwrap().to_str().unwrap().to_owned();
        results.push((name, answer.map(|_| ())));
    }
    results.sort();

    let expected = [
        ("embedded-svg", Err("unsafe")),
        ("endless-use", Err("damaged")),
        ("entity-bomb", Err("unsafe")),
        ("events", Ok(())),
        ("foreign-object", Ok(())),
        ("local-files", Err("damaged")),
        ("outside-entity", Err("unsafe")),
        ("outside-links", Ok(())),
        ("pattern-bomb", Err("complex")),
        ("script", Ok(())),
        ("use-bomb", Err("complex")),
    ];
    assert_eq!(
        results,
        expected.map(|(name, answer)| (name.to_owned(), answer))
    );
    assert!(
        server.accept().is_err(),
        "something was asked from the network"
    );
}

#[test]
fn a_file_that_is_not_an_image_says_why() {
    for (data, code) in [
        (&b"hello"[..], "type"),
        (b"", "type"),
        (b"<html><body/></html>", "type"),
        (b"\x1f\x8b\x08\0", "type"),
        (b"GIF89a\x01\0\x01\0\0\0\0;", "type"),
        (b"<svg", "damaged"),
        (br#"<svg xmlns="http://www.w3.org/2000/svg"/>"#, "damaged"),
        (
            br#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><g/></svg>"#,
            "damaged",
        ),
        (b"\x89PNG\r\n\x1a\n", "damaged"),
    ] {
        assert_eq!(answer(data), Err(code), "{}", String::from_utf8_lossy(data));
    }
    assert_eq!(answer(&picture(4, 4, ImageFormat::Png, 0)), Err("damaged"));
}

#[test]
fn too_many_shapes_or_levels_are_refused() {
    let page = |content: &str| SVG.replace("</svg>", &format!("{content}</svg>"));
    assert_eq!(
        answer(page(&"<g/>".repeat(100_001)).as_bytes()),
        Err("complex")
    );
    // what hides a closing tag from the count, and not from the reader
    for open in [
        "<g>",
        "<g a='/>'>",
        "<g><!--</g>-->",
        "<g><![CDATA[</g>]]>",
        "<g><?a </g>?>",
        "<g\n>",
    ] {
        let deep = format!("{}{}", open.repeat(50_000), "</g>".repeat(50_000));
        assert_eq!(answer(page(&deep).as_bytes()), Err("complex"), "{open}");
        // without an end, and with 100 levels only
        assert!(answer(page(&open.repeat(50_000)).as_bytes()).is_err());
        let fine = format!("{}{}", open.repeat(100), "</g>".repeat(100));
        assert!(answer(page(&fine).as_bytes()).is_ok(), "{open}");
    }
    let flat = page(&"<g a='>'/><g></g>".repeat(5000));
    assert!(answer(flat.as_bytes()).is_ok());
}

/// Each took minutes or all the memory: the answer came after 5 seconds, and the work went on behind it.
#[test]
fn small_files_that_cost_a_lot_are_refused_at_once() {
    let page = |content: &str| SVG.replace("</svg>", &format!("{content}</svg>"));
    let marked = |points: usize| {
        let line = "h1".repeat(points);
        page(&format!(
            r##"<marker id="m">{}</marker><g marker-mid="url(#m)"><path d="M0 0{line}"/></g>"##,
            "<path d='M0 0h9v9z'/>".repeat(50)
        ))
    };
    let filter = |content: &str| {
        page(&format!(
            r##"<filter id="f">{content}</filter><rect width="9" height="9" filter="url(#f)"/>"##
        ))
    };
    let many = |count: usize, write: &dyn Fn(usize) -> String| (0..count).map(write).collect();
    let attributes: String = many(400_000, &|i| format!(" a{i}=''"));
    let rules: String = many(50_000, &|i| format!(".a{i}{{fill:red}}"));
    for (name, file) in [
        ("markers", marked(100_000)),
        (
            "letters",
            page(&format!("<text>{}</text>", "@".repeat(1_000_000))),
        ),
        ("attributes", page(&format!("<g{attributes}/>"))),
        (
            "styles",
            page(&format!(
                "<style>{rules}</style>{}",
                "<g class='b'/>".repeat(50_000)
            )),
        ),
        (
            "noise",
            filter(r#"<feTurbulence baseFrequency="1" numOctaves="2000000000"/>"#),
        ),
        (
            "matrix",
            filter(&format!(
                r#"<feConvolveMatrix order="1000" kernelMatrix="{}"/>"#,
                "1 ".repeat(1_000_000)
            )),
        ),
    ] {
        assert_eq!(answer(file.as_bytes()), Err("complex"), "{name}");
    }
    assert!(answer(marked(100).as_bytes()).is_ok());
    assert!(
        answer(filter(r#"<feTurbulence baseFrequency="1" numOctaves="3"/>"#).as_bytes()).is_ok()
    );

    // 16,000 × 16,000 pixels of one bit
    let mut huge = picture(1, 1, ImageFormat::Png, 255);
    huge[16..26].copy_from_slice(&[0, 0, 0x3e, 0x80, 0, 0, 0x3e, 0x80, 1, 0]);
    let sum = crc(&huge[12..29]);
    huge[29..33].copy_from_slice(&sum.to_be_bytes());
    assert_eq!(answer(&huge), Err("complex"));
}

/// The sum at the end of each part of a PNG.
fn crc(data: &[u8]) -> u32 {
    !data.iter().fold(!0, |sum, byte| {
        (0..8).fold(sum ^ u32::from(*byte), |sum, _| {
            (sum >> 1) ^ (0xedb8_8320 * (sum & 1))
        })
    })
}

/// An address with a `>` hid the entities that follow it.
#[test]
fn entities_are_refused_wherever_they_are() {
    for start in [r#"SYSTEM ">" ["#, "[", "PUBLIC '>' '>' ["] {
        let file = format!(r#"<!DOCTYPE svg {start}<!ENTITY a "x">]>{SVG}"#);
        assert_eq!(answer(file.as_bytes()), Err("unsafe"), "{start}");
    }
}

/// What the programs people use write.
#[test]
fn usual_files_are_accepted() {
    let illustrator = r##"<?xml version="1.0" encoding="utf-8"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd"><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 20 20"><defs>DEFS</defs><style type="text/css">CSS</style>SHAPES</svg>"##;
    let many = |write: &dyn Fn(usize) -> String| (0..40).map(write).collect::<String>();
    let svg = illustrator
        .replace("DEFS", &many(&|i| format!(r##"<clipPath id="c{i}"><rect class="cls-1" width="20" height="20"/></clipPath><linearGradient id="g{i}"><stop stop-color="#f00"/><stop offset="1"/></linearGradient>"##)))
        .replace("CSS", &many(&|i| format!(".cls-{i}{{clip-path:url(#c{i});fill:url(#g{i})}}")))
        .replace("SHAPES", &many(&|i| format!(r#"<g class="cls-{i}"><circle class="cls-{i}" cx="{i}" cy="9" r="4"/></g>"#).repeat(20)));
    assert!(answer(svg.as_bytes()).unwrap().contains("linearGradient"));
}

#[test]
fn without_a_size_it_has_the_one_of_its_content() {
    let svg = r#"<svg xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="300" height="120"/></svg>"#;
    let saved = answer(svg.as_bytes()).unwrap();
    assert!(saved.contains(r#"width="300" height="120""#), "{saved}");
}

#[test]
fn text_becomes_shapes() {
    for (font, is_other) in [("Inter", false), ("Comic Sans MS", true), ("serif", true)] {
        let svg = format!(
            r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 20"><text y="15" font-family="{font}">Shop</text></svg>"#
        );
        let image = clean(svg.as_bytes()).unwrap();
        assert_eq!(image.has_other_font, is_other, "{font}");
        assert!(!String::from_utf8(image.data).unwrap().contains("<text"));
    }
}

#[test]
fn an_image_inside_an_svg_is_cleaned_too() {
    let photo = crate::kit::data_uri("image/jpeg", &phone_photo());
    let svg = SVG.replace(
        "</svg>",
        &format!(r#"<image width="9" height="9" href="{photo}"/></svg>"#),
    );
    let saved = answer(svg.as_bytes()).unwrap();
    assert!(saved.contains("data:image/"));
    // "GPS 36.75N" in base64, at each of its three places
    for text in ["R1BTIDM2", "dQUyAzNi", "HUFMgMzYu"] {
        assert!(!saved.contains(text));
    }
}

#[test]
fn strips_gps_and_applies_rotation() {
    let photo = phone_photo();
    assert!(photo.windows(3).any(|part| part == b"GPS"));

    let image = clean(&photo).unwrap();

    assert!(
        !image
            .data
            .windows(3)
            .any(|part| part == b"GPS" || part == b"Exi")
    );
    let saved = load_from_memory(&image.data).unwrap();
    assert_eq!((saved.width(), saved.height()), (20, 40));
}

#[test]
fn images_are_reduced_and_keep_their_transparency() {
    for format in [ImageFormat::Png, ImageFormat::WebP] {
        let image = clean(&picture(2048, 512, format, 100)).unwrap();
        assert_eq!(image.mime, "image/png");
        let saved = load_from_memory(&image.data).unwrap();
        assert_eq!((saved.width(), saved.height()), (1024, 256));
        assert_eq!(saved.to_rgba8().get_pixel(9, 9)[3], 100);
    }
    // a file of a few bytes can say that it is huge
    let mut huge = picture(1, 1, ImageFormat::Png, 255);
    huge[16..24].copy_from_slice(&[0, 1, 0, 0, 0, 1, 0, 0]);
    assert!(clean(&huge).is_err());
}

#[test]
fn panic_is_caught_and_time_is_limited() {
    let broken = in_time::<()>(TIME, || panic!("a fault in a library"));
    assert!(matches!(broken, Err(ImportError::Damaged(_))));
    let slow = in_time(Duration::from_millis(10), || {
        thread::sleep(Duration::from_secs(1));
        Ok(())
    });
    assert!(matches!(slow, Err(ImportError::Timeout)));
}

#[test]
fn nice_names() {
    for (file, name) in [
        ("my-logo_v2.svg", "My logo v2"),
        ("C:\\Users\\me\\élan.png", "Élan"),
        ("/home/me/a.b.svg", "A.b"),
        (".svg", ".svg"),
        ("--.svg", "Image"),
        ("", "Image"),
        ("شعار.svg", "شعار"),
    ] {
        assert_eq!(nice_name(file), name, "{file}");
    }
    assert_eq!(nice_name(&"a".repeat(500)).len(), MAX_NAME);
}

#[test]
fn dedupes_by_hash_in_each_project() {
    let Bench { kit, db, .. } = &Bench::real();
    let [one, two] = ["A", "B"].map(|name| crate::projects::create(db, name, None).unwrap().id);
    let add =
        |project, name: &str, data: &[u8]| import_asset(db, project, name, data.to_vec()).unwrap();

    let first = add(one, "logo.svg", SVG.as_bytes());
    assert_eq!(first.name, "Logo");
    // the same drawing with another text around it
    let again = add(one, "other.svg", format!("{SVG}\n<!-- 2 -->").as_bytes());
    assert_eq!(again, first);
    assert_ne!(add(two, "logo.svg", SVG.as_bytes()).key, first.key);

    let found = kit.search(db, "logo", Some(one), 9).unwrap();
    assert_eq!(found[0].key, first.key);
    let gone = import_asset(db, ItemId::new(), "a.svg", SVG.into());
    assert!(matches!(
        gone,
        Err(ImportError::Project(ProjectError::NotFound))
    ));
    let large = import_asset(db, one, "a.svg", vec![0; MAX_BYTES + 1]);
    assert!(matches!(large, Err(ImportError::TooLarge)));
}

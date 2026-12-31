use super::zip::*;
use super::*;
use crate::kit::tests::Bench;
use crate::projects;

const ICONS: &[u8] = include_bytes!("../../tests/fixtures/zip/icons.zip");
/// 3 MB of spaces in 3 KB.
const BOMB: &[u8] = include_bytes!("../../tests/fixtures/zip/bomb.zip");

pub(super) fn go_on(_: u32, _: u32) -> bool {
    true
}

/// A ZIP of files that are not packed.
pub(super) fn zip_of(files: &[(&str, &[u8])]) -> Vec<u8> {
    let short = |number: usize| (number as u16).to_le_bytes();
    let long = |number: usize| (number as u32).to_le_bytes();
    let (mut data, mut list) = (Vec::new(), Vec::new());
    for (name, content) in files {
        let about = [
            &long(crc(content))[..],
            &long(content.len()),
            &long(content.len()),
            &short(name.len()),
            &short(0),
        ]
        .concat();
        list.extend(
            [
                b"PK\x01\x02\x14\0\x14\0\0\0\0\0\0\0\0\0",
                &about[..],
                &[0; 10],
                &long(data.len()),
                name.as_bytes(),
            ]
            .concat(),
        );
        data.extend(
            [
                b"PK\x03\x04\x14\0\0\0\0\0\0\0\0\0",
                &about[..],
                name.as_bytes(),
                content,
            ]
            .concat(),
        );
    }
    let end = [
        &b"PK\x05\x06\0\0\0\0"[..],
        &short(files.len()),
        &short(files.len()),
        &long(list.len()),
        &long(data.len()),
        &[0; 2],
    ]
    .concat();
    [data, list, end].concat()
}

/// The same ZIP with another number in its list of files, `from` bytes after the start of the first one.
fn with(zip: &[u8], from: usize, number: u32) -> Vec<u8> {
    let list = zip
        .windows(4)
        .position(|start| start == b"PK\x01\x02")
        .unwrap();
    let mut zip = zip.to_vec();
    zip[list + from..list + from + 4].copy_from_slice(&number.to_le_bytes());
    zip
}

fn refusal(zip: &[u8]) -> String {
    let bench = Bench::real();
    let project = projects::create(&bench.db, "A", None).unwrap().id;
    let error = import_zip(&bench.db, project, zip, &go_on).unwrap_err();
    assert!(matches!(error, ImportError::Zip(_)), "{error}");
    assert_eq!(list_images(&bench.db, project).unwrap(), []);
    error.to_string()
}

#[test]
fn the_images_of_a_zip_have_the_name_of_their_folder_as_category() {
    let bench = Bench::real();
    let project = projects::create(&bench.db, "A", None).unwrap().id;
    let steps = std::cell::RefCell::new(Vec::new());
    let tell = |done, total| {
        steps.borrow_mut().push((done, total));
        true
    };

    let report = import_zip(&bench.db, project, ICONS, &tell).unwrap();

    assert_eq!((report.added, report.already), (5, 0));
    assert_eq!(report.refused.len(), 1);
    assert_eq!(report.refused[0].name, "Our icons/wrong.png");
    assert_eq!(
        steps.into_inner(),
        (0..6).map(|done| (done, 6)).collect::<Vec<_>>()
    );
    let list = bench.kit.list(&bench.db, Some(project)).unwrap();
    let added: Vec<_> = list
        .icons
        .iter()
        .filter(|icon| icon.pack.is_none())
        .map(|icon| (&*icon.name, icon.category.as_deref()))
        .collect();
    assert_eq!(
        added,
        [
            ("Café über", Some("Réseau")),
            ("Many", Some("Data stores")),
            ("Plain", Some("شبكة")),
            ("Red box", Some("Data stores")),
            ("Top", None),
        ]
    );
    let again = import_zip(&bench.db, project, ICONS, &go_on).unwrap();
    assert_eq!((again.added, again.already), (0, 5));
}

#[test]
fn zip_slip() {
    let picture = b"<svg/>";
    for name in [
        "../../x.svg",
        "a/../../x.svg",
        "/x.svg",
        "C:\\x.svg",
        "..\\x.svg",
    ] {
        let zip = zip_of(&[("good.svg", picture), (name, picture)]);
        assert!(refusal(&zip).contains("outside"), "{name}");
    }
    let dots = zip_of(&[("a..b/c...svg", picture)]);
    assert!(Zip::open(&dots).is_ok());
}

#[test]
fn zip_bomb() {
    assert!(refusal(BOMB).contains("grows"));
    // it says that it is small
    assert!(refusal(&with(BOMB, 24, 1000)).contains("size"));
    let two = zip_of(&[("a.txt", b"a"), ("b.txt", b"b")]);
    assert!(refusal(&with(&two, 24, 600 * 1024 * 1024)).contains("500 MB"));
}

#[test]
fn too_many_files() {
    let names: Vec<String> = (0..20_001).map(|at| format!("{at}.svg")).collect();
    let files: Vec<(&str, &[u8])> = names.iter().map(|name| (&**name, &b""[..])).collect();
    assert!(refusal(&zip_of(&files)).contains("20,000"));
    assert!(Zip::open(&zip_of(&files[1..])).is_ok());
}

#[test]
fn what_is_not_a_zip_or_has_no_image_is_refused() {
    assert!(refusal(b"").contains("not a ZIP"));
    assert!(refusal(b"<svg/>").contains("not a ZIP"));
    assert!(refusal(&zip_of(&[("a.txt", b"a")])).contains("no image"));
    assert!(refusal(&vec![0; MAX_ZIP + 1]).contains("100 MB"));
}

#[test]
fn cancel_saves_nothing() {
    let bench = Bench::real();
    let project = projects::create(&bench.db, "A", None).unwrap().id;

    let answer = import_zip(&bench.db, project, ICONS, &|done, _| done < 3);

    assert!(matches!(answer, Err(ImportError::Stopped)));
    assert_eq!(list_images(&bench.db, project).unwrap(), []);
}

/// Whatever was changed on the way, it answers, and what it opens is what was packed.
#[test]
fn a_damaged_zip_is_refused() {
    let open_all = |data: &[u8]| {
        if let Ok(zip) = Zip::open(data) {
            for file in &zip.images {
                let _ = zip.unpack(file);
            }
        }
    };
    for at in (0..ICONS.len()).step_by(3) {
        open_all(&ICONS[..at]);
        for change in [0x01, 0x80, 0xff] {
            let mut data = ICONS.to_vec();
            data[at] ^= change;
            open_all(&data);
        }
    }
    let changed = with(&zip_of(&[("a.svg", b"<svg/>")]), 16, 0);
    let zip = Zip::open(&changed).unwrap();
    assert!(matches!(
        zip.unpack(&zip.images[0]),
        Err(ImportError::Damaged(_))
    ));
}

#[test]
fn a_locked_file_and_a_large_one_say_why() {
    let zip = zip_of(&[("a.svg", b"<svg/>")]);
    let reason = |zip: &[u8]| {
        let zip = Zip::open(zip).unwrap();
        zip.unpack(&zip.images[0]).unwrap_err().to_string()
    };
    assert!(reason(&with(&zip, 8, 1)).contains("password"));
    assert!(reason(&with(&with(&zip, 24, 6 << 20), 20, 6 << 20)).contains("5 MB"));
    assert!(reason(&with(&zip, 10, 12)).contains("does not know"));
}

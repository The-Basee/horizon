use super::cloud::*;
use super::zip_tests::{go_on, zip_of};
use crate::kit::tests::Bench;
use crate::model::AssetKey;
use crate::projects;

fn icons(cloud: Cloud, files: &str) -> Vec<Icon> {
    let files: Vec<&str> = files.lines().collect();
    let (_, icons) = rules(cloud).unwrap().read(&files).unwrap();
    icons.into_iter().map(|(_, icon)| icon).collect()
}

/// The one icon that has this alias.
fn with_alias<'a>(icons: &'a [Icon], alias: &str) -> &'a Icon {
    let found: Vec<_> = icons
        .iter()
        .filter(|icon| icon.aliases.lines().any(|other| other == alias))
        .collect();
    assert_eq!(found.len(), 1, "{alias}: {found:?}");
    found[0]
}

/// Each name that has aliases is in one of these packs, and no alias is there twice.
fn check_aliases(cloud: Cloud, icons: &[Icon]) {
    for (name, aliases) in &rules(cloud).unwrap().aliases {
        assert!(
            icons.iter().any(|icon| icon.name == *name),
            "{name} is in no pack"
        );
        for alias in aliases {
            with_alias(icons, alias);
        }
    }
}

#[test]
fn aws_names() {
    let icons = icons(
        Cloud::Aws,
        include_str!("../../tests/fixtures/clouds/aws.txt"),
    );

    let s3 = with_alias(&icons, "s3");
    assert_eq!(s3.key, "aws:amazon-simple-storage-service");
    assert_eq!(s3.name, "Amazon Simple Storage Service");
    assert_eq!(s3.category, "AWS Storage");
    assert_eq!(with_alias(&icons, "lambda").name, "AWS Lambda");
    assert_eq!(with_alias(&icons, "ec2").name, "Amazon EC2");
    // one size of each
    assert_eq!(icons.len(), 303);
    check_aliases(Cloud::Aws, &icons);
}

#[test]
fn azure_names() {
    let icons = icons(
        Cloud::Azure,
        include_str!("../../tests/fixtures/clouds/azure.txt"),
    );

    assert_eq!(with_alias(&icons, "aks").key, "azure:kubernetes-services");
    assert_eq!(with_alias(&icons, "vm").name, "Virtual Machine");
    assert_eq!(with_alias(&icons, "cosmos").category, "Azure databases");
    assert_eq!(icons.len(), 614);
    check_aliases(Cloud::Azure, &icons);
}

#[test]
fn gcp_names() {
    let mut icons = icons(
        Cloud::Gcp,
        include_str!("../../tests/fixtures/clouds/gcp.txt"),
    );
    let old = self::icons(
        Cloud::Gcp,
        include_str!("../../tests/fixtures/clouds/gcp-old.txt"),
    );

    assert_eq!(
        with_alias(&icons, "gke").key,
        "gcp:google-kubernetes-engine"
    );
    assert_eq!(with_alias(&icons, "bq").name, "BigQuery");
    assert_eq!(with_alias(&icons, "cloudrun").category, "Google Cloud");
    assert_eq!(with_alias(&old, "pubsub").name, "Pub/Sub");
    assert_eq!((icons.len(), old.len()), (19, 216));
    // both packs give one key to one service
    icons.extend(old);
    let mut keys = std::collections::HashSet::new();
    icons.retain(|icon| keys.insert(icon.key.clone()));
    check_aliases(Cloud::Gcp, &icons);
}

fn square(color: &str) -> String {
    format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path fill="{color}" d="M0 0h8v8z"/></svg>"#
    )
}

const S3: &str =
    "Architecture-Service-Icons_1/Arch_Storage/64/Arch_Amazon-Simple-Storage-Service_64.svg";
const S3_LATER: &str =
    "Pack/Architecture-Service-Icons_2/Arch_Storage/64/Arch_Amazon-Simple-Storage-Service_64.svg";
const LAMBDA: &str = "Architecture-Service-Icons_1/Arch_Compute/64/Arch_AWS-Lambda_64.svg";

#[test]
fn update_keeps_keys() {
    let bench = Bench::real();
    let project = projects::create(&bench.db, "A", None).unwrap().id;
    let (red, blue) = (square("#f00"), square("#00f"));
    let first = zip_of(&[
        (S3, red.as_bytes()),
        (LAMBDA, red.as_bytes()),
        (
            "bad/Architecture-Service-Icons_1/Arch_A/64/Arch_B_64.svg",
            b"x",
        ),
    ]);
    let import = |name: &str, zip: &[u8]| {
        let report = import_cloud(&bench.db, Cloud::Aws, name, zip, &go_on).unwrap();
        bench.kit.read_clouds(&bench.db).unwrap();
        (report.icons, report.refused.len())
    };
    let s3 = AssetKey::Kit("aws:amazon-simple-storage-service".to_owned());
    let picture = || {
        bench
            .kit
            .assets(&bench.db, std::slice::from_ref(&s3))
            .unwrap()[0]
            .light
            .clone()
    };

    assert_eq!(import("Pack_1", &first), (2, 1));
    let old = picture();
    assert_eq!(
        import("Pack_2", &zip_of(&[(S3_LATER, blue.as_bytes())])),
        (1, 0)
    );

    assert_ne!(picture(), old);
    let list = bench.kit.list(&bench.db, Some(project)).unwrap();
    let mut clouds = list
        .icons
        .iter()
        .filter(|icon| icon.pack.as_deref() == Some("clouds"));
    // one that left the pack is still there: a diagram can have it
    assert_eq!(clouds.next().unwrap().source.as_deref(), Some("Pack_1"));
    let icon = clouds.next().unwrap();
    assert_eq!((&icon.key, icon.source.as_deref()), (&s3, Some("Pack_2")));
    assert!(icon.terms_url.is_some());
    assert_eq!(clouds.next(), None);
    let counts: Vec<u32> = list_clouds(&bench.db)
        .unwrap()
        .iter()
        .map(|cloud| cloud.icons)
        .collect();
    assert_eq!(counts, [2, 0, 0]);
}

#[test]
fn a_cloud_icon_is_found_and_used_in_every_project() {
    let bench = Bench::real();
    let red = square("#f00");
    let zip = zip_of(&[(S3, red.as_bytes()), (LAMBDA, red.as_bytes())]);
    import_cloud(&bench.db, Cloud::Aws, "p", &zip, &go_on).unwrap();
    bench.kit.read_clouds(&bench.db).unwrap();
    let project = projects::create(&bench.db, "New", None).unwrap();

    for (text, key) in [
        ("s3", "aws:amazon-simple-storage-service"),
        ("lambda", "aws:aws-lambda"),
        ("aws storage", "aws:amazon-simple-storage-service"),
    ] {
        let hits = bench
            .kit
            .search(&bench.db, text, Some(project.id), 5)
            .unwrap();
        assert_eq!(hits[0].key, AssetKey::Kit(key.to_owned()), "{text}");
        let clouds = hits
            .iter()
            .filter(|hit| hit.pack.as_deref() == Some("clouds"));
        assert_eq!(clouds.count(), 1, "{text}");
    }
    assert!(bench.draw(project.id, &["aws:aws-lambda"]).is_ok());
    assert!(bench.draw(project.id, &["aws:nothing"]).is_err());
    let used = bench
        .kit
        .search(&bench.db, "", Some(project.id), 5)
        .unwrap();
    assert_eq!(used[0].name, "AWS Lambda");
}

#[test]
fn another_zip_is_not_the_pack_of_a_cloud() {
    let bench = Bench::real();
    let zip = zip_of(&[("Icons/a/1-icon-service-B.svg", square("#f00").as_bytes())]);

    let error = import_cloud(&bench.db, Cloud::Aws, "p", &zip, &go_on).unwrap_err();

    assert_eq!(
        error.to_string(),
        "this does not look like the AWS icon pack"
    );
    assert!(import_cloud(&bench.db, Cloud::Azure, "p", &zip, &go_on).is_ok());
}

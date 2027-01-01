//! `preview.html`: every icon in both themes, to look at them together.

use std::fmt::Write;

use crate::kit::{Icon, color, hex};
use crate::pack::{Background, Pack};

const STYLE: &str = "
body { margin: 0; font: 12px/16px Inter, system-ui, sans-serif }
section { padding: 24px; background: var(--page); color: var(--ink) }
h2 { font-size: 15px }
ul { display: grid; grid-template-columns: repeat(auto-fill, 128px); gap: 12px; margin: 0; padding: 0; list-style: none }
li { display: grid; justify-items: center; gap: 4px; padding: 12px 4px; border-radius: 12px; background: var(--card); text-align: center }
.icons { display: flex; align-items: center; gap: 12px }
img { border-radius: 6px }
.light { background: #fff }
.dark { background: var(--night) }
small { opacity: .7 }";

/// The page, with the pictures inside.
pub fn page(packs: &[Pack], icons: &[Icon]) -> String {
    let [night, node, white] = ["night", "node", "starlight"].map(|name| hex(color(name)));
    let mut html = format!(
        "<!doctype html>\n<meta charset=\"utf-8\">\n<title>Horizon kit</title>\n<style>:root {{ --night: {night} }}{STYLE}</style>\n"
    );
    for (theme, page, card, ink) in [
        (Background::Dark, &night, &node, &white),
        (Background::Light, &white, &"#fff".to_owned(), &night),
    ] {
        let theme_name = theme.as_str();
        let _ = writeln!(
            html,
            "<section style=\"--page: {page}; --card: {card}; --ink: {ink}\">"
        );
        for pack in packs {
            let _ = writeln!(html, "<h2>{}, {theme_name}</h2>\n<ul>", escape(&pack.name));
            for icon in icons.iter().filter(|icon| icon.pack == pack.pack) {
                html.push_str(&item(icon, theme));
            }
            html.push_str("</ul>\n");
        }
        html.push_str("</section>\n");
    }
    html
}

fn item(icon: &Icon, theme: Background) -> String {
    let svg = match (&icon.dark, theme) {
        (Some(dark), Background::Dark) => dark,
        _ => &icon.light,
    };
    // a light square in the dark theme, a dark one in the light theme
    let behind = match icon.background {
        Background::None => "",
        square if square == theme => "",
        square => square.as_str(),
    };
    let address = data_uri(svg);
    let image = |size| {
        format!(
            "<img loading=\"lazy\" class=\"{behind}\" width=\"{size}\" height=\"{size}\" alt=\"\" src=\"{address}\">"
        )
    };
    let images = if icon.pack == "illustrations" {
        // the size it has on the canvas
        image(112)
    } else {
        image(48) + &image(20)
    };
    format!(
        "<li><span class=\"icons\">{images}</span>{}<small>{}</small></li>\n",
        escape(&icon.entry.name),
        icon.entry.key
    )
}

fn data_uri(svg: &str) -> String {
    let mut address = "data:image/svg+xml,".to_owned();
    for character in svg.chars() {
        match character {
            '%' | '#' | '"' | '<' | '>' | '&' | '\n' => {
                let _ = write!(address, "%{:02X}", u32::from(character));
            }
            _ => address.push(character),
        }
    }
    address
}

fn escape(text: &str) -> String {
    text.replace('&', "&amp;").replace('<', "&lt;")
}

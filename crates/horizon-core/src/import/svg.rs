//! An SVG can run code, open links, read files, and grow without end. It is read, then written again with its shapes
//! alone.

use std::collections::HashMap;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Instant;

use resvg::tiny_skia::{Pixmap, Transform};
use resvg::usvg::roxmltree::{self, Document, Node, NodeId, ParsingOptions};
use resvg::usvg::{ImageHrefResolver, ImageKind, Options, Tree, WriteOptions};

use super::{Clean, ImportError, TIME, image};
use crate::export::fonts;

const MAX_ELEMENTS: usize = 100_000;
const MAX_GROWN_BYTES: usize = 20 * 1024 * 1024;
const MAX_DEPTH: usize = 200;
/// The reader compares each attribute of a tag with all the others.
const MAX_ATTRIBUTES: usize = 1000;
/// An icon with 200 shadows still fits.
const MAX_EFFECTS: usize = 2000;
/// A drawing program can cut out each shape. 6400 took 3 seconds.
const MAX_LAYERS: usize = 5000;
/// The shapes that markers add: one for each point of a line.
const MAX_MARKS: usize = 200_000;
/// Each part of the styles is compared with each element and with all that hold it.
const MAX_STYLE_WORK: usize = 5_000_000_000;
/// The side of the drawing that tells if something is visible, in pixels.
const LOOK: f32 = 64.0;

/// All that is left after our own parser wrote the file.
const TAGS: [&str; 37] = [
    "svg",
    "defs",
    "g",
    "path",
    "image",
    "linearGradient",
    "radialGradient",
    "stop",
    "pattern",
    "clipPath",
    "mask",
    "filter",
    "feBlend",
    "feColorMatrix",
    "feComponentTransfer",
    "feComposite",
    "feConvolveMatrix",
    "feDiffuseLighting",
    "feDisplacementMap",
    "feDistantLight",
    "feDropShadow",
    "feFlood",
    "feFuncA",
    "feFuncB",
    "feFuncG",
    "feFuncR",
    "feGaussianBlur",
    "feImage",
    "feMerge",
    "feMergeNode",
    "feMorphology",
    "feOffset",
    "fePointLight",
    "feSpecularLighting",
    "feSpotLight",
    "feTile",
    "feTurbulence",
];

pub(super) fn clean(data: &[u8]) -> Result<Clean, ImportError> {
    let text = std::str::from_utf8(data).map_err(|_| ImportError::UnsupportedType)?;
    if !text.contains("<svg") && !text.contains(":svg") {
        return Err(ImportError::UnsupportedType);
    }
    if text.contains("<!ENTITY") {
        return Err(ImportError::Unsafe("it defines its own entities"));
    }
    let start = Instant::now();
    let depth = depth(text).ok_or(ImportError::TooComplex)?;
    let options = ParsingOptions {
        // old programs write the address of the format there. It is never opened
        allow_dtd: true,
        nodes_limit: 4 * MAX_ELEMENTS as u32,
    };
    let document = Document::parse_with_options(text, options).map_err(|error| match error {
        roxmltree::Error::NodesLimitReached => ImportError::TooComplex,
        _ => ImportError::Damaged(error.to_string()),
    })?;
    Growth::new(&document).check(document.root_element())?;
    if style_work(&document, depth) > MAX_STYLE_WORK {
        return Err(ImportError::TooComplex);
    }

    let has_bad_image = AtomicBool::new(false);
    let options = Options {
        resources_dir: None,
        fontdb: fonts::all(),
        image_href_resolver: ImageHrefResolver {
            resolve_data: Box::new(|_, data, _| {
                // nobody waits for the answer any more: a small image can be huge once it is read
                if start.elapsed() > TIME {
                    return None;
                }
                let Ok(image) = image::clean(&data) else {
                    has_bad_image.store(true, Ordering::Relaxed);
                    return None;
                };
                let data = Arc::new(image.data);
                Some(match image.mime {
                    "image/jpeg" => ImageKind::JPEG(data),
                    _ => ImageKind::PNG(data),
                })
            }),
            // a link or a path
            resolve_string: Box::new(|_, _| None),
        },
        ..Options::default()
    };
    let tree = Tree::from_xmltree(&document, &options)
        .map_err(|error| ImportError::Damaged(error.to_string()))?;
    drop(options);
    if has_bad_image.into_inner() {
        return Err(ImportError::Unsafe(
            "it holds a file that is not a PNG, JPG or WebP image",
        ));
    }
    if !is_visible(&tree) {
        return Err(ImportError::Damaged("nothing is visible in it".to_owned()));
    }
    // usvg writes the "&" of an id as it is, and that is not XML
    let written = tree
        .to_string(&WriteOptions::default())
        .replace('&', "&amp;");
    if written.len() > MAX_GROWN_BYTES {
        return Err(ImportError::TooComplex);
    }
    check(&written)?;
    Ok(Clean {
        mime: "image/svg+xml",
        data: written.into_bytes(),
        has_other_font: has_other_font(&document),
    })
}

/// How many tags are inside each other. The XML reader calls itself for each one, and a full stack ends the app: no
/// error can be caught there. A text that is not XML can give any number: the reader refuses it at that place.
/// `None` over the limit, or when a tag has too many attributes.
fn depth(text: &str) -> Option<usize> {
    let (mut depth, mut most) = (0_usize, 0);
    let mut rest = text;
    while let Some(start) = rest.find('<') {
        rest = &rest[start..];
        let end = [
            ("<!--", "-->"),
            ("<![CDATA[", "]]>"),
            ("<?", "?>"),
            ("<!", ">"),
            ("</", ">"),
        ]
        .iter()
        .find(|(open, _)| rest.starts_with(open));
        let length = if let Some((open, close)) = end {
            if *open == "</" {
                depth = depth.saturating_sub(1);
            }
            rest[open.len()..]
                .find(close)
                .map(|at| open.len() + at + close.len())
        } else {
            depth += 1;
            most = most.max(depth);
            let mut quote = None;
            let end = rest.char_indices().find(|&(_, c)| {
                match quote {
                    Some(open) if open == c => quote = None,
                    None if matches!(c, '"' | '\'') => quote = Some(c),
                    _ => {}
                }
                quote.is_none() && c == '>'
            });
            if end.is_some_and(|(at, _)| rest[..at].ends_with('/')) {
                depth -= 1;
            }
            let length = end.map_or(rest.len(), |(at, _)| at + 1);
            if most > MAX_DEPTH || rest[..length].matches('=').count() > MAX_ATTRIBUTES {
                return None;
            }
            Some(length)
        };
        let Some(length) = length else { break };
        rest = &rest[length..];
    }
    Some(most)
}

fn style_work(document: &Document, depth: usize) -> usize {
    let (mut styles, mut words) = (0_usize, 0_usize);
    for node in document.descendants().filter(Node::is_element) {
        words += 1 + node.attribute("class").map_or(0, str::len);
        if node.tag_name().name() == "style" {
            styles += text_of(node);
        }
    }
    styles.saturating_mul(words).saturating_mul(depth)
}

/// The bytes of the text in an element.
fn text_of(node: Node) -> usize {
    let texts = node.children().filter(Node::is_text);
    texts.filter_map(|text| text.text()).map(str::len).sum()
}

/// What costs time or memory, counted with everything that is drawn again, by `use` or by a pattern.
#[derive(Clone, Copy, Default)]
struct Cost {
    /// A letter is a shape too.
    elements: usize,
    bytes: usize,
    /// At most, in the lines.
    points: usize,
    /// The steps of the filters.
    effects: usize,
    /// Each time that something is cut out or filtered: it is drawn apart first.
    layers: usize,
}

impl Cost {
    fn of(node: Node) -> Self {
        let number = |name| node.attribute(name).map_or(0, numbers);
        let own: usize = node.attributes().map(|a| a.value().len()).sum();
        let tag = node.tag_name().name();
        let text = text_of(node);
        Self {
            elements: match tag {
                "text" | "tspan" | "textPath" | "tref" | "a" => 1 + text,
                _ => 1,
            },
            bytes: own + text,
            points: number("d") + number("points"),
            effects: match tag {
                "feTurbulence" => node
                    .attribute("numOctaves")
                    .map_or(1, |count| count.trim().parse().unwrap_or(MAX_EFFECTS)),
                _ if tag.starts_with("fe") => 1 + number("kernelMatrix"),
                _ => 0,
            },
            layers: 0,
        }
    }

    /// `None` over a limit.
    fn plus(self, other: Self) -> Option<Self> {
        let sum = Self {
            elements: self.elements.saturating_add(other.elements),
            bytes: self.bytes.saturating_add(other.bytes),
            points: self.points.saturating_add(other.points),
            effects: self.effects.saturating_add(other.effects),
            layers: self.layers.saturating_add(other.layers),
        };
        (sum.elements <= MAX_ELEMENTS
            && sum.bytes <= MAX_GROWN_BYTES
            && sum.effects <= MAX_EFFECTS
            && sum.layers <= MAX_LAYERS)
            .then_some(sum)
    }
}

/// At least as many as the numbers and the commands of a path.
fn numbers(text: &str) -> usize {
    let mut last = ' ';
    text.chars()
        .filter(|&c| {
            let is_new = c.is_ascii_alphabetic() || c.is_ascii_digit() && !last.is_ascii_digit();
            last = c;
            is_new
        })
        .count()
}

/// The larger an arc is, the more pieces it is cut in: billions, for a radius of 50 digits. No drawing has a number of
/// 10 digits.
fn has_huge_number(path: &str) -> bool {
    let (mut digits, mut most, mut is_fraction) = (0, 9, false);
    for c in path.chars() {
        match c {
            '0'..='9' if is_fraction || digits == 0 && c == '0' => {}
            '0'..='9' if digits == most => return true,
            '0'..='9' => digits += 1,
            '+' if most == 1 && digits == 0 => {}
            // the exponent, then anything between two numbers
            'e' | 'E' => (digits, most, is_fraction) = (0, 1, false),
            _ => (digits, most, is_fraction) = (0, 9, c == '.'),
        }
    }
    false
}

/// How much a file grows when everything it names is drawn. A few lines can become billions of shapes.
struct Growth<'a, 'i> {
    ids: HashMap<&'a str, Vec<Node<'a, 'i>>>,
    /// What the styles draw with, for each word of their selectors. "" is for every element.
    styles: HashMap<&'a str, Vec<&'a str>>,
    /// The cost of each node. `None` while it is counted: it names itself, and is cut there.
    seen: HashMap<NodeId, Option<Cost>>,
}

impl<'a, 'i> Growth<'a, 'i> {
    fn new(document: &'a Document<'i>) -> Self {
        let mut ids: HashMap<_, Vec<_>> = HashMap::new();
        let mut styles: HashMap<_, Vec<_>> = HashMap::new();
        for node in document.descendants() {
            if let Some(id) = node.attribute("id") {
                ids.entry(id).or_default().push(node);
            }
            if node.tag_name().name() != "style" {
                continue;
            }
            for rule in node.children().filter_map(|text| text.text()) {
                for rule in rule.split('}') {
                    let (selector, body) = rule.rsplit_once('{').unwrap_or(("*", rule));
                    // more elements than the real ones are matched: only the count must never be too small
                    let every = selector.contains(['*', ':', '[']).then_some("");
                    for word in selector
                        .split(|c: char| !is_word(c))
                        .filter(|w| !w.is_empty())
                        .chain(every)
                    {
                        styles.entry(word).or_default().extend(links(body));
                    }
                }
            }
        }
        styles.retain(|_, ids| !ids.is_empty());
        Self {
            ids,
            styles,
            seen: HashMap::new(),
        }
    }

    fn check(&mut self, root: Node<'a, 'i>) -> Result<(), ImportError> {
        let all = self.count(root, 0)?;
        // a line also has the markers of what holds it, so each point is counted with the largest
        let markers = root
            .descendants()
            .filter(|node| node.tag_name().name() == "marker");
        for marker in markers.collect::<Vec<_>>() {
            let marker = self.count(marker, 0)?;
            if marker.elements.saturating_mul(all.points) > MAX_MARKS {
                return Err(ImportError::TooComplex);
            }
        }
        Ok(())
    }

    fn count(&mut self, node: Node<'a, 'i>, depth: usize) -> Result<Cost, ImportError> {
        if let Some(seen) = self.seen.get(&node.id()) {
            return Ok(seen.unwrap_or_default());
        }
        if depth > MAX_DEPTH {
            return Err(ImportError::TooComplex);
        }
        if node.attribute("d").is_some_and(has_huge_number) {
            return Err(ImportError::TooComplex);
        }
        self.seen.insert(node.id(), None);
        let mut cost = Cost::default()
            .plus(Cost::of(node))
            .ok_or(ImportError::TooComplex)?;

        let mut named: Vec<&str> = node
            .attributes()
            .flat_map(|attribute| {
                let link = (attribute.name() == "href")
                    .then(|| attribute.value().trim().strip_prefix('#'))
                    .flatten();
                links(attribute.value()).chain(link)
            })
            .collect();
        let words = ["class", "id"]
            .into_iter()
            .filter_map(|name| node.attribute(name));
        for word in words
            .flat_map(str::split_whitespace)
            .chain([node.tag_name().name(), ""])
        {
            named.extend(self.styles.get(word).into_iter().flatten());
        }
        let named: Vec<_> = named
            .iter()
            .filter_map(|id| self.ids.get(id))
            .flatten()
            .copied()
            .collect();
        let children = node.children().filter(Node::is_element);
        for (next, is_named) in children
            .map(|next| (next, false))
            .chain(named.into_iter().map(|next| (next, true)))
        {
            let mut more = self.count(next, depth + 1)?;
            if matches!(next.tag_name().name(), "clipPath" | "mask" | "filter") {
                // it draws where it is named, and not where it is written
                more.layers = if is_named { more.layers + 1 } else { 0 };
            }
            cost = cost.plus(more).ok_or(ImportError::TooComplex)?;
        }
        self.seen.insert(node.id(), Some(cost));
        Ok(cost)
    }
}

fn is_word(c: char) -> bool {
    c.is_alphanumeric() || matches!(c, '-' | '_') || !c.is_ascii()
}

/// The ids in the `url(#id)` of a text.
fn links(text: &str) -> impl Iterator<Item = &str> {
    text.split("url(").skip(1).filter_map(|rest| {
        let rest = rest
            .trim_start_matches([' ', '"', '\''])
            .strip_prefix('#')?;
        rest.split([')', '"', '\'']).next().map(str::trim)
    })
}

fn is_visible(tree: &Tree) -> bool {
    let size = tree.size();
    let scale = LOOK / size.width().max(size.height());
    let side = |length: f32| (length * scale).ceil().max(1.0) as u32;
    let Some(mut pixels) = Pixmap::new(side(size.width()), side(size.height())) else {
        return false;
    };
    resvg::render(
        tree,
        Transform::from_scale(scale, scale),
        &mut pixels.as_mut(),
    );
    pixels.pixels().iter().any(|pixel| pixel.alpha() > 0)
}

/// The file that is saved is read once more: it must hold up even when the parser has a fault.
fn check(written: &str) -> Result<(), ImportError> {
    let document =
        Document::parse(written).map_err(|error| ImportError::Damaged(error.to_string()))?;
    let is_safe = document.descendants().filter(Node::is_element).all(|node| {
        TAGS.contains(&node.tag_name().name())
            && node.attributes().all(|attribute| {
                let value = attribute.value();
                match attribute.name() {
                    "href" => value.starts_with('#') || is_image_data(value),
                    name => {
                        !name.starts_with("on")
                            && value.matches("url(").count() == links(value).count()
                    }
                }
            })
    });
    if is_safe {
        Ok(())
    } else {
        Err(ImportError::Unsafe(
            "it holds something else than a drawing",
        ))
    }
}

fn is_image_data(link: &str) -> bool {
    ["data:image/png;", "data:image/jpg;", "data:image/jpeg;"]
        .iter()
        .any(|start| link.starts_with(start))
}

fn has_other_font(document: &Document) -> bool {
    let has_text = document
        .descendants()
        .any(|node| node.has_tag_name(("http://www.w3.org/2000/svg", "text")));
    has_text && !document.input_text().contains("Inter")
}

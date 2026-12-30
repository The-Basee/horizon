//! An SVG can run code, open links, read files, and grow without end. It is read, then written again with its shapes
//! alone.

use std::collections::HashMap;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use resvg::tiny_skia::{Pixmap, Transform};
use resvg::usvg::roxmltree::{self, Document, Node, NodeId, ParsingOptions};
use resvg::usvg::{ImageHrefResolver, ImageKind, Options, Tree, WriteOptions};

use super::{Clean, ImportError, image};
use crate::export::fonts;

/// Counted with everything that is drawn again, by `use` or by a pattern.
const MAX_ELEMENTS: usize = 100_000;
const MAX_GROWN_BYTES: usize = 20 * 1024 * 1024;
const MAX_DEPTH: usize = 200;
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
    if text.split("<!DOCTYPE").skip(1).any(|rest| {
        rest.split('>')
            .next()
            .is_some_and(|head| head.contains('['))
    }) {
        return Err(ImportError::Unsafe("it defines its own entities"));
    }
    if depth(text) > MAX_DEPTH {
        return Err(ImportError::TooComplex);
    }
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

    let has_bad_image = AtomicBool::new(false);
    let options = Options {
        resources_dir: None,
        fontdb: fonts::all(),
        image_href_resolver: ImageHrefResolver {
            resolve_data: Box::new(|_, data, _| {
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
    let written = tree.to_string(&WriteOptions::default());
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
fn depth(text: &str) -> usize {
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
            end.map(|(at, _)| at + 1)
        };
        let Some(length) = length else { break };
        rest = &rest[length..];
    }
    most
}

/// How much a file grows when everything it names is drawn. A few lines can become billions of shapes.
struct Growth<'a, 'i> {
    ids: HashMap<&'a str, Vec<Node<'a, 'i>>>,
    /// What the styles draw with, for each word of their selectors. "" is for every element.
    styles: HashMap<&'a str, Vec<&'a str>>,
    /// The elements and the bytes of each node. `None` while it is counted: it names itself, and is cut there.
    seen: HashMap<NodeId, Option<(usize, usize)>>,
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
        self.count(root, 0).map(|_| ())
    }

    fn count(&mut self, node: Node<'a, 'i>, depth: usize) -> Result<(usize, usize), ImportError> {
        if let Some(seen) = self.seen.get(&node.id()) {
            return Ok(seen.unwrap_or_default());
        }
        if depth > MAX_DEPTH {
            return Err(ImportError::TooComplex);
        }
        self.seen.insert(node.id(), None);
        let own: usize = node.attributes().map(|a| a.value().len()).sum();
        let (mut elements, mut bytes) = (1, own + node.text().map_or(0, str::len));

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
        for next in node.children().filter(Node::is_element).chain(named) {
            let (more_elements, more_bytes) = self.count(next, depth + 1)?;
            elements += more_elements;
            bytes += more_bytes;
            if elements > MAX_ELEMENTS || bytes > MAX_GROWN_BYTES {
                return Err(ImportError::TooComplex);
            }
        }
        self.seen.insert(node.id(), Some((elements, bytes)));
        Ok((elements, bytes))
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

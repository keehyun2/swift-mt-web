//! Minimal XML element tree with CBPR+ friendly pretty printing, built on
//! quick-xml for robust tokenization when reading ISO 20022 documents.

use quick_xml::Reader;
use quick_xml::events::Event;

#[derive(Debug, Clone)]
pub struct XElement {
    pub name: String,
    pub attrs: Vec<(String, String)>,
    pub children: Vec<XNode>,
}

#[derive(Debug, Clone)]
pub enum XNode {
    Element(XElement),
    Text(String),
}

// Tree helpers are exercised by unit tests below and by the mx parse pipeline.
#[allow(dead_code)]
impl XElement {
    pub fn new(name: &str) -> Self {
        Self {
            name: name.to_string(),
            attrs: Vec::new(),
            children: Vec::new(),
        }
    }

    pub fn with_attr(mut self, name: &str, value: &str) -> Self {
        self.attrs.push((name.to_string(), value.to_string()));
        self
    }

    /// Append a child element and return a mutable reference for chaining.
    pub fn push_element(&mut self, el: XElement) -> &mut XElement {
        self.children.push(XNode::Element(el));
        let idx = self.children.len() - 1;
        match &mut self.children[idx] {
            XNode::Element(el) => el,
            XNode::Text(_) => unreachable!(),
        }
    }

    /// Append a child element by name with optional text content.
    pub fn push_text_el(&mut self, name: &str, text: impl Into<String>) -> &mut XElement {
        self.push_element(XElement::new(name).with_text(text))
    }

    pub fn with_text(mut self, text: impl Into<String>) -> Self {
        self.children.push(XNode::Text(text.into()));
        self
    }

    /// Concatenated (unescaped) text content of this element, trimmed.
    pub fn text(&self) -> String {
        let mut out = String::new();
        for child in &self.children {
            if let XNode::Text(t) = child {
                out.push_str(t);
            }
        }
        out.trim().to_string()
    }

    pub fn attr(&self, name: &str) -> Option<&str> {
        self.attrs
            .iter()
            .find(|(k, _)| k == name)
            .map(|(_, v)| v.as_str())
    }

    pub fn child(&self, name: &str) -> Option<&XElement> {
        self.children.iter().find_map(|c| match c {
            XNode::Element(el) if el.name == name => Some(el),
            _ => None,
        })
    }

    pub fn children_named(&self, name: &str) -> Vec<&XElement> {
        self.children
            .iter()
            .filter_map(|c| match c {
                XNode::Element(el) if el.name == name => Some(el),
                _ => None,
            })
            .collect()
    }

    /// Walk a nested child path, e.g. `["GrpHdr", "SttlmInf", "SttlmAcct"]`.
    pub fn path(&self, path: &[&str]) -> Option<&XElement> {
        let mut current = self;
        for name in path {
            current = current.child(name)?;
        }
        Some(current)
    }

    /// Text content of a nested child path.
    pub fn text_path(&self, path: &[&str]) -> Option<String> {
        self.path(path).map(XElement::text)
    }

    /// All descendants (depth-first) with the given local name.
    pub fn descendants(&self, name: &str) -> Vec<&XElement> {
        let mut out = Vec::new();
        self.collect_descendants(name, &mut out);
        out
    }

    fn collect_descendants<'a>(&'a self, name: &str, out: &mut Vec<&'a XElement>) {
        for child in &self.children {
            if let XNode::Element(el) = child {
                if el.name == name {
                    out.push(el);
                }
                el.collect_descendants(name, out);
            }
        }
    }
}

/// Parse an XML document string into the root [`XElement`].
pub fn parse_xml(input: &str) -> Result<XElement, String> {
    let mut reader = Reader::from_str(input);
    reader.config_mut().trim_text(true);

    let mut stack: Vec<XElement> = Vec::new();
    let mut root: Option<XElement> = None;

    loop {
        match reader.read_event() {
            Ok(Event::Start(bs)) => {
                let el = build_element(&bs)?;
                stack.push(el);
            }
            Ok(Event::Empty(bs)) => {
                let el = build_element(&bs)?;
                attach(&mut stack, &mut root, el)?;
            }
            Ok(Event::End(_)) => {
                let el = stack.pop().ok_or("malformed XML: unbalanced end tag")?;
                attach(&mut stack, &mut root, el)?;
            }
            Ok(Event::Text(t)) => {
                let raw = t.unescape().map_err(|e| format!("XML text error: {e}"))?;
                let text = raw.to_string();
                if !text.trim().is_empty()
                    && let Some(top) = stack.last_mut()
                {
                    top.children.push(XNode::Text(text));
                }
            }
            Ok(Event::CData(t)) => {
                if let Some(top) = stack.last_mut() {
                    top.children
                        .push(XNode::Text(String::from_utf8_lossy(&t).to_string()));
                }
            }
            Ok(Event::Eof) => break,
            Ok(_) => {}
            Err(e) => return Err(format!("XML parse error: {e}")),
        }
    }

    if !stack.is_empty() {
        return Err("malformed XML: unclosed elements remain".to_string());
    }
    root.ok_or_else(|| "XML document contains no root element".to_string())
}

fn attach(stack: &mut [XElement], root: &mut Option<XElement>, el: XElement) -> Result<(), String> {
    if let Some(top) = stack.last_mut() {
        top.children.push(XNode::Element(el));
    } else if root.is_none() {
        *root = Some(el);
    } else {
        return Err("malformed XML: multiple root elements".to_string());
    }
    Ok(())
}

fn build_element(bs: &quick_xml::events::BytesStart<'_>) -> Result<XElement, String> {
    let full = String::from_utf8_lossy(bs.name().as_ref()).to_string();
    let name = local_name(&full);
    let mut el = XElement::new(&name);
    for attr in bs.attributes() {
        let attr = attr.map_err(|e| format!("XML attribute error: {e}"))?;
        let key_full = String::from_utf8_lossy(attr.key.as_ref()).to_string();
        let key = local_name(&key_full);
        let raw_value = String::from_utf8_lossy(&attr.value).to_string();
        let value = unescape(&raw_value)?;
        el.attrs.push((key, value));
    }
    Ok(el)
}

fn unescape(value: &str) -> Result<String, String> {
    if !value.contains('&') {
        return Ok(value.to_string());
    }
    quick_xml::escape::unescape(value)
        .map(|cow| cow.to_string())
        .or_else(|_| Ok(value.to_string()))
}

/// Strip any namespace prefix (`ns:Tag` -> `Tag`).
fn local_name(full: &str) -> String {
    match full.rsplit_once(':') {
        Some((_, local)) => local.to_string(),
        None => full.to_string(),
    }
}

pub fn escape_xml_text(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for ch in value.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            _ => out.push(ch),
        }
    }
    out
}

pub fn escape_xml_attr(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for ch in value.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            _ => out.push(ch),
        }
    }
    out
}

/// Pretty-print an element tree with 2-space indentation.
pub fn write_pretty(root: &XElement) -> String {
    let mut out = String::new();
    write_element(root, 0, &mut out);
    out
}

fn write_element(el: &XElement, indent: usize, out: &mut String) {
    let pad = "  ".repeat(indent);
    out.push_str(&pad);
    out.push('<');
    out.push_str(&el.name);
    for (k, v) in &el.attrs {
        out.push(' ');
        out.push_str(&escape_xml_attr(k));
        out.push_str("=\"");
        out.push_str(&escape_xml_attr(v));
        out.push('"');
    }

    if el.children.is_empty() {
        out.push_str("/>\n");
        return;
    }

    out.push('>');

    let single_text = el.children.len() == 1 && matches!(el.children[0], XNode::Text(_));
    if single_text {
        if let XNode::Text(t) = &el.children[0] {
            out.push_str(&escape_xml_text(t));
        }
        out.push_str("</");
        out.push_str(&el.name);
        out.push_str(">\n");
        return;
    }

    out.push('\n');
    for child in &el.children {
        match child {
            XNode::Element(child_el) => write_element(child_el, indent + 1, out),
            XNode::Text(t) => {
                out.push_str(&"  ".repeat(indent + 1));
                out.push_str(&escape_xml_text(t));
                out.push('\n');
            }
        }
    }
    out.push_str(&pad);
    out.push_str("</");
    out.push_str(&el.name);
    out.push_str(">\n");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_and_write_roundtrip() {
        let xml = r#"<?xml version="1.0"?>
<Root xmlns="urn:test">
  <Child a="1" b="a&amp;b">text &lt;here&gt;</Child>
  <Empty/>
  <Parent>
    <Leaf/>
    <Leaf>second</Leaf>
  </Parent>
</Root>"#;
        let root = parse_xml(xml).unwrap();
        assert_eq!(root.name, "Root");
        assert_eq!(root.attr("xmlns"), Some("urn:test"));
        let child = root.child("Child").unwrap();
        assert_eq!(child.text(), "text <here>");
        assert_eq!(child.attr("b"), Some("a&b"));
        assert!(root.child("Empty").unwrap().children.is_empty());
        let leaves = root.descendants("Leaf");
        assert_eq!(leaves.len(), 2);

        let written = write_pretty(&root);
        assert!(written.starts_with("<Root xmlns=\"urn:test\">\n"));
        assert!(written.contains("text &lt;here&gt;"));
        assert!(written.contains("<Empty/>\n"));
        // Re-parse written output and compare structure
        let reparsed = parse_xml(&written).unwrap();
        assert_eq!(reparsed.child("Child").unwrap().text(), "text <here>");
    }

    #[test]
    fn parse_namespaced_tags() {
        let xml = r#"<Doc xmlns="urn:x"><ns:Inner xmlns:ns="urn:y">v</ns:Inner></Doc>"#;
        let root = parse_xml(xml).unwrap();
        assert_eq!(root.child("Inner").unwrap().text(), "v");
    }

    #[test]
    fn parse_error_on_garbage() {
        assert!(parse_xml("<A><B></A>").is_err());
        assert!(parse_xml("").is_err());
    }
}

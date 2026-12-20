//! ISO 20022 MX (CBPR+) bidirectional conversion between MT messages and
//! pacs.008.001.08 / pacs.009.001.08 / camt.053.001.08, built on the
//! strongly-typed `mx-message` crate models with quick-xml serialization.

pub mod camt053;
pub mod pacs008;
pub mod pacs009;
pub mod xml;

use chrono::NaiveDate;
use quick_xml::se::to_string as xml_to_string;
use swift_mt_message::fields::swift_utils::get_currency_decimals;
use swift_mt_message::{
    ParsedSwiftMessage, SwiftMessage,
    fields::{
        Field50OrderingCustomerAFK, Field52OrderingInstitution, Field53SenderCorrespondent,
        Field54ReceiverCorrespondent, Field56Intermediary, Field57AccountWithInstitution, Field58,
        Field59,
    },
};

use crate::dto::{
    ApiError, MxEquivalentSpec, MxFieldMapping, MxParseRequest, MxParseResponse, ToMxResponse,
    ValidationSummary,
};
use crate::mx::xml::{XElement, parse_xml, write_pretty};

pub const APP_HDR_DEFINITION: &str = "head.001.001.02";
pub const APP_HDR_NAMESPACE: &str = "urn:iso:std:iso:20022:tech:xsd:head.001.001.02";
pub const BIZ_SVC_CORE: &str = "swift.cbprplus.02";
pub const BIZ_SVC_COV: &str = "swift.cbprplus.cov.02";

/// Default BICs used when parsing a standalone Document without an AppHdr
/// and without derivable agents.
pub const DEFAULT_SENDER_BIC: &str = "DEUTDEFF";
pub const DEFAULT_RECEIVER_BIC: &str = "CHASUS33";

// ---------------------------------------------------------------------------
// Mapping builder
// ---------------------------------------------------------------------------

#[derive(Debug, Default)]
pub struct MappingBuilder {
    pub mappings: Vec<MxFieldMapping>,
    pub warnings: Vec<String>,
}

impl MappingBuilder {
    #[allow(clippy::too_many_arguments)]
    pub fn add(
        &mut self,
        id: &str,
        mt_tag: &str,
        mt_label: &str,
        mt_value: &str,
        mx_path: &str,
        mx_element: &str,
        mx_value: &str,
        status: &str,
    ) {
        self.add_note(
            id, mt_tag, mt_label, mt_value, mx_path, mx_element, mx_value, status, None,
        );
    }

    #[allow(clippy::too_many_arguments)]
    pub fn add_note(
        &mut self,
        id: &str,
        mt_tag: &str,
        mt_label: &str,
        mt_value: &str,
        mx_path: &str,
        mx_element: &str,
        mx_value: &str,
        status: &str,
        note: Option<&str>,
    ) {
        self.mappings.push(MxFieldMapping {
            id: id.to_string(),
            mt_tag: mt_tag.to_string(),
            mt_label: mt_label.to_string(),
            mt_value: mt_value.to_string(),
            mx_path: mx_path.to_string(),
            mx_element: mx_element.to_string(),
            mx_value: mx_value.to_string(),
            status: status.to_string(),
            note: note.map(str::to_string),
        });
    }

    pub fn warn(&mut self, message: impl Into<String>) {
        self.warnings.push(message.into());
    }

    /// Record a mapping for an MT field that has no MX equivalent.
    pub fn add_lossy_unmapped(&mut self, id: &str, mt_tag: &str, mt_label: &str, mt_value: &str) {
        self.add_note(
            id,
            mt_tag,
            mt_label,
            mt_value,
            "",
            "",
            "",
            "lossy",
            Some("No direct CBPR+ MX equivalent mapped"),
        );
    }
}

/// Collect mx-message validation errors into warning strings.
pub fn mx_validation_warnings(
    doc: &impl mx_message::validation::Validate,
    path: &str,
) -> Vec<String> {
    use mx_message::parse_result::{ErrorCollector, ParserConfig};

    let mut collector = ErrorCollector::new();
    doc.validate(path, &ParserConfig::default(), &mut collector);
    collector
        .errors()
        .into_iter()
        .map(|e| {
            let mut msg = format!("MX validation {}: {}", e.code, e.message);
            if let Some(p) = &e.path {
                msg.push_str(&format!(" (at {p})"));
            }
            msg
        })
        .collect()
}

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------

/// Format an amount with ISO 20022 dot-decimal notation using currency-specific
/// precision (same precision rules as the MT library).
pub fn format_mx_amount(amount: f64, currency: &str) -> String {
    let decimals = get_currency_decimals(currency) as usize;
    format!("{amount:.decimals$}")
}

pub fn date_to_mx(date: NaiveDate) -> String {
    date.format("%Y-%m-%d").to_string()
}

/// ISO 8601 timestamp derived deterministically from a date (tests stay stable).
pub fn mx_datetime(date: &str) -> String {
    format!("{date}T00:00:00+00:00")
}

/// Parse an ISO 20022 date (`YYYY-MM-DD`, optionally with a trailing time
/// component, or compact `YYYYMMDD`).
pub fn parse_mx_date(value: &str) -> Result<NaiveDate, String> {
    let trimmed = value.trim();
    let date_part = trimmed.split('T').next().unwrap_or(trimmed);
    if date_part.len() == 10 {
        NaiveDate::parse_from_str(date_part, "%Y-%m-%d")
            .map_err(|e| format!("invalid ISO date '{value}': {e}"))
    } else if date_part.len() == 8 {
        NaiveDate::parse_from_str(date_part, "%Y%m%d")
            .map_err(|e| format!("invalid ISO date '{value}': {e}"))
    } else {
        Err(format!(
            "invalid ISO date '{value}': expected YYYY-MM-DD or YYYYMMDD"
        ))
    }
}

/// Format an exchange rate without trailing zeros.
pub fn format_mx_rate(rate: f64) -> String {
    format!("{rate}")
}

/// Wrap free text into MT-style lines (max `width` chars per line, max
/// `max_lines` lines). Returns the lines and whether content was truncated.
pub fn wrap_mt_lines(text: &str, width: usize, max_lines: usize) -> (Vec<String>, bool) {
    let mut lines = Vec::new();
    let mut truncated = false;
    let mut rest: String = text.trim().to_string();
    while !rest.is_empty() && lines.len() < max_lines {
        if rest.chars().count() <= width {
            lines.push(rest.clone());
            rest = String::new();
        } else {
            let cut: String = rest.chars().take(width).collect();
            lines.push(cut);
            rest = rest.chars().skip(width).collect();
        }
    }
    if !rest.is_empty() {
        truncated = true;
    }
    if lines.is_empty() {
        lines.push(String::new());
    }
    (lines, truncated)
}

pub fn looks_like_iban(value: &str) -> bool {
    let v = value.trim();
    v.len() >= 15
        && v.len() <= 34
        && v.chars().take(2).all(|c| c.is_ascii_alphabetic())
        && v.chars().skip(2).all(|c| c.is_ascii_alphanumeric())
        && v.chars().nth(2).is_some_and(|c| c.is_ascii_digit())
}

/// Generate a deterministic UUID-formatted (v4-shaped) UETR from a seed so
/// generated MX output is stable for identical input.
pub fn deterministic_uetr(seed: &str) -> String {
    fn fnv1a(seed: &str, offset: u64) -> u64 {
        let mut hash = offset;
        for b in seed.as_bytes() {
            hash ^= u64::from(*b);
            hash = hash.wrapping_mul(0x100000001b3);
        }
        hash
    }
    let a = fnv1a(seed, 0xcbf2_9ce4_8422_2325);
    let b = fnv1a(&format!("{seed}|uetr"), 0xcbf2_9ce4_8422_2325);
    let hex = |v: u64| format!("{v:032x}");
    let (a, b) = (hex(a), hex(b));
    format!(
        "{}-{}-4{}-9{}-{}",
        &a[0..8],
        &a[8..12],
        &a[13..16],
        &b[0..3],
        &b[3..15]
    )
}

pub fn pad_bic_12(bic: &str) -> String {
    if bic.chars().count() >= 12 {
        bic.chars().take(12).collect()
    } else {
        format!("{bic:X<12}")
    }
}

pub fn normalized_party_id(value: &str) -> String {
    value.trim().trim_start_matches('/').to_string()
}

// ---------------------------------------------------------------------------
// Shared MT party extraction (MT -> MX)
// ---------------------------------------------------------------------------

/// Normalized party description extracted from MT party fields.
#[derive(Debug, Default, Clone)]
pub struct PartyInfo {
    /// Account or party identifier without the leading slash
    pub party_id: Option<String>,
    pub bic: Option<String>,
    /// First name/address line (party name)
    pub name: Option<String>,
    /// Remaining name/address lines
    pub addr_lines: Vec<String>,
    /// Option-B style location
    pub location: Option<String>,
}

fn split_name_address(lines: &[String]) -> (Option<String>, Vec<String>) {
    match lines.split_first() {
        Some((first, rest)) => (Some(first.trim().to_string()), rest.to_vec()),
        None => (None, Vec::new()),
    }
}

fn normalized_party_id_opt(value: &Option<String>) -> Option<String> {
    value
        .as_ref()
        .map(|v| normalized_party_id(v))
        .filter(|v| !v.is_empty())
}

/// Strip `n/` line-number prefixes from 50F/59F style lines.
fn split_numbered_lines(lines: &[String]) -> (Option<String>, Vec<String>) {
    let stripped: Vec<String> = lines
        .iter()
        .map(|l| {
            let bytes = l.as_bytes();
            if bytes.len() >= 2 && bytes[1] == b'/' && bytes[0].is_ascii_digit() {
                l[2..].trim().to_string()
            } else {
                l.trim().to_string()
            }
        })
        .collect();
    split_name_address(&stripped)
}

pub fn party_from_field50(field: &Field50OrderingCustomerAFK) -> PartyInfo {
    match field {
        Field50OrderingCustomerAFK::A(f) => PartyInfo {
            party_id: normalized_party_id_opt(&f.party_identifier),
            bic: Some(f.bic.clone()),
            ..Default::default()
        },
        Field50OrderingCustomerAFK::F(f) => {
            let (name, rest) = split_numbered_lines(&f.name_and_address);
            PartyInfo {
                party_id: normalized_party_id_opt(&Some(f.party_identifier.clone())),
                name,
                addr_lines: rest,
                ..Default::default()
            }
        }
        Field50OrderingCustomerAFK::K(f) => {
            let (name, rest) = split_name_address(&f.name_and_address);
            PartyInfo {
                party_id: normalized_party_id_opt(&f.account),
                name,
                addr_lines: rest,
                ..Default::default()
            }
        }
    }
}

pub fn party_from_field52(field: &Field52OrderingInstitution) -> PartyInfo {
    match field {
        Field52OrderingInstitution::A(f) => PartyInfo {
            party_id: normalized_party_id_opt(&f.party_identifier),
            bic: Some(f.bic.clone()),
            ..Default::default()
        },
        Field52OrderingInstitution::D(f) => {
            let (name, rest) = split_name_address(&f.name_and_address);
            PartyInfo {
                party_id: normalized_party_id_opt(&f.party_identifier),
                name,
                addr_lines: rest,
                ..Default::default()
            }
        }
    }
}

pub fn party_from_field53(field: &Field53SenderCorrespondent) -> PartyInfo {
    match field {
        Field53SenderCorrespondent::A(f) => PartyInfo {
            party_id: normalized_party_id_opt(&f.party_identifier),
            bic: Some(f.bic.clone()),
            ..Default::default()
        },
        Field53SenderCorrespondent::B(f) => PartyInfo {
            party_id: normalized_party_id_opt(&f.party_identifier),
            location: f.location.clone(),
            ..Default::default()
        },
        Field53SenderCorrespondent::D(f) => {
            let (name, rest) = split_name_address(&f.name_and_address);
            PartyInfo {
                party_id: normalized_party_id_opt(&f.party_identifier),
                name,
                addr_lines: rest,
                ..Default::default()
            }
        }
    }
}

pub fn party_from_field54(field: &Field54ReceiverCorrespondent) -> PartyInfo {
    match field {
        Field54ReceiverCorrespondent::A(f) => PartyInfo {
            party_id: normalized_party_id_opt(&f.party_identifier),
            bic: Some(f.bic.clone()),
            ..Default::default()
        },
        Field54ReceiverCorrespondent::B(f) => PartyInfo {
            party_id: normalized_party_id_opt(&f.party_identifier),
            location: f.location.clone(),
            ..Default::default()
        },
        Field54ReceiverCorrespondent::D(f) => {
            let (name, rest) = split_name_address(&f.name_and_address);
            PartyInfo {
                party_id: normalized_party_id_opt(&f.party_identifier),
                name,
                addr_lines: rest,
                ..Default::default()
            }
        }
    }
}

pub fn party_from_field56(field: &Field56Intermediary) -> PartyInfo {
    match field {
        Field56Intermediary::A(f) => PartyInfo {
            party_id: normalized_party_id_opt(&f.party_identifier),
            bic: Some(f.bic.clone()),
            ..Default::default()
        },
        Field56Intermediary::C(f) => PartyInfo {
            party_id: Some(normalized_party_id(&f.party_identifier)),
            ..Default::default()
        },
        Field56Intermediary::D(f) => {
            let (name, rest) = split_name_address(&f.name_and_address);
            PartyInfo {
                party_id: normalized_party_id_opt(&f.party_identifier),
                name,
                addr_lines: rest,
                ..Default::default()
            }
        }
    }
}

pub fn party_from_field57(field: &Field57AccountWithInstitution) -> PartyInfo {
    match field {
        Field57AccountWithInstitution::A(f) => PartyInfo {
            party_id: normalized_party_id_opt(&f.party_identifier),
            bic: Some(f.bic.clone()),
            ..Default::default()
        },
        Field57AccountWithInstitution::B(f) => PartyInfo {
            party_id: normalized_party_id_opt(&f.party_identifier),
            location: f.location.clone(),
            ..Default::default()
        },
        Field57AccountWithInstitution::C(f) => PartyInfo {
            party_id: Some(normalized_party_id(&f.party_identifier)),
            ..Default::default()
        },
        Field57AccountWithInstitution::D(f) => {
            let (name, rest) = split_name_address(&f.name_and_address);
            PartyInfo {
                party_id: normalized_party_id_opt(&f.party_identifier),
                name,
                addr_lines: rest,
                ..Default::default()
            }
        }
    }
}

pub fn party_from_field58(field: &Field58) -> PartyInfo {
    match field {
        Field58::A(f) => PartyInfo {
            party_id: normalized_party_id_opt(&f.party_identifier),
            bic: Some(f.bic.clone()),
            ..Default::default()
        },
        Field58::D(f) => {
            let (name, rest) = split_name_address(&f.name_and_address);
            PartyInfo {
                party_id: normalized_party_id_opt(&f.party_identifier),
                name,
                addr_lines: rest,
                ..Default::default()
            }
        }
    }
}

pub fn party_from_field59(field: &Field59) -> PartyInfo {
    match field {
        Field59::A(f) => PartyInfo {
            party_id: normalized_party_id_opt(&f.account),
            bic: Some(f.bic.clone()),
            ..Default::default()
        },
        Field59::F(f) => {
            let (name, rest) = split_numbered_lines(&f.name_and_address);
            PartyInfo {
                party_id: normalized_party_id_opt(&f.party_identifier),
                name,
                addr_lines: rest,
                ..Default::default()
            }
        }
        Field59::NoOption(f) => {
            let (name, rest) = split_name_address(&f.name_and_address);
            PartyInfo {
                party_id: normalized_party_id_opt(&f.account),
                name,
                addr_lines: rest,
                ..Default::default()
            }
        }
    }
}

/// Format an amount with SWIFT comma-decimal notation and currency-specific
/// precision — used for the MT side of mapping rows.
pub fn format_mt_amount(amount: f64, currency: &str) -> String {
    swift_mt_message::fields::swift_utils::format_swift_amount_for_currency(amount, currency)
}

// ---------------------------------------------------------------------------
// MX -> MT party helpers
// ---------------------------------------------------------------------------

/// Build MT name/address lines from a name plus address lines, with a
/// fallback placeholder when both are empty.
pub fn party_lines(name: Option<String>, addr_lines: Vec<String>) -> Vec<String> {
    let mut lines = Vec::new();
    if let Some(name) = name.filter(|n| !n.trim().is_empty()) {
        lines.push(name);
    }
    lines.extend(addr_lines.into_iter().filter(|l| !l.trim().is_empty()));
    if lines.is_empty() {
        lines.push("UNKNOWN".to_string());
    }
    lines.into_iter().take(4).collect()
}

// ---------------------------------------------------------------------------
// Envelope building / pretty printing
// ---------------------------------------------------------------------------

/// Serialize a strongly-typed mx-message Document model to its XML fragment
/// (single root element, via quick-xml serde on the mx-message struct). The
/// namespace attribute is applied to the `<Document>` container by
/// [`build_envelope`], not to the inner message element.
pub fn serialize_document<T: serde::Serialize>(
    doc: &T,
    struct_name: &str,
    element_name: &str,
) -> Result<String, ApiError> {
    let raw = xml_to_string(doc)
        .map_err(|e| ApiError::internal(format!("MX XML serialization failed: {e}")))?;
    Ok(raw
        .replace(&format!("<{struct_name}>"), &format!("<{element_name}>"))
        .replace(&format!("</{struct_name}>"), &format!("</{element_name}>")))
}

/// Serialize the Business Application Header with its namespace attribute.
pub fn serialize_app_hdr(app_hdr: &mx_message::header::AppHdr) -> Result<String, ApiError> {
    let raw = xml_to_string(app_hdr)
        .map_err(|e| ApiError::internal(format!("MX AppHdr serialization failed: {e}")))?;
    Ok(raw.replacen(
        "<AppHdr>",
        &format!("<AppHdr xmlns=\"{APP_HDR_NAMESPACE}\">"),
        1,
    ))
}

/// Combine AppHdr + Document fragments into a pretty-printed CBPR+ <Envelope>.
/// The document fragment (a single ISO 20022 message element) is wrapped in
/// the CBPR+ `<Document xmlns="...">` container, matching the mx-message
/// envelope format.
pub fn build_envelope(
    app_hdr_xml: &str,
    document_xml: &str,
    doc_namespace: &str,
) -> Result<String, ApiError> {
    let combined = format!(
        "<Envelope>{app_hdr_xml}<Document xmlns=\"{doc_namespace}\">{document_xml}</Document></Envelope>"
    );
    let tree = parse_xml(&combined).map_err(ApiError::parse_error)?;
    Ok(write_pretty(&tree))
}

// ---------------------------------------------------------------------------
// Header helpers (shared by MT -> MX converters)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone)]
pub struct MxContext {
    pub sender: String,
    pub receiver: String,
    pub msg_id: String,
    pub cre_dt: String,
    pub msg_def: String,
    pub biz_svc: String,
}

impl MxContext {
    /// Build the strongly-typed Business Application Header (head.001.001.02).
    pub fn build_app_hdr(&self) -> mx_message::header::AppHdr {
        mx_message::header::AppHdr {
            fr: fi_party(&self.sender),
            to: fi_party(&self.receiver),
            biz_msg_idr: self.msg_id.clone(),
            msg_def_idr: self.msg_def.clone(),
            biz_svc: self.biz_svc.clone(),
            cre_dt: self.cre_dt.clone(),
            ..Default::default()
        }
    }

    pub fn document_namespace(&self) -> String {
        format!("urn:iso:std:iso:20022:tech:xsd:{}", self.msg_def)
    }
}

/// `<Fr><FIId><FinInstnId><BICFI>..</BICFI></FinInstnId></FIId></Fr>` party
/// used by the Business Application Header.
pub fn fi_party(bic: &str) -> mx_message::header::bah_pacs_008_001_08::Party44Choice1 {
    use mx_message::header::bah_pacs_008_001_08::{
        BranchAndFinancialInstitutionIdentification62, FinancialInstitutionIdentification182,
        Party44Choice1,
    };
    Party44Choice1 {
        fi_id: Some(BranchAndFinancialInstitutionIdentification62 {
            fin_instn_id: FinancialInstitutionIdentification182 {
                bicfi: bic.to_string(),
                ..Default::default()
            },
        }),
    }
}

/// Sender/receiver BICs from the MT envelope headers.
pub fn header_parties<T: swift_mt_message::traits::SwiftMessageBody>(
    msg: &SwiftMessage<T>,
) -> (String, String) {
    let sender = msg.basic_header.sender_bic.clone();
    let receiver = match &msg.application_header {
        swift_mt_message::headers::ApplicationHeader::Input(input) => input.receiver_bic.clone(),
        swift_mt_message::headers::ApplicationHeader::Output(_) => sender.clone(),
    };
    (sender, receiver)
}

pub fn uetr_of<T: swift_mt_message::traits::SwiftMessageBody>(
    msg: &SwiftMessage<T>,
) -> Option<String> {
    msg.user_header
        .as_ref()
        .and_then(|u| u.unique_end_to_end_reference.clone())
        .filter(|v| !v.trim().is_empty())
}

// ---------------------------------------------------------------------------
// Top-level dispatch: MT -> MX
// ---------------------------------------------------------------------------

pub fn convert_to_mx(
    parsed: ParsedSwiftMessage,
    mx_spec: &MxEquivalentSpec,
    fin: String,
    validation: ValidationSummary,
    mt_code: String,
) -> Result<ToMxResponse, ApiError> {
    let (xml, mappings, warnings) = match parsed {
        ParsedSwiftMessage::MT103(msg) => pacs008::mt103_to_pacs008(&msg),
        ParsedSwiftMessage::MT202(msg) => pacs009::mt202_to_pacs009(&msg),
        ParsedSwiftMessage::MT940(msg) => camt053::mt940_to_camt053(&msg),
        ParsedSwiftMessage::MT950(msg) => camt053::mt950_to_camt053(&msg),
        other => {
            return Err(ApiError::unsupported_mx_conversion(format!(
                "MT{} does not support MX (CBPR+) conversion; supported types: MT103, MT202, MT940, MT950",
                other.message_type()
            )));
        }
    };

    let mx_definition = mx_spec.message_definition.clone();
    Ok(ToMxResponse {
        mx_namespace: format!("urn:iso:std:iso:20022:tech:xsd:{mx_definition}"),
        mx_type: mx_spec.code.clone(),
        mx_definition,
        app_hdr_definition: APP_HDR_DEFINITION.to_string(),
        mt_code,
        fin,
        xml,
        mappings,
        warnings,
        validation,
    })
}

// ---------------------------------------------------------------------------
// Top-level dispatch: MX -> MT
// ---------------------------------------------------------------------------

/// Extracted Business Application Header info (from the XML tree).
#[derive(Debug, Default, Clone)]
pub struct AppHdrInfo {
    pub sender: Option<String>,
    pub receiver: Option<String>,
    #[allow(dead_code)]
    pub biz_msg_idr: Option<String>,
    pub msg_def_idr: Option<String>,
    #[allow(dead_code)]
    pub biz_svc: Option<String>,
}

/// Input to the MX -> MT converters.
pub struct MxDocumentInput {
    #[allow(dead_code)]
    pub mx_type: String,
    #[allow(dead_code)]
    pub mx_definition: String,
    pub app_hdr: Option<AppHdrInfo>,
    /// Raw inner XML of the Document (root element = ISO 20022 message element)
    pub inner_xml: String,
    /// True when the Document contains an UndrlygCstmrCdtTrf element (pacs.009 COV)
    pub is_cov: bool,
}

pub struct MxParseOutcome {
    pub mt_code: String,
    pub data: serde_json::Value,
    pub fin: String,
    pub validation: ValidationSummary,
    pub mappings: Vec<MxFieldMapping>,
    pub warnings: Vec<String>,
}

pub fn parse_mx_to_mt(req: MxParseRequest) -> Result<MxParseResponse, ApiError> {
    if req.xml.trim().is_empty() {
        return Err(ApiError::bad_request(
            "XML payload cannot be empty",
            Some("xml".to_string()),
        ));
    }

    let root = parse_xml(&req.xml).map_err(ApiError::parse_error)?;

    const MESSAGE_ELEMENTS: [&str; 3] = ["FIToFICstmrCdtTrf", "FICdtTrf", "BkToCstmrStmt"];

    let (app_hdr_el, document_el, raw_inner) = match root.name.as_str() {
        "Envelope" => {
            let doc = root.child("Document").ok_or_else(|| {
                ApiError::parse_error("<Envelope> is missing a <Document> element")
            })?;
            (
                root.child("AppHdr"),
                Some(doc),
                extract_section(&req.xml, "Document"),
            )
        }
        "Document" => (
            root.child("AppHdr"),
            Some(&root),
            extract_section(&req.xml, "Document"),
        ),
        name if MESSAGE_ELEMENTS.contains(&name) => {
            // Bare ISO 20022 message element (no <Document> wrapper at all)
            (root.child("AppHdr"), Some(&root), Some(req.xml.clone()))
        }
        _ => (
            root.child("AppHdr"),
            root.child("Document"),
            extract_section(&req.xml, "Document"),
        ),
    };
    let document_el = document_el.ok_or_else(|| {
        ApiError::parse_error(
            "XML must contain a CBPR+ <Document> element (optionally wrapped in <Envelope> with <AppHdr>)",
        )
    })?;

    let app_hdr = app_hdr_el.map(extract_app_hdr);

    // Raw inner XML of the Document element (for typed mx-message deserialization)
    let inner_xml = raw_inner.ok_or_else(|| {
        ApiError::parse_error("Unable to extract <Document> content from the XML payload")
    })?;

    let is_cov = !document_el.descendants("UndrlygCstmrCdtTrf").is_empty();

    // Detect the MX type from AppHdr/MsgDefIdr, the Document namespace, or the
    // ISO 20022 root element name.
    let mut detected_definition: Option<String> = app_hdr
        .as_ref()
        .and_then(|h| h.msg_def_idr.clone())
        .filter(|v| !v.is_empty());
    if detected_definition.is_none() {
        detected_definition = document_el.attr("xmlns").and_then(|ns| {
            ns.rsplit(':')
                .next()
                .map(str::to_string)
                .filter(|def| def.contains('.'))
        });
    }
    if detected_definition.is_none() {
        detected_definition = document_el.children.iter().find_map(|c| match c {
            xml::XNode::Element(el) => match el.name.as_str() {
                "FIToFICstmrCdtTrf" => Some("pacs.008.001.08".to_string()),
                "FICdtTrf" => Some("pacs.009.001.08".to_string()),
                "BkToCstmrStmt" => Some("camt.053.001.08".to_string()),
                _ => None,
            },
            xml::XNode::Text(_) => None,
        });
    }

    let mx_type = detected_definition
        .as_deref()
        .and_then(extract_mx_type)
        .or_else(|| {
            // Fall back to the document element name, then to its first child
            let from_name = |name: &str| match name {
                "FIToFICstmrCdtTrf" => Some("pacs.008".to_string()),
                "FICdtTrf" => Some("pacs.009".to_string()),
                "BkToCstmrStmt" => Some("camt.053".to_string()),
                _ => None,
            };
            from_name(&document_el.name).or_else(|| {
                document_el.children.iter().find_map(|c| match c {
                    xml::XNode::Element(el) => from_name(&el.name),
                    xml::XNode::Text(_) => None,
                })
            })
        })
        .ok_or_else(|| {
            ApiError::unsupported_mx_conversion(
                "Unable to detect MX message type: no MsgDefIdr, Document namespace, or known ISO 20022 root element (FIToFICstmrCdtTrf / FICdtTrf / BkToCstmrStmt)",
            )
        })?;

    let mx_definition = detected_definition
        .filter(|def| valid_mx_definition(def))
        .unwrap_or_else(|| format!("{mx_type}.001.08"));

    let input = MxDocumentInput {
        mx_type: mx_type.clone(),
        mx_definition: mx_definition.clone(),
        app_hdr,
        inner_xml,
        is_cov,
    };

    // Resolve target MT code (with hint validation)
    let target = match req.target_mt.as_deref() {
        Some(hint) => {
            let upper = hint.trim().to_ascii_uppercase();
            let with_mt = if upper.starts_with("MT") {
                upper
            } else {
                format!("MT{upper}")
            };
            let allowed: &[&str] = match mx_type.as_str() {
                "pacs.008" => &["MT103"],
                "pacs.009" => &["MT202"],
                "camt.053" => &["MT940", "MT950"],
                _ => &[],
            };
            if !allowed.contains(&with_mt.as_str()) {
                return Err(ApiError::bad_request(
                    format!(
                        "target_mt '{}' is not valid for {}: allowed {}",
                        with_mt,
                        mx_type,
                        allowed.join(", ")
                    ),
                    Some("target_mt".to_string()),
                ));
            }
            with_mt
        }
        None => match mx_type.as_str() {
            "pacs.008" => "MT103".to_string(),
            "pacs.009" => "MT202".to_string(),
            "camt.053" => "MT940".to_string(),
            _ => {
                return Err(ApiError::unsupported_mx_conversion(format!(
                    "MX type '{mx_type}' is not supported; supported types: pacs.008, pacs.009, camt.053"
                )));
            }
        },
    };

    if mx_type != "pacs.008" && mx_type != "pacs.009" && mx_type != "camt.053" {
        return Err(ApiError::unsupported_mx_conversion(format!(
            "MX type '{mx_type}' is not supported; supported types: pacs.008, pacs.009, camt.053"
        )));
    }

    let outcome = match mx_type.as_str() {
        "pacs.008" => pacs008::pacs008_to_mt103(&input)?,
        "pacs.009" => pacs009::pacs009_to_mt202(&input)?,
        "camt.053" => camt053::camt053_to_mt(&input, &target)?,
        _ => unreachable!("mx_type validated above"),
    };

    Ok(MxParseResponse {
        mx_type,
        mx_definition,
        mt_code: outcome.mt_code,
        data: outcome.data,
        fin: outcome.fin,
        validation: outcome.validation,
        mappings: outcome.mappings,
        warnings: outcome.warnings,
    })
}

/// Extract key AppHdr fields from the parsed `<AppHdr>` element.
fn extract_app_hdr(el: &XElement) -> AppHdrInfo {
    let bic_from = |side: &str| -> Option<String> {
        el.path(&[side, "FIId", "FinInstnId", "BICFI"])
            .map(XElement::text)
            .filter(|v| !v.is_empty())
    };
    AppHdrInfo {
        sender: bic_from("Fr"),
        receiver: bic_from("To"),
        biz_msg_idr: el.child("BizMsgIdr").map(XElement::text),
        msg_def_idr: el.child("MsgDefIdr").map(XElement::text),
        biz_svc: el.child("BizSvc").map(XElement::text),
    }
}

/// Extract the raw inner XML between `<TAG ...>` and `</TAG>` (first occurrence).
fn extract_section(xml: &str, tag: &str) -> Option<String> {
    let start_marker = format!("<{tag}");
    let end_marker = format!("</{tag}>");
    let start_idx = xml.find(&start_marker)?;
    let content_start = xml[start_idx..].find('>')? + start_idx + 1;
    let end_idx = xml.rfind(&end_marker)?;
    if content_start <= end_idx {
        Some(xml[content_start..end_idx].trim().to_string())
    } else {
        None
    }
}

/// "pacs.008.001.08" -> "pacs.008"
fn extract_mx_type(definition: &str) -> Option<String> {
    let parts: Vec<&str> = definition.trim().split('.').collect();
    if parts.len() >= 2 {
        Some(format!("{}.{}", parts[0], parts[1]))
    } else {
        None
    }
}

fn valid_mx_definition(definition: &str) -> bool {
    let parts: Vec<&str> = definition.trim().split('.').collect();
    parts.len() == 4
        && parts.iter().all(|p| !p.is_empty())
        && parts[1].chars().all(|c| c.is_ascii_digit())
        && parts[2].chars().all(|c| c.is_ascii_digit())
        && parts[3].chars().all(|c| c.is_ascii_digit())
}

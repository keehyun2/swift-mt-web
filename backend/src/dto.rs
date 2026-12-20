use axum::{
    Json,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Serialize)]
pub struct ScenarioInfo {
    pub id: String,
    pub name: String,
    pub description: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct MessageSpec {
    pub code: String,
    pub number: String,
    pub title: String,
    pub description: String,
    pub category: String,
    pub scenarios: Vec<ScenarioInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mx_equivalent: Option<MxEquivalentSpec>,
}

/// ISO 20022 MX (CBPR+) equivalent metadata for a registered MT message type.
#[derive(Debug, Clone, Serialize)]
pub struct MxEquivalentSpec {
    /// Short MX family code, e.g. "pacs.008"
    pub code: String,
    /// Canonical CBPR+ message definition, e.g. "pacs.008.001.08"
    pub message_definition: String,
    /// ISO 20022 message name, e.g. "FIToFICustomerCreditTransfer"
    pub name: String,
    /// Whether the message supports the COV variant (MT202 COV -> pacs.009 COV)
    pub supports_cov: bool,
}

/// A single field correspondence between an MT message and its MX representation,
/// used for interactive side-by-side comparison in the UI.
#[derive(Debug, Clone, Serialize)]
pub struct MxFieldMapping {
    /// Stable unique id, e.g. "map-20" or "map-61-0"
    pub id: String,
    /// MT tag, e.g. "20", "32A", "50K", "59", "71A", "Block1", "Block3:121", "61[1]"
    pub mt_tag: String,
    /// Human readable label, e.g. "Sender's Reference"
    pub mt_label: String,
    /// Concise formatted MT value
    pub mt_value: String,
    /// ISO 20022 XPath, e.g. "CdtTrfTxInf/PmtId/InstrId"
    pub mx_path: String,
    /// Leaf XML tag name, e.g. "InstrId" (used for UI highlight)
    pub mx_element: String,
    /// Concise formatted MX value
    pub mx_value: String,
    /// "mapped" | "derived" | "lossy"
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct HealthResponse {
    pub status: &'static str,
    pub version: &'static str,
    pub supported_messages: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct MessageListResponse {
    pub messages: Vec<MessageSpec>,
}

#[derive(Debug, Serialize)]
pub struct ValidationIssue {
    pub code: String,
    pub field: Option<String>,
    pub message: String,
}

#[derive(Debug, Serialize)]
pub struct ValidationSummary {
    pub is_valid: bool,
    pub errors: Vec<ValidationIssue>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct SampleResponse {
    pub message_type: String,
    pub scenario: String,
    pub data: Value,
    pub fin: String,
    pub validation: ValidationSummary,
}

#[derive(Debug, Serialize)]
pub struct GenerateResponse {
    pub message_type: String,
    pub fin: String,
    pub normalized: Value,
    pub validation: ValidationSummary,
}

#[derive(Debug, Serialize)]
pub struct ValidateResponse {
    pub message_type: String,
    pub validation: ValidationSummary,
}

#[derive(Debug, Deserialize)]
pub struct ParseRequest {
    pub raw: String,
}

#[derive(Debug, Serialize)]
pub struct ParseResponse {
    pub message_type: String,
    pub code: String,
    pub data: Value,
    pub validation: ValidationSummary,
}

/// Response for `POST /api/v1/messages/{mt}/to-mx`
#[derive(Debug, Serialize)]
pub struct ToMxResponse {
    /// Normalized MT code, e.g. "MT103"
    pub mt_code: String,
    /// Short MX family code, e.g. "pacs.008"
    pub mx_type: String,
    /// Canonical CBPR+ message definition, e.g. "pacs.008.001.08"
    pub mx_definition: String,
    /// Target namespace of the generated Document, e.g. "urn:iso:std:iso:20022:tech:xsd:pacs.008.001.08"
    pub mx_namespace: String,
    /// Business Application Header definition
    pub app_hdr_definition: String,
    /// Source MT FIN text
    pub fin: String,
    /// Generated CBPR+ XML (Envelope with AppHdr + Document)
    pub xml: String,
    pub mappings: Vec<MxFieldMapping>,
    pub warnings: Vec<String>,
    pub validation: ValidationSummary,
}

/// Request body for `POST /api/v1/mx/parse`
#[derive(Debug, Deserialize)]
pub struct MxParseRequest {
    pub xml: String,
    #[serde(default)]
    pub target_mt: Option<String>,
}

/// Response for `POST /api/v1/mx/parse`
#[derive(Debug, Serialize)]
pub struct MxParseResponse {
    /// Short MX family code, e.g. "pacs.008"
    pub mx_type: String,
    /// Detected or canonical message definition, e.g. "pacs.008.001.08"
    pub mx_definition: String,
    /// Converted MT code, e.g. "MT103"
    pub mt_code: String,
    /// SwiftMessage JSON compatible with the frontend form
    pub data: Value,
    /// Generated FIN text
    pub fin: String,
    pub validation: ValidationSummary,
    pub mappings: Vec<MxFieldMapping>,
    pub warnings: Vec<String>,
}

#[derive(Debug)]
pub struct ApiError {
    pub status: StatusCode,
    pub error_type: &'static str,
    pub message: String,
    pub field_path: Option<String>,
}

impl ApiError {
    pub fn not_found(msg: impl Into<String>) -> Self {
        Self {
            status: StatusCode::NOT_FOUND,
            error_type: "not_found",
            message: msg.into(),
            field_path: None,
        }
    }

    pub fn unsupported_mx_conversion(msg: impl Into<String>) -> Self {
        Self {
            status: StatusCode::BAD_REQUEST,
            error_type: "unsupported_mx_conversion",
            message: msg.into(),
            field_path: None,
        }
    }

    pub fn bad_request(msg: impl Into<String>, field_path: Option<String>) -> Self {
        Self {
            status: StatusCode::BAD_REQUEST,
            error_type: "invalid_payload",
            message: msg.into(),
            field_path,
        }
    }

    pub fn parse_error(msg: impl Into<String>) -> Self {
        Self {
            status: StatusCode::UNPROCESSABLE_ENTITY,
            error_type: "parse_error",
            message: msg.into(),
            field_path: None,
        }
    }

    pub fn internal(msg: impl Into<String>) -> Self {
        Self {
            status: StatusCode::INTERNAL_SERVER_ERROR,
            error_type: "internal_error",
            message: msg.into(),
            field_path: None,
        }
    }
}

#[derive(Serialize)]
struct ErrorBody {
    error: &'static str,
    message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    field_path: Option<String>,
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let body = ErrorBody {
            error: self.error_type,
            message: self.message,
            field_path: self.field_path,
        };
        (self.status, Json(body)).into_response()
    }
}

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

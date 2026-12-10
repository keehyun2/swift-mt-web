use std::sync::Arc;

use axum::{
    Json,
    extract::{Path, Query, State},
};
use serde::Deserialize;
use serde_json::Value;
use swift_mt_message::{ScenarioConfig, SwiftParser};

use crate::dto::{
    ApiError, GenerateResponse, HealthResponse, MessageListResponse, ParseRequest, ParseResponse,
    SampleResponse, ValidateResponse,
};
use crate::registry::{MessageRegistry, normalize_mt_code, to_validation_summary};

#[derive(Clone)]
pub struct AppState {
    pub registry: Arc<MessageRegistry>,
    pub scenario_config: Arc<ScenarioConfig>,
}

#[derive(Debug, Deserialize)]
pub struct SampleQuery {
    pub scenario: Option<String>,
}

pub async fn health(State(state): State<AppState>) -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "ok",
        version: env!("CARGO_PKG_VERSION"),
        supported_messages: state.registry.list_codes(),
    })
}

pub async fn list_messages(State(state): State<AppState>) -> Json<MessageListResponse> {
    Json(MessageListResponse {
        messages: state.registry.list_specs(),
    })
}

pub async fn get_schema(
    State(state): State<AppState>,
    Path(mt): Path<String>,
) -> Result<Json<Value>, ApiError> {
    let handler = state
        .registry
        .get(&mt)
        .ok_or_else(|| ApiError::not_found(format!("Unsupported message type: {mt}")))?;
    let schema = handler.schema()?;
    Ok(Json(schema))
}

pub async fn get_sample(
    State(state): State<AppState>,
    Path(mt): Path<String>,
    Query(query): Query<SampleQuery>,
) -> Result<Json<SampleResponse>, ApiError> {
    let handler = state
        .registry
        .get(&mt)
        .ok_or_else(|| ApiError::not_found(format!("Unsupported message type: {mt}")))?;
    let sample = handler.sample(query.scenario.as_deref(), &state.scenario_config)?;
    Ok(Json(sample))
}

pub async fn generate_message(
    State(state): State<AppState>,
    Path(mt): Path<String>,
    Json(payload): Json<Value>,
) -> Result<Json<GenerateResponse>, ApiError> {
    let handler = state
        .registry
        .get(&mt)
        .ok_or_else(|| ApiError::not_found(format!("Unsupported message type: {mt}")))?;
    let result = handler.generate(payload)?;
    Ok(Json(result))
}

pub async fn validate_message(
    State(state): State<AppState>,
    Path(mt): Path<String>,
    Json(payload): Json<Value>,
) -> Result<Json<ValidateResponse>, ApiError> {
    let handler = state
        .registry
        .get(&mt)
        .ok_or_else(|| ApiError::not_found(format!("Unsupported message type: {mt}")))?;
    let result = handler.validate(payload)?;
    Ok(Json(result))
}

pub async fn parse_message(Json(req): Json<ParseRequest>) -> Result<Json<ParseResponse>, ApiError> {
    let raw = req.raw.trim();
    if raw.is_empty() {
        return Err(ApiError::bad_request(
            "SWIFT MT message text cannot be empty",
            Some("raw".to_string()),
        ));
    }

    let parsed = SwiftParser::parse_auto(raw).map_err(|e| ApiError::parse_error(e.to_string()))?;
    let mt_num = parsed.message_type().to_string();
    let code = normalize_mt_code(&mt_num);
    let validation = to_validation_summary(&parsed.validate());

    // Serialize the inner SwiftMessage<T> (without the outer `mt_type` enum tag)
    let mut data = serde_json::to_value(&parsed)
        .map_err(|e| ApiError::internal(format!("Failed to serialize parsed message: {e}")))?;
    if let Some(obj) = data.as_object_mut() {
        obj.remove("mt_type");
    }

    Ok(Json(ParseResponse {
        message_type: mt_num,
        code,
        data,
        validation,
    }))
}

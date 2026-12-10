use std::collections::BTreeMap;
use std::marker::PhantomData;
use std::sync::Arc;

use schemars::{JsonSchema, schema_for};
use serde::de::DeserializeOwned;
use serde_json::Value;
use swift_mt_message::{
    MT300, ScenarioConfig, SwiftMessage, SwiftMessageBody, ValidationError,
    generate_sample_with_config,
};

use crate::dto::{
    ApiError, GenerateResponse, MessageSpec, SampleResponse, ScenarioInfo, ValidateResponse,
    ValidationIssue, ValidationSummary,
};

/// Convert library ValidationResult into API ValidationSummary
pub fn to_validation_summary(result: &swift_mt_message::ValidationResult) -> ValidationSummary {
    let errors = result
        .errors
        .iter()
        .map(|err| match err {
            ValidationError::BusinessRuleValidation { rule_name, message } => ValidationIssue {
                code: rule_name.clone(),
                field: None,
                message: message.clone(),
            },
            ValidationError::FormatValidation {
                field_tag, message, ..
            } => ValidationIssue {
                code: "FORMAT".to_string(),
                field: Some(field_tag.clone()),
                message: message.clone(),
            },
            ValidationError::LengthValidation { field_tag, .. } => ValidationIssue {
                code: "LENGTH".to_string(),
                field: Some(field_tag.clone()),
                message: err.to_string(),
            },
            ValidationError::ValueValidation {
                field_tag, message, ..
            } => ValidationIssue {
                code: "VALUE".to_string(),
                field: Some(field_tag.clone()),
                message: message.clone(),
            },
            other => ValidationIssue {
                code: "VALIDATION".to_string(),
                field: None,
                message: format!("{other:?}"),
            },
        })
        .collect();

    ValidationSummary {
        is_valid: result.is_valid,
        errors,
        warnings: result.warnings.clone(),
    }
}

/// Trait implemented by every registered SWIFT MT message type.
/// Adding a new MT message (e.g. MT103, MT202, MT940) only requires
/// registering a new `TypedMessageHandler<MTxxx>` in `MessageRegistry::default()`.
pub trait MessageHandler: Send + Sync {
    fn spec(&self) -> MessageSpec;
    fn schema(&self) -> Result<Value, ApiError>;
    fn sample(
        &self,
        scenario: Option<&str>,
        config: &ScenarioConfig,
    ) -> Result<SampleResponse, ApiError>;
    fn generate(&self, payload: Value) -> Result<GenerateResponse, ApiError>;
    fn validate(&self, payload: Value) -> Result<ValidateResponse, ApiError>;
}

pub struct TypedMessageHandler<T> {
    spec: MessageSpec,
    _marker: PhantomData<fn() -> T>,
}

impl<T> TypedMessageHandler<T> {
    pub fn new(spec: MessageSpec) -> Self {
        Self {
            spec,
            _marker: PhantomData,
        }
    }
}

impl<T> MessageHandler for TypedMessageHandler<T>
where
    T: SwiftMessageBody + DeserializeOwned + JsonSchema + Send + Sync + 'static,
{
    fn spec(&self) -> MessageSpec {
        self.spec.clone()
    }

    fn schema(&self) -> Result<Value, ApiError> {
        let root = schema_for!(SwiftMessage<T>);
        serde_json::to_value(&root)
            .map_err(|e| ApiError::internal(format!("Failed to serialize schema: {e}")))
    }

    fn sample(
        &self,
        scenario: Option<&str>,
        config: &ScenarioConfig,
    ) -> Result<SampleResponse, ApiError> {
        let scenario_name = scenario.filter(|s| !s.trim().is_empty());
        let msg: SwiftMessage<T> =
            generate_sample_with_config(&self.spec.code, scenario_name, config).map_err(|e| {
                ApiError::bad_request(
                    format!("Failed to generate sample for {}: {e}", self.spec.code),
                    None,
                )
            })?;

        let fin = msg.to_mt_message();
        let validation = to_validation_summary(&msg.validate());
        let data = serde_json::to_value(&msg)
            .map_err(|e| ApiError::internal(format!("Failed to serialize sample: {e}")))?;

        Ok(SampleResponse {
            message_type: self.spec.code.clone(),
            scenario: scenario_name.unwrap_or("standard").to_string(),
            data,
            fin,
            validation,
        })
    }

    fn generate(&self, payload: Value) -> Result<GenerateResponse, ApiError> {
        let msg = deserialize_swift_message::<T>(payload)?;
        let fin = msg.to_mt_message();
        let validation = to_validation_summary(&msg.validate());
        let normalized = serde_json::to_value(&msg)
            .map_err(|e| ApiError::internal(format!("Failed to serialize normalized JSON: {e}")))?;

        Ok(GenerateResponse {
            message_type: self.spec.code.clone(),
            fin,
            normalized,
            validation,
        })
    }

    fn validate(&self, payload: Value) -> Result<ValidateResponse, ApiError> {
        let msg = deserialize_swift_message::<T>(payload)?;
        let validation = to_validation_summary(&msg.validate());
        Ok(ValidateResponse {
            message_type: self.spec.code.clone(),
            validation,
        })
    }
}

fn deserialize_swift_message<T>(payload: Value) -> Result<SwiftMessage<T>, ApiError>
where
    T: SwiftMessageBody + DeserializeOwned,
{
    let json_bytes = serde_json::to_vec(&payload)
        .map_err(|e| ApiError::bad_request(format!("Invalid JSON payload: {e}"), None))?;
    let deserializer = &mut serde_json::Deserializer::from_slice(&json_bytes);
    serde_path_to_error::deserialize(deserializer).map_err(|err| {
        let path = err.path().to_string();
        let field_path = if path.is_empty() || path == "." {
            None
        } else {
            Some(path)
        };
        ApiError::bad_request(err.into_inner().to_string(), field_path)
    })
}

/// Normalize inputs like "mt300", "MT300", "300" into "MT300"
pub fn normalize_mt_code(input: &str) -> String {
    let upper = input.trim().to_ascii_uppercase();
    if upper.starts_with("MT") {
        upper
    } else {
        format!("MT{upper}")
    }
}

pub struct MessageRegistry {
    handlers: BTreeMap<String, Arc<dyn MessageHandler>>,
}

impl MessageRegistry {
    pub fn new() -> Self {
        Self {
            handlers: BTreeMap::new(),
        }
    }

    pub fn register<H: MessageHandler + 'static>(&mut self, handler: H) {
        let code = normalize_mt_code(&handler.spec().code);
        self.handlers.insert(code, Arc::new(handler));
    }

    pub fn get(&self, mt: &str) -> Option<Arc<dyn MessageHandler>> {
        let key = normalize_mt_code(mt);
        self.handlers.get(&key).cloned()
    }

    pub fn list_specs(&self) -> Vec<MessageSpec> {
        self.handlers.values().map(|h| h.spec()).collect()
    }

    pub fn list_codes(&self) -> Vec<String> {
        self.handlers.keys().cloned().collect()
    }
}

impl Default for MessageRegistry {
    fn default() -> Self {
        let mut registry = Self::new();

        // Phase 1: MT300 (Foreign Exchange Confirmation)
        // To add MT103, MT202, MT940 etc. later, simply register another TypedMessageHandler here.
        registry.register(TypedMessageHandler::<MT300>::new(MessageSpec {
            code: "MT300".to_string(),
            number: "300".to_string(),
            title: "Foreign Exchange Confirmation".to_string(),
            description: "Confirms a foreign exchange deal (spot, forward, swap, NDF) between two parties.".to_string(),
            category: "Category 3 — Treasury Markets".to_string(),
            scenarios: vec![
                ScenarioInfo {
                    id: "standard".to_string(),
                    name: "Standard FX Deal".to_string(),
                    description: "Basic spot/forward FX confirmation (Sequence A + B)".to_string(),
                },
                ScenarioInfo {
                    id: "broker".to_string(),
                    name: "Brokered FX Deal".to_string(),
                    description: "Includes Sequence C broker identification and commission".to_string(),
                },
                ScenarioInfo {
                    id: "ndf_open".to_string(),
                    name: "NDF Opening Confirmation".to_string(),
                    description: "Non-Deliverable Forward opening with valuation date & rate source".to_string(),
                },
                ScenarioInfo {
                    id: "split_settlement".to_string(),
                    name: "Split Settlement".to_string(),
                    description: "Includes Sequence D split settlement legs (17U=Y, 16A)".to_string(),
                },
            ],
        }));

        registry
    }
}

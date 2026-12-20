use std::collections::BTreeMap;
use std::marker::PhantomData;
use std::sync::Arc;

use schemars::{JsonSchema, schema_for};
use serde::de::DeserializeOwned;
use serde_json::Value;
use swift_mt_message::{
    MT103, MT202, MT300, MT320, MT940, MT950, ScenarioConfig, SwiftMessage, SwiftMessageBody,
    ValidationError, generate_sample_with_config,
};

use crate::dto::{
    ApiError, GenerateResponse, MessageSpec, MxEquivalentSpec, SampleResponse, ScenarioInfo,
    ValidateResponse, ValidationIssue, ValidationSummary,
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
    /// ISO 20022 MX (CBPR+) equivalent metadata, if this MT type supports MX conversion.
    fn mx_equivalent(&self) -> Option<MxEquivalentSpec> {
        None
    }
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
        let scenario_name = scenario
            .filter(|s| !s.trim().is_empty())
            .or_else(|| self.spec.scenarios.first().map(|s| s.id.as_str()));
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

    fn mx_equivalent(&self) -> Option<MxEquivalentSpec> {
        self.spec.mx_equivalent.clone()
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

        // Category 1: MT103 (Single Customer Credit Transfer)
        registry.register(TypedMessageHandler::<MT103>::new(MessageSpec {
            code: "MT103".to_string(),
            number: "103".to_string(),
            title: "Single Customer Credit Transfer".to_string(),
            description: "Customer payment instruction from ordering customer to beneficiary customer via financial institutions.".to_string(),
            category: "Category 1 — Customer Payments".to_string(),
            mx_equivalent: Some(MxEquivalentSpec {
                code: "pacs.008".to_string(),
                message_definition: "pacs.008.001.08".to_string(),
                name: "FIToFICustomerCreditTransfer".to_string(),
                supports_cov: false,
            }),
            scenarios: vec![
                ScenarioInfo {
                    id: "standard".to_string(),
                    name: "Standard Credit Transfer".to_string(),
                    description: "Standard single customer credit transfer".to_string(),
                },
                ScenarioInfo {
                    id: "stp".to_string(),
                    name: "STP Payment".to_string(),
                    description: "Straight-through processing compliant payment".to_string(),
                },
                ScenarioInfo {
                    id: "fx_conversion".to_string(),
                    name: "FX Conversion".to_string(),
                    description: "Payment with foreign exchange conversion".to_string(),
                },
                ScenarioInfo {
                    id: "cover_payment".to_string(),
                    name: "Cover Payment".to_string(),
                    description: "Customer payment using cover method".to_string(),
                },
                ScenarioInfo {
                    id: "minimal".to_string(),
                    name: "Minimal MT103".to_string(),
                    description: "Minimal payment with only required fields".to_string(),
                },
            ],
        }));

        // Category 2: MT202 (General Financial Institution Transfer)
        registry.register(TypedMessageHandler::<MT202>::new(MessageSpec {
            code: "MT202".to_string(),
            number: "202".to_string(),
            title: "General Financial Institution Transfer".to_string(),
            description: "Bank-to-bank transfer supporting both direct FI transfers and MT202 COV cover payments.".to_string(),
            category: "Category 2 — Financial Institution Transfers".to_string(),
            mx_equivalent: Some(MxEquivalentSpec {
                code: "pacs.009".to_string(),
                message_definition: "pacs.009.001.08".to_string(),
                name: "FinancialInstitutionCreditTransfer".to_string(),
                supports_cov: true,
            }),
            scenarios: vec![
                ScenarioInfo {
                    id: "standard".to_string(),
                    name: "Standard FI Transfer".to_string(),
                    description: "Standard FI to FI transfer".to_string(),
                },
                ScenarioInfo {
                    id: "cbpr_cov_standard".to_string(),
                    name: "MT202 COV (Cover Payment)".to_string(),
                    description: "CBPR+ standard COV payment with Sequence B".to_string(),
                },
                ScenarioInfo {
                    id: "cbpr_serial_payment".to_string(),
                    name: "Serial Payment".to_string(),
                    description: "CBPR+ serial FI payment".to_string(),
                },
                ScenarioInfo {
                    id: "return".to_string(),
                    name: "Return Payment".to_string(),
                    description: "Return payment between institutions".to_string(),
                },
            ],
        }));

        // Phase 1: MT300 (Foreign Exchange Confirmation)
        // To add MT103, MT202, MT940 etc. later, simply register another TypedMessageHandler here.
        registry.register(TypedMessageHandler::<MT300>::new(MessageSpec {
            code: "MT300".to_string(),
            number: "300".to_string(),
            title: "Foreign Exchange Confirmation".to_string(),
            description:
                "Confirms a foreign exchange deal (spot, forward, swap, NDF) between two parties."
                    .to_string(),
            category: "Category 3 — Treasury Markets".to_string(),
            mx_equivalent: None,
            scenarios: vec![
                ScenarioInfo {
                    id: "standard".to_string(),
                    name: "Standard FX Deal".to_string(),
                    description: "Basic spot/forward FX confirmation (Sequence A + B)".to_string(),
                },
                ScenarioInfo {
                    id: "broker".to_string(),
                    name: "Brokered FX Deal".to_string(),
                    description: "Includes Sequence C broker identification and commission"
                        .to_string(),
                },
                ScenarioInfo {
                    id: "ndf_open".to_string(),
                    name: "NDF Opening Confirmation".to_string(),
                    description:
                        "Non-Deliverable Forward opening with valuation date & rate source"
                            .to_string(),
                },
                ScenarioInfo {
                    id: "split_settlement".to_string(),
                    name: "Split Settlement".to_string(),
                    description: "Includes Sequence D split settlement legs (17U=Y, 16A)"
                        .to_string(),
                },
            ],
        }));

        // Category 3: MT320 (Fixed Loan/Deposit Confirmation)
        registry.register(TypedMessageHandler::<MT320>::new(MessageSpec {
            code: "MT320".to_string(),
            number: "320".to_string(),
            title: "Fixed Loan/Deposit Confirmation".to_string(),
            description: "Confirms a fixed-term loan or deposit transaction (initial confirmation, rollover, maturity, and brokered deals).".to_string(),
            category: "Category 3 — Treasury Markets".to_string(),
            mx_equivalent: None,
            scenarios: vec![
                ScenarioInfo {
                    id: "standard".to_string(),
                    name: "Standard Confirmation (CONF)".to_string(),
                    description: "Standard fixed loan/deposit initial confirmation (Sequence A–D)".to_string(),
                },
                ScenarioInfo {
                    id: "rollover".to_string(),
                    name: "Rollover (ROLL)".to_string(),
                    description: "Loan/deposit rollover confirmation with settlement amount and interest period (32H, 30F, 38J)".to_string(),
                },
                ScenarioInfo {
                    id: "maturity".to_string(),
                    name: "Maturity / Liquidation (MATU)".to_string(),
                    description: "Loan/deposit maturity/liquidation notice with final settlement amount (32H)".to_string(),
                },
                ScenarioInfo {
                    id: "broker_and_fees".to_string(),
                    name: "Brokered & Full Sequences (E–I)".to_string(),
                    description: "Brokered confirmation with optional sequences E, F, G (Tax), H (Broker/Fees), and I (Additional Amounts)".to_string(),
                },
            ],
        }));

        // Category 9: MT940 (Customer Statement Message)
        registry.register(TypedMessageHandler::<MT940>::new(MessageSpec {
            code: "MT940".to_string(),
            number: "940".to_string(),
            title: "Customer Statement Message".to_string(),
            description: "Provides detailed account statement entries and opening/closing balances for a specified period.".to_string(),
            category: "Category 9 — Cash Management & Customer Status".to_string(),
            mx_equivalent: Some(MxEquivalentSpec {
                code: "camt.053".to_string(),
                message_definition: "camt.053.001.08".to_string(),
                name: "BankToCustomerStatement".to_string(),
                supports_cov: false,
            }),
            scenarios: vec![
                ScenarioInfo {
                    id: "daily_account_statement".to_string(),
                    name: "Daily Account Statement".to_string(),
                    description: "Standard daily customer statement with wire, check, interest, and fee entries".to_string(),
                },
                ScenarioInfo {
                    id: "interim_statement_intraday".to_string(),
                    name: "Interim Intraday Statement".to_string(),
                    description: "Intraday interim customer statement".to_string(),
                },
                ScenarioInfo {
                    id: "year_end_statement".to_string(),
                    name: "Year-End Statement".to_string(),
                    description: "Year-end account statement with closing balances".to_string(),
                },
                ScenarioInfo {
                    id: "repeated_sequence_issues".to_string(),
                    name: "Repeated Sequence".to_string(),
                    description: "Statement with repeated transaction sequence entries".to_string(),
                },
            ],
        }));

        // Category 9: MT950 (Statement Message)
        registry.register(TypedMessageHandler::<MT950>::new(MessageSpec {
            code: "MT950".to_string(),
            number: "950".to_string(),
            title: "Statement Message".to_string(),
            description:
                "Detailed account statement for financial institution (nostro/vostro) accounts."
                    .to_string(),
            category: "Category 9 — Cash Management & Customer Status".to_string(),
            mx_equivalent: Some(MxEquivalentSpec {
                code: "camt.053".to_string(),
                message_definition: "camt.053.001.08".to_string(),
                name: "BankToCustomerStatement".to_string(),
                supports_cov: false,
            }),
            scenarios: vec![
                ScenarioInfo {
                    id: "simplified_statement".to_string(),
                    name: "Simplified Statement".to_string(),
                    description: "Simplified financial institution statement message".to_string(),
                },
                ScenarioInfo {
                    id: "correspondent_banking".to_string(),
                    name: "Correspondent Banking".to_string(),
                    description: "Correspondent banking nostro/vostro statement".to_string(),
                },
                ScenarioInfo {
                    id: "high_volume_batch".to_string(),
                    name: "High Volume Batch".to_string(),
                    description: "High volume batch statement message".to_string(),
                },
            ],
        }));

        registry
    }
}

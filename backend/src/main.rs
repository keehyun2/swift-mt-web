mod config;
mod dto;
mod registry;
mod routes;

use std::sync::Arc;

use axum::{
    Router,
    http::{HeaderValue, Method, header},
    routing::{get, post},
};
use swift_mt_message::ScenarioConfig;
use tower_http::{cors::CorsLayer, limit::RequestBodyLimitLayer, trace::TraceLayer};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

use crate::config::AppConfig;
use crate::registry::MessageRegistry;
use crate::routes::messages::{
    AppState, generate_message, get_sample, get_schema, health, list_messages, parse_message,
    validate_message,
};

pub fn build_router(state: AppState, cors_origins: &[String]) -> Router {
    let allowed_origins: Vec<HeaderValue> = cors_origins
        .iter()
        .filter_map(|origin| origin.parse::<HeaderValue>().ok())
        .collect();

    let cors = CorsLayer::new()
        .allow_origin(allowed_origins)
        .allow_methods([Method::GET, Method::POST, Method::OPTIONS])
        .allow_headers([header::CONTENT_TYPE, header::ACCEPT]);

    let api_v1 = Router::new()
        .route("/health", get(health))
        .route("/messages", get(list_messages))
        .route("/messages/parse", post(parse_message))
        .route("/messages/{mt}/schema", get(get_schema))
        .route("/messages/{mt}/sample", get(get_sample))
        .route("/messages/{mt}/generate", post(generate_message))
        .route("/messages/{mt}/validate", post(validate_message));

    Router::new()
        .route("/health", get(health))
        .nest("/api/v1", api_v1)
        .layer(RequestBodyLimitLayer::new(512 * 1024))
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

#[tokio::main]
async fn main() {
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "swift_mt_api=info,tower_http=info".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    let config = AppConfig::from_env();
    let state = AppState {
        registry: Arc::new(MessageRegistry::default()),
        scenario_config: Arc::new(ScenarioConfig::with_paths(config.scenario_paths.clone())),
    };

    let app = build_router(state, &config.cors_origins);
    let listener = tokio::net::TcpListener::bind(config.bind_addr)
        .await
        .expect("Failed to bind TCP listener");

    tracing::info!(
        "swift-mt-api listening on http://{} (CORS: {:?})",
        config.bind_addr,
        config.cors_origins
    );

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("Server error");
}

async fn shutdown_signal() {
    let ctrl_c = async {
        tokio::signal::ctrl_c()
            .await
            .expect("Failed to install Ctrl+C handler");
    };

    #[cfg(unix)]
    let terminate = async {
        tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
            .expect("Failed to install SIGTERM handler")
            .recv()
            .await;
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
    tracing::info!("Shutdown signal received");
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use axum::http::{Request, StatusCode};
    use http_body_util::BodyExt;
    use serde_json::Value;
    use std::path::PathBuf;
    use tower::ServiceExt;

    fn test_app() -> Router {
        let state = AppState {
            registry: Arc::new(MessageRegistry::default()),
            scenario_config: Arc::new(ScenarioConfig::with_paths(vec![PathBuf::from(
                "../../SwiftMTMessage/test_scenarios",
            )])),
        };
        build_router(state, &["http://localhost:5173".to_string()])
    }

    async fn body_json(resp: axum::response::Response) -> Value {
        let bytes = resp.into_body().collect().await.unwrap().to_bytes();
        serde_json::from_slice(&bytes).unwrap()
    }

    #[tokio::test]
    async fn test_health_and_messages_list() {
        let app = test_app();
        let resp = app
            .clone()
            .oneshot(Request::get("/api/v1/health").body(Body::empty()).unwrap())
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let json = body_json(resp).await;
        assert_eq!(json["status"], "ok");
        let supported: Vec<&str> = json["supported_messages"]
            .as_array()
            .unwrap()
            .iter()
            .filter_map(|v| v.as_str())
            .collect();
        for expected in ["MT103", "MT202", "MT300", "MT320", "MT940", "MT950"] {
            assert!(
                supported.contains(&expected),
                "missing {expected} in supported_messages: {supported:?}"
            );
        }

        let resp = app
            .oneshot(
                Request::get("/api/v1/messages")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let json = body_json(resp).await;
        let listed_codes: Vec<&str> = json["messages"]
            .as_array()
            .unwrap()
            .iter()
            .filter_map(|m| m["code"].as_str())
            .collect();
        assert_eq!(
            listed_codes,
            vec!["MT103", "MT202", "MT300", "MT320", "MT940", "MT950"]
        );
    }

    #[tokio::test]
    async fn test_mt300_sample_generate_and_parse_roundtrip() {
        let app = test_app();

        for scenario in ["standard", "broker", "ndf_open", "split_settlement"] {
            // 1. Get sample
            let resp = app
                .clone()
                .oneshot(
                    Request::get(format!("/api/v1/messages/MT300/sample?scenario={scenario}"))
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(resp.status(), StatusCode::OK, "scenario={scenario}");
            let sample_json = body_json(resp).await;
            let data = sample_json["data"].clone();
            let fin = sample_json["fin"].as_str().unwrap().to_string();
            assert!(fin.contains(":15A:"), "scenario={scenario}");

            // 2. Generate from sample data
            let resp = app
                .clone()
                .oneshot(
                    Request::post("/api/v1/messages/MT300/generate")
                        .header("content-type", "application/json")
                        .body(Body::from(serde_json::to_vec(&data).unwrap()))
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(resp.status(), StatusCode::OK, "generate scenario={scenario}");
            let gen_json = body_json(resp).await;
            let gen_fin = gen_json["fin"].as_str().unwrap();
            assert_eq!(gen_fin, fin, "scenario={scenario}");

            // 3. Parse generated FIN back into JSON
            let resp = app
                .clone()
                .oneshot(
                    Request::post("/api/v1/messages/parse")
                        .header("content-type", "application/json")
                        .body(Body::from(
                            serde_json::to_vec(&serde_json::json!({ "raw": gen_fin })).unwrap(),
                        ))
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(resp.status(), StatusCode::OK, "parse scenario={scenario}");
            let parsed_json = body_json(resp).await;
            assert_eq!(parsed_json["code"], "MT300");
            assert!(parsed_json["data"]["fields"]["20"]["reference"].is_string());
        }
    }

    #[tokio::test]
    async fn test_mt300_schema_endpoint() {
        let app = test_app();
        let resp = app
            .oneshot(
                Request::get("/api/v1/messages/mt300/schema")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let schema = body_json(resp).await;
        assert!(schema.get("definitions").is_some());
    }

    #[tokio::test]
    async fn test_mt320_sample_generate_and_parse_roundtrip() {
        let app = test_app();

        for scenario in ["standard", "rollover", "maturity", "broker_and_fees"] {
            // 1. Get sample
            let resp = app
                .clone()
                .oneshot(
                    Request::get(format!("/api/v1/messages/MT320/sample?scenario={scenario}"))
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(resp.status(), StatusCode::OK, "scenario={scenario}");
            let sample_json = body_json(resp).await;
            let data = sample_json["data"].clone();
            let fin = sample_json["fin"].as_str().unwrap().to_string();
            for tag in [":15A:", ":15B:", ":15C:", ":15D:", ":17R:", ":22B:"] {
                assert!(fin.contains(tag), "scenario={scenario} missing {tag}");
            }

            // 2. Generate from sample data
            let resp = app
                .clone()
                .oneshot(
                    Request::post("/api/v1/messages/MT320/generate")
                        .header("content-type", "application/json")
                        .body(Body::from(serde_json::to_vec(&data).unwrap()))
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(resp.status(), StatusCode::OK, "generate scenario={scenario}");
            let gen_json = body_json(resp).await;
            let gen_fin = gen_json["fin"].as_str().unwrap();
            assert_eq!(gen_fin, fin, "scenario={scenario}");

            // 3. Parse generated FIN back into JSON
            let resp = app
                .clone()
                .oneshot(
                    Request::post("/api/v1/messages/parse")
                        .header("content-type", "application/json")
                        .body(Body::from(
                            serde_json::to_vec(&serde_json::json!({ "raw": gen_fin })).unwrap(),
                        ))
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(resp.status(), StatusCode::OK, "parse scenario={scenario}");
            let parsed_json = body_json(resp).await;
            assert_eq!(parsed_json["code"], "MT320");
            assert!(parsed_json["data"]["fields"]["20"]["reference"].is_string());
        }
    }

    #[tokio::test]
    async fn test_mt320_schema_endpoint() {
        let app = test_app();
        let resp = app
            .oneshot(
                Request::get("/api/v1/messages/mt320/schema")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let schema = body_json(resp).await;
        assert!(schema.get("definitions").is_some());
    }

    #[tokio::test]
    async fn test_mt320_default_payload_generate_valid() {
        let app = test_app();
        let default_payload = serde_json::json!({
            "basic_header": {
                "application_id": "F",
                "service_id": "01",
                "logical_terminal": "BSUICH22XXXX",
                "sender_bic": "BSUICH22",
                "session_number": "0001",
                "sequence_number": "000001"
            },
            "application_header": {
                "direction": "I",
                "message_type": "320",
                "destination_address": "CITICHZZXXXX",
                "receiver_bic": "CITICHZZ",
                "priority": "N"
            },
            "message_type": "320",
            "fields": {
                "15A": {},
                "20": { "reference": "LD20261210001" },
                "22A": { "operation_type": "NEWT" },
                "22B": { "event_type": "CONF" },
                "22C": {
                    "party_code_1": "BSUI22",
                    "reference_code": "0042",
                    "party_code_2": "CITIZZ"
                },
                "82A": { "bic": "BSUICH22" },
                "87A": { "bic": "CITICHZZ" },
                "15B": {},
                "17R": { "indicator": "B" },
                "30T": { "trade_date": "2026-12-10" },
                "30V": { "value_date": "2026-12-12" },
                "30P": { "maturity_date": "2027-03-12" },
                "32B": { "currency": "USD", "amount": 5000000 },
                "30X": { "next_interest_due_date": "2027-03-12" },
                "34E": { "negative": false, "currency": "USD", "amount": 52500 },
                "37G": { "negative": false, "rate": 4.2 },
                "14D": { "day_count_fraction": "ACT/360" },
                "sequence_c": {
                    "15C": {},
                    "53A": { "bic": "BSUICH22" },
                    "57A": { "bic": "CITICHZZ" }
                },
                "sequence_d": {
                    "15D": {},
                    "57A": { "bic": "BSUICH22" }
                }
            }
        });
        let resp = app
            .oneshot(
                Request::post("/api/v1/messages/MT320/generate")
                    .header("content-type", "application/json")
                    .body(Body::from(serde_json::to_vec(&default_payload).unwrap()))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let json = body_json(resp).await;
        assert_eq!(json["validation"]["is_valid"], true, "json={json}");
    }

    #[tokio::test]
    async fn test_mt940_sample_generate_and_parse_roundtrip() {
        let app = test_app();

        for scenario in [
            "daily_account_statement",
            "interim_statement_intraday",
            "year_end_statement",
            "repeated_sequence_issues",
        ] {
            // 1. Get sample
            let resp = app
                .clone()
                .oneshot(
                    Request::get(format!("/api/v1/messages/MT940/sample?scenario={scenario}"))
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(resp.status(), StatusCode::OK, "scenario={scenario}");
            let sample_json = body_json(resp).await;
            let data = sample_json["data"].clone();
            let fin = sample_json["fin"].as_str().unwrap().to_string();
            assert!(fin.contains(":60F:"), "scenario={scenario}");
            assert!(fin.contains(":62F:"), "scenario={scenario}");

            // 2. Generate from sample data
            let resp = app
                .clone()
                .oneshot(
                    Request::post("/api/v1/messages/MT940/generate")
                        .header("content-type", "application/json")
                        .body(Body::from(serde_json::to_vec(&data).unwrap()))
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(resp.status(), StatusCode::OK, "generate scenario={scenario}");
            let gen_json = body_json(resp).await;
            let gen_fin = gen_json["fin"].as_str().unwrap();
            assert_eq!(gen_fin, fin, "scenario={scenario}");

            // 3. Parse generated FIN back into JSON
            let resp = app
                .clone()
                .oneshot(
                    Request::post("/api/v1/messages/parse")
                        .header("content-type", "application/json")
                        .body(Body::from(
                            serde_json::to_vec(&serde_json::json!({ "raw": gen_fin })).unwrap(),
                        ))
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(resp.status(), StatusCode::OK, "parse scenario={scenario}");
            let parsed_json = body_json(resp).await;
            assert_eq!(parsed_json["code"], "MT940");
            assert!(parsed_json["data"]["fields"]["20"]["reference"].is_string());
        }
    }

    #[tokio::test]
    async fn test_mt940_schema_endpoint() {
        let app = test_app();
        let resp = app
            .oneshot(
                Request::get("/api/v1/messages/mt940/schema")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let schema = body_json(resp).await;
        assert!(schema.get("definitions").is_some());
    }

    #[tokio::test]
    async fn test_mt103_sample_generate_and_parse_roundtrip() {
        let app = test_app();

        for scenario in [
            "standard",
            "stp",
            "fx_conversion",
            "cover_payment",
            "minimal",
        ] {
            let resp = app
                .clone()
                .oneshot(
                    Request::get(format!("/api/v1/messages/MT103/sample?scenario={scenario}"))
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(resp.status(), StatusCode::OK, "scenario={scenario}");
            let sample_json = body_json(resp).await;
            let data = sample_json["data"].clone();
            let fin = sample_json["fin"].as_str().unwrap().to_string();
            assert!(fin.contains(":23B:"), "scenario={scenario}");
            assert!(fin.contains(":32A:"), "scenario={scenario}");
            assert!(fin.contains(":71A:"), "scenario={scenario}");

            let resp = app
                .clone()
                .oneshot(
                    Request::post("/api/v1/messages/MT103/generate")
                        .header("content-type", "application/json")
                        .body(Body::from(serde_json::to_vec(&data).unwrap()))
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(resp.status(), StatusCode::OK, "generate scenario={scenario}");
            let gen_json = body_json(resp).await;
            let gen_fin = gen_json["fin"].as_str().unwrap();
            assert_eq!(gen_fin, fin, "scenario={scenario}");

            let resp = app
                .clone()
                .oneshot(
                    Request::post("/api/v1/messages/parse")
                        .header("content-type", "application/json")
                        .body(Body::from(
                            serde_json::to_vec(&serde_json::json!({ "raw": gen_fin })).unwrap(),
                        ))
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(resp.status(), StatusCode::OK, "parse scenario={scenario}");
            let parsed_json = body_json(resp).await;
            assert_eq!(parsed_json["code"], "MT103");
            assert!(parsed_json["data"]["fields"]["20"]["reference"].is_string());
        }
    }

    #[tokio::test]
    async fn test_mt103_schema_endpoint() {
        let app = test_app();
        let resp = app
            .oneshot(
                Request::get("/api/v1/messages/mt103/schema")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let schema = body_json(resp).await;
        assert!(schema.get("definitions").is_some());
    }

    /// Block 3 (User Header) roundtrip: UETR (121), validation flag (119),
    /// MUR (108) and banking priority (113) must survive generate -> parse -> generate.
    #[tokio::test]
    async fn test_mt103_user_header_roundtrip() {
        let app = test_app();

        let payload = serde_json::json!({
            "basic_header": {
                "application_id": "F",
                "service_id": "01",
                "logical_terminal": "DEUTDEFFXXXX",
                "sender_bic": "DEUTDEFF",
                "session_number": "0001",
                "sequence_number": "000001"
            },
            "application_header": {
                "direction": "I",
                "message_type": "103",
                "destination_address": "CHASUS33XXXX",
                "receiver_bic": "CHASUS33",
                "priority": "N"
            },
            "user_header": {
                "banking_priority": "HIGH",
                "message_user_reference": "MUR2026REF001",
                "validation_flag": "STP",
                "unique_end_to_end_reference": "3e20da9a-079e-4f9c-8e5e-1c2b3a4d5e6f"
            },
            "message_type": "103",
            "fields": {
                "20": { "reference": "PAY20261220001" },
                "23B": { "instruction_code": "CRED" },
                "32A": { "value_date": "2026-12-20", "currency": "USD", "amount": 10000 },
                "50K": {
                    "account": "1234567890",
                    "name_and_address": ["ACME CORPORATION", "123 MAIN STREET", "FRANKFURT", "DE"]
                },
                "52A": { "bic": "DEUTDEFF" },
                "57A": { "bic": "CHASUS33" },
                "59": {
                    "account": "US64SVBKUS6S3300958879",
                    "name_and_address": ["GLOBAL IMPORTS INC", "456 MARKET STREET", "NEW YORK", "US"]
                },
                "70": { "narrative": ["INVOICE PAYMENT INV-2026-001"] },
                "71A": { "code": "SHA" }
            }
        });

        // 1. Generate — Block 3 tags must appear in the FIN output
        let resp = app
            .clone()
            .oneshot(
                Request::post("/api/v1/messages/MT103/generate")
                    .header("content-type", "application/json")
                    .body(Body::from(serde_json::to_vec(&payload).unwrap()))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK, "generate");
        let gen_json = body_json(resp).await;
        let gen_fin = gen_json["fin"].as_str().unwrap().to_string();
        assert!(gen_fin.contains("{3:"), "missing block 3: {gen_fin}");
        assert!(gen_fin.contains("{113:HIGH}"), "missing 113: {gen_fin}");
        assert!(gen_fin.contains("{108:MUR2026REF001}"), "missing 108: {gen_fin}");
        assert!(gen_fin.contains("{119:STP}"), "missing 119: {gen_fin}");
        assert!(
            gen_fin.contains("{121:3e20da9a-079e-4f9c-8e5e-1c2b3a4d5e6f}"),
            "missing 121: {gen_fin}"
        );

        // 2. Parse the generated FIN — user header values must roundtrip
        let resp = app
            .clone()
            .oneshot(
                Request::post("/api/v1/messages/parse")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        serde_json::to_vec(&serde_json::json!({ "raw": gen_fin })).unwrap(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK, "parse");
        let parsed_json = body_json(resp).await;
        assert_eq!(parsed_json["code"], "MT103");
        assert_eq!(
            parsed_json["data"]["user_header"]["unique_end_to_end_reference"],
            "3e20da9a-079e-4f9c-8e5e-1c2b3a4d5e6f"
        );
        assert_eq!(parsed_json["data"]["user_header"]["validation_flag"], "STP");
        assert_eq!(
            parsed_json["data"]["user_header"]["message_user_reference"],
            "MUR2026REF001"
        );
        assert_eq!(parsed_json["data"]["user_header"]["banking_priority"], "HIGH");

        // 3. Generate from the parsed data — FIN output must be stable
        let resp = app
            .oneshot(
                Request::post("/api/v1/messages/MT103/generate")
                    .header("content-type", "application/json")
                    .body(Body::from(serde_json::to_vec(&parsed_json["data"]).unwrap()))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK, "regenerate");
        let regen_json = body_json(resp).await;
        assert_eq!(regen_json["fin"].as_str().unwrap(), gen_fin);
    }

    #[tokio::test]
    async fn test_mt202_sample_generate_and_parse_roundtrip() {
        let app = test_app();

        for scenario in [
            "standard",
            "cbpr_cov_standard",
            "cbpr_serial_payment",
            "return",
        ] {
            let resp = app
                .clone()
                .oneshot(
                    Request::get(format!("/api/v1/messages/MT202/sample?scenario={scenario}"))
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(resp.status(), StatusCode::OK, "scenario={scenario}");
            let sample_json = body_json(resp).await;
            let data = sample_json["data"].clone();
            let fin = sample_json["fin"].as_str().unwrap().to_string();
            assert!(fin.contains(":21:"), "scenario={scenario}");
            assert!(fin.contains(":32A:"), "scenario={scenario}");

            let resp = app
                .clone()
                .oneshot(
                    Request::post("/api/v1/messages/MT202/generate")
                        .header("content-type", "application/json")
                        .body(Body::from(serde_json::to_vec(&data).unwrap()))
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(resp.status(), StatusCode::OK, "generate scenario={scenario}");
            let gen_json = body_json(resp).await;
            let gen_fin = gen_json["fin"].as_str().unwrap();
            assert_eq!(gen_fin, fin, "scenario={scenario}");

            let resp = app
                .clone()
                .oneshot(
                    Request::post("/api/v1/messages/parse")
                        .header("content-type", "application/json")
                        .body(Body::from(
                            serde_json::to_vec(&serde_json::json!({ "raw": gen_fin })).unwrap(),
                        ))
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(resp.status(), StatusCode::OK, "parse scenario={scenario}");
            let parsed_json = body_json(resp).await;
            assert_eq!(parsed_json["code"], "MT202");
            assert!(parsed_json["data"]["fields"]["20"]["reference"].is_string());
        }
    }

    #[tokio::test]
    async fn test_mt202_schema_endpoint() {
        let app = test_app();
        let resp = app
            .oneshot(
                Request::get("/api/v1/messages/mt202/schema")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let schema = body_json(resp).await;
        assert!(schema.get("definitions").is_some());
    }

    #[tokio::test]
    async fn test_mt950_sample_generate_and_parse_roundtrip() {
        let app = test_app();

        for scenario in [
            "simplified_statement",
            "correspondent_banking",
            "high_volume_batch",
        ] {
            let resp = app
                .clone()
                .oneshot(
                    Request::get(format!("/api/v1/messages/MT950/sample?scenario={scenario}"))
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(resp.status(), StatusCode::OK, "scenario={scenario}");
            let sample_json = body_json(resp).await;
            let data = sample_json["data"].clone();
            let fin = sample_json["fin"].as_str().unwrap().to_string();
            assert!(fin.contains(":28C:"), "scenario={scenario}");
            assert!(fin.contains(":60"), "scenario={scenario}");
            assert!(fin.contains(":62"), "scenario={scenario}");

            let resp = app
                .clone()
                .oneshot(
                    Request::post("/api/v1/messages/MT950/generate")
                        .header("content-type", "application/json")
                        .body(Body::from(serde_json::to_vec(&data).unwrap()))
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(resp.status(), StatusCode::OK, "generate scenario={scenario}");
            let gen_json = body_json(resp).await;
            let gen_fin = gen_json["fin"].as_str().unwrap();
            assert_eq!(gen_fin, fin, "scenario={scenario}");

            let resp = app
                .clone()
                .oneshot(
                    Request::post("/api/v1/messages/parse")
                        .header("content-type", "application/json")
                        .body(Body::from(
                            serde_json::to_vec(&serde_json::json!({ "raw": gen_fin })).unwrap(),
                        ))
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(resp.status(), StatusCode::OK, "parse scenario={scenario}");
            let parsed_json = body_json(resp).await;
            assert_eq!(parsed_json["code"], "MT950");
            assert!(parsed_json["data"]["fields"]["20"]["reference"].is_string());
        }
    }

    #[tokio::test]
    async fn test_mt950_schema_endpoint() {
        let app = test_app();
        let resp = app
            .oneshot(
                Request::get("/api/v1/messages/mt950/schema")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let schema = body_json(resp).await;
        assert!(schema.get("definitions").is_some());
    }
}

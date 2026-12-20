mod config;
mod dto;
mod mx;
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
    AppState, generate_message, get_sample, get_schema, health, list_messages, mx_parse,
    parse_message, to_mx_message, validate_message,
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
        .route("/messages/{mt}/to-mx", post(to_mx_message))
        .route("/messages/{mt}/validate", post(validate_message))
        .route("/mx/parse", post(mx_parse));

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
            assert_eq!(
                resp.status(),
                StatusCode::OK,
                "generate scenario={scenario}"
            );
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
            assert_eq!(
                resp.status(),
                StatusCode::OK,
                "generate scenario={scenario}"
            );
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
            assert_eq!(
                resp.status(),
                StatusCode::OK,
                "generate scenario={scenario}"
            );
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
            assert_eq!(
                resp.status(),
                StatusCode::OK,
                "generate scenario={scenario}"
            );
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
        assert!(
            gen_fin.contains("{108:MUR2026REF001}"),
            "missing 108: {gen_fin}"
        );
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
        assert_eq!(
            parsed_json["data"]["user_header"]["banking_priority"],
            "HIGH"
        );

        // 3. Generate from the parsed data — FIN output must be stable
        let resp = app
            .oneshot(
                Request::post("/api/v1/messages/MT103/generate")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        serde_json::to_vec(&parsed_json["data"]).unwrap(),
                    ))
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
            assert_eq!(
                resp.status(),
                StatusCode::OK,
                "generate scenario={scenario}"
            );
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
            assert_eq!(
                resp.status(),
                StatusCode::OK,
                "generate scenario={scenario}"
            );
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

    // ========================================================================
    // MX (CBPR+) conversion endpoints
    // ========================================================================

    fn mx_equivalent_of<'a>(json: &'a Value, code: &str) -> Option<&'a Value> {
        json["messages"]
            .as_array()
            .unwrap()
            .iter()
            .find(|m| m["code"] == code)
            .unwrap()
            .get("mx_equivalent")
    }

    /// GET /api/v1/messages exposes mx_equivalent metadata for MT103/MT202/
    /// MT940/MT950 and omits it for MT300/MT320.
    #[tokio::test]
    async fn test_mx_equivalent_metadata() {
        let app = test_app();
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

        let pacs008 = mx_equivalent_of(&json, "MT103").expect("MT103 mx_equivalent");
        assert_eq!(pacs008["code"], "pacs.008");
        assert_eq!(pacs008["message_definition"], "pacs.008.001.08");
        assert_eq!(pacs008["name"], "FIToFICustomerCreditTransfer");
        assert_eq!(pacs008["supports_cov"], false);

        let pacs009 = mx_equivalent_of(&json, "MT202").expect("MT202 mx_equivalent");
        assert_eq!(pacs009["code"], "pacs.009");
        assert_eq!(pacs009["message_definition"], "pacs.009.001.08");
        assert_eq!(pacs009["name"], "FinancialInstitutionCreditTransfer");
        assert_eq!(pacs009["supports_cov"], true);

        for code in ["MT940", "MT950"] {
            let camt =
                mx_equivalent_of(&json, code).unwrap_or_else(|| panic!("{code} mx_equivalent"));
            assert_eq!(camt["code"], "camt.053");
            assert_eq!(camt["message_definition"], "camt.053.001.08");
            assert_eq!(camt["name"], "BankToCustomerStatement");
        }

        assert!(
            mx_equivalent_of(&json, "MT300").is_none(),
            "MT300 must not expose mx_equivalent"
        );
        assert!(
            mx_equivalent_of(&json, "MT320").is_none(),
            "MT320 must not expose mx_equivalent"
        );
    }

    /// Helper: fetch a scenario sample JSON payload for a message type.
    async fn sample_payload(app: &Router, mt: &str, scenario: &str) -> Value {
        let resp = app
            .clone()
            .oneshot(
                Request::get(format!("/api/v1/messages/{mt}/sample?scenario={scenario}"))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK, "sample {mt}/{scenario}");
        let json = body_json(resp).await;
        json["data"].clone()
    }

    /// Helper: POST to-mx and return the JSON response.
    async fn to_mx(app: &Router, mt: &str, payload: &Value) -> (StatusCode, Value) {
        let resp = app
            .clone()
            .oneshot(
                Request::post(format!("/api/v1/messages/{mt}/to-mx"))
                    .header("content-type", "application/json")
                    .body(Body::from(serde_json::to_vec(payload).unwrap()))
                    .unwrap(),
            )
            .await
            .unwrap();
        let status = resp.status();
        let json = body_json(resp).await;
        (status, json)
    }

    /// Helper: POST mx/parse and return the JSON response.
    async fn mx_parse_call(app: &Router, body: &Value) -> (StatusCode, Value) {
        let resp = app
            .clone()
            .oneshot(
                Request::post("/api/v1/mx/parse")
                    .header("content-type", "application/json")
                    .body(Body::from(serde_json::to_vec(body).unwrap()))
                    .unwrap(),
            )
            .await
            .unwrap();
        let status = resp.status();
        let json = body_json(resp).await;
        (status, json)
    }

    /// Helper: extract the inner XML of the <Document> element (standalone).
    fn strip_envelope(xml: &str) -> String {
        let start = xml.find("<Document").expect("Document in envelope");
        let content_start = start + xml[start..].find('>').unwrap() + 1;
        let end = xml.rfind("</Document>").unwrap();
        xml[content_start..end].to_string()
    }

    #[tokio::test]
    async fn test_mt103_to_mx_all_scenarios() {
        let app = test_app();
        for scenario in [
            "standard",
            "stp",
            "fx_conversion",
            "cover_payment",
            "minimal",
        ] {
            let payload = sample_payload(&app, "MT103", scenario).await;
            let (status, json) = to_mx(&app, "MT103", &payload).await;
            assert_eq!(status, StatusCode::OK, "to-mx {scenario}: {json}");
            assert_eq!(json["mt_code"], "MT103");
            assert_eq!(json["mx_type"], "pacs.008");
            assert_eq!(json["mx_definition"], "pacs.008.001.08");
            assert_eq!(
                json["mx_namespace"],
                "urn:iso:std:iso:20022:tech:xsd:pacs.008.001.08"
            );
            assert_eq!(json["app_hdr_definition"], "head.001.001.02");
            assert!(json["fin"].as_str().unwrap().contains(":23B:"));

            let xml = json["xml"].as_str().unwrap();
            assert!(xml.contains("<Envelope>"), "scenario={scenario}");
            assert!(
                xml.contains("<AppHdr xmlns=\"urn:iso:std:iso:20022:tech:xsd:head.001.001.02\">"),
                "scenario={scenario}: {xml}"
            );
            assert!(
                xml.contains("<Document xmlns=\"urn:iso:std:iso:20022:tech:xsd:pacs.008.001.08\">"),
                "scenario={scenario}: {xml}"
            );
            assert!(xml.contains("FIToFICstmrCdtTrf"), "scenario={scenario}");
            assert!(xml.contains("<GrpHdr>"), "scenario={scenario}");
            assert!(xml.contains("<MsgId>"), "scenario={scenario}");
            assert!(xml.contains("<BizMsgIdr>"), "scenario={scenario}");
            assert!(xml.contains("<MsgDefIdr>pacs.008.001.08</MsgDefIdr>"));
            assert!(xml.contains("<BizSvc>swift.cbprplus.02</BizSvc>"));
            assert!(xml.contains("<CreDt>"), "scenario={scenario}");
            assert!(xml.contains("<IntrBkSttlmAmt Ccy="), "scenario={scenario}");
            assert!(xml.contains("<IntrBkSttlmDt>"), "scenario={scenario}");
            assert!(xml.contains("<PmtId>"), "scenario={scenario}");
            assert!(xml.contains("<UETR>"), "scenario={scenario}");
            assert!(xml.contains("<ChrgBr>"), "scenario={scenario}");
            assert!(xml.contains("<Dbtr>"), "scenario={scenario}");
            assert!(xml.contains("<Cdtr>"), "scenario={scenario}");
            assert!(xml.contains("<DbtrAgt>"), "scenario={scenario}");
            assert!(xml.contains("<CdtrAgt>"), "scenario={scenario}");

            let mappings = json["mappings"].as_array().unwrap();
            assert!(
                !mappings.is_empty(),
                "scenario={scenario} mappings must be non-empty"
            );
            for m in mappings {
                assert!(m["id"].as_str().unwrap().starts_with("map-"));
                assert!(["mapped", "derived", "lossy"].contains(&m["status"].as_str().unwrap()));
            }
            // UETR must be present in mappings (mapped or derived)
            assert!(
                mappings.iter().any(|m| m["mt_tag"] == "Block3:121"),
                "scenario={scenario}: UETR mapping missing"
            );
            assert!(json["validation"]["is_valid"].is_boolean());
        }
    }

    #[tokio::test]
    async fn test_mt202_to_mx_core_and_cov() {
        let app = test_app();

        // Core
        let payload = sample_payload(&app, "MT202", "standard").await;
        let (status, json) = to_mx(&app, "MT202", &payload).await;
        assert_eq!(status, StatusCode::OK, "core: {json}");
        let xml = json["xml"].as_str().unwrap();
        assert!(xml.contains("FICdtTrf"));
        assert!(xml.contains("<BizSvc>swift.cbprplus.02</BizSvc>"));
        assert!(
            !xml.contains("UndrlygCstmrCdtTrf"),
            "core must not have Undrlyg"
        );
        assert!(xml.contains("<EndToEndId>"));
        assert!(
            json["mappings"]
                .as_array()
                .unwrap()
                .iter()
                .any(|m| m["mt_tag"] == "21")
        );

        // COV
        let payload = sample_payload(&app, "MT202", "cbpr_cov_standard").await;
        let (status, json) = to_mx(&app, "MT202", &payload).await;
        assert_eq!(status, StatusCode::OK, "cov: {json}");
        let xml = json["xml"].as_str().unwrap();
        assert!(
            xml.contains("<BizSvc>swift.cbprplus.cov.02</BizSvc>"),
            "cov BizSvc: {xml}"
        );
        assert!(xml.contains("<UndrlygCstmrCdtTrf>"), "cov: {xml}");
        assert!(xml.contains("<InstdAmt Ccy="), "cov underlying InstdAmt");
        let mappings = json["mappings"].as_array().unwrap();
        for tag in [
            "seqb-50", "seqb-52", "seqb-56", "seqb-57", "seqb-59", "seqb-70", "seqb-33b",
        ] {
            assert!(
                mappings
                    .iter()
                    .any(|m| m["id"].as_str().unwrap() == format!("map-{tag}")),
                "cov underlying mapping missing for {tag}"
            );
        }
    }

    #[tokio::test]
    async fn test_mt940_mt950_to_mx() {
        let app = test_app();

        for (mt, scenario) in [
            ("MT940", "daily_account_statement"),
            ("MT950", "simplified_statement"),
        ] {
            let payload = sample_payload(&app, mt, scenario).await;
            let (status, json) = to_mx(&app, mt, &payload).await;
            assert_eq!(status, StatusCode::OK, "{mt}/{scenario}: {json}");
            assert_eq!(json["mt_code"], mt);
            assert_eq!(json["mx_type"], "camt.053");
            assert_eq!(json["mx_definition"], "camt.053.001.08");
            let xml = json["xml"].as_str().unwrap();
            assert!(xml.contains("<BkToCstmrStmt"), "{mt}: {xml}");
            assert!(xml.contains("<Stmt>"), "{mt}: {xml}");
            assert!(xml.contains("<ElctrncSeqNb>"), "{mt}: {xml}");
            assert!(xml.contains("<LglSeqNb>"), "{mt}: {xml}");
            assert!(xml.contains("<Acct>"), "{mt}: {xml}");
            assert!(xml.contains("<Svcr>"), "{mt}: {xml}");
            // Opening and closing balances
            assert!(xml.contains("<Cd>OPBD</Cd>"), "{mt}: {xml}");
            assert!(xml.contains("<Cd>CLBD</Cd>"), "{mt}: {xml}");
            assert!(xml.contains("<CdtDbtInd>"), "{mt}: {xml}");
            assert!(
                json["mappings"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .any(|m| m["mt_tag"] == "60F" || m["mt_tag"] == "60")
            );
        }

        // MT940 specifically: Ntry with BOOK status and BkTxCd/Prtry
        let payload = sample_payload(&app, "MT940", "daily_account_statement").await;
        let (status, json) = to_mx(&app, "MT940", &payload).await;
        assert_eq!(status, StatusCode::OK);
        let xml = json["xml"].as_str().unwrap();
        assert!(xml.contains("<Cd>BOOK</Cd>"), "Ntry status BOOK: {xml}");
        assert!(xml.contains("<Prtry>"), "BkTxCd/Prtry: {xml}");
        assert!(xml.contains("<Ustrd>"), "RmtInf/Ustrd from :86:");
        assert!(
            json["mappings"]
                .as_array()
                .unwrap()
                .iter()
                .any(|m| m["mt_tag"].as_str().is_some_and(|t| t.starts_with("61[")))
        );
    }

    #[tokio::test]
    async fn test_to_mx_unsupported_types() {
        let app = test_app();
        for mt in ["MT300", "MT320"] {
            let payload = sample_payload(&app, mt, "standard").await;
            let (status, json) = to_mx(&app, mt, &payload).await;
            assert_eq!(status, StatusCode::BAD_REQUEST, "{mt}: {json}");
            assert_eq!(json["error"], "unsupported_mx_conversion", "{mt}: {json}");
            assert!(
                json["message"].as_str().unwrap().contains("not supported"),
                "{mt}: {json}"
            );
        }
    }

    #[tokio::test]
    async fn test_mx_parse_roundtrip_mt103() {
        let app = test_app();
        for scenario in ["standard", "cover_payment"] {
            let payload = sample_payload(&app, "MT103", scenario).await;

            // MT -> MX
            let (status, to_mx_json) = to_mx(&app, "MT103", &payload).await;
            assert_eq!(status, StatusCode::OK, "to-mx {scenario}");
            let xml = to_mx_json["xml"].as_str().unwrap().to_string();

            // MX -> MT
            let (status, parsed) = mx_parse_call(&app, &serde_json::json!({ "xml": xml })).await;
            assert_eq!(status, StatusCode::OK, "parse {scenario}: {parsed}");
            assert_eq!(parsed["mt_code"], "MT103");
            assert_eq!(parsed["mx_type"], "pacs.008");
            assert_eq!(parsed["mx_definition"], "pacs.008.001.08");

            let data = &parsed["data"];
            assert_eq!(
                data["fields"]["20"]["reference"], payload["fields"]["20"]["reference"],
                "scenario={scenario}"
            );
            assert_eq!(
                data["fields"]["32A"]["currency"],
                payload["fields"]["32A"]["currency"]
            );
            let orig_amt = payload["fields"]["32A"]["amount"].as_f64().unwrap();
            let rt_amt = data["fields"]["32A"]["amount"].as_f64().unwrap();
            assert!(
                (orig_amt - rt_amt).abs() < 0.001,
                "scenario={scenario}: amount {orig_amt} vs {rt_amt}"
            );
            assert_eq!(
                data["fields"]["71A"]["code"], payload["fields"]["71A"]["code"],
                "scenario={scenario} 71A"
            );
            assert_eq!(
                data["fields"]["23B"]["instruction_code"],
                payload["fields"]["23B"]["instruction_code"],
                "scenario={scenario} 23B"
            );
            // UETR round-trips into the user header
            let orig_uetr = payload["user_header"]["unique_end_to_end_reference"].as_str();
            if let Some(uetr) = orig_uetr {
                assert_eq!(
                    data["user_header"]["unique_end_to_end_reference"], uetr,
                    "scenario={scenario} UETR"
                );
            }
            // Generated FIN is valid MT text
            let fin = parsed["fin"].as_str().unwrap();
            assert!(fin.contains("{1:"), "scenario={scenario}: {fin}");
            assert!(fin.contains(":20:"), "scenario={scenario}: {fin}");
            assert!(fin.contains(":32A:"), "scenario={scenario}: {fin}");
            assert!(fin.contains(":71A:"), "scenario={scenario}: {fin}");
            // The FIN can be parsed back through the existing MT parser
            let (status, reparsed) = mx_parse_call(
                &app,
                &serde_json::json!({ "xml": xml, "target_mt": "MT103" }),
            )
            .await;
            assert_eq!(status, StatusCode::OK);
            assert_eq!(reparsed["mt_code"], "MT103");
            assert!(!parsed["mappings"].as_array().unwrap().is_empty());
        }
    }

    #[tokio::test]
    async fn test_mx_parse_roundtrip_mt202_cov() {
        let app = test_app();
        let payload = sample_payload(&app, "MT202", "cbpr_cov_standard").await;

        let (status, to_mx_json) = to_mx(&app, "MT202", &payload).await;
        assert_eq!(status, StatusCode::OK, "cov to-mx: {to_mx_json}");
        let xml = to_mx_json["xml"].as_str().unwrap().to_string();

        let (status, parsed) = mx_parse_call(&app, &serde_json::json!({ "xml": xml })).await;
        assert_eq!(status, StatusCode::OK, "cov parse: {parsed}");
        assert_eq!(parsed["mt_code"], "MT202");
        let data = &parsed["data"];

        assert_eq!(
            data["fields"]["20"]["reference"],
            payload["fields"]["20"]["reference"]
        );
        assert_eq!(
            data["fields"]["21"]["reference"],
            payload["fields"]["21"]["reference"]
        );
        assert_eq!(
            data["fields"]["32A"]["currency"],
            payload["fields"]["32A"]["currency"]
        );
        assert_eq!(
            data["fields"]["58A"]["bic"],
            payload["fields"]["58A"]["bic"]
        );

        // Sequence B must be restored (COV)
        let seq_b = &data["fields"]["#"];
        assert!(seq_b.is_object(), "sequence B missing: {parsed}");
        assert!(
            seq_b["50K"].is_object() || seq_b["50A"].is_object(),
            "underlying 50 missing: {parsed}"
        );
        assert!(seq_b["59"].is_object() || seq_b["59A"].is_object() || seq_b["59F"].is_object());
        assert_eq!(
            seq_b["33B"]["currency"],
            payload["fields"]["#"]["33B"]["currency"]
        );
        assert_eq!(data["user_header"]["validation_flag"], "COV");

        let fin = parsed["fin"].as_str().unwrap();
        assert!(fin.contains(":20:") && fin.contains(":32A:"), "{fin}");
    }

    #[tokio::test]
    async fn test_mx_parse_roundtrip_mt202_core() {
        let app = test_app();
        let payload = sample_payload(&app, "MT202", "standard").await;
        let (status, to_mx_json) = to_mx(&app, "MT202", &payload).await;
        assert_eq!(status, StatusCode::OK, "{to_mx_json}");
        let xml = to_mx_json["xml"].as_str().unwrap().to_string();

        let (status, parsed) = mx_parse_call(&app, &serde_json::json!({ "xml": xml })).await;
        assert_eq!(status, StatusCode::OK, "{parsed}");
        assert_eq!(parsed["mt_code"], "MT202");
        let data = &parsed["data"];
        assert_eq!(
            data["fields"]["20"]["reference"],
            payload["fields"]["20"]["reference"]
        );
        assert_eq!(
            data["fields"]["21"]["reference"],
            payload["fields"]["21"]["reference"]
        );
        // No Sequence B for core pacs.009
        assert!(
            data["fields"].get("#").is_none() || data["fields"]["#"].is_null(),
            "core MT202 must not have sequence B: {parsed}"
        );
    }

    #[tokio::test]
    async fn test_mx_parse_roundtrip_mt940() {
        let app = test_app();
        let payload = sample_payload(&app, "MT940", "daily_account_statement").await;

        let (status, to_mx_json) = to_mx(&app, "MT940", &payload).await;
        assert_eq!(status, StatusCode::OK, "{to_mx_json}");
        let xml = to_mx_json["xml"].as_str().unwrap().to_string();

        let (status, parsed) = mx_parse_call(&app, &serde_json::json!({ "xml": xml })).await;
        assert_eq!(status, StatusCode::OK, "{parsed}");
        assert_eq!(parsed["mt_code"], "MT940");
        let data = &parsed["data"];

        assert_eq!(
            data["fields"]["20"]["reference"],
            payload["fields"]["20"]["reference"]
        );
        assert_eq!(
            data["fields"]["25"]["authorisation"],
            payload["fields"]["25"]["authorisation"]
        );
        assert_eq!(
            data["fields"]["60F"]["currency"],
            payload["fields"]["60F"]["currency"]
        );
        let orig = payload["fields"]["60F"]["amount"].as_f64().unwrap();
        let rt = data["fields"]["60F"]["amount"].as_f64().unwrap();
        assert!((orig - rt).abs() < 0.001, "60F amount {orig} vs {rt}");
        assert_eq!(
            data["fields"]["62F"]["currency"],
            payload["fields"]["62F"]["currency"]
        );

        // Statement lines round-trip with count preserved
        let orig_lines = payload["fields"]["#"].as_array().unwrap();
        let rt_lines = data["fields"]["#"].as_array().unwrap();
        assert_eq!(
            rt_lines.len(),
            orig_lines.len(),
            "statement line count: {} vs {}",
            orig_lines.len(),
            rt_lines.len()
        );
        for (orig, rt) in orig_lines.iter().zip(rt_lines.iter()) {
            assert_eq!(
                rt["61"]["transaction_type"], orig["61"]["transaction_type"],
                "61 transaction type"
            );
            assert_eq!(
                rt["61"]["debit_credit_mark"], orig["61"]["debit_credit_mark"],
                "61 D/C mark"
            );
            let o = orig["61"]["amount"].as_f64().unwrap();
            let r = rt["61"]["amount"].as_f64().unwrap();
            assert!((o - r).abs() < 0.001, "61 amount {o} vs {r}");
        }

        let fin = parsed["fin"].as_str().unwrap();
        assert!(
            fin.contains(":60F:") && fin.contains(":62F:") && fin.contains(":61:"),
            "{fin}"
        );
    }

    #[tokio::test]
    async fn test_mx_parse_roundtrip_mt950() {
        let app = test_app();
        let payload = sample_payload(&app, "MT950", "simplified_statement").await;

        let (status, to_mx_json) = to_mx(&app, "MT950", &payload).await;
        assert_eq!(status, StatusCode::OK, "{to_mx_json}");
        let xml = to_mx_json["xml"].as_str().unwrap().to_string();

        // Explicit target hint MT950
        let (status, parsed) = mx_parse_call(
            &app,
            &serde_json::json!({ "xml": xml, "target_mt": "MT950" }),
        )
        .await;
        assert_eq!(status, StatusCode::OK, "{parsed}");
        assert_eq!(parsed["mt_code"], "MT950");
        let data = &parsed["data"];
        assert_eq!(
            data["fields"]["20"]["reference"],
            payload["fields"]["20"]["reference"]
        );
        assert_eq!(
            data["fields"]["25"]["authorisation"],
            payload["fields"]["25"]["authorisation"]
        );
        let orig = payload["fields"]["60"]["currency"]
            .as_str()
            .or_else(|| payload["fields"]["60"]["F"]["currency"].as_str())
            .or_else(|| payload["fields"]["60"]["M"]["currency"].as_str());
        if let Some(orig_ccy) = orig {
            let rt_ccy = data["fields"]["60"]["currency"]
                .as_str()
                .or_else(|| data["fields"]["60"]["F"]["currency"].as_str())
                .or_else(|| data["fields"]["60"]["M"]["currency"].as_str());
            assert_eq!(rt_ccy, Some(orig_ccy), "MT950 60 currency");
        }

        // Invalid hint for camt.053 -> 400
        let (status, err) = mx_parse_call(
            &app,
            &serde_json::json!({ "xml": xml, "target_mt": "MT103" }),
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_eq!(err["error"], "invalid_payload", "{err}");
    }

    /// Standalone <Document> (no Envelope/AppHdr) parses for all three families.
    #[tokio::test]
    async fn test_mx_parse_standalone_document() {
        let app = test_app();

        // pacs.008
        let payload = sample_payload(&app, "MT103", "standard").await;
        let (_, to_mx_json) = to_mx(&app, "MT103", &payload).await;
        let doc_xml = strip_envelope(to_mx_json["xml"].as_str().unwrap());
        assert!(!doc_xml.contains("AppHdr"));
        let (status, parsed) = mx_parse_call(&app, &serde_json::json!({ "xml": doc_xml })).await;
        assert_eq!(status, StatusCode::OK, "standalone pacs.008: {parsed}");
        assert_eq!(parsed["mt_code"], "MT103");
        assert_eq!(
            parsed["data"]["fields"]["20"]["reference"],
            payload["fields"]["20"]["reference"]
        );

        // pacs.009 COV
        let payload = sample_payload(&app, "MT202", "cbpr_cov_standard").await;
        let (_, to_mx_json) = to_mx(&app, "MT202", &payload).await;
        let doc_xml = strip_envelope(to_mx_json["xml"].as_str().unwrap());
        let (status, parsed) = mx_parse_call(&app, &serde_json::json!({ "xml": doc_xml })).await;
        assert_eq!(status, StatusCode::OK, "standalone pacs.009: {parsed}");
        assert_eq!(parsed["mt_code"], "MT202");
        assert!(
            parsed["data"]["fields"]["#"].is_object(),
            "COV seq B: {parsed}"
        );

        // camt.053
        let payload = sample_payload(&app, "MT940", "daily_account_statement").await;
        let (_, to_mx_json) = to_mx(&app, "MT940", &payload).await;
        let doc_xml = strip_envelope(to_mx_json["xml"].as_str().unwrap());
        let (status, parsed) = mx_parse_call(&app, &serde_json::json!({ "xml": doc_xml })).await;
        assert_eq!(status, StatusCode::OK, "standalone camt.053: {parsed}");
        assert_eq!(parsed["mt_code"], "MT940");
        assert_eq!(
            parsed["data"]["fields"]["20"]["reference"],
            payload["fields"]["20"]["reference"]
        );
    }

    #[tokio::test]
    async fn test_mx_parse_error_cases() {
        let app = test_app();

        // Invalid XML
        let (status, err) = mx_parse_call(&app, &serde_json::json!({ "xml": "<not-closed" })).await;
        assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
        assert_eq!(err["error"], "parse_error");

        // Empty XML
        let (status, _err) = mx_parse_call(&app, &serde_json::json!({ "xml": "   " })).await;
        assert_eq!(status, StatusCode::BAD_REQUEST);

        // Unknown MX document
        let (status, err) = mx_parse_call(
            &app,
            &serde_json::json!({ "xml": "<Document><Unknown/></Document>" }),
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_eq!(err["error"], "unsupported_mx_conversion", "{err}");

        // Document outside envelope missing
        let (status, err) =
            mx_parse_call(&app, &serde_json::json!({ "xml": "<Envelope></Envelope>" })).await;
        assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
        assert_eq!(err["error"], "parse_error");
    }

    /// Full round trip MT -> MX -> MT -> regenerate FIN must produce valid
    /// output for every scenario of every supported message type.
    #[tokio::test]
    async fn test_mx_full_roundtrip_all_scenarios() {
        let app = test_app();
        let cases: &[(&str, &[&str])] = &[
            (
                "MT103",
                &[
                    "standard",
                    "stp",
                    "fx_conversion",
                    "cover_payment",
                    "minimal",
                ],
            ),
            (
                "MT202",
                &[
                    "standard",
                    "cbpr_cov_standard",
                    "cbpr_serial_payment",
                    "return",
                ],
            ),
            (
                "MT940",
                &[
                    "daily_account_statement",
                    "interim_statement_intraday",
                    "year_end_statement",
                    "repeated_sequence_issues",
                ],
            ),
            (
                "MT950",
                &[
                    "simplified_statement",
                    "correspondent_banking",
                    "high_volume_batch",
                ],
            ),
        ];
        for (mt, scenarios) in cases {
            for scenario in *scenarios {
                let payload = sample_payload(&app, mt, scenario).await;
                let (status, to_mx_json) = to_mx(&app, mt, &payload).await;
                assert_eq!(
                    status,
                    StatusCode::OK,
                    "{mt}/{scenario} to-mx: {to_mx_json}"
                );
                let xml = to_mx_json["xml"].as_str().unwrap().to_string();

                let parse_body = if *mt == "MT950" {
                    serde_json::json!({ "xml": xml, "target_mt": "MT950" })
                } else {
                    serde_json::json!({ "xml": xml })
                };
                let (status, parsed) = mx_parse_call(&app, &parse_body).await;
                assert_eq!(status, StatusCode::OK, "{mt}/{scenario} parse: {parsed}");

                // Re-generate MT from the parsed data
                let resp = app
                    .clone()
                    .oneshot(
                        Request::post(format!("/api/v1/messages/{mt}/generate"))
                            .header("content-type", "application/json")
                            .body(Body::from(serde_json::to_vec(&parsed["data"]).unwrap()))
                            .unwrap(),
                    )
                    .await
                    .unwrap();
                let regen_status = resp.status();
                let regen = body_json(resp).await;
                assert_eq!(
                    regen_status,
                    StatusCode::OK,
                    "{mt}/{scenario} regenerate: {regen}"
                );
                let fin = regen["fin"].as_str().unwrap();
                assert!(fin.contains("{1:"), "{mt}/{scenario}: {fin}");
                assert!(fin.contains(":20:"), "{mt}/{scenario}: {fin}");
            }
        }
    }
}

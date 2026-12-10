use std::net::SocketAddr;
use std::path::PathBuf;

#[derive(Debug, Clone)]
pub struct AppConfig {
    pub bind_addr: SocketAddr,
    pub cors_origins: Vec<String>,
    pub scenario_paths: Vec<PathBuf>,
}

impl AppConfig {
    pub fn from_env() -> Self {
        let host = std::env::var("BIND_HOST").unwrap_or_else(|_| "127.0.0.1".to_string());
        let port: u16 = std::env::var("PORT")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(5030);
        let bind_addr: SocketAddr = format!("{host}:{port}")
            .parse()
            .expect("Invalid BIND_HOST / PORT");

        let cors_origins = std::env::var("CORS_ORIGINS")
            .map(|v| {
                v.split(',')
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty())
                    .collect()
            })
            .unwrap_or_else(|_| {
                vec![
                    "http://localhost:5173".to_string(),
                    "http://127.0.0.1:5173".to_string(),
                    "https://mt.no-1.top".to_string(),
                ]
            });

        let mut scenario_paths = Vec::new();
        if let Ok(custom) = std::env::var("SCENARIO_DIR") {
            scenario_paths.push(PathBuf::from(custom));
        }
        // Default search paths: production (/opt/swift-mt-api/test_scenarios) & local dev
        scenario_paths.push(PathBuf::from("./test_scenarios"));
        scenario_paths.push(PathBuf::from("../../SwiftMTMessage/test_scenarios"));
        scenario_paths.push(PathBuf::from("../SwiftMTMessage/test_scenarios"));

        Self {
            bind_addr,
            cors_origins,
            scenario_paths,
        }
    }
}

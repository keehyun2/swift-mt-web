# SWIFT MT Studio (`swift-mt-web`)

`SwiftMTMessage` Rust 라이브러리를 기반으로 SWIFT MT 전문(MT300 시작, 추후 MT103/MT202/MT940 등 확장 가능)을 생성·검증·파싱하는 웹 애플리케이션입니다.

- **Frontend**: `https://mt.no-1.top` (Vercel · Vite + React + TypeScript + Tailwind CSS)
- **Backend**: `https://mtapi.no-1.top` (Rust Axum REST API)

## 로컬 실행

### Backend
```bash
cd backend
cargo run
# http://127.0.0.1:5030
```

### Frontend
```bash
cd frontend
npm install
npm run dev
# http://localhost:5173 (Vite proxy -> /api -> 127.0.0.1:5030)
```

## 신규 MT 전문 확장 방법
1. **Backend**: `backend/src/registry.rs`의 `MessageRegistry::default()`에 `TypedMessageHandler::<MTxxx>` 등록
2. **Frontend**: `frontend/src/messages/<mt>/` 폼 추가 후 `frontend/src/messages/registry.ts`에 등록

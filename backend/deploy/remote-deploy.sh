#!/usr/bin/env bash
# swift-mt-api 서버 측 배포 스크립트.
#
# GitHub Actions(deploy-backend.yml)가 올린 번들을 서버에서 풀어놓고 실행한다.
# 실행 중인 서비스는 새 바이너리가 임시 포트(PREFLIGHT_PORT) 점검을 통과해야만 교체하고,
# 교체 후 점검(APP_PORT)에 실패하면 직전 버전(*.prev)으로 되돌린다.
#
#   remote-deploy.sh <번들 디렉터리>
#     swift-mt-api  test_scenarios/  BUILD_INFO  deploy/{remote-deploy.sh,smoke_test.py}
#
# 환경 변수 — 기본값은 프로덕션. 격리 테스트 용도로만 바꿀 것.
#   APP_DIR, SERVICE, APP_PORT, PREFLIGHT_PORT, SUDO (root로 실행하면 SUDO= 로 비운다)
set -euo pipefail

SRC=${1:?usage: remote-deploy.sh <bundle dir>}
APP_DIR=${APP_DIR:-/opt/swift-mt-api}
SERVICE=${SERVICE:-swift-mt-api}
APP_PORT=${APP_PORT:-5030}
PREFLIGHT_PORT=${PREFLIGHT_PORT:-5031}
SUDO=${SUDO-sudo -n}

HERE=$(cd "$(dirname "$0")" && pwd)
SMOKE="$HERE/smoke_test.py"
TMP_LOG="$SRC/preflight.log"

NEW_BIN="$SRC/swift-mt-api"
CUR_BIN="$APP_DIR/swift-mt-api"
PREV_BIN="$APP_DIR/swift-mt-api.prev"
CUR_SCEN="$APP_DIR/test_scenarios"
PREV_SCEN="$APP_DIR/test_scenarios.prev"
CUR_INFO="$APP_DIR/BUILD_INFO"
PREV_INFO="$APP_DIR/BUILD_INFO.prev"
SWAPPED=0
TMP_PID=

log() { printf '[deploy] %s\n' "$*"; }
die() { log "ERROR: $*" >&2; exit 1; }
as_root() { if [[ -n "$SUDO" ]]; then $SUDO "$@"; else "$@"; fi; }
wait_active() {
  local _
  for _ in $(seq 1 40); do
    if as_root systemctl is-active --quiet "$SERVICE" && \
       curl -fsS --max-time 2 "http://127.0.0.1:$APP_PORT/health" > /dev/null 2>&1; then
      return 0
    fi
    sleep 0.5
  done
  return 1
}

# 임시 인스턴스는 스크립트가 어떤 경로로 끝나더라도 반드시 종료한다
stop_tmp() {
  if [[ -n "$TMP_PID" ]] && kill -0 "$TMP_PID" 2>/dev/null; then
    kill "$TMP_PID" 2>/dev/null || true
    wait "$TMP_PID" 2>/dev/null || true
  fi
  TMP_PID=
}
trap stop_tmp EXIT

# 새 바이너리를 임시 포트로 띄워 health에 응답할 때까지 기다린다.
# 여기서 죽거나 점검에 실패해도 프로덕션 서비스(APP_PORT)는 그대로다.
start_tmp() {
  local _
  BIND_HOST=127.0.0.1 PORT="$PREFLIGHT_PORT" SCENARIO_DIR="$SRC/test_scenarios" \
    "$NEW_BIN" > "$TMP_LOG" 2>&1 &
  TMP_PID=$!
  for _ in $(seq 1 40); do
    kill -0 "$TMP_PID" 2>/dev/null || break
    curl -fsS --max-time 2 "http://127.0.0.1:$PREFLIGHT_PORT/health" > /dev/null 2>&1 && return 0
    sleep 0.25
  done
  log "--- 임시 인스턴스 로그 ($TMP_LOG) ---"
  cat "$TMP_LOG" || true
  return 1
}

[[ -x "$NEW_BIN" ]] || die "번들에 바이너리가 없거나 실행 가능하지 않습니다: $NEW_BIN"
[[ -d "$SRC/test_scenarios" ]] || die "번들에 test_scenarios/ 가 없습니다: $SRC/test_scenarios"
[[ -f "$APP_DIR/swift-mt-api.env" ]] || die "환경 파일이 없습니다: $APP_DIR/swift-mt-api.env"
for cmd in python3 curl flock; do
  command -v "$cmd" > /dev/null || die "$cmd 명령이 없습니다"
done
as_root true || die "systemctl 재시작 권한이 없습니다 (SUDO=$SUDO)"

# 워크플로 동시 실행과 수동 실행이 겹치지 않도록 한다
exec 9> "$APP_DIR/.deploy.lock"
flock -w 120 9 || die "다른 배포가 진행 중입니다 (120초 대기 초과)"

log "새 빌드:"
sed 's/^/    /' "$SRC/BUILD_INFO" 2> /dev/null || true

log "1/4 사전 점검 — 새 바이너리를 127.0.0.1:$PREFLIGHT_PORT 에서 점검"
start_tmp || die "새 바이너리 구동 실패 — 배포 중단 (기존 서비스 유지)"
python3 "$SMOKE" "http://127.0.0.1:$PREFLIGHT_PORT" || die "사전 점검 실패 — 배포 중단 (기존 서비스 유지)"
stop_tmp

log "2/4 교체 — 직전 버전은 *.prev 로 보존"
if [[ -f "$CUR_BIN" ]]; then cp -p "$CUR_BIN" "$PREV_BIN"; else rm -f "$PREV_BIN"; fi
if [[ -f "$CUR_INFO" ]]; then cp -p "$CUR_INFO" "$PREV_INFO"; else rm -f "$PREV_INFO"; fi
if [[ -d "$CUR_SCEN" ]]; then
  rm -rf "$PREV_SCEN" && mv "$CUR_SCEN" "$PREV_SCEN"
else
  rm -rf "$PREV_SCEN"
fi
mv "$SRC/test_scenarios" "$CUR_SCEN"
# 실행 중인 프로세스는 옛 inode를 계속 쓰므로 덮어쓰지(cp) 말고 이름만 바꾼다(mv)
mv -f "$NEW_BIN" "$APP_DIR/swift-mt-api.new"
mv -f "$APP_DIR/swift-mt-api.new" "$CUR_BIN"
chmod 755 "$CUR_BIN"
if [[ -f "$SRC/BUILD_INFO" ]]; then cp "$SRC/BUILD_INFO" "$CUR_INFO"; fi
cp "$SMOKE" "$APP_DIR/smoke_test.py"
SWAPPED=1

log "3/4 서비스 재시작 ($SERVICE)"
as_root systemctl restart "$SERVICE" || log "WARNING: systemctl restart 실패"
wait_active || log "WARNING: 서비스가 active 상태가 아닙니다"

log "4/4 배포 후 점검 — 127.0.0.1:$APP_PORT"
if python3 "$SMOKE" "http://127.0.0.1:$APP_PORT"; then
  log "배포 완료. 직전 버전(롤백용): $PREV_BIN, $PREV_SCEN"
  exit 0
fi

# ---- 여기부터는 배포 실패 ----
log "배포 후 점검 실패 — 직전 버전으로 롤백합니다"
as_root journalctl -u "$SERVICE" -n 20 --no-pager || true
rc=1
if [[ "$SWAPPED" == 1 ]]; then
  if [[ -f "$PREV_BIN" ]]; then mv -f "$PREV_BIN" "$CUR_BIN"; else log "WARNING: 이전 바이너리가 없습니다"; fi
  if [[ -d "$PREV_SCEN" ]]; then rm -rf "$CUR_SCEN" && mv "$PREV_SCEN" "$CUR_SCEN"; fi
  if [[ -f "$PREV_INFO" ]]; then mv -f "$PREV_INFO" "$CUR_INFO"; else rm -f "$CUR_INFO"; fi
  as_root systemctl restart "$SERVICE" || true
  wait_active || true
  if python3 "$SMOKE" "http://127.0.0.1:$APP_PORT" > "$SRC/rollback-smoke.log" 2>&1; then
    log "롤백 완료 — 이전 버전이 정상 응답합니다"
  else
    log "ERROR: 롤백 후에도 점검 실패 — 수동 확인이 필요합니다: journalctl -u $SERVICE"
    tail -n 15 "$SRC/rollback-smoke.log" || true
    rc=2
  fi
fi
exit "$rc"

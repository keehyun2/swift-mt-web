"""swift-mt-api 점검 스크립트 — 등록된 모든 전문 유형 x 시나리오.

각 시나리오마다 sample -> generate(sample.data) -> parse(sample.fin) 를 돌려
샘플·생성 결과가 검증을 통과하고 FIN 이 동일하게 재생성되는지 확인한다.

사용법: python3 smoke_test.py [기본 URL]    (기본값 http://127.0.0.1:5030)
 하나라도 실패하면 0 이 아닌 종료 코드로 끝난다.
remote-deploy.sh 가 배포 전(임시 포트)·후(서비스 포트) 점검에 사용한다.
"""
import json
import sys
import urllib.error
import urllib.request

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5030"


def call(path, payload=None):
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(
        BASE + path,
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST" if data else "GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as exc:
        body = exc.read().decode()
        return exc.code, (json.loads(body) if body else {})
    except urllib.error.URLError as exc:
        return 0, {"error": "connection failed: %s" % exc.reason}


status, health = call("/health")
print("health", status, health)

status, msgs = call("/api/v1/messages")
print("messages", status, [m["code"] for m in msgs["messages"]] if status == 200 else msgs)

total = ok = 0
for msg in msgs.get("messages", []):
    code = msg["code"]
    for sc in msg["scenarios"]:
        total += 1
        s1, sample = call("/api/v1/messages/%s/sample?scenario=%s" % (code, sc["id"]))
        fin = sample.get("fin", "")
        s2, gen = call("/api/v1/messages/%s/generate" % code, sample.get("data"))
        s3, parsed = call("/api/v1/messages/parse", {"raw": fin})
        good = (
            s1 == 200
            and s2 == 200
            and s3 == 200
            and gen.get("fin") == fin
            and parsed.get("code") == code
            and bool(sample.get("validation", {}).get("is_valid"))
            and bool(gen.get("validation", {}).get("is_valid"))
        )
        ok += 1 if good else 0
        print(
            "PASS" if good else "FAIL",
            code,
            sc["id"],
            "http",
            s1,
            s2,
            s3,
            "valid(sample/gen/parse)",
            sample.get("validation", {}).get("is_valid"),
            gen.get("validation", {}).get("is_valid"),
            parsed.get("validation", {}).get("is_valid"),
            "" if good else json.dumps({"sample": sample, "gen": gen, "parsed": parsed})[:600],
        )
    s4, schema = call("/api/v1/messages/%s/schema" % code)
    print(
        "schema",
        code,
        s4,
        ("definitions=%d" % len(schema.get("definitions", {}))) if s4 == 200 else json.dumps(schema)[:200],
    )

print("scenarios ok %d/%d" % (ok, total))
sys.exit(0 if status == 200 and total > 0 and ok == total else 1)

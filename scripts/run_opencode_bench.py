#!/usr/bin/env python3
"""Headless OpenCode agentic coding benchmark harness for local LLMs."""
import json, os, re, subprocess, sys, time

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SANDBOX = os.environ.get("BENCH_SANDBOX", os.path.join(REPO_ROOT, "sandbox"))
RESULTS_DIR = os.environ.get("BENCH_RESULTS", os.path.join(REPO_ROOT, "results"))

SCENARIOS = [
    {
        "id": "S1",
        "title": "Codebase Exploration (Read-Only)",
        "prompt": (
            "Pelajari struktur proyek ini. Tanpa mengubah file apa pun, jelaskan alur utama "
            "dari HTTP server sampai storage/report, lalu sebutkan 2-3 potensi bug atau technical debt "
            "terbesar yang kamu temukan beserta nama file dan nomor barisnya."
        ),
        "readonly": True,
    },
    {
        "id": "S2",
        "title": "Debugging 2 Real Bugs + Unit Tests",
        "prompt": (
            "User melaporkan 2 bug:\n"
            "1. Saat memanggil ledger.query({ from: '2026-12-01', to: '2026-12-10' }), transaksi tepat "
            "pada tanggal '2026-12-10' hilang tidak ikut muncul, dan filter tag sensitif huruf besar/kecil.\n"
            "2. Saat budget kategori diset ke 0 (setBudget('other', 0)), utilizationPct di getMonthlySummary "
            "menjadi NaN atau Infinity.\n\n"
            "Cari root cause-nya, perbaiki, lalu tambahkan unit test untuk kedua kasus tersebut dan pastikan "
            "npm test lulus 100%."
        ),
        "readonly": False,
    },
    {
        "id": "S3",
        "title": "Add HTTP Endpoint + E2E Test",
        "prompt": (
            "Tambahkan endpoint GET /report/:month di src/server.ts yang mendukung query "
            "?format=markdown|csv&anomalies=true&currency=IDR menggunakan generateDetailedReport. "
            "Tambahkan juga test HTTP end-to-end di tests/server.test.ts lalu jalankan npm test sampai semua lulus."
        ),
        "readonly": False,
    },
    {
        "id": "S4",
        "title": "Refactor Monolithic report.ts",
        "prompt": (
            "Refactor src/report.ts untuk memecah fungsi besar generateDetailedReport menjadi beberapa "
            "fungsi helper terpisah yang bersih (formatters, anomaly detector, CSV renderer, Markdown renderer) "
            "tanpa mengubah output-nya. Pastikan semua npm test tetap lulus."
        ),
        "readonly": False,
    },
]

def run_cmd(cmd, cwd=SANDBOX, timeout=300):
    t0 = time.time()
    p = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=timeout)
    return p.returncode, p.stdout, p.stderr, time.time() - t0

def parse_strata_log_slice(log_path, start_pos):
    if not os.path.exists(log_path):
        return {"calls": 0, "gen_tokens": 0, "prompt_tokens": 0, "avg_tps": 0.0, "draft_acc": 0, "draft_tot": 0}
    with open(log_path, "r", errors="replace") as f:
        f.seek(start_pos)
        text = f.read()
    # strata serve: prompt 307 tokens = 254 reused + 53 read in 385 ms (137.5 tok/s), 54 generated in 658 ms (82.1 tok/s), drafts accepted 31 of 39
    pat = re.compile(r"prompt (\d+) tokens.*?(\d+) generated in (\d+) ms \(([0-9.]+) tok/s\)(?:, drafts accepted (\d+) of (\d+))?")
    calls = 0; gen_tok = 0; gen_ms = 0; p_tok = 0; d_acc = 0; d_tot = 0
    for m in pat.finditer(text):
        calls += 1
        p_tok += int(m.group(1))
        gen_tok += int(m.group(2))
        gen_ms += int(m.group(3))
        if m.group(5):
            d_acc += int(m.group(5))
            d_tot += int(m.group(6))
    if calls == 0:
        # Fallback: parse llama-server print_timing lines
        p_pat = re.compile(r"prompt eval time\s*=\s*([0-9.]+)\s*ms\s*/\s*(\d+)\s*tokens")
        e_pat = re.compile(r"(?<!prompt )eval time\s*=\s*([0-9.]+)\s*ms\s*/\s*(\d+)\s*tokens")
        p_ms = 0.0
        for m in p_pat.finditer(text):
            p_ms += float(m.group(1))
            p_tok += int(m.group(2))
        for m in e_pat.finditer(text):
            calls += 1
            gen_ms += float(m.group(1))
            gen_tok += int(m.group(2))
        return {
            "calls": calls,
            "gen_tokens": gen_tok,
            "prompt_tokens": p_tok,
            "avg_tps": round((gen_tok / (gen_ms / 1000.0)), 1) if gen_ms > 0 else 0.0,
            "prompt_tps": round((p_tok / (p_ms / 1000.0)), 1) if p_ms > 0 else 0.0,
            "draft_acc": 0,
            "draft_tot": 0,
        }
    return {
        "calls": calls,
        "gen_tokens": gen_tok,
        "prompt_tokens": p_tok,
        "avg_tps": round((gen_tok / (gen_ms / 1000.0)), 1) if gen_ms > 0 else 0.0,
        "draft_acc": d_acc,
        "draft_tot": d_tot,
    }

def main():
    tag = sys.argv[1]
    model = sys.argv[2]
    log_path = sys.argv[3]
    os.makedirs(RESULTS_DIR, exist_ok=True)
    out_path = os.path.join(RESULTS_DIR, f"opencode-bench-{tag}.json")

    # Reset sandbox cleanly
    run_cmd(["git", "reset", "--hard", "HEAD"])
    run_cmd(["git", "clean", "-fd"])

    results = {"tag": tag, "model": model, "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"), "scenarios": []}

    for sc in SCENARIOS:
        log_pos = os.path.getsize(log_path) if os.path.exists(log_path) else 0
        print(f"=== [{tag}] Running {sc['id']}: {sc['title']} ===", flush=True)
        cmd = ["opencode", "run", "-m", model, "--auto", "--archived", "--standalone", sc["prompt"]]
        try:
            rc, out, err, wall = run_cmd(cmd, timeout=900)
        except subprocess.TimeoutExpired:
            rc, out, err, wall = -1, "", "TIMEOUT", 900.0

        # Check git status & diff stat
        _, st_out, _, _ = run_cmd(["git", "status", "--short"])
        _, diff_stat, _, _ = run_cmd(["git", "diff", "--stat"])

        # Run npm test to objectively verify
        t_rc, t_out, t_err, _ = run_cmd(["npm", "test"], timeout=60)
        m_pass = re.search(r"pass\s+(\d+)", t_out)
        m_fail = re.search(r"fail\s+(\d+)", t_out)
        n_pass = int(m_pass.group(1)) if m_pass else 0
        n_fail = int(m_fail.group(1)) if m_fail else 0

        if sc["readonly"]:
            passed = (rc == 0) and (st_out.strip() == "") and ("ledger.ts" in out) and ("76" in out or "77" in out or "110" in out)
        else:
            passed = (rc == 0) and (t_rc == 0) and (n_fail == 0) and (st_out.strip() != "")

        strata_stats = parse_strata_log_slice(log_path, log_pos)
        rec = {
            "id": sc["id"],
            "title": sc["title"],
            "passed": passed,
            "opencode_rc": rc,
            "wall_s": round(wall, 1),
            "npm_test_rc": t_rc,
            "tests_pass": n_pass,
            "tests_fail": n_fail,
            "files_changed": st_out.strip().splitlines(),
            "diff_stat": diff_stat.strip(),
            "strata": strata_stats,
            "output_preview": out.strip()[:600],
        }
        results["scenarios"].append(rec)
        print(f"  -> passed={passed} | wall={wall:.1f}s | tests={n_pass} pass/{n_fail} fail | LLM calls={strata_stats['calls']} | gen_tok={strata_stats['gen_tokens']} @ {strata_stats['avg_tps']} tok/s", flush=True)

        # Save incrementally
        with open(out_path, "w") as f:
            json.dump(results, f, indent=2)

    print(f"DONE {tag} -> {out_path}", flush=True)

if __name__ == "__main__":
    main()

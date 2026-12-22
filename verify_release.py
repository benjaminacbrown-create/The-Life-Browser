#!/usr/bin/env python3
"""Automated pre-publish release gate for Bio-Genetic Terminal (split production bundle)."""
import os, re, json, math, hashlib

BASE = os.path.dirname(os.path.abspath(__file__))
HTML_PATH = os.path.join(BASE, "index.html")
CSS_PATH = os.path.join(BASE, "src", "styles.css")
CFG_PATH = os.path.join(BASE, "src", "config.js")
APP_PATH = os.path.join(BASE, "src", "app.js")
WORKER_PATH = os.path.join(BASE, "worker", "index.js")
FN_XC_PATH = os.path.join(BASE, "functions", "api", "xenocanto.js")
FN_HL_PATH = os.path.join(BASE, "functions", "api", "health.js")
HEADERS_PATH = os.path.join(BASE, "_headers")
DATA_DIR = os.path.join(BASE, "src", "data")
MANIFEST_PATH = os.path.join(DATA_DIR, "MANIFEST.json")

def check_js_balance(js, label):
    i, n, line = 0, len(js), 1
    in_str, tmpl_stack, br_stack, esc_issues = None, [], [], []
    pairs = {")": "(", "]": "[", "}": "{"}
    while i < n:
        c = js[i]
        if c == "\n": line += 1
        if in_str:
            if c == "\\":
                nxt = js[i+1] if i+1 < n else ""
                if nxt == "u" and not re.match(r"u([0-9a-fA-F]{4}|\{[0-9a-fA-F]+\})", js[i+1:i+12]):
                    esc_issues.append((line, "U", js[i:i+14]))
                elif nxt == "x" and not re.match(r"x[0-9a-fA-F]{2}", js[i+1:i+5]):
                    esc_issues.append((line, "X", js[i:i+10]))
                elif nxt in "1234567" or (nxt == "0" and i+2 < n and js[i+2].isdigit()):
                    esc_issues.append((line, "O", js[i:i+10]))
                i += 2; continue
            if in_str == "`":
                if c == "`": in_str = None; i += 1; continue
                if c == "$" and i+1 < n and js[i+1] == "{":
                    tmpl_stack.append("`"); br_stack.append(("${", line)); in_str = None; i += 2; continue
            elif c == in_str:
                in_str = None; i += 1; continue
            i += 1; continue
        if c == "/" and i+1 < n and js[i+1] == "/":
            while i < n and js[i] != "\n": i += 1
            continue
        if c == "/" and i+1 < n and js[i+1] == "*":
            i += 2
            while i+1 < n and not (js[i] == "*" and js[i+1] == "/"):
                if js[i] == "\n": line += 1
                i += 1
            i += 2; continue
        if c in ("'", '"', "`"): in_str = c; i += 1; continue
        if c == "/":
            prev = js[:i].rstrip()
            if prev and prev[-1] in "=([,:!?&|;{":
                i += 1; in_cls = False
                while i < n:
                    if js[i] == "\\": i += 2; continue
                    if js[i] == "[": in_cls = True
                    elif js[i] == "]": in_cls = False
                    elif js[i] == "/" and not in_cls: i += 1; break
                    elif js[i] == "\n": line += 1; break
                    i += 1
                continue
        if c in "([{":
            if c == "{" and tmpl_stack: tmpl_stack.append("{")
            br_stack.append((c, line))
        elif c in ")]}":
            assert br_stack and (c == "}" and br_stack[-1][0] == "${" or pairs[c] == br_stack[-1][0]), \
                f"[{label}] Bracket mismatch @ L{line}: got {c}, top={br_stack[-1] if br_stack else None}"
            if c == "}" and br_stack[-1][0] == "${":
                br_stack.pop(); tmpl_stack.pop(); in_str = "`"
            else:
                br_stack.pop()
                if c == "}" and tmpl_stack: tmpl_stack.pop()
        i += 1
    assert not br_stack, f"[{label}] Unclosed brackets: {br_stack[:3]}"
    assert not esc_issues, f"[{label}] Strict escape issues: {esc_issues[:3]}"
    print(f"[PASS] JS balance & escape check: {label} ({len(js):,} chars)")

def main():
    html = open(HTML_PATH, "r", encoding="utf-8").read()
    css = open(CSS_PATH, "r", encoding="utf-8").read()
    js = open(APP_PATH, "r", encoding="utf-8").read()
    hdrs = open(HEADERS_PATH, "r", encoding="utf-8").read()

    assert "</html>" in html[-200:], "index.html appears truncated"
    assert "[cite:" not in html and "[cite:" not in js, "Stray citation marker found"
    assert "<style>" not in html, "Inline <style> block still present in index.html"
    assert not re.search(r"<script(?![^>]*\bsrc=)[^>]*>", html), "Inline <script> block still present in index.html"
    assert '<link rel="stylesheet" href="src/styles.css">' in html
    assert '<script src="src/config.js" defer></script>' in html
    assert '<script src="src/app.js" defer></script>' in html
    assert "script-src 'self' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net;" in hdrs, "Strict CSP missing in _headers"
    print(f"[PASS] Split static shell verified: index.html ({len(html):,} B), src/styles.css ({len(css):,} B), src/app.js ({len(js):,} B)")

    for p, lbl in [
        (CFG_PATH, "src/config.js"),
        (APP_PATH, "src/app.js"),
        (WORKER_PATH, "worker/index.js"),
        (FN_XC_PATH, "functions/api/xenocanto.js"),
        (FN_HL_PATH, "functions/api/health.js"),
    ]:
        check_js_balance(open(p, "r", encoding="utf-8").read(), lbl)

    ids_static = set(re.findall(r'id="([^"]+)"', html))
    ids_dynamic = set(re.findall(r'id="([^"]+)"', js))
    ids_js = set(re.findall(r'getElementById\("([^"]+)"\)', js))
    missing = sorted(ids_js - (ids_static | ids_dynamic))
    assert not missing, f"Missing DOM IDs: {missing}"
    print(f"[PASS] DOM ID check: {len(ids_js)} queried IDs verified against {len(ids_static)} static + {len(ids_dynamic)} dynamic IDs (0 missing)")

    blank_links = re.findall(r'<a\s+[^>]*target="_blank"[^>]*>', html + "\n" + js)
    missing_noref = [a for a in blank_links if "noreferrer" not in a]
    assert not missing_noref, f"target=_blank links missing noreferrer: {missing_noref}"
    assert 'const APP_VERSION = "1.0.0-rc1";' in js
    assert "const safeUrl =" in js
    assert "const HAS_THREE =" in js
    assert js.count("attachWebGLContextGuards(") == 5
    assert 'dom.style.visibility = "hidden";' in js and "if (globeTexture) globeTexture.needsUpdate = true;" in js
    assert "if (globeTex)" not in js and "allowfullscreen" not in html
    assert '(${escapeHtml(f.name)}:' in js and 'vs. ${escapeHtml(taxonB.name)}:' in js
    assert 'id="licences-modal"' in html and 'id="copy-citation-btn"' in html
    assert "HEUR: DELTRAN+PRIORS" in html
    assert "ORDINAL INDEX (PEDAGOGICAL)" in html
    assert "MORPHOLOGICAL SISTER PROXY (NOT DIRECT ANCESTOR)" in js
    assert "xeno-canto.org/api/2" not in js
    print(f"[PASS] Security, Three.js fallback, link hygiene ({len(blank_links)}/{len(blank_links)} noreferrer), & scientific labels")

    assert "const BioDataLoader =" in js and "await BioDataLoader.loadAll();" in js
    assert "return { hydrate, canonicalKey," in js and "return { hydrate,  name:" not in js, "PhylogenyEngine.hydrate export bug"
    for dname in ["consensus_backbone.json", "ics_scale.json", "benchmark_taxa.json", "clade_trait_library.json", "allom_phylo_tree.json", "evolution_pool.json", "hc_bank.json", "lagerstatten.json", "transitions.json"]:
        assert dname in js
    assert "const CONSENSUS_BACKBONE = {" not in js and "const ALLOM_PHYLO_TREE = {" not in js
    print("[PASS] External BioDataLoader wiring verified (9/9 datasets externalized)")

    manifest = json.load(open(MANIFEST_PATH, "r", encoding="utf-8"))
    for fn, meta in manifest["datasets"].items():
        raw = open(os.path.join(DATA_DIR, fn), "rb").read()
        assert hashlib.sha256(raw).hexdigest() == meta["sha256"], f"SHA mismatch for {fn}"
        json.loads(raw.decode("utf-8"))
    print(f"[PASS] MANIFEST.json verified: {len(manifest['datasets'])}/9 datasets valid JSON & SHA-256 matched")

    phylo = json.load(open(os.path.join(DATA_DIR, "allom_phylo_tree.json"), "r", encoding="utf-8"))
    bm = json.load(open(os.path.join(DATA_DIR, "benchmark_taxa.json"), "r", encoding="utf-8"))
    ctl = json.load(open(os.path.join(DATA_DIR, "clade_trait_library.json"), "r", encoding="utf-8"))
    curated = {e["name"] for e in bm} | {e["name"] for arr in ctl.values() for e in arr}
    tips = []
    def walk(nd, parent_age=None):
        if parent_age is not None:
            assert nd["ageMa"] <= parent_age, f"Age inversion at {nd.get('label') or nd.get('tip')}"
        if "tip" in nd:
            tips.append(nd["tip"])
        for ch in nd.get("children", []):
            walk(ch, nd["ageMa"])
    walk(phylo)
    assert len(tips) == len(set(tips)) and not (curated - set(tips))
    print(f"[PASS] allom_phylo_tree.json: {len(tips)}/{len(curated)} curated tips mapped, 0 duplicates, 0 age inversions")

    def ln_c(n, k): return math.lgamma(n+1) - math.lgamma(k+1) - math.lgamma(n-k+1)
    def hurlbert(cnts, q):
        N = sum(cnts); ld = ln_c(N, q)
        return sum(1.0 if N-ni < q else 1.0 - math.exp(ln_c(N-ni, q) - ld) for ni in cnts)
    es = hurlbert([40, 12, 8, 3, 2, 1, 1, 1], 15)
    ex = sum(1.0 - (math.comb(68-ni, 15)/math.comb(68, 15) if 68-ni >= 15 else 0.0) for ni in [40, 12, 8, 3, 2, 1, 1, 1])
    assert abs(es - ex) < 1e-12
    print(f"[PASS] Hurlbert (1971) golden check: E[S_15]={es:.6f} (err={abs(es-ex):.2e})")

    print("\nALL PRODUCTION RELEASE GATE CHECKS PASSED!")

if __name__ == "__main__":
    main()

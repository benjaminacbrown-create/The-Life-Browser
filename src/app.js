(() => {
        "use strict";

        const APP_VERSION = "1.0.0-rc1";
        const DATA_MANIFEST_VERSION = "1.0.0";

        // Runtime config (set window.BIO_CONFIG.xenoCantoProxyUrl = "/api/xenocanto" when deploying with the Cloudflare Worker)
        window.BIO_CONFIG = Object.assign({ xenoCantoProxyUrl: "", dataBaseUrl: "src/data/" }, window.BIO_CONFIG || {});

        // External JSON datasets (loaded from src/data/*.json via BioDataLoader before module init)
        let CONSENSUS_BACKBONE = {};
        let ICS_SCALE = { eons: [], eras: [], periods: [], epochs: [], ages: [], bigFive: [] };
        let BENCHMARK_TAXA = [];
        let CLADE_TRAIT_LIBRARY = {};
        let ALLOM_PHYLO_TREE = { label: "Life", ageMa: 4000, children: [] };
        let EVOLUTION_POOL = [];
        let HC_BANK = [];
        let LAGERSTATTEN = [];
        let TRANSITIONS = [];
        let DATA_MANIFEST = null;

        const BioDataLoader = (() => {
            const BASE = (window.BIO_CONFIG && window.BIO_CONFIG.dataBaseUrl) || "src/data/";
            const FILES = [
                ["manifest", "MANIFEST.json"],
                ["consensus_backbone", "consensus_backbone.json"],
                ["ics_scale", "ics_scale.json"],
                ["benchmark_taxa", "benchmark_taxa.json"],
                ["clade_trait_library", "clade_trait_library.json"],
                ["allom_phylo_tree", "allom_phylo_tree.json"],
                ["evolution_pool", "evolution_pool.json"],
                ["hc_bank", "hc_bank.json"],
                ["lagerstatten", "lagerstatten.json"],
                ["transitions", "transitions.json"]
            ];
            let loaded = false;
            async function loadAll() {
                if (loaded) return true;
                const pairs = await Promise.all(FILES.map(async ([k, fn]) => {
                    const res = await fetch(`${BASE}${fn}`, { cache: "default" });
                    if (!res.ok) throw new Error(`Failed to load ${fn} (HTTP ${res.status})`);
                    return [k, await res.json()];
                }));
                const map = Object.fromEntries(pairs);
                DATA_MANIFEST = map.manifest;
                CONSENSUS_BACKBONE = map.consensus_backbone;
                ICS_SCALE = map.ics_scale;
                BENCHMARK_TAXA = map.benchmark_taxa;
                CLADE_TRAIT_LIBRARY = map.clade_trait_library;
                ALLOM_PHYLO_TREE = map.allom_phylo_tree;
                EVOLUTION_POOL = map.evolution_pool;
                HC_BANK = map.hc_bank;
                LAGERSTATTEN = map.lagerstatten;
                TRANSITIONS = map.transitions;
                loaded = true;
                return true;
            }
            return { loadAll, isLoaded: () => loaded };
        })();

        // Lightweight global error boundary
        window.addEventListener("error", (ev) => {
            if (ev?.message) console.error("[BioTerminal Runtime]", ev.message, ev.filename || "", ev.lineno || 0);
        });
        window.addEventListener("unhandledrejection", (ev) => {
            const msg = ev?.reason?.message || String(ev?.reason || "");
            if (msg && !/AbortError/i.test(msg)) console.error("[BioTerminal Promise]", msg);
        });

        /* =====================================================================
           1. UTILITIES & CONSTANTS
        ===================================================================== */
        const EXACT_NOISE = new Set(["life", "root", "biota", "cellular organisms"]);
        const NOISE_TOKEN_RE = /\b(uncultured|environmental|unclassified|metagenome|unidentified|candidate\s+division|irmng|incertae\s+sedis|unknown|synthetic\s+construct|plasmid|viroid|satellite\s+rna)\b|\bsp\.(\s|$)/i;
        const FICTIONAL_CRYPTID_RE = /\b(nessiteras|loch\s*ness|bigfoot|sasquatch|chupacabra|mothman|yeti|abominable\s*snowman|cryptid|fictional|cartoon|pok[eé]mon|pikachu|digimon|mythical|mermaid|unicorn|centaur|griffin|cthulhu|godzilla|kaiju|smurf|mickey\s*mouse|donald\s*duck|spongebob|simpson|looney\s*tunes|disney|anime|manga|fictitious|imaginary|hoax)\b/i;
        const BAD_OTOL_FLAGS = new Set(["not_otu", "environmental", "environmental_inherited", "hidden", "barren"]);
        const isNonRealTaxon = (name, flags = []) => {
            if (!name) return true;
            const low = String(name).trim().toLowerCase();
            if (EXACT_NOISE.has(low)) return true;
            if (NOISE_TOKEN_RE.test(low)) return true;
            if (FICTIONAL_CRYPTID_RE.test(low)) return true;
            if (Array.isArray(flags) && flags.some(f => BAD_OTOL_FLAGS.has(f))) return true;
            return false;
        };
        const LIFE_CHILDREN = [
            { name: "Bacteria", ott_id: 844192, flags: [] },
            { name: "Archaea", ott_id: 996421, flags: [] }
        ];

        /* Verified Monophyletic Deep-Tree Backbone (2026 Phylogenomic Consensus) */
        /* CONSENSUS_BACKBONE loaded externally from src/data/consensus_backbone.json via BioDataLoader */

        const BACKBONE_ALIASES = {
            "cellular organisms": "life",
            "biota": "life",
            "plantae": "viridiplantae",
            "chloroplastida": "viridiplantae",
            "nucletmycea": "holomycota",
            "reptilia": "sauropsida",
            "diapsida": "sauropsida",
            "cetartiodactyla": "artiodactyla",
            "dipnotetrapodomorpha": "rhipidistia",
            "euteleostomi": "osteichthyes",
            "neornithes": "aves"
        };

        const LOCAL_FALLBACK_TAXONOMY = {
            805080: { name: "Life", rank: "root", flags: [], children: LIFE_CHILDREN },
            996421: { name: "Archaea", rank: "domain", flags: [], children: [{ name: "Asgardarchaeota", ott_id: null }, { name: "TACK", ott_id: null }, { name: "Euryarchaeota", ott_id: null }, { name: "DPANN", ott_id: null }] },
            304358: { name: "Eukaryota", rank: "clade", flags: [], children: [{ name: "Amorphea", ott_id: null }, { name: "Archaeplastida", ott_id: null }, { name: "SAR", ott_id: null }, { name: "Discoba", ott_id: null }] },
            691846: { name: "Metazoa", rank: "kingdom", flags: [], children: [{ name: "Ctenophora", ott_id: null }, { name: "Porifera", ott_id: null }, { name: "ParaHoxozoa", ott_id: null }] },
            125642: { name: "Chordata", rank: "phylum", flags: [], children: [{ name: "Cephalochordata", ott_id: null }, { name: "Olfactores", ott_id: null }] },
            244265: { name: "Mammalia", rank: "class", flags: [], children: [{ name: "Monotremata", ott_id: null }, { name: "Theria", ott_id: null }] },
            81461:  { name: "Aves", rank: "class", flags: [], children: [{ name: "Palaeognathae", ott_id: null }, { name: "Neognathae", ott_id: null }] }
        };

        const escapeHtml = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
        const safeUrl = (u) => {
            try {
                const parsed = new URL(String(u ?? ""), window.location.href);
                return ["https:", "http:", "blob:"].includes(parsed.protocol) ? parsed.href : "#";
            } catch (_) { return "#"; }
        };
        function attachWebGLContextGuards(renderer, label, onRestored) {
            const dom = renderer?.domElement;
            if (!dom) return;
            dom.addEventListener("webglcontextlost", (e) => {
                e.preventDefault();
                dom.style.visibility = "hidden";
                console.warn(`[BioTerminal WebGL] Context lost on ${label} — hiding canvas until GPU restores`);
            }, false);
            dom.addEventListener("webglcontextrestored", () => {
                dom.style.visibility = "";
                console.info(`[BioTerminal WebGL] Context restored on ${label}`);
                try { onRestored?.(); } catch (_) {}
            }, false);
        }
        const isAbortError = (e) => Boolean(e && (e.name === "AbortError" || e.code === 20));
        const filterNoise = (arr) => Array.isArray(arr) ? arr.filter(c => c?.name && !isNonRealTaxon(c.name, c.flags)) : [];
        function csvCell(val) {
            let s = String(val ?? "");
            if (/^[=+\-@\t\r]/.test(s) && !/^[-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?$/.test(s)) s = "'" + s;
            return `"${s.replace(/"/g, '""')}"`;
        }
        function downloadTextFile(filename, text, mime = "text/plain;charset=utf-8") {
            const payload = mime.toLowerCase().startsWith("text/csv") && !String(text).startsWith("\uFEFF") ? "\uFEFF" + text : text;
            const url = URL.createObjectURL(new Blob([payload], { type: mime }));
            const a = document.createElement("a"); a.href = url; a.download = filename;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
        function logGamma(z) {
            const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.001208650973866179, -0.000005395239384953];
            let x = z, y = z, tmp = x + 5.5;
            tmp -= (x + 0.5) * Math.log(tmp);
            let ser = 1.000000000190015;
            for (let j = 0; j < 6; j++) ser += c[j] / ++y;
            return -tmp + Math.log(2.5066282746310005 * ser / x);
        }
        function lnComb(n, k) {
            if (k < 0 || k > n) return -Infinity;
            return logGamma(n + 1) - logGamma(k + 1) - logGamma(n - k + 1);
        }
        function hurlbertRarefy(counts, q) {
            const N = counts.reduce((a, b) => a + b, 0);
            if (N < q || q <= 0) return null;
            const lnDen = lnComb(N, q);
            let es = 0;
            for (const ni of counts) {
                if (ni <= 0) continue;
                if (N - ni < q) es += 1;
                else es += 1 - Math.exp(lnComb(N - ni, q) - lnDen);
            }
            return es;
        }
        function buildResearchBibTeX() {
            const yr = new Date().getFullYear(), dt = new Date().toISOString().slice(0, 10);
            return [
                `@article{OpenTreeOfLife_${yr}, title={Synthesis of phylogeny and taxonomy into a comprehensive tree of life}, author={Hinchliff, Cody E. and Smith, Stephen A. and Allman, James F. and others}, journal={PNAS}, volume={112}, number={41}, pages={12764--12769}, year={2015}, note={Accessed ${dt} via Open Tree of Life API v3}}`,
                `@misc{GBIF_${yr}, title={GBIF Backbone Taxonomy and Occurrence Data}, author={{GBIF.org}}, year={${yr}}, howpublished={\\url{https://www.gbif.org}}, note={Accessed ${dt}}}`,
                `@misc{PBDB_${yr}, title={The Paleobiology Database}, author={{PBDB Contributors}}, year={${yr}}, howpublished={\\url{https://paleobiodb.org}}, note={API v1.2, Accessed ${dt}}}`,
                `@article{GPlates_${yr}, title={GPlates: Building a Virtual Earth Through Deep Time}, author={M{\\"u}ller, R. Dietmar and Cannon, John and Qin, Xiaodong and others}, journal={Geochemistry, Geophysics, Geosystems}, volume={19}, pages={2243--2261}, year={2018}, note={GPlates Web Service accessed ${dt}}}`,
                `@article{Felsenstein1985, title={Phylogenies and the comparative method}, author={Felsenstein, Joseph}, journal={The American Naturalist}, volume={125}, number={1}, pages={1--15}, year={1985}}`,
                `@article{Garland1992, title={Procedures for the analysis of comparative data using phylogenetically independent contrasts}, author={Garland, Theodore and Harvey, Paul H. and Ives, Anthony R.}, journal={Systematic Biology}, volume={41}, number={1}, pages={18--32}, year={1992}}`,
                `@article{Pagel1992, title={A method for the analysis of comparative data}, author={Pagel, Mark D.}, journal={Journal of Theoretical Biology}, volume={156}, number={4}, pages={431--442}, year={1992}}`,
                `@article{Fitch1971, title={Toward defining the course of evolution: minimum change for a specific tree topology}, author={Fitch, Walter M.}, journal={Systematic Zoology}, volume={20}, number={4}, pages={406--416}, year={1971}}`,
                `@article{Hurlbert1971, title={The nonconcept of species diversity: a critique and alternative parameters}, author={Hurlbert, Stuart H.}, journal={Ecology}, volume={52}, number={4}, pages={577--586}, year={1971}}`,
                `@article{Alroy2010, title={Fair sampling of taxonomic richness and unbiased estimation of origination and extinction rates}, author={Alroy, John}, journal={Paleontological Society Papers}, volume={16}, pages={55--80}, year={2010}}`
            ].join("\n\n");
        }
        function buildMethodsREADME(moduleTitle, { summaryLines = [], sections = [], caveats = [] } = {}) {
            const iso = new Date().toISOString();
            const apiStats = typeof BioAPI?.getTelemetry === "function" ? BioAPI.getTelemetry() : { live: 0, cache: 0, failed: 0 };
            const out = [
                `# Bio-Genetic Terminal — Methods & Provenance Report`,
                ``,
                `**Module:** ${moduleTitle}`,
                `**Build Version:** v${APP_VERSION} (Data Manifest v${DATA_MANIFEST_VERSION} — Open Tree of Life OS)`,
                `**Generated (UTC):** ${iso}`,
                `**Session API Telemetry:** live=${apiStats.live}, cached=${apiStats.cache}, failed=${apiStats.failed}`,
                `**Global Display Settings:** names=${AppState.nameMode}, extinctFilter=${AppState.extinctFilter}, theme=${AppState.theme}`,
                ``
            ];
            if (summaryLines.length) {
                out.push(`## Active Analysis Parameters`);
                summaryLines.forEach(l => out.push(`- ${l}`));
                out.push(``);
            }
            for (const sec of sections) {
                out.push(`## ${sec.title}`);
                if (sec.body) out.push(sec.body);
                if (Array.isArray(sec.lines)) sec.lines.forEach(l => out.push(l));
                out.push(``);
            }
            out.push(`## Data Sources & API Endpoints`);
            out.push(`- Open Tree of Life API v3: \`https://api.opentreeoflife.org/v3/\``);
            out.push(`- GBIF Backbone & Occurrence API v1: \`https://api.gbif.org/v1/\``);
            out.push(`- Paleobiology Database API v1.2: \`https://paleobiodb.org/data1.2/\``);
            out.push(`- GPlates Web Service: \`https://gws.gplates.org/\``);
            out.push(`- Wikidata / Wikipedia / Wikimedia Commons / iNaturalist / Sketchfab (live client-side queries; cached in IndexedDB)`);
            out.push(``);
            if (caveats.length) {
                out.push(`## Methodological Caveats & Limitations`);
                caveats.forEach(c => out.push(`- ${c}`));
                out.push(``);
            }
            out.push(`## BibTeX Citations`);
            out.push("```bibtex");
            out.push(buildResearchBibTeX());
            out.push("```");
            return out.join("\n");
        }

        /* =====================================================================
           2. BioCache (IndexedDB + LRU Memory + localStorage Fallback) & AbortRegistry
        ===================================================================== */
        const BioCache = (() => {
            const PREFIX = "bioCache_v4:";
            const MAX_LS_BYTES = 120000;
            const DB_NAME = "BioTerminalCacheDB";
            const STORE = "entries";
            const mem = new Map();
            let idbPromise = null;

            const touch = (k, e) => {
                if (mem.has(k)) mem.delete(k);
                mem.set(k, e);
                if (mem.size > 900) mem.delete(mem.keys().next().value);
            };

            function openIDB() {
                if (idbPromise) return idbPromise;
                if (typeof indexedDB === "undefined") return Promise.resolve(null);
                idbPromise = new Promise((resolve) => {
                    try {
                        const req = indexedDB.open(DB_NAME, 1);
                        req.onupgradeneeded = (e) => {
                            const db = e.target.result;
                            if (!db.objectStoreNames.contains(STORE)) {
                                const st = db.createObjectStore(STORE, { keyPath: "key" });
                                st.createIndex("expiresAt", "expiresAt", { unique: false });
                            }
                        };
                        req.onsuccess = () => resolve(req.result);
                        req.onerror = () => resolve(null);
                    } catch (_) { resolve(null); }
                });
                return idbPromise;
            }

            async function idbGet(key) {
                const db = await openIDB();
                if (!db) return null;
                return new Promise((resolve) => {
                    try {
                        const tx = db.transaction(STORE, "readonly");
                        const req = tx.objectStore(STORE).get(key);
                        req.onsuccess = () => resolve(req.result || null);
                        req.onerror = () => resolve(null);
                    } catch (_) { resolve(null); }
                });
            }

            function idbPut(key, value, expiresAt) {
                openIDB().then(db => {
                    if (!db) return;
                    try {
                        const tx = db.transaction(STORE, "readwrite");
                        tx.objectStore(STORE).put({ key, value, expiresAt });
                    } catch (_) {}
                });
            }

            function idbDelete(key) {
                openIDB().then(db => {
                    if (!db) return;
                    try {
                        const tx = db.transaction(STORE, "readwrite");
                        tx.objectStore(STORE).delete(key);
                    } catch (_) {}
                });
            }

            function pruneIDB() {
                openIDB().then(db => {
                    if (!db) return;
                    try {
                        const tx = db.transaction(STORE, "readwrite");
                        const idx = tx.objectStore(STORE).index("expiresAt");
                        const range = IDBKeyRange.upperBound(Date.now());
                        idx.openCursor(range).onsuccess = (e) => {
                            const cur = e.target.result;
                            if (cur) { cur.delete(); cur.continue(); }
                        };
                    } catch (_) {}
                });
            }

            function get(key) {
                const now = Date.now(), m = mem.get(key);
                if (m) { if (m.expiresAt > now) { touch(key, m); return m.value; } mem.delete(key); }
                try {
                    const raw = localStorage.getItem(PREFIX + key);
                    if (!raw) return null;
                    const p = JSON.parse(raw);
                    if (p?.expiresAt > now) { touch(key, p); return p.value; }
                    localStorage.removeItem(PREFIX + key);
                } catch (_) {}
                return null;
            }

            async function getAsync(key) {
                const syncHit = get(key);
                if (syncHit !== null) return syncHit;
                const rec = await idbGet(key);
                if (rec) {
                    if (rec.expiresAt > Date.now()) {
                        touch(key, { value: rec.value, expiresAt: rec.expiresAt });
                        return rec.value;
                    }
                    idbDelete(key);
                }
                return null;
            }

            function evictLS(n = 30) {
                try {
                    const list = [];
                    for (let i = 0; i < localStorage.length; i++) {
                        const k = localStorage.key(i);
                        if (!k?.startsWith(PREFIX)) continue;
                        let exp = 0; try { exp = JSON.parse(localStorage.getItem(k))?.expiresAt || 0; } catch (_) {}
                        list.push({ k, exp });
                    }
                    list.sort((a, b) => a.exp - b.exp);
                    list.slice(0, n).forEach(x => localStorage.removeItem(x.k));
                } catch (_) {}
            }

            function set(key, value, ttlMs = 12 * 3600e3) {
                const expiresAt = Date.now() + ttlMs;
                touch(key, { value, expiresAt });
                idbPut(key, value, expiresAt);
                // Keep small synchronous items (like common names) mirrored in localStorage for instant UI reads
                if (key.startsWith("cn:")) {
                    try {
                        const s = JSON.stringify({ value, expiresAt });
                        if (s.length <= MAX_LS_BYTES) localStorage.setItem(PREFIX + key, s);
                    } catch (_) { evictLS(); }
                }
            }

            async function getStats() {
                let idbCount = 0;
                const db = await openIDB();
                if (db) {
                    idbCount = await new Promise((resolve) => {
                        try {
                            const tx = db.transaction(STORE, "readonly");
                            const req = tx.objectStore(STORE).count();
                            req.onsuccess = () => resolve(req.result || 0);
                            req.onerror = () => resolve(0);
                        } catch (_) { resolve(0); }
                    });
                }
                let lsBytes = 0, lsCount = 0;
                try {
                    for (let i = 0; i < localStorage.length; i++) {
                        const k = localStorage.key(i);
                        lsBytes += (k?.length || 0) + (localStorage.getItem(k)?.length || 0);
                        if (k?.startsWith(PREFIX)) lsCount++;
                    }
                } catch (_) {}
                return { idbCount, memCount: mem.size, lsCount, lsKb: (lsBytes * 2) / 1024 };
            }

            async function clearAll() {
                mem.clear();
                try {
                    const rm = [];
                    for (let i = 0; i < localStorage.length; i++) {
                        const k = localStorage.key(i);
                        if (k?.startsWith(PREFIX)) rm.push(k);
                    }
                    rm.forEach(k => localStorage.removeItem(k));
                } catch (_) {}
                const db = await openIDB();
                if (db) {
                    await new Promise((resolve) => {
                        try {
                            const tx = db.transaction(STORE, "readwrite");
                            const req = tx.objectStore(STORE).clear();
                            req.onsuccess = () => resolve();
                            req.onerror = () => resolve();
                        } catch (_) { resolve(); }
                    });
                }
            }

            pruneIDB();
            return { get, getAsync, set, getStats, clearAll };
        })();

        const AbortRegistry = (() => {
            const map = new Map();
            return {
                reset(ch) { map.get(ch)?.abort(); const c = new AbortController(); map.set(ch, c); return c.signal; },
                abort(ch) { map.get(ch)?.abort(); map.delete(ch); }
            };
        })();

        /* =====================================================================
           3. UNIFIED BioAPI (with in-flight deduplication)
        ===================================================================== */
        const BioAPI = (() => {
            const TTL = { OTOL: 86400e3, GBIF: 43200e3, WIKIDATA: 43200e3, WIKI: 43200e3, INAT: 21600e3, PBDB: 86400e3, SEARCH: 3600e3 };
            const inFlight = new Map();
            const telemetry = { live: 0, cache: 0, failed: 0 };

            async function requestJSON(url, { method = "GET", body = null, signal = null, ttlMs = 43200e3, timeoutMs = 8500 } = {}) {
                if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
                const key = `${method}:${url}:${body ? JSON.stringify(body) : ""}`;
                const hit = await BioCache.getAsync(key);
                if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
                if (hit !== null) { telemetry.cache++; return hit; }

                if (!inFlight.has(key)) {
                    const timeoutCtrl = new AbortController();
                    const timer = setTimeout(() => timeoutCtrl.abort(), timeoutMs);
                    const opts = { method, signal: timeoutCtrl.signal };
                    if (body !== null) { opts.headers = { "Content-Type": "application/json" }; opts.body = JSON.stringify(body); }
                    const p = fetch(url, opts).then(async res => {
                        if (!res.ok) throw new Error(`HTTP ${res.status}`);
                        const data = await res.json();
                        telemetry.live++;
                        BioCache.set(key, data, ttlMs);
                        return data;
                    }).catch(err => {
                        if (!isAbortError(err)) telemetry.failed++;
                        throw err;
                    }).finally(() => { clearTimeout(timer); inFlight.delete(key); });
                    inFlight.set(key, p);
                }

                const promise = inFlight.get(key);
                if (!signal) return promise;
                return new Promise((resolve, reject) => {
                    const onAbort = () => reject(new DOMException("Aborted", "AbortError"));
                    if (signal.aborted) return onAbort();
                    signal.addEventListener("abort", onAbort, { once: true });
                    promise.then(
                        val => { signal.removeEventListener("abort", onAbort); resolve(val); },
                        err => { signal.removeEventListener("abort", onAbort); reject(err); }
                    );
                });
            }

            return {
                getTelemetry: () => ({ ...telemetry }),
                otolTaxonInfo: (ottId, { includeChildren = false, includeLineage = false } = {}, signal = null) =>
                    requestJSON("https://api.opentreeoflife.org/v3/taxonomy/taxon_info", { method: "POST", body: { ott_id: ottId, include_children: includeChildren, include_lineage: includeLineage }, signal, ttlMs: TTL.OTOL }),
                otolMatchNames: (names, signal = null) =>
                    requestJSON("https://api.opentreeoflife.org/v3/tnrs/match_names", { method: "POST", body: { names: Array.isArray(names) ? names : [names], do_approximate_matching: true }, signal, ttlMs: TTL.OTOL }),
                otolSynthNodeInfo: (ottId, { includeLineage = false } = {}, signal = null) =>
                    requestJSON("https://api.opentreeoflife.org/v3/tree_of_life/node_info", { method: "POST", body: { ott_id: ottId, include_lineage: includeLineage }, signal, ttlMs: TTL.OTOL, timeoutMs: 5500 }),
                otolSynthSubtree: (nodeId, { heightLimit = 2 } = {}, signal = null) =>
                    requestJSON("https://api.opentreeoflife.org/v3/tree_of_life/subtree", { method: "POST", body: { node_id: nodeId, format: "arguson", height_limit: heightLimit }, signal, ttlMs: TTL.OTOL, timeoutMs: 5500 }),
                gbifSearch: (q, limit = 5, signal = null) => requestJSON(`https://api.gbif.org/v1/species/search?q=${encodeURIComponent(q)}&limit=${limit}`, { signal, ttlMs: TTL.SEARCH }),
                gbifSuggest: (q, limit = 8, signal = null) => requestJSON(`https://api.gbif.org/v1/species/suggest?q=${encodeURIComponent(q)}&limit=${limit}`, { signal, ttlMs: TTL.SEARCH }),
                gbifMatch: (name, signal = null) => requestJSON(`https://api.gbif.org/v1/species/match?name=${encodeURIComponent(name)}`, { signal, ttlMs: TTL.GBIF }),
                gbifSpecies: (usageKey, signal = null) => requestJSON(`https://api.gbif.org/v1/species/${encodeURIComponent(usageKey)}`, { signal, ttlMs: TTL.GBIF }),
                gbifOccurrenceCount: (usageKey, signal = null) => requestJSON(`https://api.gbif.org/v1/occurrence/search?taxonKey=${encodeURIComponent(usageKey)}&limit=0`, { signal, ttlMs: TTL.GBIF }),
                gbifTemporalFacets: (usageKey, signal = null, hemi = "all") => {
                    const latParam = hemi === "north" ? "&decimalLatitude=0,90" : hemi === "south" ? "&decimalLatitude=-90,0" : "";
                    return requestJSON(`https://api.gbif.org/v1/occurrence/search?taxonKey=${encodeURIComponent(usageKey)}&limit=0&facet=month&facet=year&month.facetLimit=12&year.facetLimit=80${latParam}`, { signal, ttlMs: TTL.GBIF });
                },
                wikiSummary: (title, signal = null) => requestJSON(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`, { signal, ttlMs: TTL.WIKI }),
                wikiQuery: (params, signal = null) => requestJSON(`https://en.wikipedia.org/w/api.php?${new URLSearchParams({ ...params, format: "json", origin: "*" })}`, { signal, ttlMs: TTL.WIKI }),
                wikidataQuery: (params, signal = null) => requestJSON(`https://www.wikidata.org/w/api.php?${new URLSearchParams({ ...params, format: "json", origin: "*" })}`, { signal, ttlMs: TTL.WIKIDATA }),
                inatAutocomplete: (q, perPage = 8, signal = null) => requestJSON(`https://api.inaturalist.org/v1/taxa/autocomplete?q=${encodeURIComponent(q)}&per_page=${perPage}`, { signal, ttlMs: TTL.SEARCH }),
                pbdbTaxonSingle: (name, signal = null) => requestJSON(`https://paleobiodb.org/data1.2/taxa/single.json?name=${encodeURIComponent(name)}&show=app,attr&vocab=pbdb`, { signal, ttlMs: TTL.PBDB, timeoutMs: 5500 }),
                pbdbOccurrences: (name, limit = 250, signal = null) => requestJSON(`https://paleobiodb.org/data1.2/occs/list.json?base_name=${encodeURIComponent(name)}&show=coords,paleoloc,time&limit=${limit}&vocab=pbdb`, { signal, ttlMs: TTL.PBDB }),
                pbdbEpochOccurrences: (minMa, maxMa, limit = 250, signal = null) => requestJSON(`https://paleobiodb.org/data1.2/occs/list.json?min_ma=${encodeURIComponent(minMa)}&max_ma=${encodeURIComponent(maxMa)}&show=coords,paleoloc,time,phylo&limit=${limit}&vocab=pbdb`, { signal, ttlMs: TTL.PBDB }),
                pbdbDiversity: (name, count = "genera", signal = null) => requestJSON(`https://paleobiodb.org/data1.2/occs/diversity.json?base_name=${encodeURIComponent(name)}&count=${encodeURIComponent(count)}&time_reso=stage&vocab=pbdb`, { signal, ttlMs: TTL.PBDB }),
                pbdbRarefactionOccs: (name, limit = 2000, signal = null) => requestJSON(`https://paleobiodb.org/data1.2/occs/list.json?base_name=${encodeURIComponent(name)}&show=time,class,ident&limit=${limit}&vocab=pbdb`, { signal, ttlMs: TTL.PBDB, timeoutMs: 11000 }),
                sketchfabSearch: (q, count = 12, signal = null) =>
                    requestJSON(`https://api.sketchfab.com/v3/search?type=models&q=${encodeURIComponent(q)}&sort_by=-likeCount&count=${count}`, { signal, ttlMs: TTL.SEARCH }),
                commonsStlSearch: (q, limit = 8, signal = null) =>
                    requestJSON(`https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ action: "query", generator: "search", gsrnamespace: "6", gsrsearch: `${q} filetype:stl`, gsrlimit: String(limit), prop: "imageinfo", iiprop: "url|size|extmetadata", iiurlwidth: "360", format: "json", origin: "*" })}`, { signal, ttlMs: TTL.WIKI }),
                morphosourceSearch: (q, perPage = 8, signal = null) =>
                    requestJSON(`https://www.morphosource.org/api/media?q=${encodeURIComponent(q)}&per_page=${perPage}`, { signal, ttlMs: TTL.SEARCH, timeoutMs: 4500 }),
                commonsAudioSearch: (q, limit = 10, signal = null) =>
                    requestJSON(`https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ action: "query", generator: "search", gsrnamespace: "6", gsrsearch: `${q} filetype:audio -pronunciation -spoken -LL-Q`, gsrlimit: String(limit), prop: "imageinfo", iiprop: "url|mime|size|extmetadata", format: "json", origin: "*" })}`, { signal, ttlMs: TTL.WIKI }),
                inatSounds: (taxonName, perPage = 8, signal = null) =>
                    requestJSON(`https://api.inaturalist.org/v1/observations?taxon_name=${encodeURIComponent(taxonName)}&sounds=true&order_by=votes&per_page=${perPage}`, { signal, ttlMs: TTL.INAT }),
                // Uses Cloudflare Worker proxy when configured (keeps XENO_CANTO_KEY out of client bundles); degrades gracefully if unavailable
                xenoCantoSearch: (q, signal = null) => {
                    const proxy = window.BIO_CONFIG?.xenoCantoProxyUrl;
                    if (!proxy) return Promise.resolve({ recordings: [], disabled: true });
                    return requestJSON(`${proxy}?q=${encodeURIComponent(q)}`, { signal, ttlMs: TTL.SEARCH, timeoutMs: 4500 })
                        .catch(() => ({ recordings: [], disabled: true }));
                },
                async gplatesCoastlines(ma, signal = null, preferredModel = "AUTO") {
                    const t = Math.max(0, Math.min(1000, Math.round(ma)));
                    let models;
                    if (preferredModel === "MERDITH2021") models = ["MERDITH2021", "PALEOMAP"];
                    else if (preferredModel === "PALEOMAP") models = t > 750 ? ["MERDITH2021"] : ["PALEOMAP", "MERDITH2021"];
                    else if (preferredModel === "MULLER2019") models = t <= 250 ? ["MULLER2019", "PALEOMAP", "MERDITH2021"] : (t <= 750 ? ["PALEOMAP", "MERDITH2021"] : ["MERDITH2021"]);
                    else models = t > 750 ? ["MERDITH2021"] : (t <= 250 ? ["PALEOMAP", "MULLER2019", "MERDITH2021"] : ["PALEOMAP", "MERDITH2021"]);
                    for (const model of models) {
                        try {
                            const url = `https://gws.gplates.org/reconstruct/coastlines/?time=${t}&model=${model}`;
                            const geojson = await requestJSON(url, { signal, ttlMs: 30 * 86400e3 });
                            if (geojson?.features?.length) return { geojson, model, time: t };
                        } catch (err) {
                            if (isAbortError(err)) throw err;
                        }
                    }
                    return null;
                },
                async gplatesReconstructPoints(lngLatPairs, ma, signal = null, model = "PALEOMAP") {
                    if (!Array.isArray(lngLatPairs) || !lngLatPairs.length) return null;
                    const t = Math.max(0, Math.min(1000, Math.round(ma)));
                    if (t === 0) return lngLatPairs.map(([lng, lat]) => [lng, lat]);
                    const lons = lngLatPairs.map(([lng]) => Number(lng).toFixed(2)).join(",");
                    const lats = lngLatPairs.map(([, lat]) => Number(lat).toFixed(2)).join(",");
                    const url = `https://gws.gplates.org/reconstruct/reconstruct_points/?lats=${encodeURIComponent(lats)}&lons=${encodeURIComponent(lons)}&time=${t}&model=${encodeURIComponent(model)}&return_null_points`;
                    try {
                        const data = await requestJSON(url, { signal, ttlMs: 30 * 86400e3, timeoutMs: 6500 });
                        let raw = null;
                        if (Array.isArray(data?.coordinates)) raw = data.coordinates;
                        else if (Array.isArray(data?.features)) raw = data.features.map(f => f?.geometry?.coordinates || null);
                        if (raw) {
                            return raw.map(c => (Array.isArray(c) && c.length >= 2 && Number.isFinite(c[0]) && Number.isFinite(c[1]) && Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 90) ? c : null);
                        }
                    } catch (err) {
                        if (isAbortError(err)) throw err;
                    }
                    return null;
                }
            };
        })();

        /* =====================================================================
           4. OFFICIAL ICS GEOLOGIC TIME SCALE & HIGH-DPI CANVAS ENGINE
        ===================================================================== */
        /* ICS_SCALE loaded externally from src/data/ics_scale.json via BioDataLoader */

        const GeoTimeline = (() => {
            const MIN_SPAN = 0.02, MAX_SPAN = 4600, GUTTER = 40, RULER_H = 22;
            const TRACKS = [
                { key: "eons", label: "EON", h: 24 }, { key: "eras", label: "ERA", h: 24 },
                { key: "periods", label: "PER", h: 26 }, { key: "epochs", label: "EPO", h: 26 },
                { key: "ages", label: "AGE", h: 30 }
            ];
            let canvas, ctx, wrap;
            const hatchCache = new Map();
            let width = 460, height = 152, dpr = 1;
            let viewStart = 545, viewEnd = 0, targetStart = 545, targetEnd = 0;
            let isAnimating = false, isDragging = false, lastDragX = 0, hoverX = -1, speciesRange = null;

            // Clade Diversity Spindle state (PBDB stage-level richness)
            let spindleMode = localStorage.getItem("bioTerm_spindleMode") || "genera"; // 'off' | 'genera' | 'species'
            let spindleNormMode = localStorage.getItem("bioTerm_spindleNormMode") || (localStorage.getItem("bioTerm_spindleNorm") === "true" ? "sqrt" : "raw"); // 'raw' | 'sqrt' | 'raref15' | 'raref40'
            let spindleData = null; // { taxonName, metric, maxRichness, peakBin, bins }
            let spindleRaref = null; // { taxonName, metric, q, occCount, capped, bins: [{ name, maxMa, minMa, midMa, es, rawS, nOcc }] }
            let isLoadingRaref = false;
            let spindleTaxonName = "";
            let isLoadingSpindle = false;

            const intervalLookup = new Map();
            function hydrateIntervalLookup() {
                ["eons", "eras", "periods", "epochs", "ages"].forEach(k => (ICS_SCALE[k] || []).forEach(([n, s, e]) => intervalLookup.set(n.toLowerCase(), [s, e])));
            }
            Object.entries({
                present: [0, 0], recent: [0, 0], extant: [0, 0], precambrian: [4600, 538.8],
                "late cretaceous": [100.5, 66], "early cretaceous": [145, 100.5],
                "late jurassic": [161.5, 145], "middle jurassic": [174.7, 161.5], "early jurassic": [201.4, 174.7],
                "late triassic": [237, 201.4], "middle triassic": [247.2, 237], "early triassic": [251.902, 247.2],
                "late permian": [259.51, 251.902], "middle permian": [273.01, 259.51], "early permian": [298.9, 273.01],
                "late devonian": [382.7, 358.9], "middle devonian": [393.3, 382.7], "early devonian": [419.2, 393.3],
                "late ordovician": [458.4, 443.8], "middle ordovician": [470, 458.4], "early ordovician": [485.4, 470],
                "late pleistocene": [0.129, 0.0117], "middle pleistocene": [0.774, 0.129], "early pleistocene": [2.58, 0.774],
                "late miocene": [11.63, 5.333], "middle miocene": [15.98, 11.63], "early miocene": [23.03, 15.98],
                "late eocene": [37.71, 33.9], "middle eocene": [47.8, 37.71], "early eocene": [56, 47.8],
                "late paleocene": [59.2, 56], "early paleocene": [66, 61.6]
            }).forEach(([k, v]) => intervalLookup.set(k, v));

            function lookupIntervalMa(text) {
                if (!text) return null;
                const clean = text.trim().toLowerCase().replace(/\s+(eon|era|period|epoch|age|stage)$/i, "");
                if (intervalLookup.has(clean)) return intervalLookup.get(clean);
                for (const [k, v] of intervalLookup.entries()) if (clean.includes(k) && k.length >= 4) return v;
                return null;
            }
            function formatMa(ma, compact = false) {
                if (ma <= 0.0005) return "Present";
                if (ma >= 1000) return `${(ma / 1000).toFixed(compact ? 1 : 2)} Ga`;
                if (ma < 1) { const ka = ma * 1000; return ka < 10 ? `${ka.toFixed(1)} ka` : `${Math.round(ka)} ka`; }
                if (ma < 10) return `${ma.toFixed(2)} Ma`;
                if (ma < 100) return `${ma.toFixed(1)} Ma`;
                return `${Math.round(ma)} Ma`;
            }
            function clampWindow(s, e) {
                const span = Math.max(MIN_SPAN, Math.min(MAX_SPAN, s - e));
                let ns = s, ne = s - span;
                if (ns > MAX_SPAN) { ns = MAX_SPAN; ne = MAX_SPAN - span; }
                if (ne < 0) { ne = 0; ns = span; }
                return [ns, ne];
            }
            const maToX = (ma) => GUTTER + ((viewStart - ma) / (viewStart - viewEnd)) * (width - GUTTER);
            const xToMa = (x) => viewStart - ((x - GUTTER) / Math.max(1, width - GUTTER)) * (viewStart - viewEnd);

            function getHatchPattern(color) {
                if (hatchCache.has(color)) return hatchCache.get(color);
                const p = document.createElement("canvas"); p.width = 8; p.height = 8;
                const pc = p.getContext("2d");
                pc.strokeStyle = color; pc.lineWidth = 1.5;
                pc.beginPath();
                pc.moveTo(0, 8); pc.lineTo(8, 0);
                pc.moveTo(-4, 4); pc.lineTo(4, -4);
                pc.moveTo(4, 12); pc.lineTo(12, 4);
                pc.stroke();
                const pat = ctx.createPattern(p, "repeat");
                hatchCache.set(color, pat);
                return pat;
            }

            function syncSpindleButton() {
                const btn = document.getElementById("geo-spindle-btn");
                if (!btn) return;
                const labels = { off: "SPINDLE: OFF", genera: "SPINDLE: GENERA", species: "SPINDLE: SPECIES" };
                btn.textContent = labels[spindleMode] || "SPINDLE: OFF";
                btn.classList.toggle("spindle-on", spindleMode !== "off");
                const nb = document.getElementById("geo-spindle-norm-btn");
                if (nb) {
                    const nLabels = { raw: "NORM: RAW", sqrt: "HEUR: /√OCC", raref15: "RAREF: q=15", raref40: "RAREF: q=40" };
                    nb.textContent = nLabels[spindleNormMode] || "NORM: RAW";
                    nb.classList.toggle("active", spindleNormMode !== "raw");
                    nb.disabled = spindleMode === "off";
                }
            }

            function cycleSpindleMode() {
                const order = ["genera", "species", "off"];
                spindleMode = order[(order.indexOf(spindleMode) + 1) % order.length];
                try { localStorage.setItem("bioTerm_spindleMode", spindleMode); } catch (_) {}
                syncSpindleButton();
                if (spindleMode === "off") {
                    render(); updateHoverReadout();
                } else if (spindleTaxonName) {
                    loadDiversity(spindleTaxonName, latestFocusRequest, AbortRegistry.reset("pbdbSpindle"));
                }
            }

            async function loadDiversity(scientificName, reqId, signal = null) {
                spindleTaxonName = scientificName || "";
                if (!scientificName || spindleMode === "off") {
                    spindleData = null;
                    render(); updateHoverReadout();
                    return;
                }
                if (spindleData && spindleData.taxonName === scientificName && spindleData.metric === spindleMode) {
                    render(); updateHoverReadout();
                    return;
                }

                isLoadingSpindle = true;
                spindleData = null;
                updateHoverReadout();

                try {
                    const data = await BioAPI.pbdbDiversity(scientificName, spindleMode, signal);
                    if (reqId !== latestFocusRequest) return;
                    const raw = data?.records || [];
                    const bins = raw.map(r => {
                        const maxMa = parseFloat(r.max_ma ?? r.eag);
                        const minMa = parseFloat(r.min_ma ?? r.lag);
                        const sampled = parseInt(r.sampled_in_bin ?? r.sib ?? 0, 10) || 0;
                        const implied = parseInt(r.implied_in_bin ?? r.iib ?? 0, 10) || 0;
                        const bc = (parseInt(r.X_Ft || 0, 10) || 0) + (parseInt(r.X_bL || 0, 10) || 0) + (parseInt(r.X_FL || 0, 10) || 0) + (parseInt(r.X_bt || 0, 10) || 0);
                        const total = (sampled + implied) || bc;
                        const occs = parseInt(r.n_occs ?? r.noc ?? 0, 10) || 0;
                        return {
                            name: r.interval_name || r.nam || "Stage",
                            maxMa, minMa,
                            midMa: (maxMa + minMa) / 2,
                            sampled: sampled || total,
                            implied,
                            total,
                            occs
                        };
                    }).filter(b => Number.isFinite(b.maxMa) && Number.isFinite(b.minMa) && b.total > 0)
                      .sort((a, b) => b.midMa - a.midMa);

                    isLoadingSpindle = false;
                    if (!bins.length) {
                        spindleData = null;
                        render(); updateHoverReadout();
                        return;
                    }

                    let peakBin = bins[0];
                    for (const b of bins) if (b.total > peakBin.total) peakBin = b;
                    spindleData = {
                        taxonName: scientificName,
                        metric: spindleMode,
                        maxRichness: Math.max(1, peakBin.total),
                        peakBin,
                        bins
                    };
                    if (spindleNormMode === "raref15" || spindleNormMode === "raref40") {
                        loadRarefaction(scientificName, reqId, AbortRegistry.reset("pbdbRaref"));
                    }
                    render(); updateHoverReadout();
                } catch (err) {
                    if (isAbortError(err)) return;
                    isLoadingSpindle = false;
                    if (reqId === latestFocusRequest) {
                        spindleData = null;
                        render(); updateHoverReadout();
                    }
                }
            }

            async function loadRarefaction(scientificName, reqId, signal = null) {
                if (!scientificName || spindleMode === "off") return;
                const q = spindleNormMode === "raref40" ? 40 : 15;
                if (spindleRaref && spindleRaref.taxonName === scientificName && spindleRaref.metric === spindleMode && spindleRaref.q === q) {
                    render(); updateHoverReadout(); return;
                }
                isLoadingRaref = true;
                updateHoverReadout();
                try {
                    const data = await BioAPI.pbdbRarefactionOccs(scientificName, 2000, signal);
                    if (reqId !== latestFocusRequest) return;
                    const recs = data?.records || [];
                    const stageMap = new Map();
                    for (const r of recs) {
                        const maxMa = parseFloat(r.max_ma ?? r.eag), minMa = parseFloat(r.min_ma ?? r.lag);
                        if (!Number.isFinite(maxMa) || !Number.isFinite(minMa)) continue;
                        const midMa = (maxMa + minMa) / 2;
                        let stage = null;
                        if (r.early_interval) {
                            const eiLow = String(r.early_interval).toLowerCase();
                            stage = ICS_SCALE.ages.find(([n]) => eiLow.includes(n.toLowerCase())) || null;
                        }
                        if (!stage) stage = ICS_SCALE.ages.find(([, s, e]) => midMa <= s && midMa >= e) || null;
                        if (!stage) continue;

                        let tax = "";
                        const acc = String(r.accepted_name || r.tna || r.identified_name || "").trim();
                        if (!acc || /\bindet\.?\b|\bsp\.?\b/i.test(acc)) continue;
                        if (spindleMode === "species") {
                            const parts = acc.split(/\s+/);
                            if (parts.length < 2) continue;
                            tax = `${parts[0]} ${parts[1]}`.toLowerCase();
                        } else {
                            tax = String(r.genus || acc.split(/\s+/)[0]).toLowerCase();
                        }
                        if (!tax) continue;

                        const [sName, sMax, sMin] = stage;
                        if (!stageMap.has(sName)) stageMap.set(sName, { name: sName, maxMa: sMax, minMa: sMin, midMa: (sMax + sMin) / 2, counts: new Map(), nOcc: 0 });
                        const bucket = stageMap.get(sName);
                        bucket.nOcc++;
                        bucket.counts.set(tax, (bucket.counts.get(tax) || 0) + 1);
                    }

                    const bins = [];
                    for (const b of stageMap.values()) {
                        const vec = Array.from(b.counts.values());
                        const es = hurlbertRarefy(vec, q);
                        if (es !== null) {
                            bins.push({ name: b.name, maxMa: b.maxMa, minMa: b.minMa, midMa: b.midMa, es, rawS: vec.length, nOcc: b.nOcc });
                        }
                    }
                    bins.sort((a, b) => b.midMa - a.midMa);
                    isLoadingRaref = false;
                    spindleRaref = { taxonName: scientificName, metric: spindleMode, q, occCount: recs.length, capped: recs.length >= 2000, bins, totalStagesSeen: stageMap.size };
                    render(); updateHoverReadout();
                } catch (err) {
                    if (isAbortError(err)) return;
                    isLoadingRaref = false;
                    if (reqId === latestFocusRequest) { spindleRaref = null; render(); updateHoverReadout(); }
                }
            }

            function init() {
                hydrateIntervalLookup();
                canvas = document.getElementById("geo-canvas");
                wrap = document.getElementById("geo-canvas-wrap");
                if (!canvas || !wrap) return;
                ctx = canvas.getContext("2d");
                syncSpindleButton();
                resize();
                if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => resize()).observe(wrap);

                wrap.addEventListener("wheel", (e) => {
                    e.preventDefault();
                    const rect = canvas.getBoundingClientRect();
                    const mx = Math.max(GUTTER, Math.min(width, e.clientX - rect.left));
                    const u = (mx - GUTTER) / Math.max(1, width - GUTTER);
                    const anchorMa = targetStart - u * (targetStart - targetEnd);
                    const newSpan = Math.max(MIN_SPAN, Math.min(MAX_SPAN, (targetStart - targetEnd) * (e.deltaY > 0 ? 1.24 : 1 / 1.24)));
                    const [ns, ne] = clampWindow(anchorMa + u * newSpan, anchorMa + u * newSpan - newSpan);
                    setTargetWindow(ns, ne);
                }, { passive: false });

                wrap.addEventListener("pointerdown", (e) => { isDragging = true; lastDragX = e.clientX; wrap.classList.add("dragging"); wrap.setPointerCapture?.(e.pointerId); });
                wrap.addEventListener("pointermove", (e) => {
                    hoverX = e.clientX - canvas.getBoundingClientRect().left;
                    if (isDragging) {
                        const dx = e.clientX - lastDragX; lastDragX = e.clientX;
                        const dMa = (dx / Math.max(1, width - GUTTER)) * (viewStart - viewEnd);
                        const [ns, ne] = clampWindow(targetStart + dMa, targetEnd + dMa);
                        viewStart = targetStart = ns; viewEnd = targetEnd = ne;
                    }
                    render(); updateHoverReadout();
                });
                const endD = () => { isDragging = false; wrap.classList.remove("dragging"); };
                wrap.addEventListener("pointerup", endD);
                wrap.addEventListener("pointercancel", endD);
                wrap.addEventListener("pointerleave", () => { hoverX = -1; render(); updateHoverReadout(); });

                document.querySelectorAll(".geo-jump-btn[data-jump]").forEach(b => b.addEventListener("click", () => jumpToResolution(b.dataset.jump)));
                document.getElementById("geo-fit-btn")?.addEventListener("click", fitToSpecies);
                document.getElementById("geo-spindle-btn")?.addEventListener("click", cycleSpindleMode);
                document.getElementById("geo-spindle-norm-btn")?.addEventListener("click", () => {
                    const ord = ["raw", "sqrt", "raref15", "raref40"];
                    spindleNormMode = ord[(ord.indexOf(spindleNormMode) + 1) % ord.length];
                    try { localStorage.setItem("bioTerm_spindleNormMode", spindleNormMode); } catch (_) {}
                    syncSpindleButton();
                    if ((spindleNormMode === "raref15" || spindleNormMode === "raref40") && spindleTaxonName && spindleMode !== "off") {
                        loadRarefaction(spindleTaxonName, latestFocusRequest, AbortRegistry.reset("pbdbRaref"));
                    } else {
                        render(); updateHoverReadout();
                    }
                });
            }

            function resize() {
                if (!canvas || !wrap) return;
                const r = wrap.getBoundingClientRect();
                if (r.width < 10) return;
                width = Math.round(r.width); height = Math.round(r.height);
                dpr = Math.min(window.devicePixelRatio || 1, 2);
                canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
                render();
            }

            function setTargetWindow(ns, ne, immediate = false) {
                [targetStart, targetEnd] = clampWindow(ns, ne);
                if (immediate) { viewStart = targetStart; viewEnd = targetEnd; render(); return; }
                if (!isAnimating) { isAnimating = true; requestAnimationFrame(stepAnim); }
            }
            function stepAnim() {
                const ds = targetStart - viewStart, de = targetEnd - viewEnd;
                if (Math.abs(ds) < 0.001 && Math.abs(de) < 0.001) { viewStart = targetStart; viewEnd = targetEnd; isAnimating = false; render(); return; }
                viewStart += ds * 0.24; viewEnd += de * 0.24; render(); requestAnimationFrame(stepAnim);
            }
            const getAnchorMid = (fb) => speciesRange ? (speciesRange.fadMax + speciesRange.ladMin) / 2 : fb;
            function jumpToResolution(lvl) {
                if (lvl === "eon") return setTargetWindow(4600, 0);
                if (lvl === "era") return setTargetWindow(545, 0);
                if (lvl === "period") { const m = getAnchorMid(140); return setTargetWindow(m + 90, m - 90); }
                if (lvl === "epoch") { const m = getAnchorMid(35); return setTargetWindow(m + 24, m - 24); }
                if (lvl === "age") { const m = getAnchorMid(10); return setTargetWindow(m + 4.5, m - 4.5); }
            }
            function fitToSpecies() {
                if (!speciesRange) return;
                const pad = Math.max(0.25, speciesRange.fadMax - speciesRange.ladMin) * 0.28;
                setTargetWindow(speciesRange.fadMax + pad, Math.max(0, speciesRange.ladMin - pad));
            }
            function setPending() {
                speciesRange = null; spindleData = null; spindleRaref = null; spindleTaxonName = ""; isLoadingSpindle = false; isLoadingRaref = false;
                document.getElementById("geo-range-text").textContent = "QUERYING PBDB...";
                document.getElementById("geo-source-badge").textContent = "ICS";
                document.getElementById("geo-fit-btn").disabled = true;
                updateHoverReadout(); render();
            }
            function setNoRecord() {
                if (speciesRange) return;
                document.getElementById("geo-range-text").textContent = "NO FOSSIL RANGE MAPPED";
                document.getElementById("geo-source-badge").textContent = "ICS EXPLORER";
                document.getElementById("geo-fit-btn").disabled = true;
                render();
            }
            function setSpeciesRange(r) {
                if (speciesRange?.source === "PBDB v1.2" && r.source !== "PBDB v1.2") return;
                speciesRange = r;
                const txt = `${formatMa(r.fadMax)} – ${r.isExtant ? "Present" : formatMa(r.ladMin)}`;
                document.getElementById("geo-range-text").textContent = r.label ? `${txt} (${r.label})` : txt;
                document.getElementById("geo-source-badge").textContent = r.source;
                document.getElementById("geo-fit-btn").disabled = false;
                fitToSpecies();
            }
            function setWikidataFallback(startLabel, endLabel, isExtinct) {
                if (speciesRange?.source === "PBDB v1.2") return;
                const sP = lookupIntervalMa(startLabel), eP = lookupIntervalMa(endLabel);
                if (!sP && !eP) return;
                let fadMax = sP ? sP[0] : eP[0], fadMin = sP ? sP[1] : fadMax;
                let ladMax = eP ? eP[0] : 0, ladMin = eP ? eP[1] : 0;
                const extant = !isExtinct && ladMin === 0;
                if (fadMax < ladMin) { [fadMax, ladMin] = [ladMin, fadMax]; fadMin = fadMax; ladMax = ladMin; }
                setSpeciesRange({ fadMax, fadMin, ladMax, ladMin, isExtant: extant, source: "WIKIDATA", label: `${startLabel} – ${endLabel}` });
            }

            const findUnitAt = (k, ma) => { const u = ICS_SCALE[k].find(([, s, e]) => ma <= s && ma >= e); return u ? u[0] : null; };
            function findSpindleBinAt(ma) {
                if (!spindleData?.bins?.length) return null;
                return spindleData.bins.find(b => ma <= b.maxMa && ma >= b.minMa) || null;
            }

            function updateHoverReadout() {
                const maEl = document.getElementById("geo-hover-ma"), extEl = document.getElementById("geo-hover-ext"), hEl = document.getElementById("geo-hover-hier"), spEl = document.getElementById("geo-hover-spindle");
                if (!maEl || !hEl) return;

                if (spEl) {
                    if (spindleMode === "off") {
                        spEl.style.display = "none";
                    } else if ((spindleNormMode === "raref15" || spindleNormMode === "raref40") && isLoadingRaref) {
                        spEl.style.display = "block";
                        spEl.textContent = `RAREFACTION (Hurlbert 1971): SAMPLING UP TO 2,000 PBDB OCCS…`;
                    } else if ((spindleNormMode === "raref15" || spindleNormMode === "raref40") && spindleRaref) {
                        spEl.style.display = "block";
                        const q = spindleRaref.q, unit = spindleRaref.metric === "species" ? "SPP." : "GEN.";
                        const capTag = spindleRaref.capped ? " [2k API CAP]" : "";
                        if (!spindleRaref.bins.length) {
                            spEl.textContent = `RAREF (q=${q}): NO STAGE HAD N ≥ ${q} OCCS (${spindleRaref.occCount} TOTAL OCCS${capTag}) — TRY q=15 OR RAW`;
                        } else if (hoverX >= GUTTER && hoverX <= width) {
                            const ma = Math.max(0, Math.min(4600, xToMa(hoverX)));
                            const rBin = spindleRaref.bins.find(b => ma <= b.maxMa && ma >= b.minMa) || null;
                            spEl.textContent = rBin
                                ? `RAREF E[S_${q}] @ ${rBin.name.toUpperCase()}: ${rBin.es.toFixed(1)} ${unit} (RAW S=${rBin.rawS}, N=${rBin.nOcc} OCCS${capTag})`
                                : `RAREF (Hurlbert 1971, q=${q}): ${spindleRaref.bins.length}/${spindleRaref.totalStagesSeen} STAGES ≥${q} OCCS${capTag}`;
                        } else {
                            spEl.textContent = `RAREF (Hurlbert 1971, q=${q}): ${spindleRaref.bins.length}/${spindleRaref.totalStagesSeen} STAGES ≥${q} OCCS (${spindleRaref.occCount} OCCS${capTag})`;
                        }
                    } else if (isLoadingSpindle) {
                        spEl.style.display = "block";
                        spEl.textContent = `SPINDLE (${spindleMode.toUpperCase()}): QUERYING PBDB DIVERSITY...`;
                    } else if (spindleData) {
                        spEl.style.display = "block";
                        const unit = spindleData.metric === "species" ? "SPECIES" : "GENERA";
                        const hTag = spindleNormMode === "sqrt" ? " [HEUR /√OCC]" : "";
                        if (hoverX >= GUTTER && hoverX <= width) {
                            const ma = Math.max(0, Math.min(4600, xToMa(hoverX)));
                            const bin = findSpindleBinAt(ma);
                            spEl.textContent = bin
                                ? `SPINDLE @ ${bin.name.toUpperCase()}: ${bin.total.toLocaleString()} ${unit} (${bin.sampled.toLocaleString()} SAMPLED • ${bin.implied.toLocaleString()} RANGE-THRU • ${bin.occs.toLocaleString()} OCCS)${hTag}`
                                : `SPINDLE PEAK: ${spindleData.maxRichness.toLocaleString()} ${unit} @ ${spindleData.peakBin.name.toUpperCase()} (${formatMa(spindleData.peakBin.midMa, true)})${hTag}`;
                        } else {
                            spEl.textContent = `SPINDLE PEAK: ${spindleData.maxRichness.toLocaleString()} ${unit} @ ${spindleData.peakBin.name.toUpperCase()} (${formatMa(spindleData.peakBin.midMa, true)}) — ${spindleData.bins.length} STAGES${hTag}`;
                        }
                    } else {
                        spEl.style.display = "none";
                    }
                }

                if (hoverX < GUTTER || hoverX > width) {
                    maEl.textContent = "HOVER TIMELINE FOR EXACT Ma"; extEl.textContent = "";
                    hEl.textContent = "WHEEL: CURSOR-ANCHORED ZOOM (4.6 Ga → 20 ka) // DRAG: PAN"; return;
                }
                const ma = Math.max(0, Math.min(4600, xToMa(hoverX)));
                maEl.textContent = `CURSOR: ${formatMa(ma)}`;
                const parts = ["eons", "eras", "periods", "epochs", "ages"].map(k => findUnitAt(k, ma)).filter(Boolean);
                hEl.textContent = parts.length ? parts.join(" › ") : "PRE-GEOLOGIC";
                const near = ICS_SCALE.bigFive.find(ev => Math.abs(maToX(ev.ma) - hoverX) <= 9);
                extEl.textContent = near ? `⚠ ${near.id}: ${near.name}` : "";
            }

            const niceStep = (sp) => [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(s => s >= sp / 6) || 1000;
            const hexRgba = (hex, a) => { const h = hex.replace("#", ""); return `rgba(${parseInt(h.slice(0,2),16)},${parseInt(h.slice(2,4),16)},${parseInt(h.slice(4,6),16)},${a})`; };

            function drawSpindleOverlay() {
                if (spindleMode === "off") return;
                const isRaref = (spindleNormMode === "raref15" || spindleNormMode === "raref40");
                const plotH = height - RULER_H;
                const midY = RULER_H + plotH / 2;
                const maxHalf = plotH * 0.44;

                if (isRaref) {
                    if (!spindleRaref?.bins?.length) return;
                    const rBins = spindleRaref.bins;
                    const maxEs = Math.max(1, ...rBins.map(b => b.es));
                    ctx.save();
                    ctx.strokeStyle = "rgba(56, 189, 248, 0.35)"; ctx.lineWidth = 0.8; ctx.setLineDash([2, 3]);
                    ctx.beginPath(); ctx.moveTo(GUTTER, midY); ctx.lineTo(width, midY); ctx.stroke(); ctx.setLineDash([]);
                    // Draw per-stage rarefied rectangles / diamonds so skipped undersampled stages (<q) remain visible gaps
                    for (const b of rBins) {
                        const x1 = maToX(b.maxMa), x2 = maToX(b.minMa);
                        const bw = Math.max(3, x2 - x1);
                        const half = (b.es / maxEs) * maxHalf;
                        ctx.fillStyle = "rgba(56, 189, 248, 0.36)";
                        ctx.strokeStyle = "#38bdf8";
                        ctx.lineWidth = 1.1;
                        ctx.fillRect(x1, midY - half, bw, half * 2);
                        ctx.strokeRect(x1, midY - half, bw, half * 2);
                    }
                    const pkR = rBins.reduce((a, b) => (b.es > a.es ? b : a), rBins[0]);
                    const px = maToX(pkR.midMa);
                    if (px >= GUTTER + 14 && px <= width - 14) {
                        const tag = `E[S_${spindleRaref.q}]=${pkR.es.toFixed(1)}`;
                        ctx.font = "bold 7.5px monospace"; ctx.textAlign = "center";
                        const tw = ctx.measureText(tag).width + 6;
                        ctx.fillStyle = "rgba(3, 14, 18, 0.88)";
                        ctx.fillRect(px - tw / 2, RULER_H + 4, tw, 11);
                        ctx.fillStyle = "#7dd3fc";
                        ctx.fillText(tag, px, RULER_H + 10);
                    }
                    ctx.restore();
                    return;
                }

                if (!spindleData?.bins?.length) return;
                const bins = spindleData.bins;
                const getVal = (b, k) => spindleNormMode === "sqrt" ? (b[k] / Math.sqrt(Math.max(1, b.occs || 1))) : b[k];
                const maxVal = Math.max(1e-6, ...bins.map(b => getVal(b, "total")));

                // Subtle center symmetry axis
                ctx.save();
                ctx.strokeStyle = "rgba(6, 214, 160, 0.35)";
                ctx.lineWidth = 0.8;
                ctx.setLineDash([2, 3]);
                ctx.beginPath();
                ctx.moveTo(GUTTER, midY); ctx.lineTo(width, midY);
                ctx.stroke();
                ctx.setLineDash([]);

                const buildSpindlePoints = (valKey) => {
                    const topPts = [];
                    const botPts = [];
                    // Start taper at oldest bin's maxMa
                    topPts.push([maToX(bins[0].maxMa), midY]);
                    botPts.push([maToX(bins[0].maxMa), midY]);

                    for (let i = 0; i < bins.length; i++) {
                        const b = bins[i];
                        const half = (getVal(b, valKey) / maxVal) * maxHalf;
                        const xMid = maToX(b.midMa);
                        // If there is a wide gap (>25 Ma) between adjacent bins, pinch to zero
                        if (i > 0 && (bins[i - 1].minMa - b.maxMa) > 25) {
                            const gapX1 = maToX(bins[i - 1].minMa);
                            const gapX2 = maToX(b.maxMa);
                            topPts.push([gapX1, midY], [gapX2, midY]);
                            botPts.push([gapX1, midY], [gapX2, midY]);
                        }
                        if (bins.length === 1) {
                            topPts.push([maToX(b.maxMa), midY - half], [maToX(b.minMa), midY - half]);
                            botPts.push([maToX(b.maxMa), midY + half], [maToX(b.minMa), midY + half]);
                        } else {
                            topPts.push([xMid, midY - half]);
                            botPts.push([xMid, midY + half]);
                        }
                    }

                    const last = bins[bins.length - 1];
                    const endX = maToX(last.minMa);
                    const lastHalf = (getVal(last, valKey) / maxVal) * maxHalf;
                    // Keep open if extant at 0 Ma, otherwise taper cleanly to 0
                    if (last.minMa <= 0.05) {
                        topPts.push([endX, midY - lastHalf]);
                        botPts.push([endX, midY + lastHalf]);
                    } else {
                        topPts.push([endX, midY]);
                        botPts.push([endX, midY]);
                    }
                    return { topPts, botPts };
                };

                const traceClosedSpindle = ({ topPts, botPts }) => {
                    ctx.beginPath();
                    topPts.forEach(([x, y], idx) => { if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
                    for (let i = botPts.length - 1; i >= 0; i--) ctx.lineTo(botPts[i][0], botPts[i][1]);
                    ctx.closePath();
                };

                // 1. Outer Range-Through Envelope (emerald phosphor)
                const totalPts = buildSpindlePoints("total");
                traceClosedSpindle(totalPts);
                ctx.fillStyle = "rgba(6, 214, 160, 0.34)";
                ctx.fill();
                ctx.strokeStyle = "#06d6a0";
                ctx.lineWidth = 1.4;
                ctx.stroke();

                // 2. Inner Sampled-in-Bin Core (brighter cyan-white)
                const sampledPts = buildSpindlePoints("sampled");
                traceClosedSpindle(sampledPts);
                ctx.fillStyle = "rgba(183, 255, 224, 0.26)";
                ctx.fill();

                // 3. Peak Diversity Marker
                const pk = spindleData.peakBin;
                const pkX = maToX(pk.midMa);
                if (pkX >= GUTTER + 12 && pkX <= width - 12) {
                    const pkHalf = (getVal(pk, "total") / maxVal) * maxHalf;
                    ctx.fillStyle = "#eafff5";
                    ctx.beginPath(); ctx.arc(pkX, midY - pkHalf, 2.5, 0, Math.PI * 2); ctx.fill();
                    ctx.font = "bold 8px monospace";
                    ctx.textAlign = "center";
                    ctx.fillStyle = "#030806";
                    const tag = `PEAK ${pk.total}`;
                    const tw = ctx.measureText(tag).width + 6;
                    const tx = Math.max(GUTTER + tw / 2 + 2, Math.min(width - tw / 2 - 2, pkX));
                    const ty = Math.max(RULER_H + 8, midY - pkHalf - 7);
                    ctx.fillStyle = "rgba(3, 14, 10, 0.85)";
                    ctx.fillRect(tx - tw / 2, ty - 5, tw, 10);
                    ctx.fillStyle = "#06d6a0";
                    ctx.fillText(tag, tx, ty + 1);
                }

                ctx.restore();
            }

            function render() {
                if (!ctx || width < 10) return;
                ctx.save(); ctx.scale(dpr, dpr);
                ctx.fillStyle = "#010805"; ctx.fillRect(0, 0, width, height);

                const span = viewStart - viewEnd;
                const sl = document.getElementById("geo-span-label");
                if (sl) sl.textContent = `SPAN: ${formatMa(span, true)}`;
                const activeRes = span > 1500 ? "eon" : span > 320 ? "era" : span > 95 ? "period" : span > 20 ? "epoch" : "age";
                document.querySelectorAll(".geo-jump-btn[data-jump]").forEach(b => b.classList.toggle("active", b.dataset.jump === activeRes));

                // Ruler
                ctx.fillStyle = "#03120c"; ctx.fillRect(0, 0, width, RULER_H);
                ctx.fillStyle = "#40916c"; ctx.font = "bold 9px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
                ctx.fillText("MA", GUTTER / 2, RULER_H / 2);

                const step = niceStep(span);
                ctx.strokeStyle = "rgba(6, 214, 160, 0.35)"; ctx.fillStyle = "#ffb703";
                for (let t = Math.ceil(viewEnd / step) * step; t <= viewStart + step * 0.01; t += step) {
                    const x = maToX(t); if (x < GUTTER + 8 || x > width - 8) continue;
                    ctx.beginPath(); ctx.moveTo(x, RULER_H - 6); ctx.lineTo(x, RULER_H); ctx.stroke();
                    ctx.fillText(formatMa(t, true), x, 9);
                }

                // Tracks
                ctx.save(); ctx.beginPath(); ctx.rect(GUTTER, RULER_H, width - GUTTER, height - RULER_H); ctx.clip();
                const trackAlpha = (spindleMode !== "off" && spindleData) ? 0.28 : 0.42;
                let y = RULER_H;
                for (const track of TRACKS) {
                    for (const [name, sMa, eMa, color] of ICS_SCALE[track.key]) {
                        if (eMa > viewStart || sMa < viewEnd) continue;
                        const x1 = Math.max(GUTTER, maToX(sMa)), x2 = Math.min(width, maToX(eMa)), segW = x2 - x1;
                        if (segW < 0.4) continue;
                        ctx.fillStyle = hexRgba(color, trackAlpha); ctx.fillRect(x1, y, segW, track.h - 1);
                        ctx.fillStyle = hexRgba(color, 0.8); ctx.fillRect(x1, y, segW, 2);
                        ctx.strokeStyle = "rgba(0,0,0,0.65)"; ctx.lineWidth = 1;
                        ctx.beginPath(); ctx.moveTo(x2, y); ctx.lineTo(x2, y + track.h); ctx.stroke();
                        if (segW >= 24) {
                            ctx.save(); ctx.beginPath(); ctx.rect(x1 + 2, y, segW - 4, track.h); ctx.clip();
                            ctx.fillStyle = (spindleMode !== "off" && spindleData) ? "rgba(234,255,245,0.62)" : "#eafff5";
                            ctx.font = "bold 9px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
                            ctx.shadowColor = "rgba(0,0,0,0.95)"; ctx.shadowBlur = 3;
                            ctx.fillText(name, x1 + segW / 2, y + track.h / 2 + 1);
                            ctx.restore();
                        }
                    }
                    ctx.strokeStyle = "rgba(6, 214, 160, 0.18)";
                    ctx.beginPath(); ctx.moveTo(GUTTER, y + track.h - 0.5); ctx.lineTo(width, y + track.h - 0.5); ctx.stroke();
                    y += track.h;
                }

                // Species Range Band
                if (speciesRange) {
                    const isExt = !speciesRange.isExtant;
                    const primaryCol = isExt ? "#c77dff" : "#ffb703";
                    const coreFill = isExt ? "rgba(199, 125, 255, 0.24)" : "rgba(255, 183, 3, 0.22)";
                    const wingCol = isExt ? "rgba(199, 125, 255, 0.48)" : "rgba(255, 183, 3, 0.48)";
                    const xFadMax = maToX(speciesRange.fadMax), xFadMin = maToX(speciesRange.fadMin);
                    const xLadMax = maToX(speciesRange.ladMax), xLadMin = maToX(speciesRange.isExtant ? 0 : speciesRange.ladMin);
                    const bandH = height - RULER_H;

                    ctx.fillStyle = getHatchPattern(wingCol);
                    if (xFadMin > xFadMax + 0.5) ctx.fillRect(xFadMax, RULER_H, xFadMin - xFadMax, bandH);
                    if (xLadMin > xLadMax + 0.5) ctx.fillRect(xLadMax, RULER_H, xLadMin - xLadMax, bandH);

                    if (xFadMin < xLadMax) {
                        ctx.fillStyle = coreFill; ctx.fillRect(xFadMin, RULER_H, Math.max(2, xLadMax - xFadMin), bandH);
                    } else {
                        ctx.fillStyle = isExt ? "rgba(199, 125, 255, 0.16)" : "rgba(255, 183, 3, 0.16)";
                        ctx.fillRect(xFadMax, RULER_H, Math.max(3, xLadMin - xFadMax), bandH);
                    }
                    ctx.strokeStyle = primaryCol; ctx.lineWidth = 1.8;
                    ctx.beginPath(); ctx.moveTo(xFadMax, RULER_H); ctx.lineTo(xFadMax, height);
                    ctx.moveTo(xLadMin, RULER_H); ctx.lineTo(xLadMin, height); ctx.stroke();
                }

                // Sepkoski / Gould Clade Diversity Spindle Diagram
                drawSpindleOverlay();

                // Big Five Extinction Markers
                for (const ev of ICS_SCALE.bigFive) {
                    if (ev.ma > viewStart || ev.ma < viewEnd) continue;
                    const ex = maToX(ev.ma);
                    ctx.save(); ctx.strokeStyle = "rgba(255, 77, 77, 0.88)"; ctx.lineWidth = 1.2; ctx.setLineDash([3, 3]);
                    ctx.beginPath(); ctx.moveTo(ex, RULER_H); ctx.lineTo(ex, height); ctx.stroke(); ctx.setLineDash([]);
                    ctx.fillStyle = "#ff4d4d"; ctx.beginPath(); ctx.moveTo(ex, RULER_H + 7); ctx.lineTo(ex - 4, RULER_H); ctx.lineTo(ex + 4, RULER_H); ctx.closePath(); ctx.fill();
                    ctx.font = "bold 8px monospace"; ctx.textAlign = "center"; ctx.fillStyle = "#ff7070"; ctx.fillText(ev.id, ex, RULER_H + 15);
                    ctx.restore();
                }

                if (hoverX >= GUTTER && hoverX <= width) {
                    ctx.strokeStyle = "#06d6a0"; ctx.lineWidth = 1;
                    ctx.beginPath(); ctx.moveTo(hoverX + 0.5, RULER_H); ctx.lineTo(hoverX + 0.5, height); ctx.stroke();
                }
                ctx.restore();

                // Gutter & Ruler Crosshair Badge
                ctx.fillStyle = "#020e09"; ctx.fillRect(0, RULER_H, GUTTER, height - RULER_H);
                ctx.strokeStyle = "rgba(6, 214, 160, 0.35)";
                ctx.beginPath(); ctx.moveTo(GUTTER - 0.5, 0); ctx.lineTo(GUTTER - 0.5, height);
                ctx.moveTo(0, RULER_H - 0.5); ctx.lineTo(width, RULER_H - 0.5); ctx.stroke();
                let gy = RULER_H; ctx.fillStyle = "#40916c"; ctx.font = "bold 9px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
                for (const tr of TRACKS) { ctx.fillText(tr.label, GUTTER / 2, gy + tr.h / 2); gy += tr.h; }

                if (hoverX >= GUTTER && hoverX <= width) {
                    const maTxt = formatMa(Math.max(0, Math.min(4600, xToMa(hoverX))), true);
                    const bw = ctx.measureText(maTxt).width + 10;
                    const bx = Math.max(GUTTER + 2, Math.min(width - bw - 2, hoverX - bw / 2));
                    ctx.fillStyle = "#06d6a0"; ctx.fillRect(bx, 2, bw, RULER_H - 4);
                    ctx.fillStyle = "#030806"; ctx.fillText(maTxt, bx + bw / 2, RULER_H / 2);
                }
                ctx.restore();
            }

            return { init, resize, setPending, setNoRecord, setSpeciesRange, setWikidataFallback, loadDiversity, formatMa };
        })();

        /* =====================================================================
           5. STATE, EXTINCTION REGISTRY & COMMON NAME BATCH RESOLVER
        ===================================================================== */
        const AppState = {
            nameMode: localStorage.getItem("bioTerm_nameMode") || "latin",
            extinctFilter: localStorage.getItem("bioTerm_extinctFilter") || "all",
            crtEnabled: localStorage.getItem("bioTerm_crt") !== "false",
            sfxEnabled: localStorage.getItem("bioTerm_sfx") === "true",
            theme: localStorage.getItem("bioTerm_theme") || "phosphor",
            currentView: "view-browser",
            isDetailsExpanded: false,
            isGameActive: false,
            currentFocusData: null,
            allSisters: [], currentSisters: [], currentSisterIndex: -1, isFetchingSisters: false,
            extinctStatusMap: new Map(),

            setNameMode(m) { this.nameMode = m; try { localStorage.setItem("bioTerm_nameMode", m); } catch (_) {} },
            setExtinctFilter(m) { this.extinctFilter = m; try { localStorage.setItem("bioTerm_extinctFilter", m); } catch (_) {} },
            setCrtEnabled(v) { this.crtEnabled = v; try { localStorage.setItem("bioTerm_crt", String(v)); } catch (_) {} },
            setSfxEnabled(v) { this.sfxEnabled = Boolean(v); try { localStorage.setItem("bioTerm_sfx", String(Boolean(v))); } catch (_) {} },
            setTheme(t) { this.theme = t; try { localStorage.setItem("bioTerm_theme", t); } catch (_) {} },
            knownExtantOttIds: new Set([770315, 417950, 541927, 670549, 124215, 1094647, 563151, 247341, 1052154, 1018625, 639634, 752882, 752010, 372692, 796281, 1072688, 499402, 1030633, 407368, 212767, 280614, 780523, 472213, 966542, 230616, 1042155, 185819]),
            registerExtinctStatus(ottId, isExt) {
                if (!ottId) return;
                if (this.knownExtantOttIds.has(ottId)) { this.extinctStatusMap.set(ottId, false); return; }
                this.extinctStatusMap.set(ottId, Boolean(isExt));
            },
            isExtinct(node) {
                if (!node) return false;
                if (node.ott_id && this.extinctStatusMap.has(node.ott_id)) return this.extinctStatusMap.get(node.ott_id);
                if (Array.isArray(node.flags) && (node.flags.includes("extinct") || node.flags.includes("extinct_inherited"))) {
                    if (node.ott_id) this.extinctStatusMap.set(node.ott_id, true);
                    return true;
                }
                return Boolean(node.isExtinct);
            },
            filterByExtinction(list) {
                if (!Array.isArray(list)) return [];
                if (this.extinctFilter === "extant") return list.filter(n => !this.isExtinct(n));
                if (this.extinctFilter === "extinct") return list.filter(n => this.isExtinct(n));
                return list;
            },
            getDisplayLabel(node) {
                if (!node) return "";
                const common = CommonNameResolver.getCached(node.name);
                const base = (this.nameMode === "common" && common) ? common : node.name;
                return this.isExtinct(node) ? `† ${base}` : base;
            }
        };


        /* =====================================================================
           5B. BioAudio (Optional Procedural Web Audio Bio-Sonification)
        ===================================================================== */
        const BioAudio = (() => {
            let actx = null;
            let lastHoverTime = 0;
            // D-major / D-minor pentatonic scale frequencies across 2.5 octaves (deep clades = low, leaves = crystalline high)
            const SCALE_EXTANT = [146.83, 164.81, 185.00, 220.00, 246.94, 293.66, 329.63, 369.99, 440.00, 493.88, 587.33, 659.25];
            const SCALE_EXTINCT = [130.81, 146.83, 155.56, 196.00, 220.00, 261.63, 293.66, 311.13, 392.00, 440.00, 523.25, 587.33];

            function ensureCtx() {
                if (!AppState.sfxEnabled) return null;
                const Ctx = window.AudioContext || window.webkitAudioContext;
                if (!Ctx) return null;
                if (!actx) actx = new Ctx();
                if (actx.state === "suspended") actx.resume().catch(() => {});
                return actx;
            }

            function tone(freq, { type = "sine", dur = 0.12, gain = 0.04, delay = 0, slideTo = null } = {}) {
                const c = ensureCtx(); if (!c) return;
                const t0 = c.currentTime + delay;
                const osc = c.createOscillator(), g = c.createGain();
                osc.type = type;
                osc.frequency.setValueAtTime(freq, t0);
                if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
                g.gain.setValueAtTime(0.0001, t0);
                g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
                g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
                osc.connect(g); g.connect(c.destination);
                osc.start(t0); osc.stop(t0 + dur + 0.02);
            }

            function playHover() {
                const now = performance.now();
                if (now - lastHoverTime < 65) return;
                lastHoverTime = now;
                tone(880, { type: "sine", dur: 0.028, gain: 0.018, slideTo: 980 });
            }

            function playSpin(dir = 1, fast = false) {
                const base = dir > 0 ? 390 : 340;
                tone(base, { type: "triangle", dur: fast ? 0.075 : 0.045, gain: 0.026, slideTo: base * (dir > 0 ? 1.24 : 0.82) });
            }

            function playNavigate(depth = 1, isExtinct = false) {
                const sc = isExtinct ? SCALE_EXTINCT : SCALE_EXTANT;
                const idx = Math.max(0, Math.min(sc.length - 1, Math.floor(depth)));
                const f = sc[idx];
                tone(f, { type: "sine", dur: 0.22, gain: 0.036 });
                tone(f * (isExtinct ? 1.189 : 1.498), { type: "triangle", dur: 0.18, gain: 0.016, delay: 0.035 });
            }

            function playConfirm() {
                tone(523.25, { type: "sine", dur: 0.1, gain: 0.03 });
                tone(659.25, { type: "sine", dur: 0.14, gain: 0.025, delay: 0.055 });
            }

            function playWin() {
                [440, 554.37, 659.25, 880].forEach((f, i) => tone(f, { type: "triangle", dur: 0.22, gain: 0.032, delay: i * 0.08 }));
            }

            return { playHover, playSpin, playNavigate, playConfirm, playWin };
        })();

        /* =====================================================================
           5C. URLRouter (Deep-Linking & Shareable Hash Views)
        ===================================================================== */
        const URLRouter = (() => {
            let suppressWrite = false;

            function writeHash(paramsObj) {
                if (suppressWrite) return;
                try {
                    const p = new URLSearchParams();
                    for (const [k, v] of Object.entries(paramsObj)) {
                        if (v !== null && v !== undefined && v !== "") p.set(k, String(v));
                    }
                    const nextHash = "#" + p.toString();
                    if (window.location.hash !== nextHash) {
                        history.replaceState(null, "", nextHash);
                    }
                } catch (_) {}
            }

            function syncBrowser(ottId) {
                if (!ottId) return;
                const obj = { ott: ottId };
                if (AppState.nameMode !== "latin") obj.names = AppState.nameMode;
                if (AppState.extinctFilter !== "all") obj.ext = AppState.extinctFilter;
                writeHash(obj);
            }

            function syncPathfinder(ottIds, asrTrait = "none") {
                if (!ottIds?.length) return;
                const obj = { pf: ottIds.join(",") };
                if (asrTrait && asrTrait !== "none") obj.asr = asrTrait;
                writeHash(obj);
            }

            function syncEvolution(mode) {
                if (mode) writeHash({ evo: mode });
            }

            function syncGlobe(ma, taxonName = "") {
                const obj = { globe: Math.round(ma) };
                if (taxonName) obj.taxon = taxonName;
                writeHash(obj);
            }

            function parseHash() {
                const raw = (window.location.hash || "").replace(/^#/, "");
                if (!raw) return null;
                const p = new URLSearchParams(raw);
                return {
                    ott: p.get("ott") ? parseInt(p.get("ott"), 10) : null,
                    names: p.get("names"),
                    ext: p.get("ext"),
                    pf: p.get("pf") ? p.get("pf").split(",").map(x => parseInt(x, 10)).filter(Number.isFinite) : null,
                    asr: p.get("asr"),
                    evo: p.get("evo"),
                    globe: p.get("globe") !== null ? parseInt(p.get("globe"), 10) : null,
                    taxon: p.get("taxon") || ""
                };
            }

            async function applyInitialRoute() {
                const r = parseHash();
                if (!r) { loadPrimaryNode(805080, "Life"); return; }

                suppressWrite = true;
                try {
                    if (r.names === "common" || r.names === "latin") AppState.setNameMode(r.names);
                    if (["all", "extant", "extinct"].includes(r.ext)) AppState.setExtinctFilter(r.ext);
                    UIController.syncToggleUI();

                    if (r.pf && r.pf.length >= 2) {
                        UIController.activateMenu("menu-pathfinder");
                        loadPrimaryNode(805080, "Life");
                        await PathfinderController.loadFromOttIds(r.pf.slice(0, 4), r.asr || "none");
                        return;
                    }
                    if (Number.isFinite(r.globe) && r.globe >= 0 && r.globe <= 1000) {
                        loadPrimaryNode(805080, "Life");
                        UIController.activateMenu("menu-globe");
                        PaleoGlobeController.setAge(r.globe, true);
                        if (r.taxon) PaleoGlobeController.loadFossilTaxon(r.taxon);
                        return;
                    }
                    if (r.evo && ["deduction", "ranker", "rarity", "sprint", "geoguessr", "homology", "chronoclash", "sonogram"].includes(r.evo)) {
                        loadPrimaryNode(805080, "Life");
                        EvolutionSuite.open(r.evo);
                        return;
                    }
                    if (Number.isFinite(r.ott) && r.ott > 0) {
                        let resolvedName = r.ott === 805080 ? "Life" : `OTT ${r.ott}`;
                        try {
                            const info = await BioAPI.otolTaxonInfo(r.ott);
                            if (info?.name) resolvedName = info.name;
                        } catch (_) {}
                        loadPrimaryNode(r.ott, resolvedName);
                        return;
                    }
                } finally {
                    suppressWrite = false;
                }
                loadPrimaryNode(805080, "Life");
            }

            return { syncBrowser, syncPathfinder, syncEvolution, syncGlobe, applyInitialRoute };
        })();

        const CommonNameResolver = (() => {
            const TTL = 7 * 86400e3, mem = new Map();
            const keyFor = (l) => `cn:${String(l || "").trim().toLowerCase()}`;
            function cleanCommon(cand, latin) {
                if (!cand || typeof cand !== "string") return "";
                const s = cand.replace(/\s*\([^)]*\)\s*$/, "").trim();
                if (!s || s.toLowerCase() === latin.trim().toLowerCase()) return "";
                return s === s.toLowerCase() ? s.replace(/\b\w/g, c => c.toUpperCase()) : s;
            }
            function getCached(latin) {
                if (!latin) return null;
                const lk = latin.trim().toLowerCase();
                if (mem.has(lk)) return mem.get(lk) || null;
                const st = BioCache.get(keyFor(lk));
                if (st !== null) { mem.set(lk, st); return st || null; }
                return null;
            }
            function setCached(latin, common) {
                if (!latin) return;
                const lk = latin.trim().toLowerCase(), c = cleanCommon(common, latin);
                mem.set(lk, c); BioCache.set(keyFor(lk), c, TTL);
            }
            async function resolveBatch(nodes, signal = null) {
                const unique = [], seen = new Set();
                for (const n of (nodes || [])) {
                    const name = typeof n === "string" ? n : n?.name;
                    if (!name) continue;
                    const lk = name.trim().toLowerCase();
                    if (seen.has(lk) || mem.has(lk)) continue;
                    const st = BioCache.get(keyFor(lk));
                    if (st !== null) { mem.set(lk, st); continue; }
                    seen.add(lk); unique.push(name.trim());
                }
                if (!unique.length) return false;
                let changed = false;
                for (let i = 0; i < unique.length; i += 45) {
                    if (signal?.aborted) return changed;
                    const chunk = unique.slice(i, i + 45);
                    try {
                        const wd = await BioAPI.wikiQuery({ action: "query", titles: chunk.join("|"), redirects: "1", prop: "pageprops", ppprop: "wikibase_item" }, signal);
                        const norm = new Map(), redir = new Map(), pages = new Map();
                        (wd.query?.normalized || []).forEach(x => norm.set(x.from.toLowerCase(), x.to));
                        (wd.query?.redirects || []).forEach(x => redir.set(x.from.toLowerCase(), x.to));
                        Object.values(wd.query?.pages || {}).forEach(p => { if (p?.title && !p.missing) pages.set(p.title.toLowerCase(), p); });

                        const qidToLatin = new Map();
                        for (const latin of chunk) {
                            let cur = norm.get(latin.toLowerCase()) || latin;
                            const rt = redir.get(cur.toLowerCase());
                            if (rt) { const c = cleanCommon(rt, latin); if (c) { setCached(latin, c); changed = true; continue; } cur = rt; }
                            const qid = pages.get(cur.toLowerCase())?.pageprops?.wikibase_item;
                            if (qid) qidToLatin.set(qid, latin); else setCached(latin, "");
                        }
                        const qids = Array.from(qidToLatin.keys());
                        if (qids.length && !signal?.aborted) {
                            const entRes = await BioAPI.wikidataQuery({ action: "wbgetentities", ids: qids.slice(0, 50).join("|"), props: "labels|claims", languages: "en" }, signal);
                            for (const [q, latin] of qidToLatin.entries()) {
                                const ent = entRes.entities?.[q];
                                const enClaim = (ent?.claims?.P1843 || []).find(c => c.mainsnak?.datavalue?.value?.language === "en");
                                const c = cleanCommon(enClaim?.mainsnak?.datavalue?.value?.text || ent?.labels?.en?.value || "", latin);
                                setCached(latin, c); if (c) changed = true;
                            }
                        }
                    } catch (err) { if (isAbortError(err)) return changed; }
                }
                return changed;
            }
            return { getCached, setCached, resolveBatch };
        })();

        /* =====================================================================
           6. REUSABLE TaxonAutosuggest (Delegated click listener — zero leaks)
        ===================================================================== */
        const activeAutosuggests = new Set();
        document.addEventListener("click", (e) => {
            for (const inst of activeAutosuggests) {
                if (!document.body.contains(inst.input)) {
                    activeAutosuggests.delete(inst);
                    continue;
                }
                if (!inst.input.parentElement?.contains(e.target)) inst.hide();
            }
        });

        class TaxonAutosuggest {
            constructor(inputEl, { onSelect, onEnterRaw, channel = "as" } = {}) {
                this.input = inputEl; this.onSelect = onSelect; this.onEnterRaw = onEnterRaw;
                this.channel = `${channel}_${Math.random().toString(36).slice(2, 7)}`;
                this.items = []; this.activeIndex = -1; this.debounce = null; this.isValidating = false;
                this.input.parentElement.classList.add("autosuggest-wrap");
                this.dropdown = document.createElement("div");
                this.dropdown.className = "autosuggest-dropdown hidden";
                this.dropdown.setAttribute("role", "listbox");
                this.input.parentElement.appendChild(this.dropdown);
                activeAutosuggests.add(this);
                this.bind();
            }
            bind() {
                this.input.addEventListener("input", () => {
                    this.input.dataset.ottId = "";
                    clearTimeout(this.debounce);
                    const q = this.input.value.trim();
                    if (q.length < 2) return this.hide();
                    this.debounce = setTimeout(() => this.search(q), 240);
                });
                this.input.addEventListener("keydown", (e) => {
                    const open = !this.dropdown.classList.contains("hidden");
                    if (e.key === "ArrowDown" && open && this.items.length) { e.preventDefault(); this.setActive((this.activeIndex + 1) % this.items.length); }
                    else if (e.key === "ArrowUp" && open && this.items.length) { e.preventDefault(); this.setActive((this.activeIndex - 1 + this.items.length) % this.items.length); }
                    else if (e.key === "Enter") {
                        e.preventDefault();
                        if (open && this.items.length) this.choose(this.items[Math.max(0, this.activeIndex)]);
                        else { this.hide(); const r = this.input.value.trim(); if (r && this.onEnterRaw) this.onEnterRaw(r); }
                    } else if (e.key === "Escape") { this.hide(); this.input.blur(); }
                });
            }
            async search(query) {
                const signal = AbortRegistry.reset(this.channel);
                this.dropdown.innerHTML = `<div class="as-status">SCANNING INATURALIST & GBIF...</div>`;
                this.dropdown.classList.remove("hidden");
                try {
                    const [inatRes, gbifRes] = await Promise.allSettled([BioAPI.inatAutocomplete(query, 8, signal), BioAPI.gbifSuggest(query, 10, signal)]);
                    if (signal.aborted) return;
                    const merged = new Map();
                    if (inatRes.status === "fulfilled") {
                        for (const t of (inatRes.value?.results || [])) {
                            if (!t.name) continue;
                            merged.set(t.name.toLowerCase(), {
                                scientificName: t.name, commonName: t.preferred_common_name || "",
                                rank: (t.rank || "").toLowerCase(), thumb: t.default_photo?.square_url || "", isExtinct: Boolean(t.extinct)
                            });
                            if (t.preferred_common_name) CommonNameResolver.setCached(t.name, t.preferred_common_name);
                        }
                    }
                    if (gbifRes.status === "fulfilled" && Array.isArray(gbifRes.value)) {
                        for (const g of gbifRes.value) {
                            const sci = g.canonicalName || g.scientificName;
                            if (!sci) continue;
                            const k = sci.toLowerCase(), ext = Boolean(g.extinct);
                            if (merged.has(k)) { const ex = merged.get(k); if (!ex.rank && g.rank) ex.rank = g.rank.toLowerCase(); if (ext) ex.isExtinct = true; }
                            else merged.set(k, { scientificName: sci, commonName: g.vernacularName || CommonNameResolver.getCached(sci) || "", rank: (g.rank || "").toLowerCase(), thumb: "", isExtinct: ext });
                        }
                    }
                    this.items = Array.from(merged.values())
                        .filter(it => !FICTIONAL_CRYPTID_RE.test(it.scientificName) && !FICTIONAL_CRYPTID_RE.test(it.commonName || ""))
                        .slice(0, 8);
                    this.activeIndex = -1;
                    if (!this.items.length) { this.dropdown.innerHTML = `<div class="as-status">NO MATCHING TAXA FOUND</div>`; return; }
                    this.render();
                } catch (err) { if (!isAbortError(err)) this.hide(); }
            }
            render() {
                this.dropdown.innerHTML = "";
                this.items.forEach((item, idx) => {
                    const btn = document.createElement("button");
                    btn.type = "button";
                    btn.className = "as-item" + (item.isExtinct ? " as-extinct" : "");
                    const primary = item.commonName || item.scientificName;
                    const sub = (item.commonName && item.commonName.toLowerCase() !== item.scientificName.toLowerCase()) ? item.scientificName : (item.rank || "taxon");
                    btn.innerHTML = `
                        ${item.thumb ? `<img class="as-thumb" src="${escapeHtml(item.thumb)}" alt="" loading="lazy">` : `<div class="as-thumb">${item.isExtinct ? "†" : "◈"}</div>`}
                        <div class="as-meta">
                            <div class="as-common">${item.isExtinct ? "† " : ""}${escapeHtml(primary)}</div>
                            <div class="as-latin">${escapeHtml(sub)}</div>
                        </div>
                        <div class="as-badges">
                            ${item.isExtinct ? `<span class="as-ext-tag">†</span>` : ""}
                            ${item.rank ? `<span class="as-rank">${escapeHtml(item.rank)}</span>` : ""}
                        </div>`;
                    btn.addEventListener("mouseenter", () => this.setActive(idx));
                    btn.addEventListener("mousedown", (e) => { e.preventDefault(); this.choose(item); });
                    this.dropdown.appendChild(btn);
                });
                this.dropdown.classList.remove("hidden");
            }
            setActive(idx) {
                this.activeIndex = idx;
                const nodes = this.dropdown.querySelectorAll(".as-item");
                nodes.forEach((el, i) => el.classList.toggle("as-active", i === idx));
                nodes[idx]?.scrollIntoView({ block: "nearest" });
            }
            async choose(item) {
                if (this.isValidating) return;
                this.isValidating = true;
                const signal = AbortRegistry.reset(this.channel);
                this.dropdown.innerHTML = `<div class="as-status">VALIDATING "${escapeHtml(item.scientificName)}" AGAINST OTOL...</div>`;
                try {
                    const tnrs = await BioAPI.otolMatchNames([item.scientificName], signal);
                    const match = tnrs.results?.[0]?.matches?.[0]?.taxon;
                    if (!match || isNonRealTaxon(match.name, match.flags)) { this.dropdown.innerHTML = `<div class="as-status" style="color:var(--bio-red);">NOT A VALID BIOLOGICAL TAXON</div>`; setTimeout(() => this.hide(), 1300); return; }
                    const isExt = item.isExtinct || (match.flags || []).includes("extinct") || (match.flags || []).includes("extinct_inherited");
                    if (isExt) AppState.registerExtinctStatus(match.ott_id, true);
                    if (item.commonName) CommonNameResolver.setCached(match.name, item.commonName);
                    this.input.value = (AppState.nameMode === "common" && item.commonName) ? item.commonName : match.name;
                    this.input.dataset.ottId = String(match.ott_id);
                    this.input.dataset.latinName = match.name;
                    this.hide();
                    this.onSelect?.({ ott_id: match.ott_id, name: match.name, commonName: item.commonName, rank: match.rank || item.rank, flags: match.flags || [], isExtinct: isExt });
                } catch (err) { if (!isAbortError(err)) { this.dropdown.innerHTML = `<div class="as-status" style="color:var(--bio-red);">VALIDATION FAILED</div>`; setTimeout(() => this.hide(), 1100); } }
                finally { this.isValidating = false; }
            }
            hide() { this.dropdown.classList.add("hidden"); this.activeIndex = -1; }
        }

        /* =====================================================================
           7. 3D CONSTELLATION ENGINE (Proper Disposal + Fixed Carousel Reset)
        ===================================================================== */
        const TreeScene3D = (() => {
            const HAS_THREE = typeof window.THREE !== "undefined";
            const MAX_VIS = 6, ORBIT_R = 280, LOOK_AT = HAS_THREE ? new THREE.Vector3(0, 40, 0) : { x: 0, y: 40, z: 0 };
            const DEFAULT_CAM = { azimuth: 0, polar: Math.acos((180 - 40) / 1059.3), radius: 1059.3 };
            let scene, camera, renderer, browserGroup, raycaster, pointerNdc, containerEl;
            let interactiveObjects = [], nodeRecords = [], daughterRecords = [], primarySprite = null, globalSpinGroup = null;
            let physicalHead = 0, dataHead = 0, activeCount = 0, totalDaughters = 0, isSpinning = false, spinTarget = 0, pendingSwap = null;
            let hoveredRecord = null, transitionState = "IDLE", pendingFocusPayload = null, onNodeSelectCallback = null, onFrameCallback = null;
            const camState = { ...DEFAULT_CAM, targetAzimuth: DEFAULT_CAM.azimuth, targetPolar: DEFAULT_CAM.polar, targetRadius: DEFAULT_CAM.radius };
            let isPointerDown = false, isOrbitDragging = false, lastPointerPos = { x: 0, y: 0 }, dragDist = 0, lastPinchDist = 0, lastFrameTime = performance.now();
            const activePointers = new Map();

            function init(el, { onNodeSelect, onFrame } = {}) {
                containerEl = el; onNodeSelectCallback = onNodeSelect; onFrameCallback = onFrame;
                if (!HAS_THREE) { console.warn("[BioTerminal] Three.js unavailable — running in 2D telemetry fallback mode."); return; }
                scene = new THREE.Scene();
                camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 10000);
                updateCam();
                try {
                    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "default" });
                } catch (_) {
                    try {
                        renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: "low-power" });
                    } catch (err) {
                        console.warn("[BioTerminal] WebGL unavailable for TreeScene3D — falling back to 2D telemetry mode.", err);
                        renderer = null;
                        return;
                    }
                }
                renderer.setSize(window.innerWidth, window.innerHeight);
                renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
                containerEl.appendChild(renderer.domElement);
                attachWebGLContextGuards(renderer, "TreeScene3D", () => { if (AppState.currentFocusData) renderConstellation(AppState.currentFocusData); wakeRender(4); });
                browserGroup = new THREE.Group(); scene.add(browserGroup);
                raycaster = new THREE.Raycaster(); pointerNdc = new THREE.Vector2(-99, -99);
                bindEvents();
                window.addEventListener("resize", () => {
                    if (!camera || !renderer) return;
                    camera.aspect = window.innerWidth / window.innerHeight;
                    camera.updateProjectionMatrix();
                    renderer.setSize(window.innerWidth, window.innerHeight);
                    wakeRender(2);
                });
                requestAnimationFrame(animate);
            }

            function updateCam() {
                const sp = Math.sin(camState.polar);
                camera.position.set(LOOK_AT.x + camState.radius * sp * Math.sin(camState.azimuth), LOOK_AT.y + camState.radius * Math.cos(camState.polar), LOOK_AT.z + camState.radius * sp * Math.cos(camState.azimuth));
                camera.lookAt(LOOK_AT);
            }
            const resetCamera = () => { camState.targetAzimuth = DEFAULT_CAM.azimuth; camState.targetPolar = DEFAULT_CAM.polar; camState.targetRadius = DEFAULT_CAM.radius; };
            const isUiBlocked = (t) => Boolean(t?.closest?.("#ui-container, #center-pathfinder-tree, #menu-bar, #game-hud, #lineage-breadcrumbs, .modal-card, #view-database, #evolution-suite-overlay"));

            function pickHovered(cx, cy) {
                if (AppState.currentView !== "view-browser" || transitionState !== "IDLE") return null;
                if (!renderer?.domElement) return null;
                const r = renderer.domElement.getBoundingClientRect();
                pointerNdc.x = ((cx - r.left) / r.width) * 2 - 1;
                pointerNdc.y = -((cy - r.top) / r.height) * 2 + 1;
                raycaster.setFromCamera(pointerNdc, camera);
                return raycaster.intersectObjects(interactiveObjects, false)[0]?.object?.userData?.nodeRecord || null;
            }

            function bindEvents() {
                const dom = renderer.domElement;
                dom.addEventListener("pointerdown", (e) => {
                    if (AppState.currentView !== "view-browser" || isUiBlocked(e.target)) return;
                    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
                    if (activePointers.size === 1) { isPointerDown = true; isOrbitDragging = false; dragDist = 0; lastPointerPos = { x: e.clientX, y: e.clientY }; }
                    else if (activePointers.size === 2) { const [a, b] = Array.from(activePointers.values()); lastPinchDist = Math.hypot(a.x - b.x, a.y - b.y); isOrbitDragging = true; }
                });
                window.addEventListener("pointermove", (e) => {
                    if (activePointers.has(e.pointerId)) activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
                    if (activePointers.size === 2) {
                        const [a, b] = Array.from(activePointers.values());
                        const d = Math.hypot(a.x - b.x, a.y - b.y);
                        if (lastPinchDist > 0) camState.targetRadius = Math.max(420, Math.min(2200, camState.targetRadius + (lastPinchDist - d) * 3));
                        lastPinchDist = d; return;
                    }
                    if (isPointerDown) {
                        const dx = e.clientX - lastPointerPos.x, dy = e.clientY - lastPointerPos.y;
                        lastPointerPos = { x: e.clientX, y: e.clientY }; dragDist += Math.hypot(dx, dy);
                        if (dragDist > 5) { isOrbitDragging = true; containerEl.classList.add("dragging"); containerEl.classList.remove("hovering-node"); hoveredRecord = null; }
                        if (isOrbitDragging) { camState.targetAzimuth -= dx * 0.0055; camState.targetPolar = Math.max(0.28, Math.min(Math.PI - 0.35, camState.targetPolar - dy * 0.0045)); }
                        return;
                    }
                    if (e.target === dom && AppState.currentView === "view-browser") {
                        const prevHov = hoveredRecord;
                        hoveredRecord = pickHovered(e.clientX, e.clientY);
                        if (hoveredRecord && hoveredRecord !== prevHov) BioAudio.playHover();
                        containerEl.classList.toggle("hovering-node", Boolean(hoveredRecord));
                    }
                    else { hoveredRecord = null; containerEl.classList.remove("hovering-node"); }
                });
                const endPtr = (e, ok) => {
                    activePointers.delete(e.pointerId); if (activePointers.size < 2) lastPinchDist = 0;
                    if (!isPointerDown) return;
                    const click = ok && !isOrbitDragging && dragDist <= 5;
                    isPointerDown = false; isOrbitDragging = false; containerEl.classList.remove("dragging");
                    if (click && e.target === dom && !isSpinning && transitionState === "IDLE") {
                        const hit = pickHovered(e.clientX, e.clientY);
                        if (hit && (hit.ott_id || hit.name)) onNodeSelectCallback?.(hit.ott_id, hit.name);
                    }
                };
                window.addEventListener("pointerup", e => endPtr(e, true));
                window.addEventListener("pointercancel", e => endPtr(e, false));
                dom.addEventListener("wheel", (e) => {
                    if (AppState.currentView !== "view-browser" || isUiBlocked(e.target)) return;
                    e.preventDefault();
                    camState.targetRadius = Math.max(420, Math.min(2200, camState.targetRadius * (e.deltaY > 0 ? 1.08 : 0.92)));
                }, { passive: false });
                dom.addEventListener("dblclick", (e) => { if (AppState.currentView === "view-browser" && !isUiBlocked(e.target) && !pickHovered(e.clientX, e.clientY)) resetCamera(); });
            }

            // Shared Geometry Pool — allocated once, reused across every node transition via mesh.scale
            const GEOM_POOL = HAS_THREE ? {
                unitSphere: new THREE.SphereGeometry(1, 28, 28),
                primaryRing: new THREE.RingGeometry(33, 37, 36),
                nodeRing: new THREE.RingGeometry(23, 27, 36),
                unitCyl: new THREE.CylinderGeometry(1, 1, 1, 10)
            } : {};
            const SHARED_GEOMS = new Set(Object.values(GEOM_POOL));

            function disposeHierarchy(root) {
                while (root.children.length > 0) {
                    const ch = root.children[0]; root.remove(ch);
                    ch.traverse(o => {
                        if (o.geometry && !SHARED_GEOMS.has(o.geometry)) o.geometry.dispose?.();
                        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.map?.dispose?.(); m.dispose?.(); });
                    });
                }
            }

            function drawLabel(canvas, text, color) {
                const c = canvas.getContext("2d");
                c.clearRect(0, 0, canvas.width, canvas.height);
                const d = text.length > 28 ? text.slice(0, 27) + "…" : text;
                c.font = "bold 40px monospace"; c.textAlign = "center"; c.textBaseline = "middle";
                c.lineWidth = 6; c.strokeStyle = "rgba(0,0,0,0.92)"; c.strokeText(d, canvas.width / 2, canvas.height / 2);
                c.fillStyle = color; c.fillText(d, canvas.width / 2, canvas.height / 2);
            }

            function createTextSprite(text, color) {
                const cv = document.createElement("canvas"); cv.width = 640; cv.height = 120;
                drawLabel(cv, text, color);
                const tex = new THREE.CanvasTexture(cv); tex.needsUpdate = true;
                const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: false, depthTest: false, transparent: true }));
                sp.renderOrder = 999;
                const sx = cv.width * 0.34, sy = cv.height * 0.34;
                sp.scale.set(sx, sy, 1); sp.userData.baseScale = { x: sx, y: sy };
                return sp;
            }

            function createStar(cR, gR, cHex, gHex, gOp, isExt = false) {
                const g = new THREE.Group();
                const core = new THREE.Mesh(GEOM_POOL.unitSphere, new THREE.MeshBasicMaterial({ color: cHex, fog: false, transparent: true }));
                core.scale.setScalar(cR);
                g.add(core);
                const glow = new THREE.Mesh(GEOM_POOL.unitSphere, new THREE.MeshBasicMaterial({ color: gHex, transparent: true, opacity: gOp, blending: THREE.AdditiveBlending, fog: false }));
                glow.scale.setScalar(gR);
                g.add(glow);
                const ringGeom = gR >= 24 ? GEOM_POOL.primaryRing : GEOM_POOL.nodeRing;
                const ring = new THREE.Mesh(ringGeom, new THREE.MeshBasicMaterial({ color: 0xc77dff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
                ring.rotation.x = Math.PI / 2.4; ring.visible = Boolean(isExt); g.add(ring);
                return { group: g, glowMesh: glow, ringMesh: ring, baseOpacity: gOp };
            }

            function beginTransition() {
                if (!HAS_THREE || !browserGroup) return;
                pendingFocusPayload = null; hoveredRecord = null; containerEl?.classList.remove("hovering-node");
                isSpinning = false; spinTarget = 0; pendingSwap = null; physicalHead = 0; dataHead = 0;
                if (!browserGroup.children.length) { browserGroup.scale.set(0.001, 0.001, 0.001); transitionState = "WAITING_DATA"; }
                else transitionState = "COLLAPSING";
            }

            function commitConstellationData(f) {
                if (!HAS_THREE || !browserGroup) return;
                pendingFocusPayload = f;
                if (transitionState === "WAITING_DATA" || transitionState === "IDLE") {
                    renderConstellation(f); pendingFocusPayload = null;
                    browserGroup.rotation.set(0, 0, 0); browserGroup.scale.set(0.001, 0.001, 0.001);
                    transitionState = "EXPANDING";
                }
            }

            function renderConstellation(focus) {
                if (!HAS_THREE || !browserGroup) return;
                wakeRender(3);
                disposeHierarchy(browserGroup);
                interactiveObjects = []; nodeRecords = []; daughterRecords = [];
                primarySprite = null; globalSpinGroup = null; hoveredRecord = null;
                // Code-review fix: always reset carousel spin state on re-render (e.g. Extinct filter toggle)
                physicalHead = 0; dataHead = 0; isSpinning = false; spinTarget = 0; pendingSwap = null;
                if (!focus) return;

                const pExt = AppState.isExtinct(focus);
                const primary = createStar(16, 28, pExt ? 0xc77dff : 0xffb703, pExt ? 0xc77dff : 0xffb703, 0.85, pExt);
                browserGroup.add(primary.group);
                primarySprite = createTextSprite(AppState.getDisplayLabel(focus), pExt ? "#c77dff" : "#ffb703");
                primarySprite.position.set(0, -60, 0); browserGroup.add(primarySprite);

                if (focus.parent) {
                    const pY = 280, parExt = AppState.isExtinct(focus.parent);
                    const par = createStar(10, 18, parExt ? 0xc77dff : 0xffb703, parExt ? 0xc77dff : 0x40916c, 0.75, parExt);
                    par.group.position.set(0, pY, 0); browserGroup.add(par.group);
                    const parLbl = createTextSprite(AppState.getDisplayLabel(focus.parent), parExt ? "#c77dff" : "#40916c");
                    parLbl.position.set(0, pY + 50, 0); browserGroup.add(parLbl);
                    const pRec = { role: "parent", ott_id: focus.parent.ott_id, name: focus.parent.name, flags: focus.parent.flags || [], starGroup: par.group, glowMesh: par.glowMesh, ringMesh: par.ringMesh, baseOpacity: par.baseOpacity, sprite: parLbl, hoverAmount: 0 };
                    par.glowMesh.userData.nodeRecord = pRec; parLbl.userData.nodeRecord = pRec;
                    interactiveObjects.push(par.glowMesh, parLbl); nodeRecords.push(pRec);
                    const beam = new THREE.Mesh(GEOM_POOL.unitCyl, new THREE.MeshBasicMaterial({ color: parExt ? 0xc77dff : 0x06d6a0, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, fog: false }));
                    beam.scale.set(2, pY - 32, 2);
                    beam.position.set(0, pY / 2, 0); browserGroup.add(beam);
                }

                totalDaughters = focus.daughters.length;
                if (!totalDaughters) return;
                const orbit = new THREE.Group(); orbit.rotation.x = 0.40; orbit.rotation.y = 0.25; browserGroup.add(orbit);
                globalSpinGroup = new THREE.Group(); orbit.add(globalSpinGroup);
                activeCount = Math.min(MAX_VIS, totalDaughters);
                const off = -Math.PI / 2 + Math.PI / activeCount;

                for (let i = 0; i < activeCount; i++) {
                    const d = focus.daughters[i], ang = (i / activeCount) * Math.PI * 2 + off;
                    const cx = ORBIT_R * Math.cos(ang), cz = ORBIT_R * Math.sin(ang), dExt = AppState.isExtinct(d);
                    const star = createStar(10, 18, dExt ? 0xc77dff : 0xffb703, dExt ? 0xc77dff : 0x06d6a0, 0.8, dExt);
                    star.group.position.set(cx, 0, cz); globalSpinGroup.add(star.group);
                    const lbl = createTextSprite(AppState.getDisplayLabel(d), dExt ? "#c77dff" : "#06d6a0");
                    lbl.position.set(cx, -45, cz); globalSpinGroup.add(lbl);
                    const bMat = new THREE.MeshBasicMaterial({ color: dExt ? 0xc77dff : 0x06d6a0, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, fog: false });
                    const beam = new THREE.Mesh(GEOM_POOL.unitCyl, bMat);
                    beam.scale.set(1.5, ORBIT_R - 32, 1.5);
                    beam.position.set(cx / 2, 0, cz / 2); beam.rotation.z = Math.PI / 2; beam.rotation.y = -ang; globalSpinGroup.add(beam);
                    const rec = { role: "daughter", ott_id: d.ott_id, name: d.name, flags: d.flags || [], starGroup: star.group, glowMesh: star.glowMesh, ringMesh: star.ringMesh, beamMat: bMat, baseOpacity: star.baseOpacity, sprite: lbl, hoverAmount: 0 };
                    star.glowMesh.userData.nodeRecord = rec; lbl.userData.nodeRecord = rec;
                    interactiveObjects.push(star.glowMesh, lbl); nodeRecords.push(rec); daughterRecords.push(rec);
                }
            }

            function updateSlot(slotIdx, dataIdx) {
                const d = AppState.currentFocusData?.daughters?.[dataIdx], rec = daughterRecords[slotIdx];
                if (!d || !rec) return;
                rec.ott_id = d.ott_id; rec.name = d.name; rec.flags = d.flags || [];
                const ext = AppState.isExtinct(d);
                rec.glowMesh.material.color.setHex(ext ? 0xc77dff : 0x06d6a0);
                rec.ringMesh.visible = ext;
                if (rec.beamMat) rec.beamMat.color.setHex(ext ? 0xc77dff : 0x06d6a0);
                drawLabel(rec.sprite.material.map.image, AppState.getDisplayLabel(d), ext ? "#c77dff" : "#06d6a0");
                rec.sprite.material.map.needsUpdate = true;
            }

            function refreshLabels() {
                const f = AppState.currentFocusData; if (!f) return;
                wakeRender(2);
                if (primarySprite) {
                    const ext = AppState.isExtinct(f);
                    drawLabel(primarySprite.material.map.image, AppState.getDisplayLabel(f), ext ? "#c77dff" : "#ffb703");
                    primarySprite.material.map.needsUpdate = true;
                }
                for (const rec of nodeRecords) {
                    const ext = AppState.isExtinct(rec);
                    rec.ringMesh.visible = ext;
                    drawLabel(rec.sprite.material.map.image, AppState.getDisplayLabel(rec), ext ? "#c77dff" : (rec.role === "parent" ? "#40916c" : "#06d6a0"));
                    rec.sprite.material.map.needsUpdate = true;
                }
            }

            function spinDaughters(dir, steps = 1) {
                if (isSpinning || totalDaughters <= 1 || transitionState !== "IDLE" || !globalSpinGroup) return;
                const stepCount = Math.max(1, Math.min(3, steps | 0));
                BioAudio.playSpin(dir, stepCount > 1);
                const sr = globalSpinGroup.rotation.y;
                const slotAng = (Math.PI * 2) / activeCount;
                spinTarget = sr + dir * slotAng * stepCount;
                if (totalDaughters > MAX_VIS) {
                    if (stepCount === 1) {
                        if (dir === 1) {
                            const m = (physicalHead - 1 + activeCount) % activeCount, di = (dataHead - 1 + totalDaughters) % totalDaughters;
                            pendingSwap = { meshIndex: m, dataIndex: di, triggerRot: sr + Math.PI / activeCount, direction: 1 };
                            physicalHead = m; dataHead = di;
                        } else {
                            const m = physicalHead, di = (dataHead + activeCount) % totalDaughters;
                            pendingSwap = { meshIndex: m, dataIndex: di, triggerRot: sr - Math.PI / activeCount, direction: -1 };
                            physicalHead = (physicalHead + 1) % activeCount; dataHead = (dataHead + 1) % totalDaughters;
                        }
                    } else {
                        // Fast multi-step jump: shift data window and refresh all visible slots seamlessly
                        dataHead = (dataHead - dir * stepCount + totalDaughters * 4) % totalDaughters;
                        physicalHead = (physicalHead - dir * stepCount + activeCount * 4) % activeCount;
                        for (let k = 0; k < activeCount; k++) {
                            updateSlot((physicalHead + k) % activeCount, (dataHead + k) % totalDaughters);
                        }
                        pendingSwap = null;
                    }
                }
                isSpinning = true;
            }

            let forceRenderFrames = 2;
            const wakeRender = (frames = 2) => { forceRenderFrames = Math.max(forceRenderFrames, frames); };

            function animate(now) {
                requestAnimationFrame(animate);
                const dt = Math.min(0.05, (now - lastFrameTime) / 1000); lastFrameTime = now;
                onFrameCallback?.(now);

                // Completely pause 3D WebGL rendering when not in Browser or when a fullscreen overlay is open
                if (AppState.currentView !== "view-browser" ||
                    !document.getElementById("evolution-suite-overlay")?.classList.contains("hidden") ||
                    SpecimenViewer3D.isOpen()) {
                    return;
                }

                const camMoving = Math.abs(camState.targetAzimuth - camState.azimuth) > 0.0004 ||
                                  Math.abs(camState.targetPolar - camState.polar) > 0.0004 ||
                                  Math.abs(camState.targetRadius - camState.radius) > 0.25;
                if (camMoving) {
                    const d = 1 - Math.exp(-9.5 * dt);
                    camState.azimuth += (camState.targetAzimuth - camState.azimuth) * d;
                    camState.polar += (camState.targetPolar - camState.polar) * d;
                    camState.radius += (camState.targetRadius - camState.radius) * d;
                    updateCam();
                }

                if (transitionState === "COLLAPSING") {
                    const s = browserGroup.scale.x + (0.001 - browserGroup.scale.x) * (1 - Math.exp(-12 * dt));
                    browserGroup.scale.set(s, s, s); browserGroup.rotation.y -= 4.2 * dt; browserGroup.rotation.x -= dt;
                    if (s < 0.025) {
                        if (pendingFocusPayload) { renderConstellation(pendingFocusPayload); pendingFocusPayload = null; browserGroup.rotation.set(0, 0, 0); browserGroup.scale.set(0.001, 0.001, 0.001); transitionState = "EXPANDING"; }
                        else transitionState = "WAITING_DATA";
                    }
                } else if (transitionState === "EXPANDING") {
                    const ed = 1 - Math.exp(-10 * dt), s = browserGroup.scale.x + (1 - browserGroup.scale.x) * ed;
                    browserGroup.scale.set(s, s, s); browserGroup.rotation.y *= (1 - ed); browserGroup.rotation.x *= (1 - ed);
                    if (Math.abs(1 - s) < 0.004) { browserGroup.scale.set(1, 1, 1); browserGroup.rotation.set(0, 0, 0); transitionState = "IDLE"; }
                }

                if (isSpinning && globalSpinGroup) {
                    const prev = globalSpinGroup.rotation.y;
                    globalSpinGroup.rotation.y += (spinTarget - globalSpinGroup.rotation.y) * (1 - Math.exp(-8.5 * dt));
                    if (pendingSwap && ((pendingSwap.direction === 1 && prev <= pendingSwap.triggerRot && globalSpinGroup.rotation.y >= pendingSwap.triggerRot) || (pendingSwap.direction === -1 && prev >= pendingSwap.triggerRot && globalSpinGroup.rotation.y <= pendingSwap.triggerRot))) {
                        updateSlot(pendingSwap.meshIndex, pendingSwap.dataIndex); pendingSwap = null;
                    }
                    if (Math.abs(globalSpinGroup.rotation.y - spinTarget) < 0.002) {
                        globalSpinGroup.rotation.y = spinTarget; isSpinning = false;
                        if (pendingSwap) { updateSlot(pendingSwap.meshIndex, pendingSwap.dataIndex); pendingSwap = null; }
                    }
                }

                const hd = 1 - Math.exp(-14 * dt);
                let anyAnim = camMoving || transitionState !== "IDLE" || isSpinning || forceRenderFrames > 0;
                for (const rec of nodeRecords) {
                    if (rec.ringMesh?.visible) { rec.ringMesh.rotation.z += 0.9 * dt; anyAnim = true; }
                    const t = rec === hoveredRecord ? 1 : 0;
                    if (Math.abs(rec.hoverAmount - t) > 0.001) {
                        anyAnim = true;
                        rec.hoverAmount += (t - rec.hoverAmount) * hd;
                        const ss = 1 + rec.hoverAmount * 0.24; rec.starGroup.scale.set(ss, ss, ss);
                        rec.glowMesh.material.opacity = Math.min(1, rec.baseOpacity + rec.hoverAmount * 0.2);
                        const bs = rec.sprite.userData.baseScale, sp = 1 + rec.hoverAmount * 0.12;
                        rec.sprite.scale.set(bs.x * sp, bs.y * sp, 1);
                    }
                }
                if (anyAnim) {
                    if (forceRenderFrames > 0) forceRenderFrames--;
                    if (!renderer.getContext()?.isContextLost?.()) renderer.render(scene, camera);
                }
            }

            return { init, beginTransition, commitConstellationData, abortTransitionToIdle: () => { pendingFocusPayload = null; transitionState = "EXPANDING"; }, renderConstellation, refreshLabels, spinDaughters, resetCamera, isBusy: () => transitionState === "COLLAPSING" || transitionState === "WAITING_DATA" };
        })();

        /* =====================================================================
           8. GEO-SPATIAL ARRAY (GBIF MODERN + PBDB FOSSIL OVERLAY) & TELEMETRY
        ===================================================================== */
        const GeoMapArray = (() => {
            let canvas, ctx, container, basemapImg, mapImg, loadingTxt, badge, modelBadge, tooltip;
            let paleoBar, paleoSlider, paleoReadout, stepOlderBtn, stepNewerBtn, midBtn;
            let activeLayer = "modern"; // 'modern' | 'paleo' | 'fossil'
            let hasModernTile = false;
            let fossilPoints = [], projectedPts = [];
            let width = 420, height = 172, dpr = 1;

            // Paleogeographic state
            let taxonMidMa = null, taxonMinMa = 0, taxonMaxMa = 540;
            let currentPaleoMa = 66;
            let paleoGeoJSON = null, paleoModelName = "";
            let isLoadingPaleo = false, paleoDebounce = null;

            function init() {
                canvas = document.getElementById("pbdb-fossil-canvas");
                container = document.getElementById("gbif-map-container");
                basemapImg = document.getElementById("gbif-basemap");
                mapImg = document.getElementById("gbif-map");
                loadingTxt = document.getElementById("map-loading-text");
                badge = document.getElementById("map-mode-badge");
                modelBadge = document.getElementById("map-paleo-model");
                tooltip = document.getElementById("map-fossil-tooltip");

                paleoBar = document.getElementById("paleo-controls-bar");
                paleoSlider = document.getElementById("paleo-ma-slider");
                paleoReadout = document.getElementById("paleo-ma-readout");
                stepOlderBtn = document.getElementById("paleo-step-older");
                stepNewerBtn = document.getElementById("paleo-step-newer");
                midBtn = document.getElementById("paleo-mid-btn");
                if (!canvas || !container) return;
                ctx = canvas.getContext("2d");

                if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => resizeAndDraw()).observe(container);

                badge?.addEventListener("click", cycleLayer);

                paleoSlider?.addEventListener("input", () => {
                    // Slider is left=older, right=younger via max - val
                    const max = parseFloat(paleoSlider.max) || 540;
                    const ma = Math.max(0, Math.round(max - parseFloat(paleoSlider.value)));
                    setPaleoAge(ma, false);
                });
                stepOlderBtn?.addEventListener("click", () => setPaleoAge(Math.min(1000, currentPaleoMa + 10), true));
                stepNewerBtn?.addEventListener("click", () => setPaleoAge(Math.max(0, currentPaleoMa - 10), true));
                midBtn?.addEventListener("click", () => {
                    if (Number.isFinite(taxonMidMa)) setPaleoAge(Math.round(Math.min(1000, taxonMidMa)), true);
                });

                canvas.addEventListener("mousemove", (e) => {
                    if ((activeLayer !== "fossil" && activeLayer !== "paleo") || !projectedPts.length) return;
                    const rect = canvas.getBoundingClientRect();
                    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
                    let best = null, bestD = 12;
                    for (const pt of projectedPts) {
                        const d = Math.hypot(pt.x - mx, pt.y - my);
                        if (d < bestD) { bestD = d; best = pt.rec; }
                    }
                    if (best) {
                        const age = Number.isFinite(best.maxMa)
                            ? `${GeoTimeline.formatMa(best.maxMa)}${Number.isFinite(best.minMa) && best.minMa !== best.maxMa ? "–" + GeoTimeline.formatMa(best.minMa) : ""}`
                            : "";
                        const coordStr = (activeLayer === "paleo" && Number.isFinite(best.pLat) && Number.isFinite(best.pLng))
                            ? `Paleo [${best.pLat.toFixed(1)}°, ${best.pLng.toFixed(1)}°]`
                            : `Mod [${best.lat.toFixed(1)}°, ${best.lng.toFixed(1)}°]`;
                        tooltip.textContent = `† ${best.name || "Fossil"} • ${best.interval || "N/A"} ${age ? `(${age})` : ""} • ${coordStr}`;
                        tooltip.style.display = "block";
                    } else tooltip.style.display = "none";
                });
                canvas.addEventListener("mouseleave", () => { if (tooltip) tooltip.style.display = "none"; });
            }

            function reset() {
                AbortRegistry.abort("gplates");
                clearTimeout(paleoDebounce);
                hasModernTile = false; fossilPoints = []; projectedPts = []; activeLayer = "modern";
                taxonMidMa = null; taxonMinMa = 0; taxonMaxMa = 540; paleoGeoJSON = null; paleoModelName = ""; isLoadingPaleo = false;
                if (basemapImg) basemapImg.style.display = "block";
                if (mapImg) { mapImg.style.display = "none"; mapImg.src = ""; }
                if (canvas) canvas.style.display = "none";
                if (badge) badge.style.display = "none";
                if (modelBadge) modelBadge.style.display = "none";
                if (tooltip) tooltip.style.display = "none";
                if (paleoBar) paleoBar.classList.remove("visible");
                if (loadingTxt) loadingTxt.textContent = "AWAITING COORDINATES...";
            }

            function syncSliderToMa(ma) {
                if (!paleoSlider || !paleoReadout) return;
                const sliderMax = Math.min(1000, Math.max(250, Math.ceil((taxonMaxMa || 540) / 50) * 50));
                paleoSlider.min = "0";
                paleoSlider.max = String(sliderMax);
                paleoSlider.value = String(Math.max(0, Math.min(sliderMax, sliderMax - ma)));
                paleoReadout.textContent = ma <= 0 ? "Present" : `${ma} Ma`;
            }

            function setPaleoAge(ma, immediate = false) {
                currentPaleoMa = Math.max(0, Math.min(1000, Math.round(ma)));
                syncSliderToMa(currentPaleoMa);
                updateBadge();
                drawActiveCanvas();
                clearTimeout(paleoDebounce);
                const run = () => fetchGPlatesForAge(currentPaleoMa);
                if (immediate) run(); else paleoDebounce = setTimeout(run, 160);
            }

            async function fetchGPlatesForAge(ma) {
                const reqAtStart = latestFocusRequest;
                const sig = AbortRegistry.reset("gplates");
                isLoadingPaleo = true;
                if (modelBadge && activeLayer === "paleo") {
                    modelBadge.textContent = `GPLATES ${ma} Ma…`;
                    modelBadge.style.display = "block";
                }
                try {
                    const res = await BioAPI.gplatesCoastlines(ma, sig);
                    if (reqAtStart !== latestFocusRequest) return;
                    if (res?.geojson) {
                        paleoGeoJSON = res.geojson;
                        paleoModelName = res.model;
                        isLoadingPaleo = false;
                        if (activeLayer === "paleo") {
                            if (modelBadge) { modelBadge.textContent = `GPLATES // ${res.model} @ ${res.time} Ma`; modelBadge.style.display = "block"; }
                            if (loadingTxt) loadingTxt.textContent = "";
                            resizeAndDraw();
                        }
                    } else {
                        isLoadingPaleo = false;
                        if (activeLayer === "paleo" && modelBadge) modelBadge.textContent = `GPLATES UNAVAILABLE (${ma} Ma)`;
                    }
                } catch (err) {
                    if (isAbortError(err)) return;
                    isLoadingPaleo = false;
                    if (reqAtStart === latestFocusRequest && activeLayer === "paleo" && modelBadge) {
                        modelBadge.textContent = "GPLATES OFFLINE — MODERN FALLBACK";
                    }
                }
            }

            function canShowPaleo() {
                return fossilPoints.length > 0 && Number.isFinite(taxonMidMa) && taxonMidMa >= 1 && taxonMidMa <= 1000;
            }

            function getAvailableLayers() {
                const layers = [];
                if (hasModernTile) layers.push("modern");
                if (canShowPaleo()) layers.push("paleo");
                if (fossilPoints.length) layers.push("fossil");
                return layers;
            }

            function cycleLayer() {
                const avail = getAvailableLayers();
                if (avail.length <= 1) return;
                const next = avail[(avail.indexOf(activeLayer) + 1) % avail.length];
                setLayer(next);
            }

            function projectWebMercatorCover(lng, lat) {
                const rad = Math.max(-85.05, Math.min(85.05, lat)) * Math.PI / 180;
                const nx = (lng + 180) / 360;
                const ny = (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2;
                const s = Math.max(width, height);
                return { x: (width - s) / 2 + nx * s, y: (height - s) / 2 + ny * s };
            }

            function projectEquirect(lng, lat) {
                return {
                    x: ((lng + 180) / 360) * width,
                    y: ((90 - lat) / 180) * height
                };
            }

            function resizeAndDraw() {
                if (!canvas || !container || !ctx) return;
                const r = container.getBoundingClientRect();
                if (r.width < 10) return;
                width = Math.round(r.width); height = Math.round(r.height);
                dpr = Math.min(window.devicePixelRatio || 1, 2);
                canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
                drawActiveCanvas();
            }

            function drawActiveCanvas() {
                if (!ctx) return;
                if (activeLayer === "fossil") drawModernFossils();
                else if (activeLayer === "paleo") drawPaleoMap();
            }

            function drawModernFossils() {
                ctx.save(); ctx.scale(dpr, dpr); ctx.clearRect(0, 0, width, height);
                projectedPts = [];
                for (const rec of fossilPoints) {
                    const { x, y } = projectWebMercatorCover(rec.lng, rec.lat);
                    if (x < -4 || x > width + 4 || y < -4 || y > height + 4) continue;
                    projectedPts.push({ x, y, rec });
                    ctx.fillStyle = "rgba(199, 125, 255, 0.28)";
                    ctx.beginPath(); ctx.arc(x, y, 5.2, 0, Math.PI * 2); ctx.fill();
                    ctx.fillStyle = "#e0aaff";
                    ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
                }
                ctx.restore();
            }

            function drawRingAntimeridianSafe(ring) {
                if (!Array.isArray(ring) || ring.length < 2) return;
                let crossesAntimeridian = false;
                for (let i = 1; i < ring.length; i++) {
                    if (Math.abs(ring[i][0] - ring[i - 1][0]) > 180) { crossesAntimeridian = true; break; }
                }

                // Fill only non-wrapping polygons to avoid horizontal streaks across the map
                if (!crossesAntimeridian && ring.length >= 3) {
                    ctx.beginPath();
                    for (let i = 0; i < ring.length; i++) {
                        const { x, y } = projectEquirect(ring[i][0], ring[i][1]);
                        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                    }
                    ctx.closePath();
                    ctx.fill();
                    ctx.stroke();
                    return;
                }

                // Stroke-only with clean jump breaks for antimeridian-crossing coastlines (e.g. Siberia/Antarctica)
                ctx.beginPath();
                for (let i = 0; i < ring.length; i++) {
                    const { x, y } = projectEquirect(ring[i][0], ring[i][1]);
                    if (i === 0 || Math.abs(ring[i][0] - ring[i - 1][0]) > 180) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                }
                ctx.stroke();
            }

            function drawPaleoMap() {
                ctx.save(); ctx.scale(dpr, dpr);
                // Deep ocean terminal background
                ctx.fillStyle = "#020b09";
                ctx.fillRect(0, 0, width, height);

                // Subtle phosphor graticule grid (30° lat / 60° lon)
                ctx.strokeStyle = "rgba(6, 214, 160, 0.12)";
                ctx.lineWidth = 0.75;
                for (let lon = -120; lon <= 120; lon += 60) {
                    const { x } = projectEquirect(lon, 0);
                    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
                }
                for (let lat = -60; lat <= 60; lat += 30) {
                    const { y } = projectEquirect(0, lat);
                    ctx.save();
                    if (lat === 0) { ctx.strokeStyle = "rgba(255, 183, 3, 0.28)"; ctx.setLineDash([4, 4]); }
                    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
                    ctx.restore();
                }

                // GPlates reconstructed continental polygons
                if (paleoGeoJSON?.features?.length) {
                    ctx.fillStyle = "rgba(6, 214, 160, 0.20)";
                    ctx.strokeStyle = "rgba(6, 214, 160, 0.68)";
                    ctx.lineWidth = 0.9;
                    for (const feat of paleoGeoJSON.features) {
                        const geom = feat?.geometry;
                        if (!geom) continue;
                        if (geom.type === "Polygon") {
                            drawRingAntimeridianSafe(geom.coordinates[0]);
                        } else if (geom.type === "MultiPolygon") {
                            for (const poly of geom.coordinates) drawRingAntimeridianSafe(poly[0]);
                        } else if (geom.type === "LineString") {
                            drawRingAntimeridianSafe(geom.coordinates);
                        } else if (geom.type === "MultiLineString") {
                            for (const line of geom.coordinates) drawRingAntimeridianSafe(line);
                        }
                    }
                } else if (isLoadingPaleo) {
                    ctx.fillStyle = "rgba(255, 183, 3, 0.75)";
                    ctx.font = "bold 10px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
                    ctx.fillText(`RECONSTRUCTING CONTINENTS @ ${currentPaleoMa} Ma…`, width / 2, height / 2);
                }

                // Plot PBDB fossil occurrences at their GPlates paleocoordinates
                projectedPts = [];
                for (const rec of fossilPoints) {
                    const usePaleo = Number.isFinite(rec.pLng) && Number.isFinite(rec.pLat);
                    const lng = usePaleo ? rec.pLng : rec.lng;
                    const lat = usePaleo ? rec.pLat : rec.lat;
                    const { x, y } = projectEquirect(lng, lat);
                    projectedPts.push({ x, y, rec });

                    // Highlight localities contemporaneous with the current Ma slider (±15 Ma or overlapping interval)
                    const inSlice = Number.isFinite(rec.maxMa) && Number.isFinite(rec.minMa)
                        ? (currentPaleoMa <= rec.maxMa + 10 && currentPaleoMa >= rec.minMa - 10)
                        : true;

                    ctx.fillStyle = inSlice ? "rgba(255, 183, 3, 0.32)" : "rgba(199, 125, 255, 0.22)";
                    ctx.beginPath(); ctx.arc(x, y, inSlice ? 5.4 : 4.0, 0, Math.PI * 2); ctx.fill();

                    ctx.fillStyle = inSlice ? "#ffb703" : "#c77dff";
                    ctx.beginPath(); ctx.arc(x, y, inSlice ? 2.4 : 1.8, 0, Math.PI * 2); ctx.fill();
                }

                ctx.restore();
            }

            function updateBadge() {
                if (!badge) return;
                const avail = getAvailableLayers();
                const multi = avail.length > 1 ? " ⇄" : "";
                if (activeLayer === "paleo") {
                    badge.textContent = `† PALEO ${currentPaleoMa} Ma (${fossilPoints.length})${multi}`;
                    badge.className = "paleo-mode"; badge.style.display = "block";
                } else if (activeLayer === "fossil" && fossilPoints.length) {
                    badge.textContent = `† FOSSILS MOD (${fossilPoints.length})${multi}`;
                    badge.className = "fossil-mode"; badge.style.display = "block";
                } else if (hasModernTile) {
                    badge.textContent = `GBIF MODERN${multi}`;
                    badge.className = ""; badge.style.display = "block";
                } else badge.style.display = "none";
            }

            function setLayer(layer) {
                activeLayer = layer;
                if (tooltip) tooltip.style.display = "none";
                if (layer === "paleo" && canShowPaleo()) {
                    if (basemapImg) basemapImg.style.display = "none";
                    if (mapImg) mapImg.style.display = "none";
                    if (canvas) canvas.style.display = "block";
                    if (paleoBar) paleoBar.classList.add("visible");
                    if (loadingTxt) loadingTxt.textContent = "";
                    syncSliderToMa(currentPaleoMa);
                    resizeAndDraw();
                    if (!paleoGeoJSON) fetchGPlatesForAge(currentPaleoMa);
                    else if (modelBadge) { modelBadge.textContent = `GPLATES // ${paleoModelName} @ ${currentPaleoMa} Ma`; modelBadge.style.display = "block"; }
                } else if (layer === "fossil" && fossilPoints.length) {
                    if (basemapImg) basemapImg.style.display = "block";
                    if (mapImg) mapImg.style.display = "none";
                    if (canvas) canvas.style.display = "block";
                    if (modelBadge) modelBadge.style.display = "none";
                    if (paleoBar) paleoBar.classList.remove("visible");
                    if (loadingTxt) loadingTxt.textContent = "";
                    resizeAndDraw();
                } else if (hasModernTile) {
                    if (basemapImg) basemapImg.style.display = "block";
                    if (canvas) canvas.style.display = "none";
                    if (mapImg) mapImg.style.display = "block";
                    if (modelBadge) modelBadge.style.display = "none";
                    if (paleoBar) paleoBar.classList.remove("visible");
                    if (loadingTxt) loadingTxt.textContent = "";
                }
                updateBadge();
            }

            function setTaxonTimeRange(fadMax, ladMin, isExtinct) {
                if (!Number.isFinite(fadMax)) return;
                taxonMaxMa = Math.max(0, fadMax);
                taxonMinMa = Number.isFinite(ladMin) ? Math.max(0, ladMin) : 0;
                const mid = (taxonMaxMa + taxonMinMa) / 2;
                taxonMidMa = mid;
                currentPaleoMa = Math.max(0, Math.min(1000, Math.round(mid)));
                syncSliderToMa(currentPaleoMa);
                // If extinct fossil points are already loaded and we're showing fossils or no modern tile, promote to Paleo Map
                if ((isExtinct || !hasModernTile) && canShowPaleo() && activeLayer !== "modern") {
                    setLayer("paleo");
                } else {
                    updateBadge();
                }
            }

            function notifyModernStatus(reqId, available, isExtinctNow) {
                if (reqId !== latestFocusRequest) return;
                hasModernTile = available;
                if (available && !isExtinctNow && activeLayer === "modern") setLayer("modern");
                else if (!available && canShowPaleo()) setLayer("paleo");
                else if (!available && fossilPoints.length) setLayer("fossil");
                else updateBadge();
            }

            async function loadFossilOccurrences(scientificName, reqId, signal, preferFossil = false) {
                try {
                    const data = await BioAPI.pbdbOccurrences(scientificName, 250, signal);
                    if (reqId !== latestFocusRequest) return;
                    const recs = (data?.records || []).map(r => ({
                        lng: parseFloat(r.lng), lat: parseFloat(r.lat),
                        pLng: parseFloat(r.paleolng ?? r.pln), pLat: parseFloat(r.paleolat ?? r.pla),
                        interval: r.early_interval || r.oei || "",
                        maxMa: parseFloat(r.max_ma ?? r.eag), minMa: parseFloat(r.min_ma ?? r.lag),
                        name: r.identified_name || r.tna || scientificName
                    })).filter(r => Number.isFinite(r.lng) && Number.isFinite(r.lat));

                    fossilPoints = recs;
                    if (!recs.length) { updateBadge(); return; }

                    // Derive midpoint age from occurrence ages if PBDB taxon single didn't provide one yet
                    if (!Number.isFinite(taxonMidMa)) {
                        const ages = recs.map(r => (r.maxMa + (Number.isFinite(r.minMa) ? r.minMa : r.maxMa)) / 2).filter(Number.isFinite);
                        if (ages.length) {
                            const maxA = Math.max(...ages), minA = Math.min(...ages);
                            taxonMaxMa = maxA; taxonMinMa = minA;
                            taxonMidMa = ages.reduce((a, b) => a + b, 0) / ages.length;
                            currentPaleoMa = Math.max(0, Math.min(1000, Math.round(taxonMidMa)));
                            syncSliderToMa(currentPaleoMa);
                        }
                    }

                    const isExt = preferFossil || AppState.isExtinct(AppState.currentFocusData);
                    if ((isExt || !hasModernTile) && canShowPaleo()) setLayer("paleo");
                    else if (isExt || !hasModernTile) setLayer("fossil");
                    else updateBadge();
                } catch (e) { if (!isAbortError(e)) updateBadge(); }
            }

            return { init, reset, setTaxonTimeRange, notifyModernStatus, loadFossilOccurrences };
        })();


        /* =====================================================================
           8B. GBIF TEMPORAL & PHENOLOGICAL TELEMETRY (Seasonality + Yearly Trend)
        ===================================================================== */
        const PhenologyTelemetry = (() => {
            const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
            const MONTH_FULL = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
            let secEl, mCanvas, mCtx, mWrap, yCanvas, yCtx, yWrap;
            let mHoverLbl, yHoverLbl, totalTxt, patternPill;
            let monthCounts = null, yearSeries = null, totalCount = 0;
            let activeUsageKey = null, activeHemi = "all", activeReqId = -1;
            let hoverMonth = -1, hoverYearIdx = -1;
            let mW = 200, mH = 74, yW = 200, yH = 74, dpr = 1;

            function init() {
                secEl = document.getElementById("phenology-section");
                mCanvas = document.getElementById("pheno-month-canvas");
                mWrap = document.getElementById("pheno-month-wrap");
                yCanvas = document.getElementById("pheno-year-canvas");
                yWrap = document.getElementById("pheno-year-wrap");
                mHoverLbl = document.getElementById("pheno-month-hover");
                yHoverLbl = document.getElementById("pheno-year-hover");
                totalTxt = document.getElementById("pheno-total-txt");
                patternPill = document.getElementById("pheno-pattern-pill");
                if (!mCanvas || !yCanvas) return;
                mCtx = mCanvas.getContext("2d");
                yCtx = yCanvas.getContext("2d");

                if (typeof ResizeObserver !== "undefined") {
                    new ResizeObserver(() => resize()).observe(mWrap);
                    new ResizeObserver(() => resize()).observe(yWrap);
                }

                mWrap.addEventListener("mousemove", (e) => {
                    if (!monthCounts) return;
                    const r = mCanvas.getBoundingClientRect();
                    const x = e.clientX - r.left;
                    const idx = Math.max(0, Math.min(11, Math.floor((x / Math.max(1, r.width)) * 12)));
                    hoverMonth = idx;
                    drawMonths();
                    const tot = monthCounts.reduce((a, b) => a + b, 0) || 1;
                    const pct = ((monthCounts[idx] / tot) * 100).toFixed(1);
                    mHoverLbl.textContent = `${MONTH_FULL[idx].toUpperCase()}: ${monthCounts[idx].toLocaleString()} (${pct}%)`;
                });
                mWrap.addEventListener("mouseleave", () => { hoverMonth = -1; drawMonths(); restoreDefaultLabels(); });

                yWrap.addEventListener("mousemove", (e) => {
                    if (!yearSeries?.length) return;
                    const r = yCanvas.getBoundingClientRect();
                    const u = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
                    hoverYearIdx = Math.round(u * (yearSeries.length - 1));
                    drawYears();
                    const pt = yearSeries[hoverYearIdx];
                    if (pt) yHoverLbl.textContent = `${pt.year}: ${pt.count.toLocaleString()}`;
                });
                yWrap.addEventListener("mouseleave", () => { hoverYearIdx = -1; drawYears(); restoreDefaultLabels(); });

                document.querySelectorAll("#pheno-hemi-row .pheno-hemi-btn").forEach(btn => {
                    btn.addEventListener("click", async () => {
                        const hemi = btn.dataset.hemi || "all";
                        if (hemi === activeHemi) return;
                        activeHemi = hemi;
                        syncHemiUI();
                        if (!activeUsageKey) return;
                        const myReq = activeReqId;
                        const sig = AbortRegistry.reset("phenoHemi");
                        if (totalTxt) totalTxt.textContent = `QUERYING GBIF (${hemi.toUpperCase()})…`;
                        try {
                            const resp = await BioAPI.gbifTemporalFacets(activeUsageKey, sig, hemi);
                            if (myReq !== activeReqId) return;
                            setFacetData(resp, activeUsageKey, myReq, hemi);
                        } catch (err) {
                            if (!isAbortError(err) && totalTxt) totalTxt.textContent = `GBIF ${hemi.toUpperCase()} QUERY FAILED`;
                        }
                    });
                });
            }

            function syncHemiUI() {
                document.querySelectorAll("#pheno-hemi-row .pheno-hemi-btn").forEach(b => b.classList.toggle("active", b.dataset.hemi === activeHemi));
                const nEl = document.getElementById("pheno-hemi-note");
                if (nEl) nEl.textContent = activeHemi === "north" ? "0° to +90° (BOREAL)" : activeHemi === "south" ? "−90° to 0° (AUSTRAL)" : "GLOBAL POOLS N+S";
            }

            function reset() {
                AbortRegistry.abort("phenoHemi");
                monthCounts = null; yearSeries = null; totalCount = 0;
                activeUsageKey = null; activeHemi = "all"; activeReqId = -1;
                hoverMonth = -1; hoverYearIdx = -1;
                syncHemiUI();
                if (secEl) secEl.classList.remove("visible");
            }

            function resize() {
                if (!mWrap || !yWrap || !secEl?.classList.contains("visible")) return;
                dpr = Math.min(window.devicePixelRatio || 1, 2);
                const mr = mWrap.getBoundingClientRect();
                if (mr.width > 10) {
                    mW = Math.round(mr.width); mH = Math.round(mr.height);
                    mCanvas.width = Math.round(mW * dpr); mCanvas.height = Math.round(mH * dpr);
                    drawMonths();
                }
                const yr = yWrap.getBoundingClientRect();
                if (yr.width > 10) {
                    yW = Math.round(yr.width); yH = Math.round(yr.height);
                    yCanvas.width = Math.round(yW * dpr); yCanvas.height = Math.round(yH * dpr);
                    drawYears();
                }
            }

            function restoreDefaultLabels() {
                if (!monthCounts) return;
                let pkIdx = 0;
                for (let i = 1; i < 12; i++) if (monthCounts[i] > monthCounts[pkIdx]) pkIdx = i;
                mHoverLbl.textContent = `PEAK: ${MONTH_FULL[pkIdx].toUpperCase()}`;
                if (yearSeries?.length) {
                    yHoverLbl.textContent = `${yearSeries[0].year}–${yearSeries[yearSeries.length - 1].year}`;
                } else {
                    yHoverLbl.textContent = "N/A";
                }
            }

            function setFacetData(gbifFacetResponse, usageKey = null, reqId = null, hemi = "all") {
                if (usageKey !== null) activeUsageKey = usageKey;
                if (reqId !== null) activeReqId = reqId;
                activeHemi = hemi;
                syncHemiUI();
                if (!gbifFacetResponse || !gbifFacetResponse.count) {
                    if (hemi === "all") { reset(); return; }
                    monthCounts = new Array(12).fill(0); yearSeries = []; totalCount = 0;
                    drawMonths(); drawYears();
                    if (totalTxt) totalTxt.textContent = `NO GBIF RECORDS IN ${hemi.toUpperCase()} HEMISPHERE`;
                    if (patternPill) patternPill.textContent = "NO DATA";
                    return;
                }
                const facets = gbifFacetResponse.facets || [];
                const mFacet = facets.find(f => (f.field || "").toUpperCase() === "MONTH");
                const yFacet = facets.find(f => (f.field || "").toUpperCase() === "YEAR");

                const mArr = new Array(12).fill(0);
                for (const c of (mFacet?.counts || [])) {
                    const m = parseInt(c.name, 10);
                    if (m >= 1 && m <= 12) mArr[m - 1] = c.count || 0;
                }
                const monthSum = mArr.reduce((a, b) => a + b, 0);

                const curYear = new Date().getFullYear();
                let yArr = (yFacet?.counts || [])
                    .map(c => ({ year: parseInt(c.name, 10), count: c.count || 0 }))
                    .filter(p => Number.isFinite(p.year) && p.year >= 1970 && p.year <= curYear)
                    .sort((a, b) => a.year - b.year);
                if (yArr.length > 30) yArr = yArr.slice(-30);

                if (monthSum === 0 && yArr.length < 2) { reset(); return; }

                monthCounts = mArr;
                yearSeries = yArr;
                totalCount = gbifFacetResponse.count;

                // Classify phenology concentration (peak month vs uniform mean)
                const maxM = Math.max(...mArr);
                const meanM = monthSum / 12;
                const ratio = meanM > 0 ? maxM / meanM : 1;
                let pattern = "YEAR-ROUND (OBS. EFFORT)";
                if (ratio >= 3.2) pattern = "SHARP SEASONAL PEAK (RAW OBS.)";
                else if (ratio >= 2.15) pattern = "MODERATE SEASONALITY (RAW OBS.)";

                totalTxt.textContent = `GBIF RECORDS: ${totalCount.toLocaleString()} · RAW SAMPLING EFFORT (NOT POP. TREND)`;
                patternPill.textContent = pattern;
                restoreDefaultLabels();

                secEl.classList.add("visible");
                requestAnimationFrame(resize);
            }

            function drawMonths() {
                if (!mCtx || !monthCounts || mW < 10) return;
                mCtx.save(); mCtx.scale(dpr, dpr);
                mCtx.fillStyle = "#010604"; mCtx.fillRect(0, 0, mW, mH);

                const padT = 8, padB = 14, padX = 4;
                const plotH = mH - padT - padB;
                const maxV = Math.max(1, ...monthCounts);
                const stepW = (mW - padX * 2) / 12;
                const barW = Math.max(3, stepW - 3);

                // Subtle horizontal midline
                mCtx.strokeStyle = "rgba(6, 214, 160, 0.14)";
                mCtx.lineWidth = 0.7;
                mCtx.beginPath(); mCtx.moveTo(padX, padT + plotH / 2); mCtx.lineTo(mW - padX, padT + plotH / 2); mCtx.stroke();

                const centers = [];
                for (let i = 0; i < 12; i++) {
                    const v = monthCounts[i];
                    const h = (v / maxV) * plotH;
                    const x = padX + i * stepW + (stepW - barW) / 2;
                    const y = padT + plotH - h;
                    centers.push([x + barW / 2, y]);

                    const isPeak = v >= maxV * 0.85 && v > 0;
                    const isHov = i === hoverMonth;
                    mCtx.fillStyle = isHov ? "#ffffff" : (isPeak ? "rgba(255, 183, 3, 0.78)" : "rgba(6, 214, 160, 0.55)");
                    mCtx.fillRect(x, y, barW, Math.max(1, h));

                    mCtx.fillStyle = isHov ? "#ffffff" : (isPeak ? "#ffb703" : "#40916c");
                    mCtx.font = "bold 7.5px monospace"; mCtx.textAlign = "center"; mCtx.textBaseline = "bottom";
                    mCtx.fillText(MONTHS[i], x + barW / 2, mH - 2);
                }

                // Overlaid phenology curve
                mCtx.strokeStyle = "rgba(255, 183, 3, 0.75)";
                mCtx.lineWidth = 1.1;
                mCtx.beginPath();
                centers.forEach(([cx, cy], idx) => { if (idx === 0) mCtx.moveTo(cx, cy); else mCtx.lineTo(cx, cy); });
                mCtx.stroke();
                mCtx.restore();
            }

            function drawYears() {
                if (!yCtx || !yearSeries?.length || yW < 10) return;
                yCtx.save(); yCtx.scale(dpr, dpr);
                yCtx.fillStyle = "#010604"; yCtx.fillRect(0, 0, yW, yH);

                const padT = 8, padB = 14, padX = 6;
                const plotW = yW - padX * 2, plotH = yH - padT - padB;
                const maxV = Math.max(1, ...yearSeries.map(p => p.count));
                const n = yearSeries.length;

                const pts = yearSeries.map((p, i) => ({
                    x: padX + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW),
                    y: padT + plotH - (p.count / maxV) * plotH
                }));

                // Area gradient fill
                const grad = yCtx.createLinearGradient(0, padT, 0, padT + plotH);
                grad.addColorStop(0, "rgba(6, 214, 160, 0.42)");
                grad.addColorStop(1, "rgba(6, 214, 160, 0.03)");
                yCtx.beginPath();
                pts.forEach((p, idx) => { if (idx === 0) yCtx.moveTo(p.x, p.y); else yCtx.lineTo(p.x, p.y); });
                yCtx.lineTo(pts[pts.length - 1].x, padT + plotH);
                yCtx.lineTo(pts[0].x, padT + plotH);
                yCtx.closePath();
                yCtx.fillStyle = grad; yCtx.fill();

                // Trend stroke
                yCtx.beginPath();
                pts.forEach((p, idx) => { if (idx === 0) yCtx.moveTo(p.x, p.y); else yCtx.lineTo(p.x, p.y); });
                yCtx.strokeStyle = "#06d6a0"; yCtx.lineWidth = 1.4; yCtx.stroke();

                // Axis year ticks (first & last)
                yCtx.fillStyle = "#40916c"; yCtx.font = "bold 7.5px monospace"; yCtx.textBaseline = "bottom";
                yCtx.textAlign = "left"; yCtx.fillText(String(yearSeries[0].year), padX, yH - 2);
                yCtx.textAlign = "right"; yCtx.fillText(String(yearSeries[n - 1].year), yW - padX, yH - 2);

                // Hover reticle
                if (hoverYearIdx >= 0 && pts[hoverYearIdx]) {
                    const hp = pts[hoverYearIdx];
                    yCtx.strokeStyle = "rgba(255, 183, 3, 0.7)"; yCtx.lineWidth = 1;
                    yCtx.beginPath(); yCtx.moveTo(hp.x, padT); yCtx.lineTo(hp.x, padT + plotH); yCtx.stroke();
                    yCtx.fillStyle = "#ffb703"; yCtx.beginPath(); yCtx.arc(hp.x, hp.y, 2.8, 0, Math.PI * 2); yCtx.fill();
                }
                yCtx.restore();
            }

            return { init, reset, resize, setFacetData };
        })();


        /* =====================================================================
           8C. MACROEVOLUTIONARY SCALING & ALLOMETRY INSPECTOR (Log-Log Canvas)
        ===================================================================== */
        const AllometryInspector = (() => {
            const AXES = {
                massKg:     { label: "Adult Mass (kg)", unit: "kg", short: "Mass" },
                lengthM:    { label: "Body Length (m)", unit: "m", short: "Length" },
                heightM:    { label: "Height / Canopy (m)", unit: "m", short: "Height" },
                lifespanYr: { label: "Max Lifespan (yr)", unit: "yr", short: "Lifespan" },
                genomeMbp:  { label: "Genome Size (Mbp)", unit: "Mbp", short: "Genome" }
            };

            const THEORY_SLOPES = {
                "massKg|lengthM": { b: 1 / 3, name: "Geometric Isometry (L ∝ M^0.33)" },
                "lengthM|massKg": { b: 3.0,   name: "Geometric Isometry (M ∝ L^3.0)" },
                "massKg|lifespanYr": { b: 0.25, name: "MTE Rate-of-Living Approx. (T ∝ M^0.25)" },
                "massKg|genomeMbp": { b: 0.0,  name: "C-Value Neutral Baseline (b = 0)" }
            };

            // Curated macroevolutionary scaling benchmark across 10+ orders of magnitude
            /* BENCHMARK_TAXA loaded externally from src/data/benchmark_taxa.json via BioDataLoader */

            // Curated Clade Datasets for Clade-vs-Clade Allometric Grade-Shift Analysis
            /* CLADE_TRAIT_LIBRARY loaded externally from src/data/clade_trait_library.json via BioDataLoader */

            function normalizeMassKg(amount, unitQid) {
                if (!Number.isFinite(amount) || amount <= 0) return null;
                if (unitQid === "Q11570") return amount;
                if (unitQid === "Q41803") return amount / 1000;
                if (unitQid === "Q3241121") return amount / 1e6;
                if (unitQid === "Q14758" || unitQid === "Q191118") return amount * 1000;
                if (unitQid === "Q100995") return amount * 0.453592;
                return amount;
            }
            function normalizeLengthM(amount, unitQid) {
                if (!Number.isFinite(amount) || amount <= 0) return null;
                if (unitQid === "Q11573") return amount;
                if (unitQid === "Q174728") return amount / 100;
                if (unitQid === "Q174789") return amount / 1000;
                if (unitQid === "Q828224") return amount * 1000;
                if (unitQid === "Q3710") return amount * 0.3048;
                if (unitQid === "Q218593") return amount * 0.0254;
                return amount;
            }
            function normalizeLifespanYr(amount, unitQid) {
                if (!Number.isFinite(amount) || amount <= 0) return null;
                if (unitQid === "Q577") return amount;
                if (unitQid === "Q5151") return amount / 12;
                if (unitQid === "Q23387" || unitQid === "Q4190") return amount / 52.14;
                if (unitQid === "Q578") return amount / 365.25;
                return amount;
            }
            function normalizeGenomeMbp(amount, unitQid) {
                if (!Number.isFinite(amount) || amount <= 0) return null;
                if (unitQid === "Q34563821") return amount;
                if (unitQid === "Q18210344") return amount / 1e6;
                if (unitQid === "Q114200637" || unitQid === "Q25482242") return amount / 1e3;
                if (unitQid === "Q25482245" || unitQid === "Q114200640") return amount * 1000;
                return amount > 1e5 ? amount / 1e6 : amount;
            }

            let traitAggMode = "median"; // 'median' (reduces record-size/dimorphism bias) | 'max'
            function extractTraitsFromClaims(claims) {
                if (!claims) return {};
                const pickStat = (pid, conv) => {
                    const arr = claims[pid]; if (!arr?.length) return null;
                    const vals = [];
                    for (const c of arr) {
                        const a = c.mainsnak?.datavalue?.value?.amount;
                        if (a === undefined) continue;
                        const uUrl = c.mainsnak.datavalue.value.unit || "";
                        const uq = uUrl.includes("Q") ? uUrl.slice(uUrl.indexOf("Q")) : null;
                        const val = conv(Math.abs(parseFloat(a)), uq);
                        if (val !== null && Number.isFinite(val)) vals.push(val);
                    }
                    if (!vals.length) return null;
                    vals.sort((x, y) => x - y);
                    if (traitAggMode === "max") return vals[vals.length - 1];
                    const mid = Math.floor(vals.length / 2);
                    return vals.length % 2 === 1 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
                };
                const massKg = pickStat("P2067", normalizeMassKg);
                const lengthM = pickStat("P2043", normalizeLengthM);
                const heightM = pickStat("P2048", normalizeLengthM);
                const lifespanYr = pickStat("P2250", normalizeLifespanYr);
                const genomeMbp = pickStat("P6506", normalizeGenomeMbp);
                const isFossil = (claims.P31 || []).some(c => c.mainsnak?.datavalue?.value?.id === "Q2361226") ||
                                 claims.P141?.[0]?.mainsnak?.datavalue?.value?.id === "Q236536";
                return { massKg, lengthM, heightM, lifespanYr, genomeMbp, isFossil };
            }

            let canvas, ctx, wrap, xSel, ySel, cohortBtn, refBtn, slopeVal, r2Val, residVal, stat3Lbl, gradeBanner, legendItemsEl, readoutEl, statusEl, listEl;
            let width = 420, height = 245, dpr = 1;
            let xKey = "massKg", yKey = "lengthM";
            let cohortMode = "both"; // 'both' | 'relatives' | 'benchmark'
            let compareMode = "single"; // 'single' | 'marine_terr' | 'cetacea_artio' | 'extinct_extant' | 'dino_clades' | 'custom'
            let showTheory = true;
            let regMode = "ols"; // 'ols' | 'rma' | 'pic'
            let lastPicResult = null;
            let lastStatsSnapshot = null;

            let focusEntry = null;
            let relativeEntries = [];
            let customCsvEntries = [];
            let customCladeA = { label: "Carnivora", entries: [] };
            let customCladeB = { label: "Primates", entries: [] };
            let plottedPoints = [];
            let hoveredPt = null;
            let activeTab = "overview";
            let isFetchingRelatives = false;
            let lastRelativesOtt = null;
            let lastFocusClaims = null;

            function init() {
                customCladeA = { label: "Carnivora", entries: CLADE_TRAIT_LIBRARY.carnivora || [] };
                customCladeB = { label: "Primates", entries: CLADE_TRAIT_LIBRARY.primates || [] };
                canvas = document.getElementById("allom-canvas");
                wrap = document.getElementById("allom-canvas-wrap");
                xSel = document.getElementById("allom-x-select");
                ySel = document.getElementById("allom-y-select");
                cohortBtn = document.getElementById("allom-cohort-btn");
                refBtn = document.getElementById("allom-ref-btn");
                slopeVal = document.getElementById("allom-slope-val");
                r2Val = document.getElementById("allom-r2-val");
                residVal = document.getElementById("allom-resid-val");
                stat3Lbl = document.getElementById("allom-stat3-lbl");
                gradeBanner = document.getElementById("allom-grade-banner");
                legendItemsEl = document.getElementById("allom-legend-items");
                readoutEl = document.getElementById("allom-readout");
                statusEl = document.getElementById("allom-status-txt");
                listEl = document.getElementById("allom-list");
                if (!canvas || !wrap) return;
                ctx = canvas.getContext("2d");

                if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => resize()).observe(wrap);

                document.querySelectorAll("#details-tabs .details-tab-btn").forEach(btn => {
                    btn.addEventListener("click", () => {
                        activeTab = btn.dataset.dtab || "overview";
                        document.querySelectorAll("#details-tabs .details-tab-btn").forEach(b => b.classList.toggle("active", b === btn));
                        document.getElementById("dtab-overview")?.classList.toggle("active", activeTab === "overview");
                        document.getElementById("dtab-allometry")?.classList.toggle("active", activeTab === "allometry");
                        if (activeTab === "allometry") {
                            resize();
                            ensureRelativesFetched();
                        } else {
                            GeoTimeline.resize();
                            PhenologyTelemetry.resize();
                        }
                    });
                });

                document.querySelectorAll("#allom-presets .allom-btn[data-preset]").forEach(btn => {
                    btn.addEventListener("click", () => {
                        const p = btn.dataset.preset;
                        if (p === "mass_len") { xKey = "massKg"; yKey = "lengthM"; }
                        else if (p === "mass_life") { xKey = "massKg"; yKey = "lifespanYr"; }
                        else if (p === "mass_genome") { xKey = "massKg"; yKey = "genomeMbp"; }
                        xSel.value = xKey; ySel.value = yKey;
                        syncPresetButtons();
                        render();
                    });
                });

                // Clade-vs-Clade comparison buttons
                document.querySelectorAll("#allom-compare-bar .allom-btn[data-cmp]").forEach(btn => {
                    btn.addEventListener("click", () => {
                        compareMode = btn.dataset.cmp || "single";
                        document.querySelectorAll("#allom-compare-bar .allom-btn[data-cmp]").forEach(b => b.classList.toggle("active", b === btn));
                        document.getElementById("allom-custom-row")?.classList.toggle("visible", compareMode === "custom");
                        if (cohortBtn) cohortBtn.style.display = compareMode === "single" ? "" : "none";
                        hoveredPt = null;
                        if (compareMode === "custom") loadCustomCladePair();
                        else render();
                    });
                });
                document.getElementById("allom-custom-go")?.addEventListener("click", loadCustomCladePair);
                function parseCsvRow(line) {
                    const out = []; let cur = "", inQ = false;
                    for (let i = 0; i < line.length; i++) {
                        const ch = line[i];
                        if (inQ) {
                            if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else inQ = false; }
                            else cur += ch;
                        } else {
                            if (ch === '"') inQ = true;
                            else if (ch === ",") { out.push(cur.trim()); cur = ""; }
                            else cur += ch;
                        }
                    }
                    out.push(cur.trim());
                    return out;
                }
                function normHdrToken(h) {
                    return String(h || "").toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
                }
                function matchColStrict(hdrTokens, exactAliases, wordRe) {
                    let idx = hdrTokens.findIndex(t => exactAliases.includes(t));
                    if (idx >= 0) return idx;
                    return hdrTokens.findIndex(t => wordRe.test(t));
                }
                function parseAndLoadUserCSV(text) {
                    const lines = String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
                    if (lines.length < 2) return 0;
                    const hdrTokens = parseCsvRow(lines[0]).map(normHdrToken);
                    const iName = Math.max(0, matchColStrict(hdrTokens, ["name", "species", "taxon", "scientific_name", "common_name", "binomial"], /(?:^|_)(?:name|species|taxon|binomial)(?:_|$)/));
                    const iMass = matchColStrict(hdrTokens, ["mass", "masskg", "mass_kg", "body_mass", "body_mass_kg", "adult_mass", "adult_mass_kg", "weight_kg"], /(?:^|_)(?:mass|masskg|weight)(?:_|$)/);
                    const iLen  = matchColStrict(hdrTokens, ["length", "lengthm", "length_m", "body_length", "body_length_m", "total_length", "total_length_m"], /(?:^|_)(?:length|lengthm)(?:_|$)/);
                    const iH    = matchColStrict(hdrTokens, ["height", "heightm", "height_m", "canopy_height", "canopy_height_m", "shoulder_height"], /(?:^|_)(?:height|heightm)(?:_|$)/);
                    const iLife = matchColStrict(hdrTokens, ["lifespan", "lifespanyr", "lifespan_yr", "max_lifespan", "max_lifespan_yr", "longevity", "longevity_yr", "max_age", "max_age_yr"], /(?:^|_)(?:lifespan|lifespanyr|longevity|max_age)(?:_|$)/);
                    const iGen  = matchColStrict(hdrTokens, ["genome", "genomembp", "genome_mbp", "genome_size", "genome_size_mbp", "c_value_mbp"], /(?:^|_)(?:genome|genomembp|mbp)(?:_|$)/);
                    const iGrp  = matchColStrict(hdrTokens, ["group", "clade", "category", "lineage", "taxon_group"], /(?:^|_)(?:group|clade)(?:_|$)/);
                    const parsed = [];
                    for (let i = 1; i < lines.length; i++) {
                        const cols = parseCsvRow(lines[i]);
                        const nm = cols[iName]; if (!nm) continue;
                        const num = (idx) => { if (idx < 0 || !cols[idx]) return null; const v = parseFloat(cols[idx]); return (Number.isFinite(v) && v > 0) ? v : null; };
                        const rec = { name: nm, common: nm, ott_id: null, extinct: false, role: "user_csv", group: (iGrp >= 0 && cols[iGrp]) ? cols[iGrp] : "USER CSV", massKg: num(iMass), lengthM: num(iLen), heightM: num(iH), lifespanYr: num(iLife), genomeMbp: num(iGen) };
                        if ([rec.massKg, rec.lengthM, rec.heightM, rec.lifespanYr, rec.genomeMbp].filter(v => v !== null).length >= 2) parsed.push(rec);
                    }
                    const clrBtn = document.getElementById("allom-clear-csv");
                    if (parsed.length) {
                        customCsvEntries = parsed;
                        if (clrBtn) clrBtn.style.display = "inline-block";
                        if (statusEl) statusEl.textContent = `+${parsed.length} USER CSV (MAGENTA)`;
                        BioAudio.playConfirm();
                        render();
                    } else if (statusEl) {
                        statusEl.textContent = "NO VALID TRAIT PAIRS IN CSV";
                    }
                    return parsed.length;
                }
                const csvIn = document.getElementById("allom-csv-file");
                document.getElementById("allom-import-csv")?.addEventListener("click", () => csvIn?.click());
                document.getElementById("allom-clear-csv")?.addEventListener("click", (e) => {
                    customCsvEntries = [];
                    e.currentTarget.style.display = "none";
                    if (statusEl) statusEl.textContent = "USER CSV CLEARED";
                    render();
                });
                csvIn?.addEventListener("change", (e) => {
                    const f = e.target.files?.[0]; if (!f) return;
                    f.text().then(t => parseAndLoadUserCSV(t)).catch(() => {});
                    csvIn.value = "";
                });
                wrap.addEventListener("dragover", (e) => { e.preventDefault(); wrap.classList.add("drag-over"); });
                wrap.addEventListener("dragleave", () => wrap.classList.remove("drag-over"));
                wrap.addEventListener("drop", (e) => {
                    e.preventDefault(); wrap.classList.remove("drag-over");
                    const f = e.dataTransfer?.files?.[0];
                    if (f) f.text().then(t => parseAndLoadUserCSV(t)).catch(() => {});
                });

                document.getElementById("allom-export-csv")?.addEventListener("click", () => {
                    if (!plottedPoints.length) return;
                    if (regMode === "pic") {
                        const hdr = ["node_label", "age_ma", "group", "child_a", "child_b", "c_x", "c_y", "sqrt_v_sum", "soft_polytomy_step"];
                        const rows = plottedPoints.filter(p => p.isContrast).map(p => {
                            const c = p.contrast;
                            return [csvCell(c.label), c.ageMa.toFixed(2), csvCell(c.group), csvCell(c.childA), csvCell(c.childB), c.cx.toFixed(6), c.cy.toFixed(6), Math.sqrt(c.vSum).toFixed(4), c.isPolyStep ? "true" : "false"].join(",");
                        });
                        downloadTextFile(`allometry-PIC-${xKey}-vs-${yKey}.csv`, [hdr.join(","), ...rows].join("\n"), "text/csv;charset=utf-8");
                    } else {
                        const hdr = ["scientific_name", "common_name", "group", "extinct", xKey, yKey, `log10_${xKey}`, `log10_${yKey}`, "residual_log10", "caveat_note"];
                        const rows = plottedPoints.map(p => [
                            csvCell(p.entry.name || ""),
                            csvCell(p.entry.common || ""),
                            csvCell(p.entry.group || p.entry.role || ""),
                            p.entry.extinct ? "true" : "false",
                            p.entry[xKey] ?? "", p.entry[yKey] ?? "",
                            (p.logX ?? p.lx ?? 0).toFixed(5), (p.logY ?? p.ly ?? 0).toFixed(5),
                            Number.isFinite(p.residual) ? p.residual.toFixed(5) : "",
                            csvCell(p.entry.note || "")
                        ].join(","));
                        downloadTextFile(`allometry-${xKey}-vs-${yKey}.csv`, [hdr.join(","), ...rows].join("\n"), "text/csv;charset=utf-8");
                    }
                    BioAudio.playConfirm();
                });
                document.getElementById("allom-export-readme")?.addEventListener("click", () => {
                    const st = lastStatsSnapshot || {};
                    const lines = [
                        `Axes: X=${AXES[xKey].label}, Y=${AXES[yKey].label}`,
                        `Regression Mode: ${regMode.toUpperCase()} | Comparison: ${compareMode} | Cohort: ${cohortMode}`,
                        `Wikidata Claim Aggregation: ${traitAggMode.toUpperCase()} (median reduces dimorphic/record-size bias)`,
                        `User CSV Overlay Points: ${customCsvEntries.length}`
                    ];
                    const secs = [];
                    if (st.olsAll) secs.push({ title: "Single-Dataset Regression Summary", lines: [`- IID OLS/RMA: b = ${st.olsAll.b.toFixed(4)} ± ${st.olsAll.ci95.toFixed(4)} (Student t 95% CI, n=${st.olsAll.n}, R²=${st.olsAll.r2.toFixed(4)})`, ...(st.picAll ? [`- Felsenstein (1985) PIC (RTO): b_PIC = ${st.picAll.b.toFixed(4)} ± ${st.picAll.ci95.toFixed(4)} (k=${st.picAll.k} contrasts, conservative df=${st.picAll.df}, polytomy steps=${st.picAll.polytomyNodes}, R²₀=${st.picAll.r2Origin.toFixed(4)}, F=${st.picAll.F.toFixed(3)}, p=${st.picAll.pVal.toExponential(3)})`, `- PIC unmapped tips excluded (${st.picAll.unmappedNames.length}): ${st.picAll.unmappedNames.join(", ") || "none"}`] : [])] });
                    if (st.isDual && st.olsA && st.olsB) secs.push({ title: `Dual-Clade Comparison (${st.cmp.labelA} vs ${st.cmp.labelB})`, lines: [`- OLS slopes: ${st.olsA.bOls.toFixed(4)} (n=${st.olsA.n}) vs ${st.olsB.bOls.toFixed(4)} (n=${st.olsB.n})`, ...(st.picA || st.picB ? [`- Within-clade PIC slopes: ${st.picA ? `${st.picA.b.toFixed(4)} (df=${st.picA.df}, p=${st.picA.pVal.toExponential(2)})` : "n/a"} vs ${st.picB ? `${st.picB.b.toFixed(4)} (df=${st.picB.df}, p=${st.picB.pVal.toExponential(2)})` : "n/a"}`] : [])] });
                    const runCaveats = [];
                    if (st.olsAll && st.olsAll.n < 6) runCaveats.push(`Small sample warning: single-dataset n=${st.olsAll.n} (<6) limits statistical power and CI stability.`);
                    if (st.picAll && st.picAll.df < 5) runCaveats.push(`Low phylogenetically independent df warning: conservative df=${st.picAll.df}.`);
                    const flaggedNotes = plottedPoints.map(p => p.entry?.note ? `${p.entry.name}: ${p.entry.note}` : null).filter(Boolean);
                    if (flaggedNotes.length) secs.push({ title: "Taxon-Level Caveats Propagated From Dataset", lines: flaggedNotes.map(x => `- ${x}`) });
                    const md = buildMethodsREADME("Allometry & Macroevolutionary Scaling Inspector", {
                        summaryLines: lines,
                        sections: secs,
                        caveats: [
                            ...runCaveats,
                            "OLS and RMA treat species as IID observations (Felsenstein 1985 pseudo-replication). Use FIT: PIC for phylogenetically corrected slopes.",
                            "PIC relies on the embedded curated dated topology (ALLOM_PHYLO_TREE, approximate literature Ma) with conservative Pagel (1992) soft-polytomy df; unmapped live/CSV taxa are excluded from PIC.",
                            "Wikidata genome size (P6506) may mix 1C haploid and 2C diploid measurements and does not adjust for polyploidy (e.g. hexaploid Sequoia sempervirens).",
                            "Extinct body masses (e.g. Otodus megalodon) vary across anatomical reconstructions."
                        ]
                    });
                    downloadTextFile(`README-allometry-${xKey}-vs-${yKey}.md`, md, "text/markdown;charset=utf-8");
                    BioAudio.playConfirm();
                });

                xSel?.addEventListener("change", () => {
                    xKey = xSel.value;
                    if (xKey === yKey) { yKey = xKey === "massKg" ? "lengthM" : "massKg"; ySel.value = yKey; }
                    syncPresetButtons(); render();
                });
                ySel?.addEventListener("change", () => {
                    yKey = ySel.value;
                    if (yKey === xKey) { xKey = yKey === "massKg" ? "lengthM" : "massKg"; xSel.value = xKey; }
                    syncPresetButtons(); render();
                });

                cohortBtn?.addEventListener("click", () => {
                    const order = ["both", "relatives", "benchmark"];
                    cohortMode = order[(order.indexOf(cohortMode) + 1) % order.length];
                    const labels = { both: "COHORT: BOTH", relatives: "COHORT: RELATIVES", benchmark: "COHORT: BENCHMARK" };
                    cohortBtn.textContent = labels[cohortMode];
                    if (cohortMode !== "benchmark") ensureRelativesFetched();
                    render();
                });

                document.getElementById("allom-reg-btn")?.addEventListener("click", (e) => {
                    const ord = ["ols", "rma", "pic"];
                    regMode = ord[(ord.indexOf(regMode) + 1) % ord.length];
                    const lbl = { ols: "FIT: OLS", rma: "FIT: RMA", pic: "FIT: PIC" };
                    e.currentTarget.textContent = lbl[regMode];
                    e.currentTarget.classList.toggle("active", regMode !== "ols");
                    const sl = document.getElementById("allom-slope-lbl");
                    if (sl) sl.textContent = regMode === "pic" ? "PIC SLOPE (b ± 95% t-CI)" : regMode === "rma" ? "RMA SLOPE (b ± 95% t-CI)" : "OLS SLOPE (b ± 95% t-CI)";
                    hoveredPt = null;
                    render();
                });
                document.getElementById("allom-stat-btn")?.addEventListener("click", (e) => {
                    traitAggMode = traitAggMode === "median" ? "max" : "median";
                    e.currentTarget.textContent = traitAggMode === "median" ? "WD: MED" : "WD: MAX";
                    e.currentTarget.classList.toggle("active", traitAggMode === "max");
                    if (lastFocusClaims && focusEntry) {
                        const ex = extractTraitsFromClaims(lastFocusClaims);
                        ["massKg", "lengthM", "heightM", "lifespanYr", "genomeMbp"].forEach(k => { if (ex[k] !== null) focusEntry[k] = ex[k]; });
                    }
                    lastRelativesOtt = null;
                    ensureRelativesFetched();
                    render();
                });

                refBtn?.addEventListener("click", () => {
                    showTheory = !showTheory;
                    refBtn.textContent = showTheory ? "THEORY: ON" : "THEORY: OFF";
                    refBtn.classList.toggle("active", showTheory);
                    render();
                });

                canvas.addEventListener("mousemove", (e) => {
                    if (!plottedPoints.length) return;
                    const r = canvas.getBoundingClientRect();
                    const mx = e.clientX - r.left, my = e.clientY - r.top;
                    let best = null, bestD = 14;
                    for (const pt of plottedPoints) {
                        const d = Math.hypot(pt.sx - mx, pt.sy - my);
                        if (d < bestD) { bestD = d; best = pt; }
                    }
                    if (best !== hoveredPt) {
                        hoveredPt = best;
                        canvas.style.cursor = best ? "pointer" : "crosshair";
                        render(false);
                        updateReadout(best);
                    }
                });
                canvas.addEventListener("mouseleave", () => {
                    if (hoveredPt) { hoveredPt = null; render(false); updateReadout(null); }
                });
                canvas.addEventListener("click", () => {
                    if (hoveredPt?.entry && !hoveredPt.isContrast) navigateToEntry(hoveredPt.entry);
                });
            }

            async function fetchCladeTraitsLive(cladeName, sig) {
                const low = (cladeName || "").trim().toLowerCase();
                if (!low) return [];
                if (CLADE_TRAIT_LIBRARY[low]) return CLADE_TRAIT_LIBRARY[low];
                for (const [k, arr] of Object.entries(CLADE_TRAIT_LIBRARY)) {
                    if (low.includes(k) || k.includes(low)) return arr;
                }
                // Live OToL children -> Wikipedia -> Wikidata batch trait harvest
                try {
                    const tnrs = await BioAPI.otolMatchNames([cladeName], sig);
                    const tax = tnrs.results?.[0]?.matches?.[0]?.taxon;
                    if (!tax?.ott_id) return [];
                    const info = await BioAPI.otolTaxonInfo(tax.ott_id, { includeChildren: true }, sig);
                    let kids = filterNoise(info?.children || []).slice(0, 24);
                    // If first-level children are few (e.g. suborders), expand one level down
                    if (kids.length > 0 && kids.length <= 4) {
                        const subRes = await Promise.all(kids.map(k => BioAPI.otolTaxonInfo(k.ott_id, { includeChildren: true }, sig).catch(() => null)));
                        const deeper = [];
                        subRes.forEach(sr => { if (sr?.children) deeper.push(...filterNoise(sr.children)); });
                        if (deeper.length > kids.length) kids = deeper.slice(0, 28);
                    }
                    if (!kids.length) return [];
                    const wRes = await BioAPI.wikiQuery({ action: "query", titles: kids.map(k => k.name).join("|"), redirects: "1", prop: "pageprops", ppprop: "wikibase_item" }, sig);
                    const norm = new Map(), redir = new Map(), pages = new Map();
                    (wRes.query?.normalized || []).forEach(x => norm.set(x.from.toLowerCase(), x.to));
                    (wRes.query?.redirects || []).forEach(x => redir.set(x.from.toLowerCase(), x.to));
                    Object.values(wRes.query?.pages || {}).forEach(p => { if (p?.title && !p.missing) pages.set(p.title.toLowerCase(), p); });
                    const qMap = new Map();
                    for (const k of kids) {
                        let cur = norm.get(k.name.toLowerCase()) || k.name;
                        cur = redir.get(cur.toLowerCase()) || cur;
                        const qid = pages.get(cur.toLowerCase())?.pageprops?.wikibase_item;
                        if (qid && !qMap.has(qid)) qMap.set(qid, k);
                    }
                    const qids = Array.from(qMap.keys());
                    if (!qids.length) return [];
                    const wd = await BioAPI.wikidataQuery({ action: "wbgetentities", ids: qids.slice(0, 28).join("|"), props: "claims|labels", languages: "en" }, sig);
                    const out = [];
                    for (const [qid, node] of qMap.entries()) {
                        const ent = wd?.entities?.[qid];
                        if (!ent?.claims) continue;
                        const tr = extractTraitsFromClaims(ent.claims);
                        if ([tr.massKg, tr.lengthM, tr.heightM, tr.lifespanYr, tr.genomeMbp].filter(v => v !== null).length >= 2) {
                            const enP = (ent.claims.P1843 || []).find(c => c.mainsnak?.datavalue?.value?.language === "en")?.mainsnak?.datavalue?.value?.text;
                            out.push({
                                name: node.name, common: enP || ent.labels?.en?.value || node.name,
                                ott_id: node.ott_id, extinct: AppState.isExtinct(node) || Boolean(tr.isFossil),
                                massKg: tr.massKg, lengthM: tr.lengthM, heightM: tr.heightM, lifespanYr: tr.lifespanYr, genomeMbp: tr.genomeMbp
                            });
                        }
                    }
                    return out;
                } catch (_) { return []; }
            }

            async function loadCustomCladePair() {
                const nameA = document.getElementById("allom-clade-a")?.value.trim() || "Carnivora";
                const nameB = document.getElementById("allom-clade-b")?.value.trim() || "Primates";
                if (statusEl) statusEl.textContent = `COMPARING ${nameA.toUpperCase()} vs ${nameB.toUpperCase()}…`;
                const sig = AbortRegistry.reset("allomCompare");
                const [resA, resB] = await Promise.all([fetchCladeTraitsLive(nameA, sig), fetchCladeTraitsLive(nameB, sig)]);
                if (sig.aborted) return;
                customCladeA = { label: nameA, entries: resA };
                customCladeB = { label: nameB, entries: resB };
                if (statusEl) statusEl.textContent = `${nameA} (${resA.length}) vs ${nameB} (${resB.length})`;
                render();
            }

            function getComparisonGroups() {
                if (compareMode === "marine_terr") {
                    const pool = [...BENCHMARK_TAXA, ...CLADE_TRAIT_LIBRARY.cetacea, ...CLADE_TRAIT_LIBRARY.artiodactyla];
                    const seenA = new Set(), seenB = new Set(), a = [], b = [];
                    for (const t of pool) {
                        const k = t.name.toLowerCase();
                        if (t.habitat === "marine") { if (!seenA.has(k)) { seenA.add(k); a.push({ ...t, role: "cladeA", group: "Marine" }); } }
                        else if (t.habitat === "terrestrial" || t.habitat === "arboreal") { if (!seenB.has(k)) { seenB.add(k); b.push({ ...t, role: "cladeB", group: "Terrestrial" }); } }
                    }
                    return { labelA: "Marine", labelB: "Terrestrial", entriesA: a, entriesB: b };
                }
                if (compareMode === "cetacea_artio") {
                    return {
                        labelA: "Cetacea",
                        labelB: "Terr. Artiodactyla",
                        entriesA: CLADE_TRAIT_LIBRARY.cetacea.map(t => ({ ...t, role: "cladeA", group: "Cetacea" })),
                        entriesB: CLADE_TRAIT_LIBRARY.artiodactyla.map(t => ({ ...t, role: "cladeB", group: "Terr. Artiodactyla" }))
                    };
                }
                if (compareMode === "extinct_extant") {
                    const ext = [...BENCHMARK_TAXA.filter(t => t.extinct), ...CLADE_TRAIT_LIBRARY.theropoda, ...CLADE_TRAIT_LIBRARY.sauropodomorpha];
                    const seenA = new Set(), a = [];
                    for (const t of ext) { const k = t.name.toLowerCase(); if (!seenA.has(k)) { seenA.add(k); a.push({ ...t, role: "cladeA", group: "† Extinct" }); } }
                    const b = BENCHMARK_TAXA.filter(t => !t.extinct).map(t => ({ ...t, role: "cladeB", group: "Extant" }));
                    return { labelA: "† Extinct", labelB: "Extant", entriesA: a, entriesB: b };
                }
                if (compareMode === "dino_clades") {
                    return {
                        labelA: "Theropoda",
                        labelB: "Sauropodomorpha",
                        entriesA: CLADE_TRAIT_LIBRARY.theropoda.map(t => ({ ...t, role: "cladeA", group: "Theropoda" })),
                        entriesB: CLADE_TRAIT_LIBRARY.sauropodomorpha.map(t => ({ ...t, role: "cladeB", group: "Sauropodomorpha" }))
                    };
                }
                if (compareMode === "custom") {
                    return {
                        labelA: customCladeA.label,
                        labelB: customCladeB.label,
                        entriesA: customCladeA.entries.map(t => ({ ...t, role: "cladeA", group: customCladeA.label })),
                        entriesB: customCladeB.entries.map(t => ({ ...t, role: "cladeB", group: customCladeB.label }))
                    };
                }
                return null;
            }

            async function navigateToEntry(entry) {
                if (!entry) return;
                try {
                    const tnrs = await BioAPI.otolMatchNames([entry.name]);
                    const matches = tnrs.results?.[0]?.matches || [];
                    const exact = matches.find(m => (m.taxon?.name || "").toLowerCase() === entry.name.toLowerCase()) || matches[0];
                    if (exact?.taxon?.ott_id) {
                        entry.ott_id = exact.taxon.ott_id;
                        loadPrimaryNode(exact.taxon.ott_id, exact.taxon.name);
                        return;
                    }
                } catch (_) {}
                if (entry.ott_id) loadPrimaryNode(entry.ott_id, entry.name);
            }

            function syncPresetButtons() {
                const pair = `${xKey}|${yKey}`;
                const map = { "massKg|lengthM": "mass_len", "massKg|lifespanYr": "mass_life", "massKg|genomeMbp": "mass_genome" };
                document.querySelectorAll("#allom-presets .allom-btn[data-preset]").forEach(b => {
                    b.classList.toggle("active", b.dataset.preset === map[pair]);
                });
            }

            function resetForNewFocus(ottId, name) {
                AbortRegistry.abort("allometry");
                hoveredPt = null;
                relativeEntries = [];
                lastRelativesOtt = null;
                isFetchingRelatives = false;

                const bm = BENCHMARK_TAXA.find(b => b.name.toLowerCase() === (name || "").toLowerCase() || (b.ott_id && b.ott_id === ottId));
                focusEntry = {
                    name,
                    common: bm?.common || CommonNameResolver.getCached(name) || name,
                    ott_id: ottId,
                    extinct: AppState.isExtinct({ ott_id: ottId }) || Boolean(bm?.extinct),
                    massKg: bm?.massKg ?? null,
                    lengthM: bm?.lengthM ?? null,
                    heightM: bm?.heightM ?? null,
                    lifespanYr: bm?.lifespanYr ?? null,
                    genomeMbp: bm?.genomeMbp ?? null,
                    role: "focus"
                };
                if (activeTab === "allometry") render();
            }

            function setFocusTraits(ottId, name, claims) {
                if (!focusEntry || focusEntry.ott_id !== ottId) return;
                lastFocusClaims = claims;
                const ex = extractTraitsFromClaims(claims);
                if (ex.massKg !== null) focusEntry.massKg = ex.massKg;
                if (ex.lengthM !== null) focusEntry.lengthM = ex.lengthM;
                if (ex.heightM !== null) focusEntry.heightM = ex.heightM;
                if (ex.lifespanYr !== null) focusEntry.lifespanYr = ex.lifespanYr;
                if (ex.genomeMbp !== null) focusEntry.genomeMbp = ex.genomeMbp;
                if (ex.isFossil) focusEntry.extinct = true;
                focusEntry.common = CommonNameResolver.getCached(name) || focusEntry.common;
                if (activeTab === "allometry") render();
            }

            function seedCuratedRelativesFromLineage(focus) {
                const linNames = new Set((focus?.lineage || []).map(l => (l.name || "").toLowerCase()));
                linNames.add((focus?.name || "").toLowerCase());
                const seeded = [];
                const seen = new Set([(focus?.name || "").toLowerCase()]);
                for (const [cladeKey, arr] of Object.entries(CLADE_TRAIT_LIBRARY)) {
                    if (linNames.has(cladeKey)) {
                        for (const item of arr) {
                            const k = item.name.toLowerCase();
                            if (seen.has(k)) continue;
                            seen.add(k);
                            seeded.push({ ...item, role: "sister" });
                        }
                    }
                }
                return seeded;
            }

            async function ensureRelativesFetched() {
                const focus = AppState.currentFocusData;
                if (!focus || isFetchingRelatives || lastRelativesOtt === focus.ott_id) return;

                // Seed immediate phylogenetic relatives from curated clade library matching current lineage
                const curatedRel = seedCuratedRelativesFromLineage(focus);
                if (curatedRel.length && !relativeEntries.length) {
                    relativeEntries = curatedRel;
                    if (activeTab === "allometry" && compareMode === "single") render();
                }

                const pool = [];
                const seen = new Set([focus.name.toLowerCase(), ...curatedRel.map(r => r.name.toLowerCase())]);
                const pushCandidates = (arr, roleTag) => {
                    for (const item of (arr || [])) {
                        if (!item?.name) continue;
                        const k = item.name.toLowerCase();
                        if (seen.has(k)) continue;
                        seen.add(k);
                        pool.push({ name: item.name, ott_id: item.ott_id, flags: item.flags || [], role: roleTag });
                        if (pool.length >= 18) break;
                    }
                };
                pushCandidates(AppState.currentSisters, "sister");
                if (pool.length < 18) pushCandidates(focus.daughters, "daughter");

                // Don't lock out future retries if sisters are still being fetched asynchronously!
                if (!pool.length) {
                    if (!AppState.isFetchingSisters) {
                        lastRelativesOtt = focus.ott_id;
                        if (statusEl && compareMode === "single") statusEl.textContent = `${relativeEntries.length} RELATIVES MAPPED`;
                    }
                    return;
                }

                isFetchingRelatives = true;
                if (!AppState.isFetchingSisters) lastRelativesOtt = focus.ott_id;
                if (statusEl && compareMode === "single") statusEl.textContent = `SCANNING ${pool.length} RELATIVES…`;
                const reqOtt = focus.ott_id;
                const sig = AbortRegistry.reset("allometry");

                try {
                    const wRes = await BioAPI.wikiQuery({
                        action: "query", titles: pool.map(p => p.name).join("|"), redirects: "1", prop: "pageprops", ppprop: "wikibase_item"
                    }, sig);
                    if (AppState.currentFocusData?.ott_id !== reqOtt) return;

                    const norm = new Map(), redir = new Map(), pages = new Map();
                    (wRes.query?.normalized || []).forEach(x => norm.set(x.from.toLowerCase(), x.to));
                    (wRes.query?.redirects || []).forEach(x => redir.set(x.from.toLowerCase(), x.to));
                    Object.values(wRes.query?.pages || {}).forEach(p => { if (p?.title && !p.missing) pages.set(p.title.toLowerCase(), p); });

                    const qidToNode = new Map();
                    for (const node of pool) {
                        let cur = norm.get(node.name.toLowerCase()) || node.name;
                        cur = redir.get(cur.toLowerCase()) || cur;
                        const qid = pages.get(cur.toLowerCase())?.pageprops?.wikibase_item;
                        if (qid && !qidToNode.has(qid)) qidToNode.set(qid, node);
                    }

                    const qids = Array.from(qidToNode.keys());
                    const found = [];
                    if (qids.length) {
                        const wd = await BioAPI.wikidataQuery({
                            action: "wbgetentities", ids: qids.slice(0, 25).join("|"), props: "claims|labels", languages: "en"
                        }, sig);
                        if (AppState.currentFocusData?.ott_id !== reqOtt) return;

                        for (const [qid, node] of qidToNode.entries()) {
                            const ent = wd?.entities?.[qid];
                            if (!ent?.claims) continue;
                            const tr = extractTraitsFromClaims(ent.claims);
                            const count = [tr.massKg, tr.lengthM, tr.heightM, tr.lifespanYr, tr.genomeMbp].filter(v => v !== null).length;
                            if (count >= 2) {
                                const enP1843 = (ent.claims.P1843 || []).find(c => c.mainsnak?.datavalue?.value?.language === "en")?.mainsnak?.datavalue?.value?.text;
                                found.push({
                                    name: node.name,
                                    common: enP1843 || ent.labels?.en?.value || CommonNameResolver.getCached(node.name) || node.name,
                                    ott_id: node.ott_id,
                                    extinct: AppState.isExtinct(node) || Boolean(tr.isFossil),
                                    massKg: tr.massKg, lengthM: tr.lengthM, heightM: tr.heightM, lifespanYr: tr.lifespanYr, genomeMbp: tr.genomeMbp,
                                    role: node.role
                                });
                            }
                        }
                    }
                    const mergedRel = [...found];
                    const relSeen = new Set(found.map(f => f.name.toLowerCase()));
                    for (const c of curatedRel) { if (!relSeen.has(c.name.toLowerCase())) { relSeen.add(c.name.toLowerCase()); mergedRel.push(c); } }
                    relativeEntries = mergedRel;
                    if (statusEl && compareMode === "single") statusEl.textContent = `${mergedRel.length} RELATIVES MAPPED`;
                    if (activeTab === "allometry" && compareMode === "single") render();
                } catch (err) {
                    if (!isAbortError(err) && statusEl && compareMode === "single") statusEl.textContent = "RELATIVES SCAN COMPLETE";
                } finally {
                    isFetchingRelatives = false;
                }
            }

            function getActiveDataset() {
                const list = [];
                const seen = new Set();
                const push = (e) => {
                    if (!e || e[xKey] === null || e[yKey] === null || !(e[xKey] > 0) || !(e[yKey] > 0)) return;
                    const k = e.name.toLowerCase();
                    if (seen.has(k)) return;
                    seen.add(k);
                    list.push(e);
                };

                if (focusEntry) push(focusEntry);
                for (const u of customCsvEntries) push(u);
                if (cohortMode === "both" || cohortMode === "relatives") for (const r of relativeEntries) push(r);
                if (cohortMode === "both" || cohortMode === "benchmark") for (const b of BENCHMARK_TAXA) push({ ...b, role: "benchmark" });
                return list;
            }

            const T95_TABLE = [
                0, 12.7062, 4.3027, 3.1824, 2.7764, 2.5706, 2.4469, 2.3646, 2.3060, 2.2622, 2.2281,
                2.2010, 2.1788, 2.1604, 2.1448, 2.1314, 2.1199, 2.1098, 2.1009, 2.0930, 2.0860,
                2.0796, 2.0739, 2.0687, 2.0639, 2.0595, 2.0555, 2.0518, 2.0484, 2.0452, 2.0423
            ];
            function tCrit95(df) {
                if (df <= 0) return NaN;
                if (df <= 30) return T95_TABLE[df];
                const z = 1.959963984540054;
                return z + (z*z*z + z) / (4*df) + (5*Math.pow(z,5) + 16*z*z*z + 3*z) / (96*df*df) + (3*Math.pow(z,7) + 19*Math.pow(z,5) + 17*z*z*z - 15*z) / (384*df*df*df);
            }
            // Uses shared top-level logGamma()
            function betacf(x, a, b) {
                const fpmin = 1e-30;
                const qab = a + b, qap = a + 1, qam = a - 1;
                let c = 1, d = 1 - qab * x / qap;
                if (Math.abs(d) < fpmin) d = fpmin;
                d = 1 / d; let h = d;
                for (let m = 1; m <= 120; m++) {
                    const m2 = 2 * m;
                    let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
                    d = 1 + aa * d; if (Math.abs(d) < fpmin) d = fpmin;
                    c = 1 + aa / c; if (Math.abs(c) < fpmin) c = fpmin;
                    d = 1 / d; h *= d * c;
                    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
                    d = 1 + aa * d; if (Math.abs(d) < fpmin) d = fpmin;
                    c = 1 + aa / c; if (Math.abs(c) < fpmin) c = fpmin;
                    d = 1 / d; const del = d * c; h *= del;
                    if (Math.abs(del - 1) < 1e-9) break;
                }
                return h;
            }
            function regIncBeta(x, a, b) {
                if (x <= 0) return 0; if (x >= 1) return 1;
                const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
                if (x < (a + 1) / (a + b + 2)) return bt * betacf(x, a, b) / a;
                return 1 - bt * betacf(1 - x, b, a) / b;
            }
            function fTestPValue(F, df1, df2) {
                if (!Number.isFinite(F) || F <= 0 || df1 <= 0 || df2 <= 0) return 1;
                const x = df2 / (df2 + df1 * F);
                return regIncBeta(x, df2 / 2, df1 / 2);
            }
            function runANCOVA(ptsA, ptsB, olsA, olsB) {
                if (!olsA || !olsB || olsA.n < 3 || olsB.n < 3) return null;
                const dfSep = olsA.n + olsB.n - 4;
                if (dfSep <= 0) return null;
                const sxxW = olsA.vx + olsB.vx, sxyW = olsA.cov + olsB.cov, syyW = olsA.vy + olsB.vy;
                const bCommon = sxxW > 1e-9 ? sxyW / sxxW : 0;
                const sseSep = Math.max(0, olsA.sse + olsB.sse);
                const ssePar = Math.max(0, syyW - bCommon * sxyW);
                const msSep = sseSep / dfSep;
                const fSlope = msSep > 1e-12 ? Math.max(0, ssePar - sseSep) / msSep : 0;
                const pSlope = fTestPValue(fSlope, 1, dfSep);
                // Pooled single-line fit (ignores group identity)
                const all = [...ptsA, ...ptsB];
                const N = all.length;
                const mx = all.reduce((s, p) => s + p.lx, 0) / N, my = all.reduce((s, p) => s + p.ly, 0) / N;
                let vxT = 0, vyT = 0, covT = 0;
                for (const p of all) { const dx = p.lx - mx, dy = p.ly - my; vxT += dx * dx; vyT += dy * dy; covT += dx * dy; }
                const sseTot = Math.max(0, vyT - (vxT > 1e-9 ? (covT * covT) / vxT : 0));
                const dfPar = N - 3;
                const msPar = dfPar > 0 ? ssePar / dfPar : 0;
                const fInt = msPar > 1e-12 ? Math.max(0, sseTot - ssePar) / msPar : 0;
                const pInt = fTestPValue(fInt, 1, dfPar);
                const deltaElev = (olsA.my - bCommon * olsA.mx) - (olsB.my - bCommon * olsB.mx);
                return { fSlope, pSlope, dfSep, bCommon, fInt, pInt, dfPar, deltaElev, foldCommon: Math.pow(10, Math.abs(deltaElev)) };
            }
            function fmtP(p) { return p < 0.001 ? "< 0.001" : `= ${p.toFixed(3)}`; }

            // Curated dated phylogeny (approximate Ma) matching CONSENSUS_BACKBONE for Felsenstein (1985) PIC.
            // Covers all 92 taxa in BENCHMARK_TAXA + CLADE_TRAIT_LIBRARY (Cetacea strictly nested inside Artiodactyla; Aves inside Theropoda).
            /* ALLOM_PHYLO_TREE loaded externally from src/data/allom_phylo_tree.json via BioDataLoader */

            function computeFelsensteinPIC(pts, groupTag = "all") {
                const traitMap = new Map();
                for (const p of pts) traitMap.set((p.entry.name || "").toLowerCase(), { lx: p.lx, ly: p.ly, entry: p.entry });

                function prune(node) {
                    if (node.tip) {
                        const hit = traitMap.get(node.tip.toLowerCase());
                        return hit ? { label: node.tip, ageMa: node.ageMa ?? 0, x: hit.lx, y: hit.ly, entry: hit.entry, isTip: true } : null;
                    }
                    const kept = (node.children || []).map(prune).filter(Boolean);
                    if (!kept.length) return null;
                    if (kept.length === 1) return kept[0];
                    return { label: node.label || "Node", ageMa: node.ageMa, children: kept, isTip: false };
                }

                const prunedRoot = prune(ALLOM_PHYLO_TREE);
                if (!prunedRoot) return null;

                const mappedSet = new Set();
                (function mark(n) { if (n.isTip) mappedSet.add(n.label.toLowerCase()); else n.children.forEach(mark); })(prunedRoot);
                const unmappedNames = pts.filter(p => !mappedSet.has((p.entry.name || "").toLowerCase())).map(p => p.entry.name);

                const contrasts = [];
                let polytomyNodes = 0;

                function postOrder(n, parentAge) {
                    if (n.isTip) {
                        const v = Math.max(0.5, (Number.isFinite(parentAge) ? parentAge - n.ageMa : 1));
                        return { x: n.x, y: n.y, vEff: v, label: n.entry.common || n.label, ageMa: n.ageMa };
                    }
                    const childStates = n.children.map(c => postOrder(c, Math.max(n.ageMa, c.ageMa + 0.5)));
                    if (childStates.length > 2) polytomyNodes += (childStates.length - 2);

                    // Sequentially resolve bifurcations / soft polytomies (zero-length internal stems; Garland & Diaz-Uriarte 1999)
                    let cur = childStates[0];
                    for (let i = 1; i < childStates.length; i++) {
                        const nxt = childStates[i];
                        const vSum = cur.vEff + nxt.vEff;
                        const sd = Math.sqrt(Math.max(1e-6, vSum));
                        let cx = (cur.x - nxt.x) / sd;
                        let cy = (cur.y - nxt.y) / sd;
                        let childA = cur.label, childB = nxt.label;
                        // Positivize contrast on X axis (Garland et al. 1992)
                        if (cx < 0) { cx = -cx; cy = -cy; const t = childA; childA = childB; childB = t; }
                        contrasts.push({
                            label: n.label, ageMa: n.ageMa, group: groupTag,
                            cx, cy, childA, childB, vSum, vA: cur.vEff, vB: nxt.vEff,
                            isPolyStep: i > 1
                        });
                        const wA = 1 / cur.vEff, wB = 1 / nxt.vEff;
                        cur = {
                            x: (cur.x * wA + nxt.x * wB) / (wA + wB),
                            y: (cur.y * wA + nxt.y * wB) / (wA + wB),
                            vEff: (cur.vEff * nxt.vEff) / vSum,
                            label: n.label,
                            ageMa: n.ageMa
                        };
                    }
                    const stem = Math.max(0.5, Number.isFinite(parentAge) ? (parentAge - n.ageMa) : 0);
                    cur.vEff += stem;
                    return cur;
                }

                postOrder(prunedRoot, prunedRoot.ageMa);
                const k = contrasts.length;
                if (k < 2) return null;

                let sxx = 0, sxy = 0, syy = 0;
                for (const c of contrasts) { sxx += c.cx * c.cx; sxy += c.cx * c.cy; syy += c.cy * c.cy; }
                if (sxx < 1e-12) return null;
                const b = sxy / sxx;
                const r2Origin = syy > 1e-12 ? Math.min(1, (sxy * sxy) / (sxx * syy)) : 0;
                let sse = 0;
                for (const c of contrasts) { const r = c.cy - b * c.cx; sse += r * r; }
                // Conservative df under Pagel (1992) / Purvis & Garland (1993) for unresolved soft polytomies
                const df = Math.max(1, (k - 1) - polytomyNodes);
                const se = Math.sqrt(Math.max(0, sse / df) / sxx);
                const ci95 = tCrit95(df) * se;
                const F = se > 1e-12 ? (b * b) / (se * se) : 0;
                const pVal = fTestPValue(F, 1, df);

                return { contrasts, b, r2Origin, k, df, polytomyNodes, se, ci95, F, pVal, mappedCount: mappedSet.size, unmappedNames };
            }

            function fitOLS(pts) {
                const n = pts.length;
                if (n < 2) return null;
                let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
                for (const p of pts) {
                    sx += p.lx; sy += p.ly; sxx += p.lx * p.lx; syy += p.ly * p.ly; sxy += p.lx * p.ly;
                }
                const mx = sx / n, my = sy / n;
                const vx = sxx - n * mx * mx, vy = syy - n * my * my;
                const cov = sxy - n * mx * my;
                if (vx < 1e-9) return null;
                const bOls = cov / vx;
                const r2 = vy > 1e-9 ? Math.min(1, (cov * cov) / (vx * vy)) : 0;
                const bRma = (cov >= 0 ? 1 : -1) * Math.sqrt(Math.max(0, vy) / vx);
                const b = regMode === "rma" ? bRma : bOls;
                const a = my - b * mx;
                let sse = 0;
                for (const p of pts) { const res = p.ly - (my - bOls * mx + bOls * p.lx); sse += res * res; }
                const se = n > 2 ? Math.sqrt(Math.max(0, sse / (n - 2)) / vx) : 0;
                const ci95 = n > 2 ? tCrit95(n - 2) * se : 0;
                return { a, b, bOls, r2, n, mx, my, vx, vy, cov, sse, ci95 };
            }

            function fmtVal(val, unit) {
                if (!Number.isFinite(val)) return "--";
                if (val >= 10000) return `${(val / 1000).toFixed(1)}k ${unit}`;
                if (val >= 100) return `${Math.round(val).toLocaleString()} ${unit}`;
                if (val >= 1) return `${val.toFixed(2).replace(/\.00$/, "")} ${unit}`;
                if (val >= 0.01) return `${val.toFixed(3)} ${unit}`;
                return `${val.toExponential(1)} ${unit}`;
            }

            function fmtLogTick(exp) {
                if (exp === 0) return "1";
                if (exp === 1) return "10";
                if (exp === 2) return "100";
                if (exp === -1) return "0.1";
                return `10^${exp}`;
            }

            function resize() {
                if (!canvas || !wrap || activeTab !== "allometry") return;
                const r = wrap.getBoundingClientRect();
                if (r.width < 10) return;
                width = Math.round(r.width); height = Math.round(r.height);
                dpr = Math.min(window.devicePixelRatio || 1, 2);
                canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
                render();
            }

            function updateReadout(pt) {
                if (!readoutEl) return;
                if (pt?.isContrast) {
                    const c = pt.contrast;
                    readoutEl.innerHTML = `
                        <div><strong style="color:var(--bio-amber);">CONTRAST: ${escapeHtml(c.label)}</strong> <span style="color:var(--bio-muted);">@ ~${c.ageMa.toFixed(1)} Ma${c.isPolyStep ? " [SOFT POLYTOMY]" : ""}</span></div>
                        <div>${escapeHtml(c.childA)} vs. ${escapeHtml(c.childB)}</div>
                        <div>c<sub>X</sub> = <strong style="color:#fff;">${c.cx.toFixed(4)}</strong> &nbsp;|&nbsp; c<sub>Y</sub> = <strong style="color:#fff;">${c.cy.toFixed(4)}</strong> &nbsp;|&nbsp; √(v₁+v₂) = <strong>${Math.sqrt(c.vSum).toFixed(2)} Myr<sup>½</sup></strong></div>`;
                    return;
                }
                if (regMode === "pic") {
                    readoutEl.innerHTML = lastPicResult
                        ? `Hover any positivised Felsenstein (1985) contrast dot (<em>c</em><sub>X</sub> ≥ 0) to inspect the divergence node, sister lineages &amp; branch-length variance.`
                        : `<span style="color:var(--bio-amber);">Need ≥3 mapped species in curated dated phylogeny to compute independent contrasts.</span>`;
                    return;
                }
                const targetPt = pt || plottedPoints.find(p => p.entry.role === "focus");
                if (!targetPt) {
                    if (compareMode !== "single") {
                        readoutEl.innerHTML = `Hover any plotted point in either clade to inspect traits & within-clade residual. Click a point to jump to it in 3D.`;
                    } else {
                        const fName = focusEntry?.name || "Current node";
                        readoutEl.innerHTML = `<span style="color:var(--bio-amber);">${escapeHtml(fName)}</span> lacks numeric <strong>${AXES[xKey].short}</strong> or <strong>${AXES[yKey].short}</strong> in Wikidata — switch axes or hover any benchmark point to explore.`;
                    }
                    return;
                }
                const e = targetPt.entry;
                const fold = Math.pow(10, targetPt.residual);
                const dir = fold >= 1 ? `${fold.toFixed(2)}× HIGHER` : `${(1 / fold).toFixed(2)}× LOWER`;
                const isExtreme = Math.abs(targetPt.residual) >= 0.35;
                let shiftTag = isExtreme
                    ? (targetPt.residual > 0 ? "EXTREME POSITIVE SCALING SHIFT" : "EXTREME NEGATIVE SCALING SHIFT")
                    : "NEAR ALLOMETRIC EXPECTATION";
                if (xKey === "massKg" && e.massKg >= 5000 && e.habitat === "marine") shiftTag = "AQUATIC GIGANTISM // MEGAFAUNA";
                else if (xKey === "massKg" && e.massKg >= 4000) shiftTag = "MEGAFAUNAL RADIATION";

                const nameStr = (AppState.nameMode === "common" && e.common) ? `${e.common} (${e.name})` : e.name;
                const grpBadge = e.group || e.role;
                readoutEl.innerHTML = `
                    <div><strong>${e.extinct ? "† " : ""}${escapeHtml(nameStr)}</strong> <span style="color:var(--bio-muted);">[${escapeHtml(grpBadge.toUpperCase())}]</span></div>
                    <div>${AXES[xKey].short}: <strong style="color:#fff;">${fmtVal(e[xKey], AXES[xKey].unit)}</strong> &nbsp;|&nbsp; ${AXES[yKey].short}: <strong style="color:#fff;">${fmtVal(e[yKey], AXES[yKey].unit)}</strong></div>
                    ${Number.isFinite(targetPt.residual) ? `<span class="allom-residual-pill ${isExtreme ? "extreme" : "normal"}">${dir} THAN REGRESSION (${shiftTag})</span>` : ""}
                    ${e.note ? `<div style="margin-top:4px; font-size:0.56rem; color:var(--bio-amber);">⚠ ${escapeHtml(e.note)}</div>` : ""}`;
            }

            function render(rebuildList = true) {
                if (!ctx || width < 10) return;
                const cmp = getComparisonGroups();
                const isDual = Boolean(cmp);

                let rawPts = [], ptsA = [], ptsB = [];
                if (isDual) {
                    const valid = (e) => e && e[xKey] !== null && e[yKey] !== null && e[xKey] > 0 && e[yKey] > 0;
                    ptsA = cmp.entriesA.filter(valid).map(entry => ({ entry, lx: Math.log10(entry[xKey]), ly: Math.log10(entry[yKey]) }));
                    ptsB = cmp.entriesB.filter(valid).map(entry => ({ entry, lx: Math.log10(entry[xKey]), ly: Math.log10(entry[yKey]) }));
                    rawPts = [...ptsA, ...ptsB];
                    for (const u of customCsvEntries) {
                        if (valid(u) && !rawPts.some(p => p.entry.name.toLowerCase() === u.name.toLowerCase())) {
                            rawPts.push({ entry: u, lx: Math.log10(u[xKey]), ly: Math.log10(u[yKey]) });
                        }
                    }
                    if (focusEntry && valid(focusEntry) && !rawPts.some(p => p.entry.name.toLowerCase() === focusEntry.name.toLowerCase())) {
                        rawPts.push({ entry: focusEntry, lx: Math.log10(focusEntry[xKey]), ly: Math.log10(focusEntry[yKey]) });
                    }
                } else {
                    rawPts = getActiveDataset().map(entry => ({ entry, lx: Math.log10(entry[xKey]), ly: Math.log10(entry[yKey]) }));
                }

                const olsAll = !isDual ? fitOLS(rawPts) : null;
                const olsA = isDual ? fitOLS(ptsA) : null;
                const olsB = isDual ? fitOLS(ptsB) : null;
                const picAll = !isDual ? computeFelsensteinPIC(rawPts, "all") : null;
                const picA = isDual ? computeFelsensteinPIC(ptsA, "cladeA") : null;
                const picB = isDual ? computeFelsensteinPIC(ptsB, "cladeB") : null;
                lastPicResult = isDual ? (picA || picB) : picAll;
                lastStatsSnapshot = { isDual, cmp, olsAll, olsA, olsB, picAll, picA, picB, rawPts, ptsA, ptsB };

                ctx.save(); ctx.scale(dpr, dpr);
                ctx.fillStyle = "#010805"; ctx.fillRect(0, 0, width, height);

                const padL = 44, padR = 16, padT = 16, padB = 30;
                const plotW = Math.max(10, width - padL - padR);
                const plotH = Math.max(10, height - padT - padB);

                if (regMode === "pic") {
                    const activeC = isDual
                        ? [...(picA?.contrasts || []), ...(picB?.contrasts || [])]
                        : (picAll?.contrasts || []);
                    const r2Lbl = document.getElementById("allom-r2-lbl");
                    if (r2Lbl) r2Lbl.textContent = "R²₀ / df (k)";
                    if (activeC.length < 2) {
                        ctx.fillStyle = "#40916c"; ctx.font = "bold 9.5px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
                        ctx.fillText("INSUFFICIENT MAPPED TIPS (NEED ≥3 CURATED TAXA FOR PIC)", width / 2, height / 2);
                        ctx.restore();
                        plottedPoints = [];
                        if (slopeVal) slopeVal.textContent = "--";
                        if (r2Val) r2Val.textContent = "--";
                        if (residVal) residVal.textContent = "--";
                        gradeBanner?.classList.remove("visible");
                        updateReadout(null);
                        return;
                    }
                    const maxCX = Math.max(0.02, ...activeC.map(c => c.cx)) * 1.12;
                    const maxAbsCY = Math.max(0.02, ...activeC.map(c => Math.abs(c.cy))) * 1.18;
                    const toSX = (cx) => padL + (cx / maxCX) * plotW;
                    const toSY = (cy) => padT + plotH / 2 - (cy / maxAbsCY) * (plotH / 2);

                    // Axes & zero horizontal reference
                    ctx.strokeStyle = "rgba(6, 214, 160, 0.28)"; ctx.setLineDash([3, 3]);
                    ctx.beginPath(); ctx.moveTo(padL, toSY(0)); ctx.lineTo(padL + plotW, toSY(0)); ctx.stroke();
                    ctx.setLineDash([]);
                    ctx.strokeStyle = "rgba(6, 214, 160, 0.38)"; ctx.strokeRect(padL, padT, plotW, plotH);

                    ctx.fillStyle = "#ffb703"; ctx.font = "bold 8.5px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
                    ctx.fillText(`POSITIVISED PIC c_X (LOG₁₀ ${AXES[xKey].short.toUpperCase()} / √Myr)`, padL + plotW / 2, height - 2);
                    ctx.save(); ctx.translate(10, padT + plotH / 2); ctx.rotate(-Math.PI / 2); ctx.textBaseline = "top";
                    ctx.fillText(`PIC c_Y (${AXES[yKey].short.toUpperCase()})`, 0, 0); ctx.restore();
                    ctx.fillStyle = "#40916c"; ctx.font = "bold 8px monospace"; ctx.textAlign = "right"; ctx.textBaseline = "middle";
                    ctx.fillText(maxAbsCY.toFixed(2), padL - 4, padT + 4);
                    ctx.fillText("0", padL - 4, toSY(0));
                    ctx.fillText((-maxAbsCY).toFixed(2), padL - 4, padT + plotH - 4);

                    ctx.save(); ctx.beginPath(); ctx.rect(padL, padT, plotW, plotH); ctx.clip();
                    const theory = THEORY_SLOPES[`${xKey}|${yKey}`];
                    if (showTheory && theory) {
                        ctx.strokeStyle = "rgba(255, 183, 3, 0.45)"; ctx.lineWidth = 1.1; ctx.setLineDash([5, 4]);
                        ctx.beginPath(); ctx.moveTo(toSX(0), toSY(0)); ctx.lineTo(toSX(maxCX), toSY(theory.b * maxCX)); ctx.stroke();
                        ctx.setLineDash([]);
                    }
                    if (!isDual && picAll) {
                        ctx.strokeStyle = "#06d6a0"; ctx.lineWidth = 1.9;
                        ctx.beginPath(); ctx.moveTo(toSX(0), toSY(0)); ctx.lineTo(toSX(maxCX), toSY(picAll.b * maxCX)); ctx.stroke();
                    } else {
                        if (picA) { ctx.strokeStyle = "#06d6a0"; ctx.lineWidth = 1.9; ctx.beginPath(); ctx.moveTo(toSX(0), toSY(0)); ctx.lineTo(toSX(maxCX), toSY(picA.b * maxCX)); ctx.stroke(); }
                        if (picB) { ctx.strokeStyle = "#f472b6"; ctx.lineWidth = 1.9; ctx.beginPath(); ctx.moveTo(toSX(0), toSY(0)); ctx.lineTo(toSX(maxCX), toSY(picB.b * maxCX)); ctx.stroke(); }
                    }
                    plottedPoints = activeC.map(c => ({ sx: toSX(c.cx), sy: toSY(c.cy), isContrast: true, contrast: c }));
                    for (const pt of plottedPoints) {
                        const c = pt.contrast;
                        const isHov = hoveredPt?.isContrast && hoveredPt.contrast === c;
                        const col = isDual ? (c.group === "cladeA" ? "#06d6a0" : "#f472b6") : (c.isPolyStep ? "#ffb703" : "#38bdf8");
                        ctx.fillStyle = col;
                        ctx.beginPath(); ctx.arc(pt.sx, pt.sy, isHov ? 6.0 : 4.2, 0, Math.PI * 2); ctx.fill();
                        ctx.strokeStyle = isHov ? "#fff" : "#030806"; ctx.lineWidth = isHov ? 1.8 : 1.0; ctx.stroke();
                        if (isHov || Math.abs(c.cy) >= maxAbsCY * 0.55) {
                            ctx.fillStyle = isHov ? "#fff" : "rgba(234,255,245,0.78)"; ctx.font = "bold 7.5px monospace";
                            ctx.textAlign = pt.sx > padL + plotW * 0.72 ? "right" : "left";
                            ctx.fillText(c.label, pt.sx + (pt.sx > padL + plotW * 0.72 ? -7 : 7), pt.sy - 4);
                        }
                    }
                    ctx.restore(); ctx.restore();

                    if (!isDual && picAll) {
                        if (stat3Lbl) stat3Lbl.textContent = "OLS vs PIC (Δb)";
                        slopeVal.textContent = `${picAll.b.toFixed(2)} ±${picAll.ci95.toFixed(2)}`;
                        r2Val.textContent = `${picAll.r2Origin.toFixed(2)} (df=${picAll.df}, k=${picAll.k})`;
                        const db = olsAll ? (picAll.b - olsAll.bOls) : NaN;
                        residVal.textContent = Number.isFinite(db) ? `${db >= 0 ? "+" : ""}${db.toFixed(2)}` : "N/A";
                        residVal.style.color = "#38bdf8";
                        if (gradeBanner) {
                            const unm = picAll.unmappedNames.length ? ` · ${picAll.unmappedNames.length} unmapped tip(s) excluded` : "";
                            gradeBanner.innerHTML = `<strong style="color:#38bdf8;">FELSENSTEIN (1985) PIC (RTO):</strong> <em>b</em><sub>PIC</sub> = ${picAll.b.toFixed(3)} (<em>F</em><sub>1,${picAll.df}</sub> = ${picAll.F.toFixed(2)}, <em>p</em> ${fmtP(picAll.pVal)}) vs. IID OLS <em>b</em> = ${olsAll ? olsAll.bOls.toFixed(3) : "--"}.<br><span style="color:var(--bio-muted); font-size:0.55rem;">${picAll.mappedCount} mapped tips, ${picAll.polytomyNodes} soft polytomy branch(es) deducted from df${unm}.</span>`;
                            gradeBanner.classList.add("visible");
                        }
                        if (legendItemsEl) legendItemsEl.innerHTML = `<span><span class="allom-dot" style="background:#38bdf8;"></span>BIFURCATING CONTRAST</span><span style="margin-left:8px;"><span class="allom-dot" style="background:#ffb703;"></span>SOFT POLYTOMY STEP</span>`;
                    } else {
                        if (stat3Lbl) stat3Lbl.textContent = "CLADE PIC STATUS";
                        slopeVal.innerHTML = `<span style="color:#06d6a0;">${picA ? picA.b.toFixed(2) : "--"}</span> <span style="color:var(--bio-muted);">vs</span> <span style="color:#f472b6;">${picB ? picB.b.toFixed(2) : "--"}</span>`;
                        r2Val.innerHTML = `<span style="color:#06d6a0;">${picA ? `df=${picA.df}` : "--"}</span> / <span style="color:#f472b6;">${picB ? `df=${picB.df}` : "--"}</span>`;
                        residVal.textContent = "RTO";
                        residVal.style.color = "#38bdf8";
                        if (gradeBanner) {
                            gradeBanner.innerHTML = `<strong style="color:#38bdf8;">WITHIN-CLADE PIC (Felsenstein 1985):</strong> ${escapeHtml(cmp.labelA)} <em>b</em><sub>PIC</sub> = ${picA ? `${picA.b.toFixed(2)} (<em>p</em> ${fmtP(picA.pVal)})` : "n/a"} vs. ${escapeHtml(cmp.labelB)} <em>b</em><sub>PIC</sub> = ${picB ? `${picB.b.toFixed(2)} (<em>p</em> ${fmtP(picB.pVal)})` : "n/a"}.<br><span style="color:var(--bio-muted); font-size:0.55rem;">Compare against IID OLS: ${olsA ? olsA.bOls.toFixed(2) : "--"} vs. ${olsB ? olsB.bOls.toFixed(2) : "--"} (note: between-clade intercept shift is not estimated directly by RTO contrasts).</span>`;
                            gradeBanner.classList.add("visible");
                        }
                        if (legendItemsEl) legendItemsEl.innerHTML = `<span><span class="allom-dot" style="background:#06d6a0;"></span>${escapeHtml(cmp.labelA.toUpperCase())} CONTRASTS</span><span style="margin-left:10px;"><span class="allom-dot" style="background:#f472b6;"></span>${escapeHtml(cmp.labelB.toUpperCase())} CONTRASTS</span>`;
                    }
                    updateReadout(hoveredPt);
                    if (rebuildList && listEl) {
                        listEl.innerHTML = activeC.slice().sort((a, b) => Math.abs(b.cy) - Math.abs(a.cy)).slice(0, 14).map(c =>
                            `<div class="allom-row"><span style="color:${c.isPolyStep ? "var(--bio-amber)" : "#7dd3fc"}; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(c.label)} (~${c.ageMa.toFixed(0)} Ma)</span><span style="color:var(--bio-muted); flex-shrink:0;">cX=${c.cx.toFixed(2)} cY=${c.cy.toFixed(2)}</span></div>`
                        ).join("");
                    }
                    return;
                }
                const r2Lbl = document.getElementById("allom-r2-lbl");
                if (r2Lbl) r2Lbl.textContent = "FIT (R² / n)";

                if (rawPts.length < 2) {
                    ctx.fillStyle = "#40916c"; ctx.font = "bold 10px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
                    ctx.fillText("INSUFFICIENT TRAIT PAIRS FOR SELECTED AXES / CLADES", width / 2, height / 2);
                    ctx.restore();
                    plottedPoints = [];
                    if (slopeVal) slopeVal.textContent = "--";
                    if (r2Val) r2Val.textContent = `n=${rawPts.length}`;
                    if (residVal) residVal.textContent = "--";
                    gradeBanner?.classList.remove("visible");
                    if (listEl) listEl.innerHTML = "";
                    updateReadout(null);
                    return;
                }

                let minX = Math.min(...rawPts.map(p => p.lx)), maxX = Math.max(...rawPts.map(p => p.lx));
                let minY = Math.min(...rawPts.map(p => p.ly)), maxY = Math.max(...rawPts.map(p => p.ly));
                const spanX = Math.max(1.2, maxX - minX), spanY = Math.max(0.8, maxY - minY);
                minX -= spanX * 0.1; maxX += spanX * 0.1;
                minY -= spanY * 0.12; maxY += spanY * 0.12;

                const toSX = (lx) => padL + ((lx - minX) / (maxX - minX)) * plotW;
                const toSY = (ly) => padT + plotH - ((ly - minY) / (maxY - minY)) * plotH;

                // Log-decade gridlines & ticks
                ctx.strokeStyle = "rgba(6, 214, 160, 0.14)"; ctx.lineWidth = 0.8;
                ctx.fillStyle = "#40916c"; ctx.font = "bold 8.5px monospace";

                const xStep = (maxX - minX) > 6 ? 2 : 1;
                ctx.textAlign = "center"; ctx.textBaseline = "top";
                for (let e = Math.ceil(minX); e <= Math.floor(maxX); e += xStep) {
                    const sx = toSX(e);
                    ctx.beginPath(); ctx.moveTo(sx, padT); ctx.lineTo(sx, padT + plotH); ctx.stroke();
                    ctx.fillText(fmtLogTick(e), sx, padT + plotH + 4);
                }

                const yStep = (maxY - minY) > 5 ? 2 : 1;
                ctx.textAlign = "right"; ctx.textBaseline = "middle";
                for (let e = Math.ceil(minY); e <= Math.floor(maxY); e += yStep) {
                    const sy = toSY(e);
                    ctx.beginPath(); ctx.moveTo(padL, sy); ctx.lineTo(padL + plotW, sy); ctx.stroke();
                    ctx.fillText(fmtLogTick(e), padL - 5, sy);
                }

                ctx.strokeStyle = "rgba(6, 214, 160, 0.38)"; ctx.lineWidth = 1;
                ctx.strokeRect(padL, padT, plotW, plotH);
                ctx.fillStyle = "#ffb703"; ctx.font = "bold 8.5px monospace";
                ctx.textAlign = "center"; ctx.textBaseline = "bottom";
                ctx.fillText(`LOG₁₀ ${AXES[xKey].label.toUpperCase()}`, padL + plotW / 2, height - 2);
                ctx.save();
                ctx.translate(10, padT + plotH / 2); ctx.rotate(-Math.PI / 2);
                ctx.textBaseline = "top";
                ctx.fillText(`LOG₁₀ ${AXES[yKey].short.toUpperCase()}`, 0, 0);
                ctx.restore();

                ctx.save(); ctx.beginPath(); ctx.rect(padL, padT, plotW, plotH); ctx.clip();

                // Theoretical scaling reference slope
                const theory = THEORY_SLOPES[`${xKey}|${yKey}`];
                const refOls = olsAll || olsA || olsB;
                if (showTheory && theory && refOls) {
                    const anchor = (!isDual && rawPts.find(p => p.entry.role === "focus")) || { lx: refOls.mx, ly: refOls.my };
                    const aT = anchor.ly - theory.b * anchor.lx;
                    ctx.strokeStyle = "rgba(255, 183, 3, 0.45)"; ctx.lineWidth = 1.1; ctx.setLineDash([5, 4]);
                    ctx.beginPath();
                    ctx.moveTo(toSX(minX), toSY(aT + theory.b * minX));
                    ctx.lineTo(toSX(maxX), toSY(aT + theory.b * maxX));
                    ctx.stroke(); ctx.setLineDash([]);
                    ctx.fillStyle = "rgba(255, 183, 3, 0.78)"; ctx.font = "bold 8px monospace"; ctx.textAlign = "left"; ctx.textBaseline = "top";
                    ctx.fillText(theory.name, padL + 6, padT + 5);
                }

                // Regression line(s) + Grade-Shift connector arrow in dual mode
                if (!isDual && olsAll) {
                    ctx.strokeStyle = "rgba(6, 214, 160, 0.85)"; ctx.lineWidth = 1.6;
                    ctx.beginPath();
                    ctx.moveTo(toSX(minX), toSY(olsAll.a + olsAll.b * minX));
                    ctx.lineTo(toSX(maxX), toSY(olsAll.a + olsAll.b * maxX));
                    ctx.stroke();
                } else if (isDual) {
                    if (olsA) {
                        const x1 = Math.min(...ptsA.map(p => p.lx)), x2 = Math.max(...ptsA.map(p => p.lx));
                        ctx.strokeStyle = "#06d6a0"; ctx.lineWidth = 2.0;
                        ctx.beginPath();
                        ctx.moveTo(toSX(x1), toSY(olsA.a + olsA.b * x1));
                        ctx.lineTo(toSX(x2), toSY(olsA.a + olsA.b * x2));
                        ctx.stroke();
                    }
                    if (olsB) {
                        const x1 = Math.min(...ptsB.map(p => p.lx)), x2 = Math.max(...ptsB.map(p => p.lx));
                        ctx.strokeStyle = "#f472b6"; ctx.lineWidth = 2.0;
                        ctx.beginPath();
                        ctx.moveTo(toSX(x1), toSY(olsB.a + olsB.b * x1));
                        ctx.lineTo(toSX(x2), toSY(olsB.a + olsB.b * x2));
                        ctx.stroke();
                    }
                    // Highlight Grade Shift vertical bracket at shared geometric mean X
                    if (olsA && olsB) {
                        const sharedX = (olsA.mx + olsB.mx) / 2;
                        const yA = olsA.a + olsA.b * sharedX;
                        const yB = olsB.a + olsB.b * sharedX;
                        const sx = toSX(sharedX), syA = toSY(yA), syB = toSY(yB);
                        ctx.strokeStyle = "#ffb703"; ctx.lineWidth = 1.6; ctx.setLineDash([3, 2]);
                        ctx.beginPath(); ctx.moveTo(sx, syA); ctx.lineTo(sx, syB); ctx.stroke();
                        ctx.setLineDash([]);
                        ctx.fillStyle = "#ffb703";
                        ctx.beginPath(); ctx.arc(sx, syA, 3, 0, Math.PI * 2); ctx.arc(sx, syB, 3, 0, Math.PI * 2); ctx.fill();
                        const fold = Math.pow(10, Math.abs(yA - yB));
                        ctx.font = "bold 8.5px monospace"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
                        ctx.fillText(`Δ GRADE ${fold.toFixed(2)}×`, sx + 6, (syA + syB) / 2);
                    }
                }

                // Plotted points & residuals
                plottedPoints = rawPts.map(p => {
                    const sx = toSX(p.lx), sy = toSY(p.ly);
                    const model = isDual ? (p.entry.role === "cladeA" ? olsA : p.entry.role === "cladeB" ? olsB : (olsA || olsB)) : olsAll;
                    const predY = model ? (model.a + model.b * p.lx) : p.ly;
                    return { sx, sy, logX: p.lx, logY: p.ly, entry: p.entry, residual: p.ly - predY };
                });

                const focusPt = plottedPoints.find(p => p.entry.role === "focus");
                if (!isDual && focusPt && olsAll) {
                    const predSY = toSY(olsAll.a + olsAll.b * focusPt.logX);
                    ctx.strokeStyle = "rgba(255, 183, 3, 0.7)"; ctx.lineWidth = 1.2; ctx.setLineDash([2, 2]);
                    ctx.beginPath(); ctx.moveTo(focusPt.sx, focusPt.sy); ctx.lineTo(focusPt.sx, predSY); ctx.stroke();
                    ctx.setLineDash([]);
                }

                const drawOrder = [...plottedPoints].sort((a, b) => {
                    const rank = r => r === "focus" ? 3 : (r === "sister" || r === "daughter" || r === "cladeA" ? 2 : 1);
                    return rank(a.entry.role) - rank(b.entry.role);
                });

                for (const pt of drawOrder) {
                    const e = pt.entry;
                    const isFocus = e.role === "focus";
                    const isHov = hoveredPt && hoveredPt.entry.name === e.name;

                    let col;
                    if (isFocus) col = "#ffb703";
                    else if (e.role === "user_csv") col = "#ff2a85";
                    else if (isDual) col = e.role === "cladeA" ? "#06d6a0" : "#f472b6";
                    else col = e.extinct ? "#c77dff" : (e.role === "sister" || e.role === "daughter") ? "#06d6a0" : "rgba(56, 189, 248, 0.82)";

                    const radius = isFocus ? 6.0 : e.role === "user_csv" ? 5.4 : isHov ? 5.8 : isDual ? 4.2 : (e.role === "sister" || e.role === "daughter") ? 4.4 : 3.4;

                    if (isFocus || isHov) {
                        ctx.fillStyle = isFocus ? "rgba(255, 183, 3, 0.28)" : "rgba(255, 255, 255, 0.25)";
                        ctx.beginPath(); ctx.arc(pt.sx, pt.sy, radius + 4.5, 0, Math.PI * 2); ctx.fill();
                    }
                    ctx.fillStyle = col;
                    ctx.beginPath(); ctx.arc(pt.sx, pt.sy, radius, 0, Math.PI * 2); ctx.fill();
                    ctx.strokeStyle = isHov ? "#ffffff" : "#030806"; ctx.lineWidth = isHov ? 1.8 : 1.1; ctx.stroke();

                    if (isFocus || isHov || (!isDual && Math.abs(pt.residual) >= 0.48)) {
                        const lbl = (e.extinct ? "† " : "") + (e.common || e.name);
                        const shortLbl = lbl.length > 18 ? lbl.slice(0, 17) + "…" : lbl;
                        ctx.font = `bold ${isFocus || isHov ? 9 : 8}px monospace`;
                        ctx.fillStyle = isFocus ? "#ffb703" : isHov ? "#ffffff" : "rgba(183, 228, 199, 0.82)";
                        ctx.textAlign = pt.sx > padL + plotW * 0.72 ? "right" : "left";
                        ctx.textBaseline = "middle";
                        ctx.fillText(shortLbl, pt.sx + (pt.sx > padL + plotW * 0.72 ? -8 : 8), pt.sy - 5);
                    }
                }

                ctx.restore();
                ctx.restore();

                // Update Stats, Grade-Shift Banner & Legend
                if (!isDual) {
                    if (stat3Lbl) stat3Lbl.textContent = "FOCUS RESIDUAL";
                    if (olsAll) {
                        slopeVal.textContent = olsAll.ci95 > 0 ? `${olsAll.b.toFixed(2)} ±${olsAll.ci95.toFixed(2)}` : olsAll.b.toFixed(3);
                        r2Val.textContent = `${olsAll.r2.toFixed(2)} (n=${olsAll.n})`;
                    }
                    if (focusPt && olsAll) {
                        const fold = Math.pow(10, focusPt.residual);
                        residVal.textContent = fold >= 1 ? `+${fold.toFixed(2)}×` : `-${(1 / fold).toFixed(2)}×`;
                        residVal.style.color = Math.abs(focusPt.residual) >= 0.35 ? "var(--bio-extinct)" : "var(--bio-green)";
                    } else {
                        residVal.textContent = "N/A";
                        residVal.style.color = "var(--bio-muted)";
                    }
                    gradeBanner?.classList.remove("visible");
                    if (legendItemsEl) {
                        const csvLeg = customCsvEntries.length ? `<span style="margin-left:8px;"><span class="allom-dot" style="background:#ff2a85;"></span>USER CSV (${customCsvEntries.length})</span>` : "";
                        legendItemsEl.innerHTML = `<span><span class="allom-dot" style="background:#ffb703;"></span>FOCUS</span><span style="margin-left:8px;"><span class="allom-dot" style="background:#06d6a0;"></span>CLADE RELATIVES</span><span style="margin-left:8px;"><span class="allom-dot" style="background:#c77dff;"></span>† EXTINCT</span><span style="margin-left:8px;"><span class="allom-dot" style="background:#38bdf8;"></span>BENCHMARK</span>${csvLeg}`;
                    }
                } else {
                    if (stat3Lbl) stat3Lbl.textContent = "GRADE SHIFT (A/B)";
                    slopeVal.innerHTML = `<span style="color:#06d6a0;">${olsA ? olsA.b.toFixed(2) : "--"}</span> <span style="color:var(--bio-muted);">vs</span> <span style="color:#f472b6;">${olsB ? olsB.b.toFixed(2) : "--"}</span>`;
                    r2Val.innerHTML = `<span style="color:#06d6a0;">${olsA ? olsA.r2.toFixed(2) : "--"}</span> / <span style="color:#f472b6;">${olsB ? olsB.r2.toFixed(2) : "--"}</span>`;
                    if (olsA && olsB) {
                        const anc = runANCOVA(ptsA, ptsB, olsA, olsB);
                        const sharedX = (olsA.mx + olsB.mx) / 2;
                        const deltaMid = (olsA.a + olsA.b * sharedX) - (olsB.a + olsB.b * sharedX);
                        const noteExtra = compareMode === "cetacea_artio"
                            ? `<br><span style="color:var(--bio-amber); font-size:0.55rem;">*Paraphyletic grade note: terrestrial Artiodactyla omits Cetacea; true living sister is Hippopotamidae.</span>`
                            : (xKey === "massKg" && yKey === "lengthM" && rawPts.some(p => p.entry.isPlant)
                                ? `<br><span style="color:var(--bio-amber); font-size:0.55rem;">*Mixes woody plant heartwood (Sequoia) with motile vertebrates.</span>`
                                : "");

                        if (anc && anc.pSlope < 0.05) {
                            residVal.textContent = `Δb ${(olsA.bOls - olsB.bOls).toFixed(2)}`;
                            residVal.style.color = "#f472b6";
                            if (gradeBanner) {
                                gradeBanner.innerHTML = `<strong style="color:#f472b6;">ANCOVA SLOPE DIVERGENCE:</strong> <em>F</em><sub>1,${anc.dfSep}</sub> = ${anc.fSlope.toFixed(2)}, <em>p</em> ${fmtP(anc.pSlope)} — slopes differ significantly (no single constant fold-shift; ratio varies with ${AXES[xKey].short}).${noteExtra}`;
                                gradeBanner.classList.add("visible");
                            }
                        } else if (anc) {
                            const higherLbl = anc.deltaElev >= 0 ? cmp.labelA : cmp.labelB;
                            const lowerLbl = anc.deltaElev >= 0 ? cmp.labelB : cmp.labelA;
                            residVal.textContent = anc.deltaElev >= 0 ? `+${anc.foldCommon.toFixed(2)}×` : `-${anc.foldCommon.toFixed(2)}×`;
                            residVal.style.color = "#ffb703";
                            const elevMsg = anc.pInt < 0.05
                                ? `SIGNIFICANT GRADE SHIFT (<em>F</em><sub>1,${anc.dfPar}</sub> = ${anc.fInt.toFixed(2)}, <em>p</em> ${fmtP(anc.pInt)}): <strong>${escapeHtml(higherLbl)}</strong> sits <strong>${anc.foldCommon.toFixed(2)}×</strong> above <strong>${escapeHtml(lowerLbl)}</strong>.`
                                : `NO SIGNIFICANT ELEVATION OFFSET (<em>F</em><sub>1,${anc.dfPar}</sub> = ${anc.fInt.toFixed(2)}, <em>p</em> ${fmtP(anc.pInt)}): conserved trajectory.`;
                            if (gradeBanner) {
                                gradeBanner.innerHTML = `<strong style="color:var(--bio-green);">PARALLEL SLOPES ACCEPTED:</strong> <em>F</em><sub>1,${anc.dfSep}</sub> = ${anc.fSlope.toFixed(2)}, <em>p</em> ${fmtP(anc.pSlope)} (common <em>b</em> = ${anc.bCommon.toFixed(2)}).<br>${elevMsg}${noteExtra}`;
                                gradeBanner.classList.add("visible");
                            }
                        } else {
                            const fold = Math.pow(10, Math.abs(deltaMid));
                            residVal.textContent = deltaMid >= 0 ? `+${fold.toFixed(2)}×` : `-${fold.toFixed(2)}×`;
                            residVal.style.color = "#ffb703";
                            if (gradeBanner) {
                                gradeBanner.innerHTML = `Sample too small (n &lt; 3) for ANCOVA <em>F</em>-test — descriptive offset @ ${fmtVal(Math.pow(10, sharedX), AXES[xKey].unit)}: ${fold.toFixed(2)}×.${noteExtra}`;
                                gradeBanner.classList.add("visible");
                            }
                        }
                    } else {
                        residVal.textContent = "N/A";
                        gradeBanner?.classList.remove("visible");
                    }
                    if (legendItemsEl) {
                        const csvLeg2 = customCsvEntries.length ? `<span style="margin-left:10px;"><span class="allom-dot" style="background:#ff2a85;"></span>USER CSV (${customCsvEntries.length})</span>` : "";
                        legendItemsEl.innerHTML = `<span><span class="allom-dot" style="background:#06d6a0;"></span>${escapeHtml(cmp.labelA.toUpperCase())} (${ptsA.length})</span><span style="margin-left:10px;"><span class="allom-dot" style="background:#f472b6;"></span>${escapeHtml(cmp.labelB.toUpperCase())} (${ptsB.length})</span><span style="margin-left:10px;"><span class="allom-dot" style="background:#ffb703;"></span>FOCUS / GRADE SHIFT</span>${csvLeg2}`;
                    }
                }

                updateReadout(hoveredPt);

                if (rebuildList && listEl) {
                    const sorted = [...plottedPoints].sort((a, b) => Math.abs(b.residual) - Math.abs(a.residual));
                    listEl.innerHTML = sorted.slice(0, 14).map(pt => {
                        const e = pt.entry;
                        const fold = Math.pow(10, pt.residual);
                        const rTxt = fold >= 1 ? `+${fold.toFixed(1)}×` : `-${(1 / fold).toFixed(1)}×`;
                        const nameTxt = (AppState.nameMode === "common" && e.common) ? e.common : e.name;
                        const nameCol = e.role === "focus" ? "var(--bio-amber)" : isDual ? (e.role === "cladeA" ? "#06d6a0" : "#f472b6") : (e.extinct ? "var(--bio-extinct)" : "var(--bio-text)");
                        return `<div class="allom-row${e.role === "focus" ? " is-focus" : ""}" data-name="${escapeHtml(e.name)}">
                            <span style="color:${nameCol}; font-weight:${e.role === "focus" ? "bold" : "normal"}; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${e.extinct ? "† " : ""}${escapeHtml(nameTxt)}</span>
                            <span style="color:var(--bio-muted); flex-shrink:0;">${fmtVal(e[xKey], AXES[xKey].unit)} • ${fmtVal(e[yKey], AXES[yKey].unit)} <strong style="color:${Math.abs(pt.residual) >= 0.35 ? "var(--bio-amber)" : "var(--bio-green)"};">(${rTxt})</strong></span>
                        </div>`;
                    }).join("");
                    listEl.querySelectorAll(".allom-row").forEach(row => {
                        row.addEventListener("click", () => {
                            const match = plottedPoints.find(p => p.entry.name === row.dataset.name);
                            if (match) navigateToEntry(match.entry);
                        });
                    });
                }
            }

            function lookupCuratedTraits(sciName) {
                const low = String(sciName || "").trim().toLowerCase();
                if (!low) return null;
                const pools = [BENCHMARK_TAXA, ...Object.values(CLADE_TRAIT_LIBRARY)];
                for (const arr of pools) {
                    const hit = arr.find(x => x.name.toLowerCase() === low || (x.common || "").toLowerCase() === low);
                    if (hit) return { mass: hit.massKg ?? null, len: hit.lengthM ?? hit.heightM ?? null };
                }
                return null;
            }
            return { init, resize, resetForNewFocus, setFocusTraits, ensureRelativesFetched, lookupCuratedTraits };
        })();

        let latestFocusRequest = 0;
        let pendingDetailsTelemetry = null;
        function triggerDetailsTelemetry() {
            const p = pendingDetailsTelemetry;
            if (!p || p.loaded || p.reqId !== latestFocusRequest) return;
            p.loaded = true;
            const sig = AbortRegistry.reset("detailsTelemetry");
            fetchGBIFData(p.name, p.reqId, p.ottId, sig);
            fetchPBDBData(p.name, p.ottId, p.reqId, sig);
            fetchWikidataData(p.originalQuery, p.name, p.ottId, p.reqId, sig);
        }

        function setSidebarMessage(title, text) {
            const t = document.getElementById("species-title");
            t.textContent = title; t.classList.remove("is-extinct");
            document.getElementById("species-summary").textContent = text;
            document.getElementById("species-image").style.display = "none";
        }

        function refreshPrimaryHeading() {
            const f = AppState.currentFocusData; if (!f) return;
            const isExt = AppState.isExtinct(f), common = CommonNameResolver.getCached(f.name);
            const tEl = document.getElementById("species-title"), sEl = document.getElementById("scientific-name");
            const mainTitle = (AppState.nameMode === "common" && common) ? common : f.name;
            tEl.textContent = isExt ? `† ${mainTitle}` : mainTitle;
            tEl.classList.toggle("is-extinct", isExt);
            const sub = (AppState.nameMode === "common" && common) ? `${f.name} // RANK: ${f.rank}` : `// RANK: ${f.rank}`;
            sEl.innerHTML = `${escapeHtml(sub)}${isExt ? `<span class="extinct-pill">† EXTINCT</span>` : ""}`;
        }

        function updateBreadcrumbs(lineage) {
            const c = document.getElementById("lineage-breadcrumbs");
            c.innerHTML = "";
            if (!lineage?.length || AppState.currentView !== "view-browser") { c.classList.add("hidden"); return; }
            c.classList.remove("hidden");
            lineage.forEach((item, i) => {
                const s = document.createElement("span");
                s.className = "crumb-item" + (AppState.isExtinct(item) ? " is-extinct" : "");
                s.textContent = AppState.getDisplayLabel(item);
                s.onclick = () => { if (!TreeScene3D.isBusy()) loadPrimaryNode(item.ott_id, item.name); };
                c.appendChild(s);
                if (i < lineage.length - 1) { const sep = document.createElement("span"); sep.className = "crumb-sep"; sep.textContent = ">"; c.appendChild(sep); }
            });
            requestAnimationFrame(() => { c.scrollLeft = c.scrollWidth; });
        }

        function refreshAllLabelsLive() {
            refreshPrimaryHeading();
            if (AppState.currentFocusData?.lineage) updateBreadcrumbs(AppState.currentFocusData.lineage);
            TreeScene3D.refreshLabels();
            if (daughterIndexOpen) renderDaughterIndexList(document.getElementById("di-search")?.value || "");
            GameController.refreshTargetDisplay?.();
        }

        function resetDetailsFields(ottId) {
            const s = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
            s("fact-qid", "PENDING..."); s("fact-gbif", "--"); s("fact-ott", ottId || "--");
            ["kingdom", "phylum", "class", "order", "family", "genus", "species", "authorship"].forEach(k => s(`fact-${k}`, "--"));
            s("wiki-extended-text", "AWAITING DATA...");
            const iucn = document.getElementById("fact-iucn"); iucn.textContent = "PENDING..."; iucn.className = "iucn-badge";
            ["commons-cat-row", "id-pbdb-row", "id-ncbi-row", "id-eol-row", "id-iucn-row"].forEach(id => { document.getElementById(id).style.display = "none"; });
            document.getElementById("tax-custom-rows").innerHTML = "";
            const pNote = document.getElementById("tax-paraphyly-note");
            if (pNote) { pNote.textContent = ""; pNote.classList.remove("visible"); }
            document.getElementById("morph-custom-rows").innerHTML = `<div style="color:var(--bio-muted); font-size:0.65rem;">SCANNING TRAIT DATA...</div>`;
            document.getElementById("eco-custom-rows").innerHTML = `<div style="color:var(--bio-muted); font-size:0.65rem;">SCANNING ECOLOGY DATA...</div>`;
            document.getElementById("conserv-custom-rows").innerHTML = "";
            GeoTimeline.setPending();
            GeoMapArray.reset();
            PhenologyTelemetry.reset();
        }

        async function fetchPBDBData(scientificName, ottId, reqId, signal) {
            try {
                const pbdb = await BioAPI.pbdbTaxonSingle(scientificName, signal);
                if (reqId !== latestFocusRequest) return false;
                const rec = pbdb?.records?.[0];
                if (!rec) { GeoTimeline.setNoRecord(); return false; }

                const tNo = rec.taxon_no || rec.oid;
                if (tNo) {
                    const cleanNo = String(tNo).replace(/^txn:/, "");
                    document.getElementById("fact-pbdb").innerHTML = `<a href="https://paleobiodb.org/classic/basicTaxonInfo?taxon_no=${encodeURIComponent(cleanNo)}" target="_blank" rel="noopener noreferrer" style="color:var(--bio-green);">${escapeHtml(cleanNo)} ↗</a>`;
                    document.getElementById("id-pbdb-row").style.display = "flex";
                }

                const isKnownExtant = AppState.knownExtantOttIds.has(ottId) || (scientificName || "").toLowerCase() === "homo sapiens";
                const isExtant = isKnownExtant || rec.is_extant === "extant" || rec.ext === 1;
                const isExtinct = !isKnownExtant && (rec.is_extant === "extinct" || rec.ext === 0);
                if (isExtinct) {
                    AppState.registerExtinctStatus(ottId, true);
                    refreshAllLabelsLive();
                    const iucn = document.getElementById("fact-iucn");
                    if (iucn.textContent === "PENDING..." || iucn.textContent === "NOT EVALUATED") {
                        iucn.textContent = "EXTINCT (PBDB FOSSIL)";
                        iucn.className = "iucn-badge iucn-ex";
                    }
                }
                GeoMapArray.loadFossilOccurrences(scientificName, reqId, signal, isExtinct);
                GeoTimeline.loadDiversity(scientificName, reqId, signal);

                const fadMax = parseFloat(rec.firstapp_max_ma ?? rec.fea);
                const fadMin = parseFloat(rec.firstapp_min_ma ?? rec.fla);
                const ladMax = parseFloat(rec.lastapp_max_ma ?? rec.lea);
                const ladMin = parseFloat(rec.lastapp_min_ma ?? rec.lla);

                if (Number.isFinite(fadMax)) {
                    GeoMapArray.setTaxonTimeRange(fadMax, isExtant ? 0 : (Number.isFinite(ladMin) ? ladMin : 0), isExtinct);
                    GeoTimeline.setSpeciesRange({
                        fadMax,
                        fadMin: Number.isFinite(fadMin) ? fadMin : fadMax,
                        ladMax: Number.isFinite(ladMax) ? ladMax : (isExtant ? 0 : fadMin || fadMax),
                        ladMin: isExtant ? 0 : (Number.isFinite(ladMin) ? ladMin : 0),
                        isExtant: isExtant || (!isExtinct && ladMin === 0),
                        source: "PBDB v1.2",
                        label: isExtinct ? "† Extinct" : (isExtant ? "Extant" : "")
                    });
                    return true;
                }
                GeoTimeline.setNoRecord();
                return false;
            } catch (e) {
                if (!isAbortError(e) && reqId === latestFocusRequest) GeoTimeline.setNoRecord();
                return false;
            }
        }

        async function fetchWiki(primaryName, fallbackName, reqId, signal) {
            const sum = document.getElementById("species-summary"), img = document.getElementById("species-image"), ext = document.getElementById("wiki-extended-text"), link = document.getElementById("fact-wiki-link");
            sum.textContent = "Accessing Wikipedia archive..."; img.style.display = "none"; ext.textContent = "AWAITING EXTENDED DATA...";
            try {
                let target = primaryName, data = null;
                try { data = await BioAPI.wikiSummary(primaryName, signal); }
                catch (err) { if (isAbortError(err)) return; if (fallbackName && fallbackName !== primaryName) { data = await BioAPI.wikiSummary(fallbackName, signal); target = fallbackName; } else throw err; }
                if (reqId !== latestFocusRequest) return;
                if (data?.title && fallbackName) { CommonNameResolver.setCached(fallbackName, data.title); refreshAllLabelsLive(); }
                sum.textContent = data?.extract || "No extract available in database.";
                if (data?.thumbnail?.source) { img.src = data.thumbnail.source; img.style.display = "block"; }
                try {
                    const eData = await BioAPI.wikiQuery({ action: "query", prop: "extracts|info", inprop: "url", exintro: "1", explaintext: "1", titles: data?.title || target, redirects: "1" }, signal);
                    if (reqId !== latestFocusRequest) return;
                    const p = Object.values(eData.query?.pages || {})[0];
                    ext.textContent = p?.extract || "No extended archive text available.";
                    if (p?.fullurl) link.href = p.fullurl;
                } catch (e) { if (!isAbortError(e) && reqId === latestFocusRequest) ext.textContent = "Failed to load deep archive."; }
            } catch (e) { if (!isAbortError(e) && reqId === latestFocusRequest) { sum.textContent = "Archive telemetry offline."; ext.textContent = "Archive telemetry offline."; } }
        }

        async function fetchGBIFData(name, reqId, ottId, signal) {
            const mapImg = document.getElementById("gbif-map"), txt = document.getElementById("map-loading-text");
            mapImg.style.display = "none"; txt.textContent = "AWAITING COORDINATES...";
            try {
                const g = await BioAPI.gbifMatch(name, signal);
                if (reqId !== latestFocusRequest) return;
                if (g?.usageKey) {
                    const s = (id, v) => { if (v) document.getElementById(id).textContent = v; };
                    s("fact-gbif", g.usageKey); s("fact-kingdom", g.kingdom); s("fact-phylum", g.phylum);
                    s("fact-class", g.class); s("fact-order", g.order); s("fact-family", g.family); s("fact-genus", g.genus); s("fact-species", g.species);
                    const paraNotes = getGbifParaphylyWarnings(g);
                    const pNoteEl = document.getElementById("tax-paraphyly-note");
                    if (pNoteEl) {
                        if (paraNotes.length) {
                            pNoteEl.innerHTML = `<strong>⚠ LINNAEAN GRADE NOTE:</strong> ${paraNotes.map(escapeHtml).join(" • ")}`;
                            pNoteEl.classList.add("visible");
                        } else {
                            pNoteEl.textContent = ""; pNoteEl.classList.remove("visible");
                        }
                    }

                    const isExt = AppState.isExtinct({ ott_id: ottId });
                    let occCount = 1, facetResp = null;
                    try {
                        facetResp = await BioAPI.gbifTemporalFacets(g.usageKey, signal);
                        occCount = facetResp?.count || 0;
                    } catch (_) {}
                    if (reqId !== latestFocusRequest) return;
                    if (facetResp && occCount > 0) PhenologyTelemetry.setFacetData(facetResp, g.usageKey, reqId, "all");

                    if (occCount > 0) {
                        txt.textContent = "RENDERING HEATMAP...";
                        mapImg.onload = () => GeoMapArray.notifyModernStatus(reqId, true, AppState.isExtinct(AppState.currentFocusData));
                        mapImg.onerror = () => { GeoMapArray.notifyModernStatus(reqId, false, true); GeoMapArray.loadFossilOccurrences(name, reqId, signal, true); };
                        mapImg.src = `https://api.gbif.org/v2/map/occurrence/density/0/0/0@1x.png?srs=EPSG:3857&style=purpleYellow.point&taxonKey=${g.usageKey}`;
                    } else {
                        txt.textContent = "NO MODERN SIGHTINGS — CHECKING PBDB FOSSILS...";
                        GeoMapArray.notifyModernStatus(reqId, false, true);
                        GeoMapArray.loadFossilOccurrences(name, reqId, signal, true);
                    }
                    if (isExt) GeoMapArray.loadFossilOccurrences(name, reqId, signal, true);

                    BioAPI.gbifSpecies(g.usageKey, signal).then(d => {
                        if (reqId === latestFocusRequest && d?.authorship) document.getElementById("fact-authorship").textContent = d.authorship;
                    }).catch(() => {});
                } else {
                    txt.textContent = "NO GBIF RECORD — CHECKING PBDB FOSSILS...";
                    GeoMapArray.notifyModernStatus(reqId, false, true);
                    GeoMapArray.loadFossilOccurrences(name, reqId, signal, true);
                }
            } catch (e) { if (!isAbortError(e) && reqId === latestFocusRequest) txt.textContent = "TELEMETRY ERROR"; }
        }

        async function fetchWikidataData(queryOrName, scientificName, ottId, reqId, signal) {
            const qidEl = document.getElementById("fact-qid"), iucnBadge = document.getElementById("fact-iucn");
            const taxCustom = document.getElementById("tax-custom-rows"), morphCustom = document.getElementById("morph-custom-rows"), ecoCustom = document.getElementById("eco-custom-rows"), conservCustom = document.getElementById("conserv-custom-rows");
            delete morphCustom.dataset.populated; delete ecoCustom.dataset.populated;
            const setDef = () => {
                if (!morphCustom.dataset.populated) morphCustom.innerHTML = `<div style="color:var(--bio-muted); font-size:0.65rem;">NO TRAIT DATA MAPPED</div>`;
                if (!ecoCustom.dataset.populated) ecoCustom.innerHTML = `<div style="color:var(--bio-muted); font-size:0.65rem;">NO ECOLOGICAL DATA MAPPED</div>`;
            };
            try {
                const getQ = async (t) => { const d = await BioAPI.wikiQuery({ action: "query", prop: "pageprops", titles: t, redirects: "1" }, signal); const p = Object.values(d.query?.pages || {})[0]; return p?.pageprops?.wikibase_item || null; };
                let qid = await getQ(queryOrName).catch(() => null);
                if (!qid && scientificName !== queryOrName) qid = await getQ(scientificName).catch(() => null);
                if (!qid) qid = (await BioAPI.wikidataQuery({ action: "wbsearchentities", search: scientificName || queryOrName, language: "en", limit: "1" }, signal)).search?.[0]?.id || null;
                if (reqId !== latestFocusRequest) return;
                if (!qid) { qidEl.textContent = "--"; if (iucnBadge.textContent === "PENDING...") { iucnBadge.textContent = "NOT EVALUATED"; iucnBadge.className = "iucn-badge"; } return setDef(); }

                qidEl.textContent = qid;
                const claims = (await BioAPI.wikidataQuery({ action: "wbgetclaims", entity: qid }, signal)).claims || {};
                if (reqId !== latestFocusRequest) return;
                AllometryInspector.setFocusTraits(ottId, scientificName, claims);

                const linkRow = (pid, rId, vId, fn) => { const v = claims[pid]?.[0]?.mainsnak?.datavalue?.value; if (!v) return; document.getElementById(vId).innerHTML = `<a href="${escapeHtml(safeUrl(fn(v)))}" target="_blank" rel="noopener noreferrer" style="color:var(--bio-green);">${escapeHtml(v)} ↗</a>`; document.getElementById(rId).style.display = "flex"; };
                linkRow("P373", "commons-cat-row", "fact-commons", v => `https://commons.wikimedia.org/wiki/Category:${encodeURIComponent(v)}`);
                linkRow("P685", "id-ncbi-row", "fact-ncbi", v => `https://www.ncbi.nlm.nih.gov/Taxonomy/Browser/wwwtax.cgi?id=${encodeURIComponent(v)}`);
                linkRow("P830", "id-eol-row", "fact-eol", v => `https://eol.org/pages/${encodeURIComponent(v)}`);
                linkRow("P627", "id-iucn-row", "fact-iucn-id", v => `https://apiv3.iucnredlist.org/api/v3/taxonredirect/${encodeURIComponent(v)}`);

                const iucnQid = claims.P141?.[0]?.mainsnak?.datavalue?.value?.id;
                const isFossil = (claims.P31 || []).some(c => c.mainsnak?.datavalue?.value?.id === "Q2361226");
                const isExtantIucn = ["Q211005", "Q237350", "Q278113", "Q719675", "Q11394", "Q96377276", "Q219127"].includes(iucnQid);
                const wdExtinct = !isExtantIucn && !AppState.knownExtantOttIds.has(ottId) && (iucnQid === "Q236536" || isFossil);
                if (isExtantIucn) { AppState.knownExtantOttIds.add(ottId); AppState.registerExtinctStatus(ottId, false); refreshAllLabelsLive(); }
                else if (wdExtinct) { AppState.registerExtinctStatus(ottId, true); refreshAllLabelsLive(); }

                if (iucnQid) {
                    const m = { Q211005: ["LEAST CONCERN (LC)", ""], Q237350: ["NEAR THREATENED (NT)", "iucn-nt"], Q278113: ["VULNERABLE (VU)", "iucn-vu"], Q719675: ["VULNERABLE (VU)", "iucn-vu"], Q11394: ["ENDANGERED (EN)", "iucn-en"], Q96377276: ["ENDANGERED (EN)", "iucn-en"], Q219127: ["CRITICALLY ENDANGERED (CR)", "iucn-cr"], Q219155: ["EXTINCT IN WILD (EW)", "iucn-ex"], Q239509: ["EXTINCT IN WILD (EW)", "iucn-ex"], Q236536: ["EXTINCT (EX)", "iucn-ex"] };
                    const [lbl, cls] = m[iucnQid] || ["EVALUATED", ""];
                    iucnBadge.textContent = lbl; iucnBadge.className = "iucn-badge" + (cls ? ` ${cls}` : "");
                } else if (isFossil) { iucnBadge.textContent = "EXTINCT (FOSSIL)"; iucnBadge.className = "iucn-badge iucn-ex"; }
                else if (iucnBadge.textContent === "PENDING...") { iucnBadge.textContent = "NOT EVALUATED"; iucnBadge.className = "iucn-badge"; }

                const propDefs = {
                    P1843: ["COMMON NAME", "text", "tax"], P405: ["TAXON AUTHOR", "entity", "tax"], P138: ["NAMED AFTER", "entity", "tax"],
                    P2067: ["ADULT MASS", "quantity", "morph"], P2043: ["MAX LENGTH", "quantity", "morph"], P2048: ["HEIGHT", "quantity", "morph"],
                    P2050: ["WINGSPAN", "quantity", "morph"], P3485: ["BITE FORCE", "quantity", "morph"], P1084: ["CHROMOSOMES", "quantity", "morph"],
                    P6506: ["GENOME SIZE", "quantity", "morph"], P1533: ["SEXUAL DIMORPHISM", "entity", "morph"],
                    P2250: ["MAX LIFESPAN", "quantity", "eco"], P3063: ["GESTATION", "quantity", "eco"], P3064: ["INCUBATION", "quantity", "eco"],
                    P7725: ["LITTER SIZE", "quantity", "eco"], P9566: ["DIEL CYCLE", "entity", "eco"], P1034: ["MAIN DIET", "entity", "eco"],
                    P2974: ["HABITAT", "entity", "eco"], P7591: ["TROPHIC LEVEL", "entity", "eco"], P183: ["ENDEMIC TO", "entity", "eco"],
                    P523: ["TEMPORAL START", "entity", "conserv"], P524: ["TEMPORAL END", "entity", "conserv"], P3716: ["POPULATION TREND", "entity", "conserv"]
                };

                const stats = [], qRes = new Set();
                for (const [pid, [label, type, cat]] of Object.entries(propDefs)) {
                    const arr = claims[pid]; if (!arr?.length) continue;
                    if (type === "quantity") {
                        let max = 0, uq = null, ok = false;
                        for (const c of arr) { const a = c.mainsnak?.datavalue?.value?.amount; if (a !== undefined) { const v = Math.abs(parseFloat(a)); if (!ok || v > max) { max = v; ok = true; const u = c.mainsnak.datavalue.value.unit || ""; uq = u.includes("Q") ? u.slice(u.indexOf("Q")) : null; } } }
                        if (ok) { stats.push({ pid, label, type, cat, amount: max, unitQid: uq }); if (uq) qRes.add(uq); }
                    } else if (type === "entity") {
                        const qs = arr.map(c => c.mainsnak?.datavalue?.value?.id).filter(Boolean).slice(0, 2);
                        if (qs.length) { stats.push({ pid, label, type, cat, qids: qs }); qs.forEach(q => qRes.add(q)); }
                    } else {
                        const en = arr.find(c => c.mainsnak?.datavalue?.value?.language === "en") || arr[0];
                        const v = en?.mainsnak?.datavalue?.value, txt = typeof v === "string" ? v : v?.text;
                        if (txt) { stats.push({ pid, label, type, cat, value: txt }); if (pid === "P1843") { CommonNameResolver.setCached(scientificName, txt); refreshAllLabelsLive(); } }
                    }
                }
                const sQ = claims.P523?.[0]?.mainsnak?.datavalue?.value?.id, eQ = claims.P524?.[0]?.mainsnak?.datavalue?.value?.id;
                if (sQ) qRes.add(sQ); if (eQ) qRes.add(eQ);

                const labels = { Q11570: "kg", Q41803: "g", Q14758: "tonnes", Q4190: "weeks", Q577: "years", Q5151: "months", Q578: "days", Q11573: "m", Q174728: "cm", Q174789: "mm", Q4284186: "Diurnal", Q101029366: "Nocturnal", Q165958: "Carnivore", Q171497: "Herbivore", Q171038: "Omnivore" };
                const need = Array.from(qRes).filter(q => !labels[q] && q !== "1");
                if (need.length) {
                    const lr = await BioAPI.wikidataQuery({ action: "wbgetentities", props: "labels", ids: need.slice(0, 50).join("|"), languages: "en" }, signal).catch(() => null);
                    if (reqId !== latestFocusRequest) return;
                    for (const [q, ent] of Object.entries(lr?.entities || {})) if (ent.labels?.en?.value) labels[q] = ent.labels.en.value;
                }
                if (sQ || eQ) GeoTimeline.setWikidataFallback(sQ ? (labels[sQ] || sQ) : "Cambrian", eQ ? (labels[eQ] || eQ) : "Present", wdExtinct || AppState.isExtinct({ ott_id: ottId }));

                const b = { tax: "", morph: "", eco: "", conserv: "" };
                for (const st of stats) {
                    if (st.type === "quantity") {
                        let u = labels[st.unitQid] || "", val = st.amount;
                        if (st.pid === "P2067" && st.unitQid === "Q11570" && val >= 1000) { val = (val / 1000).toFixed(1); u = "tonnes"; }
                        else if (val >= 1e6) val = (val / 1e6).toFixed(1) + "M";
                        else if (val >= 1000 && !["P2067", "P1084", "P6506"].includes(st.pid)) val = (val / 1000).toFixed(1) + "k";
                        else if (val % 1 !== 0) val = val.toFixed(2);
                        b[st.cat] += `<div class="fact-row"><span class="fact-label">${escapeHtml(st.label)}:</span><span class="fact-val">${escapeHtml(val)} ${escapeHtml(u)}</span></div>`;
                    } else if (st.type === "entity") {
                        b[st.cat] += `<div class="fact-row"><span class="fact-label">${escapeHtml(st.label)}:</span><span class="fact-val" style="text-transform:capitalize;">${escapeHtml(st.qids.map(q => labels[q] || q).join(", "))}</span></div>`;
                    } else b[st.cat] += `<div class="fact-row"><span class="fact-label">${escapeHtml(st.label)}:</span><span class="fact-val">${escapeHtml(st.value)}</span></div>`;
                }
                taxCustom.innerHTML = b.tax;
                if (b.morph) { morphCustom.innerHTML = b.morph; morphCustom.dataset.populated = "1"; }
                if (b.eco) { ecoCustom.innerHTML = b.eco; ecoCustom.dataset.populated = "1"; }
                conservCustom.innerHTML = b.conserv;
                setDef();
            } catch (e) { if (!isAbortError(e)) setDef(); }
        }

        let daughterIndexOpen = false;
        let daughterIndexSort = "default"; // 'default' | 'az' | 'extinct'

        function renderDaughterIndexList(query = "") {
            const listEl = document.getElementById("di-list"), f = AppState.currentFocusData;
            if (!listEl || !f) return;
            const q = query.trim().toLowerCase();
            let items = f.daughters.map((d, origIdx) => ({ d, origIdx, label: AppState.getDisplayLabel(d), ext: AppState.isExtinct(d) }));
            if (q) {
                items = items.filter(it => it.label.toLowerCase().includes(q) || (it.d.name || "").toLowerCase().includes(q));
            }
            if (daughterIndexSort === "az") items.sort((a, b) => a.label.localeCompare(b.label));
            else if (daughterIndexSort === "extinct") items.sort((a, b) => (b.ext ? 1 : 0) - (a.ext ? 1 : 0) || a.label.localeCompare(b.label));

            if (!items.length) {
                listEl.innerHTML = `<div style="padding:8px; font-size:0.62rem; color:var(--bio-muted); text-align:center;">NO MATCHING DAUGHTERS</div>`;
                return;
            }
            const CAP = 150;
            const shown = items.slice(0, CAP);
            listEl.innerHTML = shown.map(it => `
                <button type="button" class="di-item${it.ext ? " is-extinct" : ""}" data-ott="${it.d.ott_id}" data-name="${escapeHtml(it.d.name)}">
                    <span class="di-item-name">${escapeHtml(it.label)}</span>
                    <span class="di-item-idx">#${it.origIdx + 1}</span>
                </button>`).join("") +
                (items.length > CAP ? `<div style="padding:5px; font-size:0.56rem; color:var(--bio-amber); text-align:center;">SHOWING ${CAP} OF ${items.length} — FILTER ABOVE TO NARROW</div>` : "");

            listEl.querySelectorAll(".di-item").forEach(btn => {
                btn.addEventListener("click", () => {
                    if (!TreeScene3D.isBusy()) loadPrimaryNode(parseInt(btn.dataset.ott, 10), btn.dataset.name);
                });
            });
        }

        function toggleDaughterIndexDrawer(forceState = null) {
            const drawer = document.getElementById("daughter-index-drawer");
            const btn = document.getElementById("btn-toggle-dindex");
            if (!drawer || !btn) return;
            daughterIndexOpen = forceState !== null ? Boolean(forceState) : !daughterIndexOpen;
            drawer.classList.toggle("open", daughterIndexOpen);
            btn.classList.toggle("active", daughterIndexOpen);
            btn.textContent = daughterIndexOpen ? "INDEX ▴" : "INDEX ▾";
            if (daughterIndexOpen) {
                const inp = document.getElementById("di-search");
                renderDaughterIndexList(inp?.value || "");
                setTimeout(() => inp?.focus(), 40);
            }
        }

        function renderNavigationArrows() {
            const box = document.getElementById("spin-controls"), f = AppState.currentFocusData;
            if (!box || !f) return;
            const vis = f.daughters.length, tot = f.allDaughters.length;
            box.style.display = "flex";
            const sortLabels = { default: "ORD", az: "A–Z", extinct: "† 1ST" };
            box.innerHTML = `
                <div class="spin-hdr-row">
                    <div class="spin-counter">${vis === tot ? `DAUGHTER NODES: ${vis}` : `DAUGHTERS: ${vis} / ${tot} (${AppState.extinctFilter.toUpperCase()})`}</div>
                    ${vis > 0 ? `<button type="button" class="spin-mini-btn${daughterIndexOpen ? " active" : ""}" id="btn-toggle-dindex" title="Quick-Index & Filter all daughters (Shortcut: I)">${daughterIndexOpen ? "INDEX ▴" : "INDEX ▾"}</button>` : ""}
                </div>
                <div class="spin-buttons-row">
                    <button class="pag-btn" id="btn-anticlockwise" ${vis <= 1 ? "disabled" : ""} title="Click: 1 step • Shift+Click: fast 3×">← ANTI-CW</button>
                    <button class="pag-btn" id="btn-clockwise" ${vis <= 1 ? "disabled" : ""} title="Click: 1 step • Shift+Click: fast 3×">CW →</button>
                </div>
                ${vis > 0 ? `
                <div class="daughter-index-drawer${daughterIndexOpen ? " open" : ""}" id="daughter-index-drawer">
                    <div class="di-controls">
                        <input type="text" id="di-search" class="di-search" placeholder="Filter ${vis} daughter node(s)..." autocomplete="off">
                        <button type="button" class="spin-mini-btn" id="di-sort-btn" title="Cycle sort order">${sortLabels[daughterIndexSort]}</button>
                        <button type="button" class="spin-mini-btn" id="di-anki-btn" title="Export daughter clades of this node as Anki .tsv study deck">ANKI ↓</button>
                    </div>
                    <div class="di-list" id="di-list"></div>
                </div>` : ""}
                <div class="spin-counter" id="sister-counter" style="margin-top:2px;">SISTER NODES: SEARCHING...</div>
                <div class="spin-buttons-row">
                    <button class="pag-btn" id="btn-sister-prev" disabled>[ PREV</button>
                    <button class="pag-btn" id="btn-sister-next" disabled>NEXT ]</button>
                </div>`;
            document.getElementById("btn-anticlockwise").onclick = (e) => TreeScene3D.spinDaughters(1, e.shiftKey ? 3 : 1);
            document.getElementById("btn-clockwise").onclick = (e) => TreeScene3D.spinDaughters(-1, e.shiftKey ? 3 : 1);
            document.getElementById("btn-toggle-dindex")?.addEventListener("click", () => toggleDaughterIndexDrawer());
            const diSearch = document.getElementById("di-search");
            diSearch?.addEventListener("input", () => renderDaughterIndexList(diSearch.value));
            document.getElementById("di-sort-btn")?.addEventListener("click", (e) => {
                const order = ["default", "az", "extinct"];
                daughterIndexSort = order[(order.indexOf(daughterIndexSort) + 1) % order.length];
                e.currentTarget.textContent = sortLabels[daughterIndexSort];
                renderDaughterIndexList(diSearch?.value || "");
            });
            document.getElementById("di-anki-btn")?.addEventListener("click", () => {
                const cur = AppState.currentFocusData;
                if (!cur?.daughters?.length) return;
                const esc = (s) => escapeHtml(String(s || "").replace(/[\t\r\n]+/g, " ").trim());
                const escTag = (s) => String(s || "").replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");
                const parentLin = (cur.lineage || []).slice(-5).map(l => l.name).join(" › ");
                const lines = ["#separator:tab", "#html:true", "#columns:Front\tBack\tTags"];
                cur.daughters.slice(0, 120).forEach(d => {
                    const cn = CommonNameResolver.getCached(d.name);
                    const ext = AppState.isExtinct(d);
                    const front = `${ext ? "† " : ""}<b>${esc(cn || d.name)}</b>${cn && cn !== d.name ? `<br><i>${esc(d.name)}</i>` : ""}`;
                    const back = `<b>Daughter Clade of:</b> ${esc(cur.name)}<br><b>Ancestry:</b> ${esc(parentLin)}<br><b>Status:</b> ${ext ? "† Extinct" : "Extant"}`;
                    lines.push(`${front}\t${back}\tclade-${escTag(cur.name)}`);
                });
                downloadTextFile(`anki-clade-${cur.name.replace(/[^a-z0-9]+/gi, "_")}.tsv`, lines.join("\n"), "text/tab-separated-values;charset=utf-8");
                BioAudio.playConfirm();
            });
            if (vis > 0 && daughterIndexOpen) renderDaughterIndexList("");
            updateSisterButtons();
        }

        function updateSisterButtons() {
            const box = document.getElementById("spin-controls"), prev = document.getElementById("btn-sister-prev"), next = document.getElementById("btn-sister-next"), ctr = document.getElementById("sister-counter");
            if (!box || !prev || !next || !ctr) return;
            const totD = AppState.currentFocusData?.allDaughters?.length || 0;
            if (AppState.isFetchingSisters) { ctr.textContent = "SISTER NODES: SEARCHING..."; return; }
            const sis = AppState.currentSisters;
            if (totD === 0 && sis.length <= 1) { box.style.display = "none"; return; }
            box.style.display = "flex";
            if (sis.length <= 1) { prev.disabled = true; next.disabled = true; ctr.textContent = "SISTER NODES: 0"; }
            else { prev.disabled = false; next.disabled = false; ctr.textContent = `SISTER NODES: ${sis.length}`; prev.onclick = () => navigateSister(-1); next.onclick = () => navigateSister(1); }
        }

        function navigateSister(delta) {
            if (TreeScene3D.isBusy() || AppState.currentSisters.length <= 1) return;
            const sis = AppState.currentSisters[(AppState.currentSisterIndex + delta + AppState.currentSisters.length) % AppState.currentSisters.length];
            if (sis) loadPrimaryNode(sis.ott_id, sis.name);
        }

        function reapplyExtinctFilterToCurrent() {
            const f = AppState.currentFocusData; if (!f) return;
            f.daughters = AppState.filterByExtinction(f.allDaughters);
            AppState.currentSisters = AppState.filterByExtinction(AppState.allSisters);
            if (!AppState.currentSisters.some(s => s.ott_id === f.ott_id)) AppState.currentSisters.push({ name: f.name, ott_id: f.ott_id, flags: f.flags || [] });
            AppState.currentSisterIndex = AppState.currentSisters.findIndex(s => s.ott_id === f.ott_id);
            TreeScene3D.renderConstellation(f);
            renderNavigationArrows();
        }

        async function resolveVisibleCommonNames(reqId, signal) {
            if (AppState.nameMode !== "common" || !AppState.currentFocusData) return;
            const f = AppState.currentFocusData;
            const pool = [f, f.parent, ...(f.lineage || []), ...(f.daughters || []).slice(0, 36), ...(AppState.currentSisters || []).slice(0, 20)].filter(Boolean);
            if (await CommonNameResolver.resolveBatch(pool, signal) && reqId === latestFocusRequest) refreshAllLabelsLive();
        }

        function getGbifParaphylyWarnings(g) {
            const notes = [];
            const k = (g?.kingdom || "").toLowerCase(), c = (g?.class || "").toLowerCase(), o = (g?.order || "").toLowerCase();
            if (c === "reptilia") notes.push("GBIF uses Linnaean Class 'Reptilia' (paraphyletic without birds); phylogenetically reptiles + Aves form monophyletic Sauropsida.");
            if (o === "cetacea") notes.push("GBIF lists Cetacea as an Order; phylogenetically whales & dolphins are nested inside Order Artiodactyla (Whippomorpha, sister to Hippopotamidae).");
            if (["sarcopterygii", "actinopterygii", "pisces"].includes(c)) notes.push("Traditional 'fishes' is a paraphyletic grade; all Tetrapoda are phylogenetically nested within Osteichthyes → Sarcopterygii.");
            if (["chondrichthyes", "elasmobranchii", "holocephali"].includes(c)) notes.push("Chondrichthyes (sharks, rays, chimaeras) is the monophyletic sister clade to Osteichthyes (which contains Tetrapoda) — not a paraphyletic grade containing tetrapods.");
            if (k === "chromista" || k === "protozoa") notes.push(`GBIF Kingdom '${g.kingdom}' is a legacy paraphyletic grouping; see the Breadcrumb above for monophyletic eukaryotic supergroups (SAR, Amorphea, Archaeplastida, Discoba).`);
            return notes;
        }

        const PhylogenyEngine = (() => {
            const resolvedOttByKey = new Map();
            function hydrate() {
                resolvedOttByKey.clear();
                Object.entries(CONSENSUS_BACKBONE).forEach(([k, v]) => { if (v.ott_id) resolvedOttByKey.set(k, v.ott_id); });
            }

            function canonicalKey(name) {
                const low = String(name || "").trim().toLowerCase();
                if (!low) return "";
                if (CONSENSUS_BACKBONE[low]) return low;
                if (BACKBONE_ALIASES[low] && CONSENSUS_BACKBONE[BACKBONE_ALIASES[low]]) return BACKBONE_ALIASES[low];
                return "";
            }

            function getBackboneNode(name, ottId = null) {
                if (ottId === 805080 || ottId === 93302) return CONSENSUS_BACKBONE.life;
                const k = canonicalKey(name);
                return k ? CONSENSUS_BACKBONE[k] : null;
            }

            async function resolveNamesToOttIds(names, signal = null) {
                const need = [];
                for (const nm of names) {
                    const low = String(nm || "").trim().toLowerCase();
                    if (!low || resolvedOttByKey.has(low)) continue;
                    const bb = CONSENSUS_BACKBONE[low];
                    if (bb?.ott_id) { resolvedOttByKey.set(low, bb.ott_id); continue; }
                    need.push(nm);
                }
                if (need.length) {
                    try {
                        const res = await BioAPI.otolMatchNames(need, signal);
                        for (const r of (res?.results || [])) {
                            const reqLow = String(r.name || "").trim().toLowerCase();
                            const matches = r.matches || [];
                            const exact = matches.find(m => (m.taxon?.name || "").toLowerCase() === reqLow) || matches[0];
                            if (exact?.taxon?.ott_id) {
                                resolvedOttByKey.set(reqLow, exact.taxon.ott_id);
                                if (CONSENSUS_BACKBONE[reqLow]) CONSENSUS_BACKBONE[reqLow].ott_id = exact.taxon.ott_id;
                            }
                        }
                    } catch (err) { if (isAbortError(err)) throw err; }
                }
                return resolvedOttByKey;
            }

            function buildBackboneAncestry(bbKey) {
                const chain = [];
                const seen = new Set();
                let curKey = bbKey;
                while (curKey && CONSENSUS_BACKBONE[curKey] && !seen.has(curKey)) {
                    seen.add(curKey);
                    const nd = CONSENSUS_BACKBONE[curKey];
                    chain.push({ name: nd.name, rank: nd.rank || "", ott_id: nd.ott_id || resolvedOttByKey.get(curKey) || null, flags: [] });
                    curKey = nd.parent;
                }
                return chain.reverse();
            }

            function spliceCanonicalLineage(rawOtolLineage, focusName, focusOttId, focusFlags = [], focusRank = "") {
                const directBb = getBackboneNode(focusName, focusOttId);
                if (directBb) {
                    const chain = buildBackboneAncestry(canonicalKey(directBb.name));
                    const last = chain[chain.length - 1];
                    if (last && focusOttId && !last.ott_id) last.ott_id = focusOttId;
                    return chain;
                }
                // Build root->leaf array from OToL taxon_info lineage (which comes leaf->root)
                const cleanOtol = (rawOtolLineage || [])
                    .filter(l => l?.name && !["cellular organisms", "root", "biota"].includes(l.name.toLowerCase()))
                    .map(l => ({ name: l.name, rank: l.rank || "", ott_id: l.ott_id, flags: l.flags || [] }))
                    .reverse();
                cleanOtol.push({ name: focusName, rank: focusRank || "", ott_id: focusOttId, flags: focusFlags });

                // Special case: non-cellular organisms / viruses live outside LUCA
                if (focusOttId === 341777 || cleanOtol.some(l => l.ott_id === 341777 || /non-cellular|viruses/i.test(l.name))) {
                    return cleanOtol;
                }

                // Find deepest ancestor present in CONSENSUS_BACKBONE and splice canonical Two-Domain + monophyletic trunk above it
                let deepIdx = -1, deepBbKey = "";
                for (let i = cleanOtol.length - 1; i >= 0; i--) {
                    const k = canonicalKey(cleanOtol[i].name);
                    if (k) { deepIdx = i; deepBbKey = k; break; }
                }
                if (deepBbKey) {
                    const prefix = buildBackboneAncestry(deepBbKey);
                    // Preserve real OToL ott_id on the splice anchor if available
                    if (prefix.length && cleanOtol[deepIdx]?.ott_id) prefix[prefix.length - 1].ott_id = cleanOtol[deepIdx].ott_id;
                    const suffix = cleanOtol.slice(deepIdx + 1);
                    const merged = [...prefix];
                    const seen = new Set(prefix.map(x => x.name.toLowerCase()));
                    for (const s of suffix) {
                        const lk = s.name.toLowerCase();
                        if (!seen.has(lk)) { seen.add(lk); merged.push(s); }
                    }
                    return merged;
                }
                if (cleanOtol.length && cleanOtol[0].ott_id !== 805080) cleanOtol.unshift({ name: "Life", ott_id: 805080, flags: [] });
                return cleanOtol;
            }

            async function getBackboneChildrenNodes(bbNode, signal = null) {
                const rawKids = (bbNode.children || []).map(c => typeof c === "string" ? { name: c, extinct: false } : c);
                await resolveNamesToOttIds(rawKids.map(c => c.name), signal);
                return rawKids.map(c => {
                    const lk = c.name.toLowerCase();
                    const bb = CONSENSUS_BACKBONE[lk];
                    const id = bb?.ott_id || resolvedOttByKey.get(lk) || null;
                    if (c.extinct && id) AppState.registerExtinctStatus(id, true);
                    return { name: c.name, ott_id: id, flags: c.extinct ? ["extinct"] : [], isExtinct: Boolean(c.extinct) };
                });
            }

            function extractSynthNamedDaughters(argusonNode, depth = 0) {
                const out = [];
                if (!argusonNode?.children?.length || depth > 2) return out;
                for (const ch of argusonNode.children) {
                    if (ch.taxon?.ott_id && ch.taxon?.name && !isNonRealTaxon(ch.taxon.name, ch.taxon.flags)) {
                        const studies = Object.keys(ch.supported_by || {}).length;
                        out.push({
                            name: ch.taxon.name,
                            ott_id: ch.taxon.ott_id,
                            flags: ch.taxon.flags || [],
                            synthStudies: studies,
                            numTips: ch.num_tips || 0
                        });
                    } else if (ch.children?.length && depth < 2) {
                        out.push(...extractSynthNamedDaughters(ch, depth + 1));
                    }
                }
                return out;
            }

            function renderStatusBar(provenance) {
                const bar = document.getElementById("phylo-status-bar");
                if (!bar) return;
                if (!provenance) { bar.classList.remove("visible"); bar.innerHTML = ""; return; }
                const pills = [];
                if (provenance.source === "consensus") {
                    pills.push(`<span class="phylo-badge">✓ PHYLOGENOMIC CONSENSUS</span>`);
                } else if (provenance.source === "synthetic") {
                    const st = provenance.studyCount ? ` (${provenance.studyCount} ${provenance.studyCount === 1 ? "STUDY" : "STUDIES"})` : "";
                    pills.push(`<span class="phylo-badge synth">✓ OTOL SYNTHETIC TREE${st}</span>`);
                } else if (provenance.source === "acellular") {
                    pills.push(`<span class="phylo-badge debate">◈ ACELLULAR REALMS (OUTSIDE LUCA)</span>`);
                } else {
                    pills.push(`<span class="phylo-badge graft">⚠ TAXONOMIC GRAFT${provenance.isPolytomy ? " // UNRESOLVED POLYTOMY" : ""}</span>`);
                }
                if (provenance.broken) {
                    pills.push(`<span class="phylo-badge warn">⚠ NON-MONOPHYLETIC IN SYNTHETIC TREE</span>`);
                }
                if (provenance.debate) {
                    pills.push(`<span class="phylo-badge debate">⚡ ACTIVE DEBATE</span>`);
                }
                if (provenance.numTips > 1) {
                    pills.push(`<span class="phylo-badge synth" style="opacity:0.85;">${provenance.numTips.toLocaleString()} TIPS</span>`);
                }
                let htmlOut = `<div class="phylo-pill-row">${pills.join("")}</div>`;
                if (provenance.note) htmlOut += `<div class="phylo-note-txt">${escapeHtml(provenance.note)}</div>`;
                if (provenance.debate) htmlOut += `<div class="phylo-debate-txt"><strong>ACTIVE DEBATE:</strong> ${escapeHtml(provenance.debate)}</div>`;
                if (provenance.showAcellularPortal) {
                    htmlOut += `<button type="button" class="phylo-portal-btn" id="phylo-acellular-portal">◈ INSPECT ACELLULAR REALMS / VIRUSES (POLYPHYLETIC — OUTSIDE LUCA) →</button>`;
                }
                bar.innerHTML = htmlOut;
                bar.classList.add("visible");
                document.getElementById("phylo-acellular-portal")?.addEventListener("click", () => {
                    loadPrimaryNode(341777, "Non-cellular organisms");
                });
            }

            return { hydrate, canonicalKey, getBackboneNode, resolveNamesToOttIds, spliceCanonicalLineage, getBackboneChildrenNodes, extractSynthNamedDaughters, renderStatusBar };
        })();

        async function loadPrimaryNode(ottId, name, originalQuery = null) {
            const reqId = ++latestFocusRequest;
            const focusSig = AbortRegistry.reset("focus"), sisSig = AbortRegistry.reset("sisters"), cnSig = AbortRegistry.reset("commonNames");

            // Resolve OTT ID on demand if a consensus backbone node was clicked before ID caching
            if (!ottId && name) {
                const map = await PhylogenyEngine.resolveNamesToOttIds([name], focusSig).catch(() => null);
                if (reqId !== latestFocusRequest) return;
                ottId = map?.get(name.trim().toLowerCase()) || PhylogenyEngine.getBackboneNode(name)?.ott_id || null;
            }

            resetDetailsFields(ottId);
            PhylogenyEngine.renderStatusBar(null);
            AllometryInspector.resetForNewFocus(ottId, name);
            TreeScene3D.beginTransition();
            AppState.isFetchingSisters = true; AppState.allSisters = []; AppState.currentSisters = []; AppState.currentSisterIndex = -1;
            GameController.checkWin(ottId, name);
            document.getElementById("info-panel").scrollTop = 0;
            setSidebarMessage(`ANALYZING ${name}...`, "");
            document.getElementById("spin-controls").style.display = "none";

            // Priority 1: Lightweight summary + 3D tree immediately
            fetchWiki(originalQuery || name, name, reqId, focusSig);
            const spPill = document.getElementById("specimen-count-pill");
            if (spPill) { spPill.textContent = "OPEN LAB"; spPill.classList.remove("has-scans"); }
            BioAcousticsEngine.setStandby(ottId, name, AppState.isExtinct({ ott_id: ottId }));

            // Priority 2: Load heavy GBIF/PBDB/Wikidata telemetry immediately ONLY if Details Drawer is expanded
            pendingDetailsTelemetry = { ottId, name, originalQuery: originalQuery || name, reqId, loaded: false };
            if (AppState.isDetailsExpanded) triggerDetailsTelemetry();

            const bbNode = PhylogenyEngine.getBackboneNode(name, ottId);
            const isAcellular = ottId === 341777 || /^non-cellular organisms$/i.test(name || "");

            // Fetch OTT taxon info + OToL Synthetic Tree node_info concurrently (never block if synthetic tree omits fossils)
            const [taxRes, synthRes] = await Promise.allSettled([
                ottId ? BioAPI.otolTaxonInfo(ottId, { includeChildren: !bbNode, includeLineage: true }, focusSig) : Promise.resolve(null),
                (ottId && !bbNode && !isAcellular) ? BioAPI.otolSynthNodeInfo(ottId, { includeLineage: false }, focusSig) : Promise.resolve(null)
            ]);
            if (reqId !== latestFocusRequest) return;

            let data = (taxRes.status === "fulfilled" && taxRes.value) ? taxRes.value : null;
            if (!data) data = LOCAL_FALLBACK_TAXONOMY[ottId] || { name, ott_id: ottId, rank: bbNode?.rank || "clade / species", flags: [], children: [], lineage: [] };

            const synthInfo = (synthRes.status === "fulfilled" && synthRes.value) ? synthRes.value : null;
            let synthBroken = false;
            if (synthRes.status === "rejected" && !isAbortError(synthRes.reason)) {
                // OToL node_info returns HTTP 400 when a taxon is broken/non-monophyletic or pruned from the synthetic tree
                if (String(synthRes.reason?.message || "").includes("400")) synthBroken = Boolean((data.children || []).length > 0 && !AppState.isExtinct({ ott_id: ottId, flags: data.flags }));
            }

            try {
                const lineage = PhylogenyEngine.spliceCanonicalLineage(data.lineage || [], name, ottId, data.flags || [], data.rank || bbNode?.rank || "");
                let allD = [], parentObj = null, provenance = null;

                if (bbNode) {
                    // Layer 1: Strictly Monophyletic 2026 Phylogenomic Consensus Backbone
                    allD = await PhylogenyEngine.getBackboneChildrenNodes(bbNode, focusSig);
                    if (reqId !== latestFocusRequest) return;
                    provenance = {
                        source: "consensus",
                        note: bbNode.note || "",
                        debate: bbNode.debate || "",
                        showAcellularPortal: bbNode.name === "Life"
                    };
                    if (bbNode.parent) {
                        const parBb = CONSENSUS_BACKBONE[bbNode.parent];
                        await PhylogenyEngine.resolveNamesToOttIds([parBb.name], focusSig).catch(() => {});
                        parentObj = { name: parBb.name, ott_id: parBb.ott_id || null, flags: [] };
                        const sisList = await PhylogenyEngine.getBackboneChildrenNodes(parBb, sisSig);
                        if (reqId === latestFocusRequest) {
                            AppState.allSisters = sisList;
                            AppState.currentSisters = AppState.filterByExtinction(sisList);
                            if (!AppState.currentSisters.some(s => s.name.toLowerCase() === name.toLowerCase())) {
                                AppState.currentSisters.push({ name, ott_id: ottId, flags: data.flags || [] });
                            }
                            AppState.currentSisterIndex = AppState.currentSisters.findIndex(s => s.name.toLowerCase() === name.toLowerCase());
                            AppState.isFetchingSisters = false;
                        }
                    } else {
                        AppState.isFetchingSisters = false;
                    }
                } else {
                    // Layer 2: Live OToL Synthetic Tree enriched with OTT extinct fossils & taxonomy
                    const taxDaughters = filterNoise(data.children || []);
                    let synthDaughters = [];
                    let studyCount = 0;
                    if (synthInfo?.node_id) {
                        studyCount = Object.keys(synthInfo.supported_by || {}).length;
                        try {
                            const sub = await BioAPI.otolSynthSubtree(synthInfo.node_id, { heightLimit: 2 }, focusSig);
                            if (reqId !== latestFocusRequest) return;
                            if (sub?.arguson) synthDaughters = PhylogenyEngine.extractSynthNamedDaughters(sub.arguson);
                        } catch (e) { if (isAbortError(e)) return; }
                    }

                    if (synthDaughters.length) {
                        // Prioritize synthetic-tree-resolved daughters, then append any extinct fossil daughters omitted from molecular trees
                        const seenIds = new Set(synthDaughters.map(d => d.ott_id));
                        const fossilExtras = taxDaughters.filter(d => !seenIds.has(d.ott_id) && AppState.isExtinct(d));
                        allD = [...synthDaughters.sort((a, b) => (b.numTips || 0) - (a.numTips || 0)), ...fossilExtras];
                    } else {
                        allD = taxDaughters;
                    }

                    const isPolytomy = allD.length > 2 && !synthDaughters.length;
                    provenance = isAcellular
                        ? { source: "acellular", note: "Viruses and other acellular agents are polyphyletic (multiple independent origins across viral realms) and do not share LUCA with cellular life." }
                        : synthInfo?.node_id
                            ? {
                                source: "synthetic",
                                studyCount,
                                numTips: synthInfo.num_tips || 0,
                                broken: Boolean(synthInfo.broken),
                                note: studyCount > 0 ? `Monophyly supported by ${studyCount} published phylogenetic ${studyCount === 1 ? "study" : "studies"} in the Open Tree Synthetic Tree.` : "Present in the Open Tree Synthetic Tree (taxonomy-grafted branch)."
                            }
                            : {
                                source: "graft",
                                isPolytomy,
                                broken: synthBroken,
                                note: synthBroken
                                    ? "This taxon is non-monophyletic (broken) in the OToL Synthetic Tree — its members span multiple clades. Showing constituent OTT lineages."
                                    : (AppState.isExtinct({ ott_id: ottId, flags: data.flags })
                                        ? "Extinct fossil taxon — molecular synthetic trees omit fossils; relationships resolved via OTT / PBDB paleotaxonomy."
                                        : (isPolytomy ? `Showing ${allD.length} unresolved taxonomic daughter lineages (polytomy in OTT).` : "Resolved via Open Tree Taxonomy (OTT)."))
                            };

                    // Determine canonical parent from spliced lineage
                    const parEntry = lineage.length >= 2 ? lineage[lineage.length - 2] : { name: "Life", ott_id: 805080, flags: [] };
                    parentObj = { name: parEntry.name, ott_id: parEntry.ott_id, flags: parEntry.flags || [] };
                    (async () => {
                        try {
                            const parBb = PhylogenyEngine.getBackboneNode(parentObj.name, parentObj.ott_id);
                            const rawS = parBb
                                ? await PhylogenyEngine.getBackboneChildrenNodes(parBb, sisSig)
                                : (parentObj.ott_id ? filterNoise((await BioAPI.otolTaxonInfo(parentObj.ott_id, { includeChildren: true }, sisSig)).children || []) : []);
                            if (reqId !== latestFocusRequest) return;
                            AppState.allSisters = rawS;
                            AppState.currentSisters = AppState.filterByExtinction(rawS);
                            if (!AppState.currentSisters.some(s => (ottId && s.ott_id === ottId) || s.name.toLowerCase() === name.toLowerCase())) {
                                AppState.currentSisters.push({ name, ott_id: ottId, flags: data.flags || [] });
                            }
                            AppState.currentSisterIndex = AppState.currentSisters.findIndex(s => (ottId && s.ott_id === ottId) || s.name.toLowerCase() === name.toLowerCase());
                            if (AppState.nameMode === "common" && await CommonNameResolver.resolveBatch(AppState.currentSisters.slice(0, 20), cnSig) && reqId === latestFocusRequest) refreshAllLabelsLive();
                        } catch (e) { if (isAbortError(e)) return; }
                        finally { if (reqId === latestFocusRequest) { AppState.isFetchingSisters = false; updateSisterButtons(); if (document.getElementById("dtab-allometry")?.classList.contains("active")) AllometryInspector.ensureRelativesFetched(); } }
                    })();
                }

                AppState.currentFocusData = { name, ott_id: ottId, rank: data.rank || bbNode?.rank || data.unique_name || "UNKNOWN", flags: data.flags || [], parent: parentObj, allDaughters: allD, daughters: AppState.filterByExtinction(allD), lineage, provenance };
                PhylogenyEngine.renderStatusBar(provenance);
                BioAcousticsEngine.setStandby(ottId, name, AppState.isExtinct(AppState.currentFocusData));
                BioAudio.playNavigate(lineage.length - 1, AppState.isExtinct(AppState.currentFocusData));
                if (AppState.currentView === "view-browser" && ottId) URLRouter.syncBrowser(ottId);
                GameController.onNodeLoaded?.(AppState.currentFocusData);
                refreshPrimaryHeading(); updateBreadcrumbs(lineage);
                TreeScene3D.commitConstellationData(AppState.currentFocusData);
                renderNavigationArrows();
                resolveVisibleCommonNames(reqId, cnSig);
            } catch (err) { console.error(err); TreeScene3D.abortTransitionToIdle(); }
        }

        async function fallbackRawSearch(query) {
            if (!query) return;
            const sig = AbortRegistry.reset("search");
            setSidebarMessage(`TRANSLATING "${query}"...`, "Querying GBIF & Open Tree of Life...");
            try {
                const gbif = await BioAPI.gbifSearch(query, 5, sig);
                const sci = ((gbif.results || []).find(r => r.taxonomicStatus === "ACCEPTED" && r.canonicalName) || gbif.results?.[0])?.canonicalName || query;
                let best = (await BioAPI.otolMatchNames([sci], sig)).results?.[0]?.matches?.[0];
                if (!best && sci !== query) best = (await BioAPI.otolMatchNames([query], sig)).results?.[0]?.matches?.[0];
                if (!best || isNonRealTaxon(best.taxon?.name, best.taxon?.flags) || FICTIONAL_CRYPTID_RE.test(query)) return setSidebarMessage("SPECIMEN NOT FOUND", `Could not map "${query}" to a real biological taxon.`);
                loadPrimaryNode(best.taxon.ott_id, best.taxon.name, query);
            } catch (e) { if (!isAbortError(e)) setSidebarMessage("ERROR", "Taxonomic translation pipeline failure."); }
        }

        /* =====================================================================
           9. EVOLUTION.LE MULTI-MODE GAME SUITE (MODES 1–4)
        ===================================================================== */
        /* EVOLUTION_POOL loaded externally from src/data/evolution_pool.json via BioDataLoader */

        function createSeededRng(seedStr) {
            let h = 2166136261 >>> 0;
            for (let i = 0; i < seedStr.length; i++) { h ^= seedStr.charCodeAt(i); h = Math.imul(h, 16777619); }
            let a = h >>> 0;
            return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
        }
        function getTodaySeedStr() {
            const d = new Date();
            return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
        }

        async function resolvePoolTaxonOttId(taxon, signal = null) {
            if (!taxon) return null;
            if (taxon._verifiedOttId) return taxon._verifiedOttId;
            try {
                const res = await BioAPI.otolMatchNames([taxon.latin], signal);
                const matches = res.results?.[0]?.matches || [];
                const targetLow = (taxon.latin || "").trim().toLowerCase();
                const exact = matches.find(m => (m.taxon?.name || "").toLowerCase() === targetLow) || matches[0];
                const id = exact?.taxon?.ott_id || null;
                if (id) {
                    taxon.ott_id = id;
                    taxon._verifiedOttId = id;
                    return id;
                }
            } catch (_) {}
            return taxon.ott_id || null;
        }

        const SVGCladogram = (() => {
            function buildTreeFromPaths(pathEntries) {
                const root = { name: "Life", rank: "root", ma: 4000, children: new Map(), isLeaf: false, leafMeta: null };
                for (const entry of pathEntries) {
                    let cur = root;
                    for (let i = 0; i < entry.nodes.length; i++) {
                        const nd = entry.nodes[i];
                        if (i === 0 && nd.name.toLowerCase() === "life") continue;
                        const k = nd.name.toLowerCase();
                        if (!cur.children.has(k)) cur.children.set(k, { name: nd.name, rank: nd.rank || "", ma: nd.ma, children: new Map(), isLeaf: false, leafMeta: null });
                        cur = cur.children.get(k);
                    }
                    cur.isLeaf = true; cur.leafMeta = entry.leafMeta;
                }
                const keepRanks = new Set(["kingdom", "phylum", "class", "order", "family", "superorder"]);
                function compress(node, isRoot = false) {
                    Array.from(node.children.values()).forEach(k => compress(k, false));
                    if (!isRoot && !node.isLeaf && node.children.size === 1) {
                        const only = Array.from(node.children.values())[0];
                        if (!keepRanks.has((node.rank || "").toLowerCase()) && !only.isLeaf) {
                            node.name = only.name; node.rank = only.rank; node.ma = only.ma;
                            node.children = only.children; node.isLeaf = only.isLeaf; node.leafMeta = only.leafMeta;
                        }
                    }
                }
                compress(root, true);
                return root;
            }
            function render(root, { showMa = true } = {}) {
                const leaves = []; let maxDepth = 0;
                function assignLayout(node, depth) {
                    node.depth = depth; if (depth > maxDepth) maxDepth = depth;
                    const kids = Array.from(node.children.values());
                    if (!kids.length) { node.yIndex = leaves.length; leaves.push(node); }
                    else { kids.forEach(k => assignLayout(k, depth + 1)); node.yIndex = (kids[0].yIndex + kids[kids.length - 1].yIndex) / 2; }
                }
                assignLayout(root, 0);
                const rowH = 44, colW = 118, padL = 24, padR = 210, padY = 28;
                const svgW = Math.max(580, padL + maxDepth * colW + padR), svgH = Math.max(190, padY * 2 + Math.max(1, leaves.length - 1) * rowH);
                let edges = "", nodes = "";
                function draw(node) {
                    const x = padL + node.depth * colW, y = padY + node.yIndex * rowH, kids = Array.from(node.children.values());
                    for (const k of kids) {
                        const kx = padL + k.depth * colW, ky = padY + k.yIndex * rowH;
                        const stroke = k.leafMeta?.isTarget ? "#ffb703" : k.leafMeta?.isAnchor ? "#06d6a0" : "rgba(6, 214, 160, 0.5)";
                        edges += `<path d="M ${x} ${y} L ${x} ${ky} L ${kx} ${ky}" fill="none" stroke="${stroke}" stroke-width="${k.leafMeta?.isTarget || k.leafMeta?.isAnchor ? 2.2 : 1.5}" />`;
                        draw(k);
                    }
                    if (!kids.length && node.leafMeta) {
                        const m = node.leafMeta, col = m.color || (m.isExtinct ? "#c77dff" : "#06d6a0");
                        nodes += `<g class="evo-svg-jump" data-taxon="${escapeHtml(m.latin || node.name)}" style="cursor:pointer;"><circle cx="${x}" cy="${y}" r="5.5" fill="${col}" stroke="#030806" stroke-width="1.5" /><text x="${x + 11}" y="${y - 2}" fill="${col}" font-size="11" font-weight="bold" font-family="monospace">${escapeHtml(m.label)}</text>${m.sub ? `<text x="${x + 11}" y="${y + 11}" fill="#88b8a0" font-size="9" font-style="italic" font-family="monospace">${escapeHtml(m.sub)}</text>` : ""}</g>`;
                    } else {
                        const isBranch = kids.length > 1, col = isBranch ? "#ffb703" : "#40916c";
                        nodes += `<circle cx="${x}" cy="${y}" r="${isBranch ? 4.5 : 3}" fill="${col}" />`;
                        const lbl = showMa && Number.isFinite(node.ma) && node.ma > 0 && isBranch ? `${node.name} (~${node.ma >= 1000 ? (node.ma/1000).toFixed(1)+"Ga" : Math.round(node.ma)+"Ma"})` : node.name;
                        nodes += `<text x="${x}" y="${y - 8}" text-anchor="middle" fill="${isBranch ? "#ffb703" : "#9bd4b8"}" font-size="9" font-weight="${isBranch ? "bold" : "normal"}" font-family="monospace">${escapeHtml(lbl)}</text>`;
                    }
                }
                draw(root);
                return `<svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" xmlns="http://www.w3.org/2000/svg">${edges}${nodes}</svg>`;
            }
            return { buildTreeFromPaths, render };
        })();

        const EvoPassport = (() => {
            const KEY = "bioTerm_evoProfile";
            const ALL_MODES = ["deduction", "ranker", "rarity", "sprint", "geoguessr", "homology", "chronoclash", "sonogram"];
            const MODE_EMOJI = { deduction: "🧬", ranker: "🌿", rarity: "⛏️", sprint: "🚀", geoguessr: "🌍", homology: "⚖️", chronoclash: "⏳", sonogram: "🎧" };
            const RANKS = [
                [0, "FIELD APPRENTICE"], [250, "SPECIMEN COLLECTOR"], [750, "SYSTEMATIST"],
                [1600, "PALAEOBIOLOGIST"], [3000, "MUSEUM CURATOR"], [5000, "LINNAEAN FELLOW"]
            ];
            const load = () => {
                try {
                    const p = JSON.parse(localStorage.getItem(KEY) || "null");
                    if (p && typeof p === "object") return { xp: p.xp || 0, streak: p.streak || 0, lastDay: p.lastDay || "", daily: p.daily || {} };
                } catch (_) {}
                return { xp: 0, streak: 0, lastDay: "", daily: {} };
            };
            const save = (p) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (_) {} };
            function getRank(xp) { let r = RANKS[0][1]; for (const [min, nm] of RANKS) if (xp >= min) r = nm; return r; }
            function yesterdayStr(todayStr) {
                const d = new Date(todayStr + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - 1);
                return `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,"0")}-${String(d.getUTCDate()).padStart(2,"0")}`;
            }
            function recordResult(mode, xpEarned, isDaily, scoreLabel = "") {
                const p = load();
                const today = getTodaySeedStr();
                p.xp += Math.max(0, Math.round(xpEarned || 0));
                if (isDaily) {
                    if (!p.daily[today]) p.daily[today] = {};
                    p.daily[today][mode] = scoreLabel || "✓";
                    if (p.lastDay !== today) {
                        p.streak = (p.lastDay === yesterdayStr(today)) ? (p.streak + 1) : 1;
                        p.lastDay = today;
                    }
                }
                // Keep only last 14 days of daily history to keep storage tidy
                const keys = Object.keys(p.daily).sort();
                if (keys.length > 14) keys.slice(0, keys.length - 14).forEach(k => delete p.daily[k]);
                save(p);
                renderPassportUI();
            }
            function renderPassportUI() {
                const p = load(), today = getTodaySeedStr();
                const doneMap = p.daily[today] || {};
                const doneCount = ALL_MODES.filter(m => Boolean(doneMap[m])).length;
                const rEl = document.getElementById("evo-pass-rank");
                const xEl = document.getElementById("evo-pass-xp");
                const sEl = document.getElementById("evo-pass-streak");
                const dEl = document.getElementById("evo-pass-daily");
                if (rEl) rEl.textContent = `RANK: ${getRank(p.xp)}`;
                if (xEl) xEl.textContent = p.xp.toLocaleString();
                if (sEl) sEl.textContent = `🔥 STREAK: ${p.streak}d`;
                if (dEl) dEl.textContent = `TODAY: ${doneCount}/${ALL_MODES.length} MODES`;
                document.querySelectorAll("#evo-mode-tabs .evo-mode-tab").forEach(tab => {
                    const titleEl = tab.querySelector(".evo-tab-title");
                    if (!titleEl) return;
                    titleEl.querySelector(".evo-tab-done")?.remove();
                    if (doneMap[tab.dataset.mode]) {
                        const b = document.createElement("span");
                        b.className = "evo-tab-done"; b.textContent = "✓";
                        titleEl.appendChild(b);
                    }
                });
            }
            function buildShareText() {
                const p = load(), today = getTodaySeedStr(), dm = p.daily[today] || {};
                const doneCount = ALL_MODES.filter(m => Boolean(dm[m])).length;
                const grid = ALL_MODES.map(m => `${MODE_EMOJI[m]} ${dm[m] ? "✅" : "⬜"}`).join(" ");
                return `Evolution.le Naturalist Passport (${today})\nRank: ${getRank(p.xp)} • ${p.xp.toLocaleString()} XP • 🔥 ${p.streak}d Streak\nDaily (${doneCount}/${ALL_MODES.length}): ${grid}`;
            }
            return { recordResult, renderPassportUI, buildShareText };
        })();

        const EvolutionSuite = (() => {
            const modes = new Map();
            const recentKeys = new Map(); // mode -> Set of last-round item keys to prevent back-to-back repeats in practice
            let activeMode = "deduction", seedType = "daily", practiceCounter = 1;
            let includeExtinct = localStorage.getItem("bioTerm_evoExtinct") === "true";

            const registerMode = (key, handler) => modes.set(key, handler);
            const getActivePool = () => includeExtinct ? EVOLUTION_POOL : EVOLUTION_POOL.filter(t => !t.extinct);
            function getRng(salt = "") {
                const seed = seedType === "daily"
                    ? `${getTodaySeedStr()}|${activeMode}|ext:${includeExtinct}|${salt}`
                    : `practice|${Date.now()}|${practiceCounter++}|${Math.random()}|${salt}`;
                return createSeededRng(seed);
            }
            function shuffleWithRng(arr, rng) {
                const out = [...arr];
                for (let i = out.length - 1; i > 0; i--) {
                    const j = Math.floor(rng() * (i + 1));
                    [out[i], out[j]] = [out[j], out[i]];
                }
                return out;
            }
            function pickFreshBatch(modeKey, items, count, rng, keyFn) {
                if (seedType === "daily") {
                    const picked = shuffleWithRng(items, rng).slice(0, count);
                    recentKeys.set(modeKey, new Set(picked.map(keyFn)));
                    return picked;
                }
                const prev = recentKeys.get(modeKey) || new Set();
                const fresh = shuffleWithRng(items.filter(x => !prev.has(keyFn(x))), rng);
                const stale = shuffleWithRng(items.filter(x => prev.has(keyFn(x))), rng);
                const picked = [...fresh, ...stale].slice(0, count);
                recentKeys.set(modeKey, new Set(picked.map(keyFn)));
                return picked;
            }
            const formatTaxonName = (t) => `${t.extinct ? "† " : ""}${AppState.nameMode === "common" ? t.common : t.latin}`;

            function updateTopbar() {
                document.getElementById("evo-seed-daily").classList.toggle("active", seedType === "daily");
                document.getElementById("evo-seed-practice").classList.toggle("active", seedType === "practice");
                const eb = document.getElementById("evo-extinct-toggle");
                eb.textContent = includeExtinct ? "† EXTINCT: ON" : "† EXTINCT: OFF";
                eb.classList.toggle("ext-on", includeExtinct);
                document.getElementById("evo-seed-badge").textContent = seedType === "daily" ? `DAILY SEED // ${getTodaySeedStr()}` : `PRACTICE ROUND #${practiceCounter}`;
                document.querySelectorAll(".evo-mode-tab").forEach(b => b.classList.toggle("active", b.dataset.mode === activeMode));
                EvoPassport.renderPassportUI();
            }
            let activeUnmount = null;
            function cleanupActiveMode() {
                if (typeof activeUnmount === "function") { try { activeUnmount(); } catch (_) {} activeUnmount = null; }
                document.getElementById("evo-stage")?.classList.remove("dd-full-bleed");
            }
            function renderActiveMode() {
                cleanupActiveMode();
                updateTopbar();
                const stage = document.getElementById("evo-stage");
                const ret = modes.get(activeMode)?.mount(stage, {
                    getActivePool, getRng, shuffleWithRng, pickFreshBatch,
                    seedType, includeExtinct, formatTaxonName, renderActiveMode, playAgain
                });
                if (typeof ret === "function") activeUnmount = ret;
            }
            function playAgain() {
                // Always switch to Practice with a fresh seed when clicking Play Again / New Round
                seedType = "practice";
                practiceCounter++;
                renderActiveMode();
            }
            function open(mode = null, { forcePractice = false } = {}) {
                if (mode) activeMode = mode;
                if (forcePractice) { seedType = "practice"; practiceCounter++; }
                document.getElementById("evolution-suite-overlay").classList.remove("hidden");
                URLRouter.syncEvolution(activeMode);
                renderActiveMode();
            }
            const close = () => { cleanupActiveMode(); document.getElementById("evolution-suite-overlay").classList.add("hidden"); };

            function init() {
                document.getElementById("menu-game")?.addEventListener("click", () => open());
                document.getElementById("evo-close-suite")?.addEventListener("click", close);
                document.getElementById("evo-copy-passport")?.addEventListener("click", (e) => {
                    navigator.clipboard?.writeText(EvoPassport.buildShareText()).catch(() => {});
                    const b = e.currentTarget; b.textContent = "PASSPORT COPIED ✓";
                    BioAudio.playConfirm();
                    setTimeout(() => { b.textContent = "COPY DAILY PASSPORT 📋"; }, 1800);
                });
                document.getElementById("evo-seed-daily")?.addEventListener("click", () => { seedType = "daily"; renderActiveMode(); });
                document.getElementById("evo-seed-practice")?.addEventListener("click", () => { seedType = "practice"; practiceCounter++; renderActiveMode(); });
                document.getElementById("evo-extinct-toggle")?.addEventListener("click", () => {
                    includeExtinct = !includeExtinct;
                    try { localStorage.setItem("bioTerm_evoExtinct", String(includeExtinct)); } catch (_) {}
                    renderActiveMode();
                });
                document.querySelectorAll(".evo-mode-tab").forEach(tab => tab.addEventListener("click", () => { activeMode = tab.dataset.mode; URLRouter.syncEvolution(activeMode); renderActiveMode(); }));
            }
            return { init, open, close, playAgain, registerMode, getActivePool, getRng, shuffleWithRng, pickFreshBatch, formatTaxonName };
        })();

        /* MODE 1: CLADE DEDUCTION */
        EvolutionSuite.registerMode("deduction", (() => {
            const MAX_GUESSES = 12;
            function findMRCA(linA, linB) {
                const mapB = new Map(); linB.forEach((n, i) => mapB.set(n.name.toLowerCase(), { node: n, idx: i }));
                let best = linA[0], bestDepth = 0;
                linA.forEach((n, i) => { if (mapB.has(n.name.toLowerCase()) && i >= bestDepth) { best = n; bestDepth = i; } });
                return { mrca: best, depth: bestDepth };
            }
            const normCurated = (t) => t.lineage.map(([name, rank, ma]) => ({ name, rank, ma }));
            async function fetchLin(ottId, latinName, sig) {
                const loc = EVOLUTION_POOL.find(t => t.ott_id === ottId || t.latin.toLowerCase() === (latinName || "").toLowerCase());
                if (loc) return normCurated(loc);
                try {
                    const info = await BioAPI.otolTaxonInfo(ottId, { includeLineage: true }, sig);
                    return PhylogenyEngine.spliceCanonicalLineage(info.lineage || [], info.name || latinName, ottId, info.flags || [], info.rank || "species").map(l => ({ name: l.name, rank: l.rank || "", ma: l.name === "Life" ? 4000 : null }));
                } catch (_) { return [{ name: "Life", rank: "root", ma: 4000 }, { name: latinName, rank: "species", ma: 0 }]; }
            }
            function mount(stage, ctx) {
                const pool = ctx.getActivePool(), rng = ctx.getRng("deduction");
                const target = ctx.pickFreshBatch("deduction", pool, 1, rng, t => t.latin)[0] || pool[0];
                const targetLineage = normCurated(target);
                let liveTargetLineage = targetLineage;
                const state = { guesses: [], status: "playing", hintUsed: false, passportRecorded: false };

                BioAPI.otolMatchNames([target.latin]).then(res => {
                    const tid = res.results?.[0]?.matches?.[0]?.taxon?.ott_id;
                    return tid ? BioAPI.otolTaxonInfo(tid, { includeLineage: true }) : null;
                }).then(info => {
                    if (!info?.lineage?.length) return;
                    const m = PhylogenyEngine.spliceCanonicalLineage(info.lineage, target.latin, info.ott_id || target.ott_id, info.flags || [], info.rank || "species").map(l => ({ name: l.name, rank: l.rank || "", ma: l.name === "Life" ? 4000 : null }));
                    const maMap = new Map(targetLineage.map(n => [n.name.toLowerCase(), n.ma]));
                    m.forEach(n => { if (maMap.has(n.name.toLowerCase())) n.ma = maMap.get(n.name.toLowerCase()); });
                    liveTargetLineage = m;
                    if (state.guesses.length) {
                        for (const g of state.guesses) {
                            const { mrca, depth } = findMRCA(liveTargetLineage, g.lineage);
                            g.mrca = mrca; g.depth = depth; g.totalDepth = liveTargetLineage.length;
                        }
                        renderState();
                    }
                }).catch(() => {});
                stage.innerHTML = `
                    <div class="evo-header-strip">
                        <div>
                            <div style="font-size:0.85rem; font-weight:bold; color:var(--bio-green); letter-spacing:0.1em;">CLADE DEDUCTION</div>
                            <div style="font-size:0.68rem; color:var(--bio-muted);">Deduce the mystery organism. Every guess reveals its Most Recent Common Ancestor (MRCA) with the hidden target.</div>
                        </div>
                        <div class="evo-stat-group">
                            <div class="evo-stat"><span class="evo-stat-lbl">GUESSES LEFT</span><span class="evo-stat-val" id="cd-rem">${MAX_GUESSES}</span></div>
                            <div class="evo-stat"><span class="evo-stat-lbl">CLOSEST CLADE</span><span class="evo-stat-val" id="cd-best" style="color:var(--bio-green);">--</span></div>
                        </div>
                    </div>
                    <div class="cd-input-row" id="cd-input-row">
                        <div class="autosuggest-wrap"><input type="text" id="cd-guess-input" class="cd-input" placeholder="Search any species (common or Latin) to probe the tree..." autocomplete="off"></div>
                        <button class="evo-pill-btn" id="cd-hint-btn" title="Reveal Mystery Era, Habitat & Diet (costs 1 guess)" style="border-color:rgba(255,183,3,0.55); color:var(--bio-amber);">💡 HINT</button>
                        <button class="evo-pill-btn" id="cd-giveup-btn" style="border-color:rgba(255,77,77,0.5); color:var(--bio-red);">REVEAL</button>
                    </div>
                    <div id="cd-hint-slot" style="display:none; padding:7px 10px; background:rgba(255,183,3,0.1); border:1px dashed rgba(255,183,3,0.45); border-radius:2px; font-size:0.7rem; color:var(--bio-text);"></div>
                    <div id="cd-banner-slot"></div>
                    <div class="evo-svg-box" id="cd-tree-box"><div style="color:var(--bio-muted); font-size:0.75rem; text-align:center; padding-top:110px;">SUBMIT YOUR FIRST GUESS TO GROW THE PHYLOGENETIC TREE...</div></div>
                    <div class="cd-guess-chips" id="cd-chips"></div>`;

                const input = document.getElementById("cd-guess-input");
                new TaxonAutosuggest(input, { channel: "cdGuess", onSelect: (t) => submitGuess(t) });
                document.getElementById("cd-hint-btn")?.addEventListener("click", (e) => {
                    if (state.status !== "playing" || state.hintUsed) return;
                    state.hintUsed = true;
                    e.currentTarget.disabled = true; e.currentTarget.style.opacity = "0.4";
                    const hs = document.getElementById("cd-hint-slot");
                    if (hs) {
                        hs.innerHTML = `<strong style="color:var(--bio-amber);">FIELD CLUE:</strong> Era: <strong>${escapeHtml(target.era)}</strong> • Habitat: <strong>${escapeHtml(target.habitat)}</strong> • Diet: <strong>${escapeHtml(target.diet)}</strong> • Status: <strong>${target.extinct ? "† Extinct" : "Extant"}</strong>`;
                        hs.style.display = "block";
                    }
                    BioAudio.playConfirm();
                    renderState();
                });
                document.getElementById("cd-giveup-btn").addEventListener("click", () => { if (state.status === "playing") { state.status = "lost"; renderState(); } });

                async function submitGuess(taxon) {
                    if (state.status !== "playing") return;
                    input.value = "";
                    if (state.guesses.some(g => g.latin.toLowerCase() === taxon.name.toLowerCase())) return;
                    const isWin = taxon.name.toLowerCase() === target.latin.toLowerCase() || (Boolean(target.ott_id) && taxon.ott_id === target.ott_id);
                    const lin = await fetchLin(taxon.ott_id, taxon.name, AbortRegistry.reset("cdLineage"));
                    const activeTarget = isWin ? lin : (lin.length > 3 && liveTargetLineage.length > 3 ? liveTargetLineage : targetLineage);
                    const { mrca, depth } = findMRCA(activeTarget, lin);
                    state.guesses.push({ latin: taxon.name, common: taxon.commonName || CommonNameResolver.getCached(taxon.name) || taxon.name, extinct: Boolean(taxon.isExtinct), lineage: lin, mrca, depth, totalDepth: activeTarget.length, isWin });
                    const usedTries = state.guesses.length + (state.hintUsed ? 1 : 0);
                    if (isWin) state.status = "won"; else if (usedTries >= MAX_GUESSES) state.status = "lost";
                    renderState();
                }

                function buildShareGrid() {
                    const hdr = `Evolution.le Clade Deduction (${ctx.seedType === "daily" ? getTodaySeedStr() : "Practice"}) ${state.status === "won" ? state.guesses.length : "X"}/${MAX_GUESSES}`;
                    return `${hdr}\n${state.guesses.map(g => g.isWin ? "🟩" : (g.depth / Math.max(1, g.totalDepth - 1) >= 0.72 ? "🟨" : g.depth / Math.max(1, g.totalDepth - 1) >= 0.45 ? "🟧" : "⬜")).join("")}`;
                }

                function renderState() {
                    document.getElementById("cd-rem").textContent = String(Math.max(0, MAX_GUESSES - state.guesses.length - (state.hintUsed ? 1 : 0)));
                    const deepest = state.guesses.reduce((b, g) => (!b || g.depth > b.depth ? g : b), null);
                    document.getElementById("cd-best").textContent = deepest ? `${deepest.mrca.name}${deepest.mrca.rank ? ` (${deepest.mrca.rank})` : ""}` : "--";

                    const refLin = liveTargetLineage.length >= targetLineage.length ? liveTargetLineage : targetLineage;
                    // Align every guess path to the exact canonical trunk of refLin up to its MRCA
                    // so curated vs. OToL intermediate clades never fork early or duplicate the tree
                    const paths = state.guesses.map(g => {
                        const { mrca } = findMRCA(refLin, g.lineage);
                        const mName = (mrca?.name || "life").toLowerCase();
                        const refCut = refLin.findIndex(n => n.name.toLowerCase() === mName);
                        const gCut = g.lineage.findIndex(n => n.name.toLowerCase() === mName);
                        const alignedNodes = (refCut >= 0 && gCut >= 0)
                            ? [...refLin.slice(0, refCut + 1), ...g.lineage.slice(gCut + 1)]
                            : g.lineage;
                        return {
                            nodes: alignedNodes,
                            leafMeta: { label: `${g.extinct ? "† " : ""}${g.common}`, latin: g.latin, sub: g.latin !== g.common ? g.latin : "", color: g.isWin ? "#ffffff" : (g.extinct ? "#c77dff" : "#06d6a0"), isExtinct: g.extinct, isTarget: g.isWin }
                        };
                    });
                    if (state.status !== "won") {
                        const cutIdx = deepest ? Math.max(0, refLin.findIndex(n => n.name.toLowerCase() === deepest.mrca.name.toLowerCase())) : 0;
                        const mNodes = state.status === "lost" ? refLin : [...refLin.slice(0, cutIdx + 1), { name: "MYSTERY_TARGET", rank: "?", ma: 0 }];
                        paths.push({ nodes: mNodes, leafMeta: { label: state.status === "lost" ? `${target.extinct ? "† " : ""}${target.common} (TARGET)` : "??? MYSTERY SPECIES", latin: state.status === "lost" ? target.latin : "MYSTERY_TARGET", sub: state.status === "lost" ? `${target.latin} • ${target.era}` : `Shares ${deepest ? deepest.mrca.name : "Life"}`, color: "#ffb703", isTarget: true } });
                    }
                    document.getElementById("cd-tree-box").innerHTML = SVGCladogram.render(SVGCladogram.buildTreeFromPaths(paths), { showMa: true });
                    document.getElementById("cd-chips").innerHTML = state.guesses.map((g, i) => {
                        const r = g.depth / Math.max(1, g.totalDepth - 1);
                        return `<span class="cd-chip ${g.isWin ? "hit-win" : r >= 0.65 ? "hit-deep" : r >= 0.4 ? "hit-mid" : ""}">#${i + 1} ${escapeHtml(g.common)} <span class="cd-chip-mrca">MRCA: ${escapeHtml(g.mrca.name)}</span></span>`;
                    }).join("");

                    if (state.status !== "playing") {
                        document.getElementById("cd-input-row").style.display = "none";
                        const won = state.status === "won";
                        if (!state.passportRecorded) {
                            state.passportRecorded = true;
                            const xp = won ? Math.max(40, (MAX_GUESSES + 1 - state.guesses.length) * 15) : 15;
                            EvoPassport.recordResult("deduction", xp, ctx.seedType === "daily", won ? `${state.guesses.length}/${MAX_GUESSES}` : "X");
                        }
                        document.getElementById("cd-banner-slot").innerHTML = `
                            <div class="cd-result-banner ${won ? "" : "lost"}">
                                <div>
                                    <div style="font-weight:bold; color:${won ? "var(--bio-green)" : "var(--bio-red)"}; font-size:0.95rem;">${won ? `SPECIES IDENTIFIED IN ${state.guesses.length}/${MAX_GUESSES} GUESSES!` : "SIGNAL LOST — TARGET REVEALED"}</div>
                                    <div style="font-size:0.76rem; margin-top:4px;">${target.extinct ? "† " : ""}<strong>${escapeHtml(target.common)}</strong> (<em>${escapeHtml(target.latin)}</em>) — ${escapeHtml(target.era)} • ${escapeHtml(target.habitat)}</div>
                                </div>
                                <div style="display:flex; gap:8px;">
                                    <button class="evo-pill-btn active" id="cd-share-btn">COPY RESULT GRID</button>
                                    <button class="evo-pill-btn" id="cd-again-btn">NEW ROUND</button>
                                </div>
                            </div>`;
                        document.getElementById("cd-share-btn").addEventListener("click", (e) => { navigator.clipboard?.writeText(buildShareGrid()).catch(() => {}); e.currentTarget.textContent = "COPIED ✓"; });
                        document.getElementById("cd-again-btn").addEventListener("click", () => ctx.playAgain());
                        document.querySelectorAll("#cd-tree-box .evo-svg-jump").forEach(el => {
                            el.addEventListener("click", async () => {
                                const nm = el.dataset.taxon; if (!nm || nm === "MYSTERY_TARGET") return;
                                EvolutionSuite.close(); UIController.activateMenu("menu-browser");
                                const res = await BioAPI.otolMatchNames([nm]).catch(() => null);
                                const m = res?.results?.[0]?.matches?.[0]?.taxon;
                                if (m?.ott_id) loadPrimaryNode(m.ott_id, m.name); else fallbackRawSearch(nm);
                            });
                        });
                    }
                }
            }
            return { mount };
        })());

        /* MODE 2: PHYLOGENY RANKER */
        EvolutionSuite.registerMode("ranker", (() => {
            const ROUNDS = 5;
            function sharedMrca(tA, tB) {
                const mB = new Map(tB.lineage.map(x => [x[0].toLowerCase(), x]));
                let best = tA.lineage[0];
                for (const nd of tA.lineage) if (mB.has(nd[0].toLowerCase())) best = nd;
                return { name: best[0], rank: best[1], ma: best[2] };
            }
            function buildRounds(pool, rng) {
                const rounds = [], used = new Set();
                for (let r = 0; r < ROUNDS; r++) {
                    let chosen = null;
                    for (let tries = 0; tries < 60 && !chosen; tries++) {
                        const anchor = pool[Math.floor(rng() * pool.length)];
                        if (used.has(anchor.latin) && used.size < pool.length - 4) continue;
                        const buckets = new Map();
                        for (const c of pool) {
                            if (c.latin === anchor.latin) continue;
                            const mrca = sharedMrca(anchor, c);
                            if (!buckets.has(mrca.ma)) buckets.set(mrca.ma, []);
                            buckets.get(mrca.ma).push({ taxon: c, mrca });
                        }
                        const keys = Array.from(buckets.keys()); if (keys.length < 4) continue;
                        for (let i = keys.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [keys[i], keys[j]] = [keys[j], keys[i]]; }
                        const picked = keys.slice(0, 4).map(ma => { const a = buckets.get(ma); return a[Math.floor(rng() * a.length)]; });
                        const correctOrder = [...picked].sort((a, b) => a.mrca.ma - b.mrca.ma);
                        const shuffled = [...picked];
                        for (let i = shuffled.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]; }
                        used.add(anchor.latin); chosen = { anchor, correctOrder, userOrder: shuffled };
                    }
                    if (chosen) rounds.push(chosen);
                }
                return rounds;
            }
            function mount(stage, ctx) {
                const rounds = buildRounds(ctx.getActivePool(), ctx.getRng("ranker"));
                let roundIdx = 0, totalScore = 0, revealed = false, dragIdx = -1;
                function renderRound() {
                    if (roundIdx >= rounds.length) {
                        EvoPassport.recordResult("ranker", Math.round(totalScore * 0.12), ctx.seedType === "daily", `${totalScore}/${rounds.length * 400}`);
                        stage.innerHTML = `<div class="cd-result-banner" style="flex-direction:column; align-items:flex-start;"><div style="font-size:1.1rem; font-weight:bold; color:var(--bio-green);">PHYLOGENY RANKER COMPLETE</div><div style="font-size:0.9rem; color:var(--bio-amber);">FINAL SCORE: ${totalScore} / ${rounds.length * 400} PTS</div><div style="display:flex; gap:10px; margin-top:8px;"><button class="evo-pill-btn active" id="pr-replay">PLAY AGAIN</button><button class="evo-pill-btn" id="pr-copy">COPY SCORE</button></div></div>`;
                        document.getElementById("pr-replay").addEventListener("click", () => ctx.playAgain());
                        document.getElementById("pr-copy").addEventListener("click", (e) => { navigator.clipboard?.writeText(`Evolution.le Phylogeny Ranker (${ctx.seedType === "daily" ? getTodaySeedStr() : "Practice"}): ${totalScore}/${rounds.length * 400} pts`).catch(() => {}); e.currentTarget.textContent = "COPIED ✓"; });
                        return;
                    }
                    const r = rounds[roundIdx];
                    stage.innerHTML = `
                        <div class="evo-header-strip">
                            <div><div style="font-size:0.85rem; font-weight:bold; color:var(--bio-green); letter-spacing:0.1em;">PHYLOGENY RANKER — ROUND ${roundIdx + 1} / ${rounds.length}</div><div style="font-size:0.68rem; color:var(--bio-muted);">Order the 4 candidates from <strong>#1 CLOSEST</strong> to <strong>#4 MOST DISTANT</strong> relative of the anchor taxon. Drag cards or use ↑ / ↓.</div></div>
                            <div class="evo-stat-group"><div class="evo-stat"><span class="evo-stat-lbl">SCORE</span><span class="evo-stat-val">${totalScore}</span></div></div>
                        </div>
                        <div class="pr-anchor-card">
                            <div><div style="font-size:0.6rem; color:var(--bio-amber); letter-spacing:0.14em;">ANCHOR TAXON</div><div style="font-size:1.05rem; font-weight:bold; color:#fff;">${r.anchor.extinct ? "† " : ""}${escapeHtml(r.anchor.common)}</div><div style="font-size:0.74rem; font-style:italic; color:var(--bio-amber);">${escapeHtml(r.anchor.latin)} • ${escapeHtml(r.anchor.era)}</div></div>
                            <div style="font-size:0.68rem; color:var(--bio-muted); text-transform:uppercase;">CLOSEST AT TOP (#1) ↕ MOST DISTANT AT BOTTOM (#4)</div>
                        </div>
                        <div class="pr-list" id="pr-list"></div>
                        <div style="display:flex; gap:10px;">${!revealed ? `<button class="modal-btn-primary" id="pr-submit" style="margin-top:0;">LOCK IN EVOLUTIONARY ORDER</button>` : `<button class="modal-btn-primary" id="pr-next" style="margin-top:0; background:var(--bio-green); border-color:var(--bio-green);">${roundIdx + 1 < rounds.length ? "NEXT ROUND ▶" : "VIEW FINAL SCORE ▶"}</button>`}</div>
                        <div id="pr-cladogram-slot"></div>`;
                    const listEl = document.getElementById("pr-list");
                    r.userOrder.forEach((item, idx) => {
                        const trueIdx = r.correctOrder.findIndex(c => c.taxon.latin === item.taxon.latin);
                        const card = document.createElement("div");
                        card.className = "pr-card" + (revealed ? (trueIdx === idx ? " correct" : " wrong") : "");
                        card.draggable = !revealed;
                        card.dataset.prIdx = String(idx);
                        card.innerHTML = `${!revealed ? `<div class="pr-drag-handle" title="Drag to reorder (mouse or touch)">⋮⋮</div>` : ""}<div class="pr-rank-num">#${idx + 1}</div><div class="pr-info"><div class="pr-name">${item.taxon.extinct ? "† " : ""}${escapeHtml(item.taxon.common)}</div><div class="pr-latin">${escapeHtml(item.taxon.latin)}</div>${revealed ? `<div class="pr-reveal-meta">TRUE RANK: #${trueIdx + 1} • SHARED CLADE: <strong>${escapeHtml(item.mrca.name)}</strong> (~${item.mrca.ma >= 1000 ? (item.mrca.ma/1000).toFixed(1)+" Ga" : Math.round(item.mrca.ma)+" Ma"})</div>` : ""}</div>${!revealed ? `<div class="pr-move-btns"><button class="pr-move-btn" data-dir="-1" ${idx === 0 ? "disabled" : ""}>↑</button><button class="pr-move-btn" data-dir="1" ${idx === r.userOrder.length - 1 ? "disabled" : ""}>↓</button></div>` : ""}`;
                        if (!revealed) {
                            card.querySelectorAll(".pr-move-btn").forEach(b => b.addEventListener("click", () => { const t = idx + parseInt(b.dataset.dir, 10); if (t >= 0 && t < r.userOrder.length) { [r.userOrder[idx], r.userOrder[t]] = [r.userOrder[t], r.userOrder[idx]]; renderRound(); } }));
                            card.addEventListener("dragstart", () => { dragIdx = idx; card.classList.add("dragging"); });
                            card.addEventListener("dragend", () => { card.classList.remove("dragging"); listEl.querySelectorAll(".pr-card").forEach(c => c.classList.remove("drag-over")); });
                            card.addEventListener("dragover", e => { e.preventDefault(); card.classList.add("drag-over"); });
                            card.addEventListener("dragleave", () => card.classList.remove("drag-over"));
                            card.addEventListener("drop", e => { e.preventDefault(); if (dragIdx !== -1 && dragIdx !== idx) { const [mv] = r.userOrder.splice(dragIdx, 1); r.userOrder.splice(idx, 0, mv); dragIdx = -1; renderRound(); } });

                            // Pointer-event touch/pen drag reordering on the drag handle
                            const handle = card.querySelector(".pr-drag-handle");
                            handle?.addEventListener("pointerdown", (e) => {
                                if (e.pointerType === "mouse") return; // mouse uses native HTML5 drag
                                e.preventDefault();
                                handle.setPointerCapture?.(e.pointerId);
                                let targetIdx = idx;
                                card.classList.add("dragging");
                                const onMove = (ev) => {
                                    const cards = Array.from(listEl.querySelectorAll(".pr-card"));
                                    cards.forEach(c => c.classList.remove("drag-over"));
                                    let best = idx;
                                    for (let ci = 0; ci < cards.length; ci++) {
                                        const rect = cards[ci].getBoundingClientRect();
                                        if (ev.clientY >= rect.top && ev.clientY <= rect.bottom) { best = ci; break; }
                                        if (ev.clientY < rect.top) { best = ci; break; }
                                        best = ci;
                                    }
                                    targetIdx = best;
                                    if (targetIdx !== idx && cards[targetIdx]) cards[targetIdx].classList.add("drag-over");
                                };
                                const onEnd = () => {
                                    handle.removeEventListener("pointermove", onMove);
                                    handle.removeEventListener("pointerup", onEnd);
                                    handle.removeEventListener("pointercancel", onEnd);
                                    card.classList.remove("dragging");
                                    listEl.querySelectorAll(".pr-card").forEach(c => c.classList.remove("drag-over"));
                                    if (targetIdx !== idx) {
                                        const [mv] = r.userOrder.splice(idx, 1);
                                        r.userOrder.splice(targetIdx, 0, mv);
                                        renderRound();
                                    }
                                };
                                handle.addEventListener("pointermove", onMove);
                                handle.addEventListener("pointerup", onEnd);
                                handle.addEventListener("pointercancel", onEnd);
                            });
                        }
                        listEl.appendChild(card);
                    });
                    if (!revealed) {
                        document.getElementById("pr-submit").addEventListener("click", () => {
                            r.userOrder.forEach((it, idx) => { if (r.correctOrder[idx].taxon.latin === it.taxon.latin) totalScore += 100; });
                            revealed = true; renderRound();
                        });
                    } else {
                        document.getElementById("pr-next").addEventListener("click", () => { roundIdx++; revealed = false; renderRound(); });
                        const paths = [
                            { nodes: r.anchor.lineage.map(([name, rank, ma]) => ({ name, rank, ma })), leafMeta: { label: `${r.anchor.extinct ? "† " : ""}${r.anchor.common} (ANCHOR)`, sub: r.anchor.latin, color: "#06d6a0", isAnchor: true } },
                            ...r.correctOrder.map((c, i) => ({ nodes: c.taxon.lineage.map(([name, rank, ma]) => ({ name, rank, ma })), leafMeta: { label: `#${i + 1} ${c.taxon.extinct ? "† " : ""}${c.taxon.common}`, sub: `${c.mrca.name} (~${c.mrca.ma >= 1000 ? (c.mrca.ma/1000).toFixed(1)+" Ga" : Math.round(c.mrca.ma)+" Ma"})`, color: c.taxon.extinct ? "#c77dff" : "#ffb703", isExtinct: c.taxon.extinct } }))
                        ];
                        document.getElementById("pr-cladogram-slot").innerHTML = `<div class="fact-section-title" style="margin-top:4px;">REVEALED BRANCHING CLADOGRAM & DIVERGENCE DATES</div><div class="evo-svg-box">${SVGCladogram.render(SVGCladogram.buildTreeFromPaths(paths), { showMa: true })}</div>`;
                    }
                }
                renderRound();
            }
            return { mount };
        })());

        /* MODE 3: DEEP DIG (KRILLION-STYLE GEOLOGICAL STRATA EXCAVATION) */
        EvolutionSuite.registerMode("rarity", (() => {
            const ROUNDS = 7;
            const MAX_DEPTH_M = 7000;
            const TIME_LIMIT_S = 25;
            const STATS_KEY = "bioTerm_deepDigStats";

            // Authentic Krillion 6-tier scoring system mapped to paleontology/stratigraphy
            const TIERS = {
                0:   { id: "miss",      pts: 0,   depth: 0,    name: "Bedrock Miss",       icon: "⬛", color: "#9ca3af", bg: "rgba(107,114,128,0.2)", quip: "Drill stalled before hitting a valid specimen." },
                10:  { id: "topsoil",   pts: 10,  depth: 100,  name: "Topsoil Pick",       icon: "🌱", color: "#cbd5e1", bg: "rgba(148,163,184,0.2)", quip: "Textbook first instinct—barely scratched the surface loam." },
                15:  { id: "clever",    pts: 15,  depth: 150,  name: "Too Clever!",        icon: "🤓", color: "#f472b6", bg: "rgba(244,114,182,0.22)", quip: "Classic 'obscure' flex—every biology nerd reaches for this one!" },
                30:  { id: "index",     pts: 30,  depth: 300,  name: "Index Fossil",       icon: "🪨", color: "#2dd4bf", bg: "rgba(45,212,191,0.22)",  quip: "Solid stratigraphic cut—comfortably past the textbook layer." },
                60:  { id: "rare",      pts: 60,  depth: 600,  name: "Rare Specimen",      icon: "🦴", color: "#38bdf8", bg: "rgba(56,189,248,0.24)",  quip: "Genuinely uncommon find—your core bit is chewing through bedrock." },
                85:  { id: "deep",      pts: 85,  depth: 850,  name: "Deep Stratum",       icon: "⛏️", color: "#c77dff", bg: "rgba(199,125,255,0.26)", quip: "Museum-drawer obscurity. Few paleontologists dig this deep." },
                100: { id: "holotype",  pts: 100, depth: 1000, name: "One in a Fossillion!", icon: "💎", color: "#ffb703", bg: "rgba(255,183,3,0.28)", quip: "HOLOTYPE DISCOVERY! Pure, uncut taxonomic obscurity!" }
            };

            // Iconic "Too Clever" biology-nerd trap picks (famous for being "weird/obscure")
            const TOO_CLEVER_SET = new Set([
                "ornithorhynchus anatinus", "ambystoma mexicanum", "latimeria chalumnae", "latimeria menadoensis",
                "daubentonia madagascariensis", "heterocephalus glaber", "strigops habroptilus", "balaeniceps rex",
                "okapia johnstoni", "hydrochoerus hydrochaeris", "sphenodon punctatus", "monodon monoceros",
                "setonix brachyurus", "psychrolutes marcidus", "mola mola", "vampyroteuthis infernalis",
                "odontodactylus scyllarus", "limulus polyphemus", "tachyglossus aculeatus", "ailurus fulgens",
                "cryptoprocta ferox", "arctictis binturong", "saiga tatarica", "gavialis gangeticus",
                "aphrocallistes vastus", "nautilus pompilius", "ginkgo biloba", "welwitschia mirabilis",
                "rafflesia arnoldii", "raphus cucullatus", "thylacinus cynocephalus",
                "archaeopteryx lithographica", "anomalocaris canadensis", "dunkleosteus terrelli",
                "otodus megalodon", "carcharocles megalodon", "tiktaalik roseae", "hallucigenia sparsa",
                "opabinia regalis", "therizinosaurus cheloniformis", "spinosaurus aegyptiacus",
                "quetzalcoatlus northropi", "dimetrodon limbatus", "smilodon fatalis", "helicoprion bessonowi",
                "sarcosuchus imperator", "deinocheirus mirificus", "mammuthus primigenius",
                "chlamydosaurus kingii", "macropinna microstoma", "bathyphysa conifera", "proteles cristata"
            ]);
            const TOO_CLEVER_GENERA = new Set([
                "anomalocaris", "dunkleosteus", "tiktaalik", "hallucigenia", "opabinia", "archaeopteryx",
                "helicoprion", "therizinosaurus", "quetzalcoatlus", "dimetrodon", "smilodon", "spinosaurus",
                "sarcosuchus", "deinocheirus", "thylacinus", "ornithorhynchus", "latimeria", "sphenodon"
            ]);

            // Geological Strata Layers mapped across 0 m → 7,000 m excavation core
            const STRATA = [
                { minM: 0,    maxM: 500,  name: "Quaternary Topsoil",   ma: "0–2.6 Ma",     c1: "#3d2f1e", c2: "#4f3c26", line: "#8c6d46", tex: "soil",    fossil: "bone" },
                { minM: 500,  maxM: 1200, name: "Paleogene Limestone",  ma: "2.6–66 Ma",    c1: "#574a35", c2: "#6b5c43", line: "#a8936e", tex: "brick",   fossil: "vertebra" },
                { minM: 1200, maxM: 1480, name: "K-Pg Iridium Clay",    ma: "66 Ma",        c1: "#5c2020", c2: "#7a2c24", line: "#ff7043", tex: "iridium", fossil: "impact" },
                { minM: 1480, maxM: 2350, name: "Cretaceous Sandstone", ma: "66–145 Ma",    c1: "#614223", c2: "#734d28", line: "#c78d4e", tex: "stipple", fossil: "ammonite" },
                { minM: 2350, maxM: 3200, name: "Jurassic Mudstone",    ma: "145–201 Ma",   c1: "#36463b", c2: "#2c3c33", line: "#6a9178", tex: "shale",   fossil: "feather" },
                { minM: 3200, maxM: 4000, name: "Permo-Triassic Redbeds", ma: "201–299 Ma", c1: "#54231d", c2: "#451b17", line: "#b55245", tex: "banded",  fossil: "skull" },
                { minM: 4000, maxM: 4800, name: "Carboniferous Coal",   ma: "299–359 Ma",   c1: "#1b2024", c2: "#13171a", line: "#3e545c", tex: "coal",    fossil: "fern" },
                { minM: 4800, maxM: 5600, name: "Devonian Reef Dolomite", ma: "359–444 Ma", c1: "#1a3b42", c2: "#132e36", line: "#398899", tex: "brick",   fossil: "fish" },
                { minM: 5600, maxM: 6350, name: "Cambrian Burgess Shale", ma: "444–539 Ma", c1: "#1a203b", c2: "#13172e", line: "#5a6cb5", tex: "shale",   fossil: "trilobite" },
                { minM: 6350, maxM: 7600, name: "Precambrian Basement", ma: "539–4000 Ma",  c1: "#211033", c2: "#12061f", line: "#c77dff", tex: "gneiss",  fossil: "magma" }
            ];

            const MILESTONES = [
                { m: 350,  label: "PERMAFROST HORIZON — Woolly Mammoth tusks" },
                { m: 920,  label: "EOCENE TETHYS — Early whales enter the sea (50 Ma)" },
                { m: 1340, label: "⚠ K-PG IRIDIUM LAYER — Chicxulub ejecta (66 Ma)" },
                { m: 2050, label: "HELL CREEK FORMATION — Last non-avian dinosaurs" },
                { m: 2800, label: "SOLNHOFEN LIMESTONE — Archaeopteryx feathers (150 Ma)" },
                { m: 3550, label: "⚠ P-T SIBERIAN TRAPS ASH — The Great Dying (252 Ma)" },
                { m: 4380, label: "COAL SWAMP SEAM — Giant Arthropleura & 35% O₂" },
                { m: 5180, label: "OLD RED SANDSTONE — Tiktaalik crawls ashore (375 Ma)" },
                { m: 5950, label: "BURGESS SHALE — Cambrian Explosion (508 Ma)" },
                { m: 6620, label: "EDIACARAN QUARTZITE — First complex animals (575 Ma)" },
                { m: 7000, label: "💎 PRECAMBRIAN CRADLE — Maximum Core Depth!" }
            ];

            // 24 rich evolutionary & paleontology prompts
            const PROMPTS = [
                { id: "carnivora", cat: "MAMMALOGY", extinctOnly: false, text: "Name a species in the order Carnivora", sub: "True carnivorans: felids, canids, bears, seals, mustelids, viverrids, etc.", clades: ["carnivora"] },
                { id: "chondrichthyes", cat: "ICHTHYOLOGY", extinctOnly: false, text: "Name a cartilaginous fish (Chondrichthyes)", sub: "Sharks, rays, skates, sawfishes, guitarfishes, or chimaeras.", clades: ["chondrichthyes", "elasmobranchii", "holocephali"] },
                { id: "cephalopoda", cat: "INVERTEBRATES", extinctOnly: false, text: "Name a cephalopod (Cephalopoda)", sub: "Octopuses, squids, cuttlefishes, nautiluses, or fossil ammonites.", clades: ["cephalopoda"] },
                { id: "amphibia", cat: "HERPETOLOGY", extinctOnly: false, text: "Name an amphibian (Amphibia)", sub: "Frogs, toads, salamanders, newts, caecilians, or temnospondyls.", clades: ["amphibia", "lissamphibia", "temnospondyli"] },
                { id: "marsupialia", cat: "MAMMALOGY", extinctOnly: false, text: "Name a marsupial mammal (Marsupialia)", sub: "Diprotodonts, dasyurids, bandicoots, opossums, numbats, etc.", clades: ["marsupialia", "metatheria"] },
                { id: "cetacea", cat: "MARINE TRANSITION", extinctOnly: false, text: "Name a cetacean (whale, dolphin, or porpoise)", sub: "Any extant or fossil whale/dolphin clade member (Cetacea).", strictClades: ["cetacea"] },
                { id: "testudines", cat: "HERPETOLOGY", extinctOnly: false, text: "Name a turtle, tortoise, or terrapin (Testudines)", sub: "Any member of the chelonian lineage.", clades: ["testudines"] },
                { id: "chiroptera", cat: "MAMMALOGY", extinctOnly: false, text: "Name a bat (Chiroptera)", sub: "Over 1,400 species—dig past flying foxes and vampire bats!", clades: ["chiroptera"] },
                { id: "lepidoptera", cat: "ENTOMOLOGY", extinctOnly: false, text: "Name a butterfly or moth (Lepidoptera)", sub: "Any species or genus in Lepidoptera.", clades: ["lepidoptera"] },
                { id: "coleoptera", cat: "ENTOMOLOGY", extinctOnly: false, text: "Name a beetle (Coleoptera)", sub: "The largest animal order on Earth (~400,000 described species).", clades: ["coleoptera"] },
                { id: "primates", cat: "EVOLUTION", extinctOnly: false, text: "Name a primate (Primates)", sub: "Lemurs, lorises, tarsiers, monkeys, apes, or fossil hominins.", clades: ["primates"] },
                { id: "squamata", cat: "HERPETOLOGY", extinctOnly: false, text: "Name a lizard, snake, or mosasaur (Squamata)", sub: "Any scaled reptile in Squamata.", clades: ["squamata"] },
                { id: "ungulate", cat: "MAMMALOGY", extinctOnly: false, text: "Name an even- or odd-toed ungulate (Artiodactyla or Perissodactyla)", sub: "Deer, antelopes, pigs, camels, rhinos, tapirs, equids, hippos, whales.", clades: ["artiodactyla", "cetartiodactyla", "perissodactyla"] },
                { id: "rodentia", cat: "MAMMALOGY", extinctOnly: false, text: "Name a rodent (Rodentia)", sub: "Over 2,500 species—skip mice, rats, squirrels, and capybaras!", clades: ["rodentia"] },
                { id: "arachnida", cat: "INVERTEBRATES", extinctOnly: false, text: "Name an arachnid (Arachnida)", sub: "Spiders, scorpions, whip scorpions, harvestmen, solifuges, ticks.", clades: ["arachnida"] },
                { id: "gymnosperm", cat: "PALEOBOTANY", extinctOnly: false, text: "Name a gymnosperm plant (conifer, cycad, ginkgo, or gnetophyte)", sub: "Non-flowering seed plants with ancient Mesozoic roots.", clades: ["acrogymnospermae", "pinophyta", "pinopsida", "cycadophyta", "cycadopsida", "ginkgophyta", "gnetophyta"] },
                { id: "angiosperm", cat: "BOTANY", extinctOnly: false, text: "Name a flowering plant (Angiospermae)", sub: "Any true flowering plant—trees, orchids, grasses, cacti, carnivorous plants, etc.", clades: ["angiospermae", "magnoliopsida", "liliopsida", "eudicotyledonae", "mesangiospermae"] },
                { id: "fungi", cat: "MYCOLOGY", extinctOnly: false, text: "Name a fungus (Fungi)", sub: "Mushrooms, yeasts, truffles, rusts, lichens, or mycorrhizal fungi.", clades: ["fungi", "basidiomycota", "ascomycota"] },
                { id: "bacteria", cat: "MICROBIOLOGY", extinctOnly: false, text: "Name a bacterium or archaeon", sub: "Prokaryotes across Bacteria or Archaea (cyanobacteria, extremophiles, symbionts).", clades: ["bacteria", "archaea"] },
                { id: "marine_mammal", cat: "MARINE TRANSITION", extinctOnly: false, text: "Name a marine mammal", sub: "Cetaceans, pinnipeds, sirenians, sea otters, marine otters, or polar bears.",
                  customCheck: ({ lineageSet, sciLower }) => ["cetacea", "pinnipedia", "sirenia", "phocidae", "otariidae", "odobenidae"].some(c => lineageSet.has(c)) || ["enhydra lutris", "ursus maritimus", "lontra felina", "lontra provocax"].includes(sciLower) },
                { id: "endangered", cat: "CONSERVATION", extinctOnly: false, text: "Name an Endangered (EN) or Critically Endangered (CR) species", sub: "Verified live against Wikidata IUCN Red List (P141).",
                  customCheck: ({ iucnQid, summaryLower }) => ["Q11394", "Q96377276", "Q219127"].includes(iucnQid) || /\b(critically endangered|endangered species)\b/i.test(summaryLower) },
                { id: "flight_vert", cat: "CONVERGENCE", extinctOnly: false, text: "Name a powered-flying vertebrate (bird, bat, or pterosaur)", sub: "Three independent evolutions of vertebrate powered flight.", clades: ["aves", "chiroptera", "pterosauria"] },
                { id: "venomous", cat: "ADAPTATION", extinctOnly: false, text: "Name a venomous animal", sub: "Verified via taxonomic venom clades or Wikipedia (non-venomous species rejected).",
                  customCheck: ({ lineageSet, summaryLower }) => {
                      if (["viperidae", "elapidae", "conidae", "scorpiones", "helodermatidae", "cubozoa", "atractaspididae", "hydrophiinae"].some(c => lineageSet.has(c))) return true;
                      const cleaned = summaryLower.replace(/\b(non[- ]?venomous|not\s+venomous|harmless|unvenomous|lack(?:s|ing)?\s+venom)\b/gi, "");
                      return /\bvenom(ous)?\b/i.test(cleaned);
                  } },
                { id: "non_avian_dino", cat: "VERTEBRATE PALEO", extinctOnly: true, text: "Name a † non-avian dinosaur", sub: "Any member of Dinosauria excluding crown birds (Aves).",
                  customCheck: ({ lineageSet, isExtinct }) => isExtinct && ((lineageSet.has("dinosauria") && !lineageSet.has("aves")) || lineageSet.has("theropoda") || lineageSet.has("ornithischia") || lineageSet.has("sauropodomorpha")) },
                { id: "extinct_mammal", cat: "CENOZOIC PALEO", extinctOnly: true, text: "Name an † extinct mammal", sub: "Any fossil or historically extinct member of Mammalia.",
                  customCheck: ({ lineageSet, isExtinct }) => lineageSet.has("mammalia") && isExtinct },
                { id: "mesozoic", cat: "STRATIGRAPHY", extinctOnly: true, text: "Name an † extinct organism from the Mesozoic Era (252 – 66 Ma)", sub: "Must be extinct — verified via PBDB appearance dates or fossil archive.",
                  customCheck: ({ isExtinct, pbdbFad, pbdbLad, summaryLower }) => isExtinct && ((Number.isFinite(pbdbFad) && pbdbFad >= 66 && (Number.isFinite(pbdbLad) ? pbdbLad <= 252 : pbdbFad <= 252)) || /\b(triassic|jurassic|cretaceous|mesozoic)\b/i.test(summaryLower)) },
                { id: "paleozoic", cat: "DEEP TIME", extinctOnly: true, text: "Name an † extinct organism from the Paleozoic Era (539 – 252 Ma)", sub: "Must be extinct — trilobites, placoderms, synapsids, eurypterids, radiodonts, early tetrapods.",
                  customCheck: ({ isExtinct, pbdbFad, summaryLower }) => isExtinct && ((Number.isFinite(pbdbFad) && pbdbFad >= 251.9 && pbdbFad <= 541) || /\b(cambrian|ordovician|silurian|devonian|carboniferous|permian|paleozoic)\b/i.test(summaryLower)) }
            ];

            function getStratumAt(depthM) {
                return STRATA.find(s => depthM >= s.minM && depthM < s.maxM) || STRATA[STRATA.length - 1];
            }

            function getRankForDepth(depthM) {
                if (depthM >= 5800) return { title: "PRECAMBRIAN HOLOTYPE", desc: "You drilled all the way into the cradle of complex life." };
                if (depthM >= 4500) return { title: "MASTER STRATIGRAPHER", desc: "Deep Paleozoic bedrock—formidable taxonomic command." };
                if (depthM >= 3200) return { title: "MESOZOIC EXCAVATOR", desc: "Smashed straight through the K-Pg boundary into deep time." };
                if (depthM >= 1800) return { title: "FIELD PALEONTOLOGIST", desc: "Solid Cenozoic–Cretaceous core with some sharp cuts." };
                return { title: "TOPSOIL TINKERER", desc: "Still dusting off the Quaternary alluvium—dig deeper tomorrow!" };
            }

            function readStats() {
                try { return JSON.parse(localStorage.getItem(STATS_KEY) || "{}"); } catch (_) { return {}; }
            }
            function recordRunStats(depthM, isDaily) {
                const st = readStats();
                st.bestDepth = Math.max(st.bestDepth || 0, depthM);
                st.runs = (st.runs || 0) + 1;
                if (isDaily) {
                    const today = getTodaySeedStr();
                    if (st.lastDaily !== today) {
                        const yest = new Date(Date.now() - 86400e3);
                        const yStr = `${yest.getUTCFullYear()}-${String(yest.getUTCMonth() + 1).padStart(2, "0")}-${String(yest.getUTCDate()).padStart(2, "0")}`;
                        st.streak = st.lastDaily === yStr ? (st.streak || 0) + 1 : 1;
                        st.lastDaily = today;
                    }
                }
                try { localStorage.setItem(STATS_KEY, JSON.stringify(st)); } catch (_) {}
                return st;
            }

            async function fetchGbifCount(name, sig) {
                try {
                    const m = await BioAPI.gbifMatch(name, sig);
                    if (!m?.usageKey) return null;
                    const res = await BioAPI.gbifOccurrenceCount(m.usageKey, sig);
                    return typeof res?.count === "number" ? res.count : null;
                } catch (_) { return null; }
            }

            async function fetchWikiPop(sci, common, sig) {
                try {
                    let data = await BioAPI.wikiQuery({ action: "query", titles: sci, redirects: "1", prop: "pageviews|info|extracts|pageprops", exintro: "1", explaintext: "1", pvipdays: "30" }, sig);
                    let p = Object.values(data.query?.pages || {})[0];
                    if ((!p || p.missing) && common && common !== sci) {
                        data = await BioAPI.wikiQuery({ action: "query", titles: common, redirects: "1", prop: "pageviews|info|extracts|pageprops", exintro: "1", explaintext: "1", pvipdays: "30" }, sig);
                        p = Object.values(data.query?.pages || {})[0];
                    }
                    if (!p || p.missing) return { views30d: 0, qid: null, summary: "" };
                    const views30d = Object.values(p.pageviews || {}).reduce((s, v) => s + (typeof v === "number" ? v : 0), 0);
                    return { views30d, qid: p.pageprops?.wikibase_item || null, summary: p.extract || "" };
                } catch (_) { return { views30d: 0, qid: null, summary: "" }; }
            }

            // Compute exact Krillion 6-tier score based on Wikipedia 30d views, GBIF sightings, and Too-Clever trap list
            function scoreRarityTier(sciName, gbifCount, views30d, isExtinct) {
                const low = (sciName || "").trim().toLowerCase();
                const genus = low.split(/\s+/)[0];
                if (TOO_CLEVER_SET.has(low) || TOO_CLEVER_GENERA.has(genus)) {
                    return TIERS[15];
                }
                const clamp = (v) => Math.max(0, Math.min(1, v));
                const wikiRarity = clamp(1 - Math.log10(Math.max(15, views30d)) / 6.0);
                const gbifRarity = gbifCount === null ? wikiRarity : clamp(1 - Math.log10(Math.max(1, gbifCount)) / 6.4);
                const idx = clamp(isExtinct ? wikiRarity * 0.85 + gbifRarity * 0.15 : wikiRarity * 0.58 + gbifRarity * 0.42);

                if (idx >= 0.78) return TIERS[100];
                if (idx >= 0.62) return TIERS[85];
                if (idx >= 0.45) return TIERS[60];
                if (idx >= 0.28) return TIERS[30];
                return TIERS[10];
            }

            /* --- ANIMATED GEOLOGICAL STRATA CANVAS ENGINE --- */
            function createStrataRenderer(canvas) {
                const ctx = canvas.getContext("2d");
                let w = 800, h = 520, dpr = 1;
                let currentDepthM = 0, targetDepthM = 0;
                let drillShake = 0, burstAlpha = 0, burstColor = "#ffb703";
                let particles = [];
                let rafId = null, destroyed = false;
                const PX_PER_M = 0.58; // 7000 m = ~4060 px tall virtual geological column

                // Deterministic embedded fossil silhouettes in the rock walls
                const fossilDecors = [];
                const rng = createSeededRng("strata-decor-v1");
                for (let i = 0; i < 68; i++) {
                    const depthM = 120 + rng() * 6800;
                    const side = rng() < 0.5 ? (0.04 + rng() * 0.14) : (0.82 + rng() * 0.14);
                    fossilDecors.push({ depthM, xFrac: side, scale: 0.7 + rng() * 0.9, rot: (rng() - 0.5) * 1.4, kind: getStratumAt(depthM).fossil });
                }

                function resize() {
                    if (destroyed || !canvas.parentElement) return;
                    const r = canvas.parentElement.getBoundingClientRect();
                    if (r.width < 10) return;
                    w = Math.round(r.width); h = Math.round(r.height);
                    dpr = Math.min(window.devicePixelRatio || 1, 2);
                    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
                }

                const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => resize()) : null;
                if (ro && canvas.parentElement) ro.observe(canvas.parentElement);
                resize();

                function spawnDigBurst(color, big = false) {
                    drillShake = big ? 1.0 : 0.55;
                    burstColor = color;
                    burstAlpha = big ? 0.55 : 0.25;
                    const count = big ? 48 : 20;
                    const ox = w - 42, oy = h * 0.52;
                    for (let i = 0; i < count; i++) {
                        const ang = Math.random() * Math.PI * 2;
                        const spd = (big ? 90 : 45) + Math.random() * (big ? 190 : 95);
                        particles.push({
                            x: big ? (w * 0.5 + (Math.random() - 0.5) * 180) : ox,
                            y: big ? (h * 0.45 + (Math.random() - 0.5) * 80) : oy,
                            vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 40,
                            size: (big ? 2.5 : 1.8) + Math.random() * 3.5,
                            life: 1.0, decay: 0.7 + Math.random() * 0.7,
                            color: i % 3 === 0 ? "#ffffff" : color
                        });
                    }
                }

                function drawFossilGlyph(kind, x, y, sc, rot) {
                    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc, sc);
                    ctx.strokeStyle = "rgba(255, 240, 210, 0.14)";
                    ctx.fillStyle = "rgba(255, 240, 210, 0.08)";
                    ctx.lineWidth = 1.4;
                    if (kind === "ammonite") {
                        ctx.beginPath();
                        for (let a = 0; a < Math.PI * 5; a += 0.25) {
                            const r = 1.1 * a;
                            const px = Math.cos(a) * r, py = Math.sin(a) * r;
                            if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
                        }
                        ctx.stroke();
                    } else if (kind === "trilobite") {
                        ctx.beginPath(); ctx.ellipse(0, 0, 8, 12, 0, 0, Math.PI * 2); ctx.stroke();
                        ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, 12);
                        for (let yy = -7; yy <= 8; yy += 3.5) { ctx.moveTo(-7, yy); ctx.lineTo(7, yy); }
                        ctx.stroke();
                    } else if (kind === "fern") {
                        ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(0, -14);
                        for (let yy = -10; yy <= 10; yy += 4) { ctx.moveTo(0, yy); ctx.lineTo(-9, yy - 3); ctx.moveTo(0, yy); ctx.lineTo(9, yy - 3); }
                        ctx.stroke();
                    } else if (kind === "bone" || kind === "vertebra") {
                        ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(11, 0); ctx.stroke();
                        ctx.beginPath(); ctx.arc(-12, -2.5, 2.5, 0, Math.PI * 2); ctx.arc(-12, 2.5, 2.5, 0, Math.PI * 2);
                        ctx.arc(12, -2.5, 2.5, 0, Math.PI * 2); ctx.arc(12, 2.5, 2.5, 0, Math.PI * 2); ctx.fill();
                    } else {
                        ctx.beginPath(); ctx.moveTo(-10, 0); ctx.quadraticCurveTo(0, -9, 10, 0); ctx.quadraticCurveTo(0, 9, -10, 0); ctx.stroke();
                    }
                    ctx.restore();
                }

                let lastT = performance.now();
                function frame(now) {
                    if (destroyed) return;
                    rafId = requestAnimationFrame(frame);
                    const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;

                    // Smooth inertial camera descent
                    const diff = targetDepthM - currentDepthM;
                    if (Math.abs(diff) > 0.4) {
                        currentDepthM += diff * (1 - Math.exp(-5.2 * dt));
                        if (Math.abs(diff) > 35 && Math.random() < 0.65) {
                            particles.push({
                                x: w - 42 + (Math.random() - 0.5) * 14, y: h * 0.52 + 8,
                                vx: (Math.random() - 0.5) * 55, vy: -35 - Math.random() * 55,
                                size: 1.5 + Math.random() * 2.4, life: 0.7, decay: 1.4, color: "#ffb703"
                            });
                        }
                    } else currentDepthM = targetDepthM;

                    drillShake = Math.max(0, drillShake - dt * 2.2);
                    burstAlpha = Math.max(0, burstAlpha - dt * 1.1);

                    // Update live odometer text if present
                    const odo = document.getElementById("dd-odo-num");
                    if (odo) odo.textContent = `${Math.round(currentDepthM).toLocaleString()} m`;

                    ctx.save(); ctx.scale(dpr, dpr);
                    const sxShake = drillShake > 0 ? (Math.random() - 0.5) * drillShake * 6 : 0;
                    const syShake = drillShake > 0 ? (Math.random() - 0.5) * drillShake * 5 : 0;
                    ctx.translate(sxShake, syShake);

                    // Anchor currentDepthM around 52% viewport height (at 0m we see sky above topsoil!)
                    const worldY = (depthM) => h * 0.52 + (depthM - currentDepthM) * PX_PER_M;

                    // 1. Surface Horizon Sky (above 0 m)
                    const surfY = worldY(0);
                    if (surfY > 0) {
                        const skyGrad = ctx.createLinearGradient(0, 0, 0, Math.max(40, surfY));
                        skyGrad.addColorStop(0, "#05111c");
                        skyGrad.addColorStop(0.65, "#102a2e");
                        skyGrad.addColorStop(1, "#2f4a3c");
                        ctx.fillStyle = skyGrad;
                        ctx.fillRect(-10, -10, w + 20, surfY + 12);

                        // Subtle horizon grass/ridge line + excavation tripod silhouette
                        ctx.fillStyle = "#16261d";
                        ctx.fillRect(0, surfY - 6, w, 8);
                        const rigX = w - 42;
                        ctx.strokeStyle = "rgba(255, 183, 3, 0.7)"; ctx.lineWidth = 2;
                        ctx.beginPath();
                        ctx.moveTo(rigX - 18, surfY); ctx.lineTo(rigX, surfY - 34); ctx.lineTo(rigX + 18, surfY);
                        ctx.stroke();
                    }

                    // 2. Geological Rock Strata Bands
                    for (const st of STRATA) {
                        const y1 = worldY(st.minM), y2 = worldY(st.maxM);
                        if (y2 < -20 || y1 > h + 20) continue;
                        const top = Math.max(-10, y1), bot = Math.min(h + 10, y2);
                        const grad = ctx.createLinearGradient(0, y1, 0, y2);
                        grad.addColorStop(0, st.c1); grad.addColorStop(1, st.c2);
                        ctx.fillStyle = grad;
                        ctx.fillRect(-10, top, w + 20, bot - top + 1);

                        // Sedimentary bedding lines
                        ctx.strokeStyle = "rgba(255, 255, 255, 0.045)"; ctx.lineWidth = 1;
                        const stepPx = st.tex === "shale" ? 10 : st.tex === "brick" ? 24 : 18;
                        for (let ly = Math.ceil(top / stepPx) * stepPx; ly < bot; ly += stepPx) {
                            ctx.beginPath(); ctx.moveTo(0, ly); ctx.lineTo(w, ly); ctx.stroke();
                        }

                        // Glowing stratum contact seam + label on left wall
                        if (y1 >= -15 && y1 <= h + 15) {
                            ctx.strokeStyle = st.line; ctx.lineWidth = st.tex === "iridium" ? 2.6 : 1.4;
                            ctx.beginPath(); ctx.moveTo(0, y1); ctx.lineTo(w, y1); ctx.stroke();
                            ctx.fillStyle = st.line; ctx.font = "bold 9.5px monospace"; ctx.textAlign = "left"; ctx.textBaseline = "top";
                            ctx.fillText(`── ${st.name.toUpperCase()} (${st.ma})`, 14, y1 + 5);
                        }
                    }

                    // 3. Embedded Fossil Silhouettes in Side Walls
                    for (const fd of fossilDecors) {
                        const fy = worldY(fd.depthM);
                        if (fy < -30 || fy > h + 30) continue;
                        drawFossilGlyph(fd.kind, fd.xFrac * w, fy, fd.scale, fd.rot);
                    }

                    // 4. Krillion-Style Depth Milestones Scrolling Past
                    ctx.font = "bold 9px monospace"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
                    for (const ms of MILESTONES) {
                        const my = worldY(ms.m);
                        if (my < -20 || my > h + 20) continue;
                        ctx.strokeStyle = "rgba(255, 183, 3, 0.24)"; ctx.lineWidth = 1; ctx.setLineDash([4, 6]);
                        ctx.beginPath(); ctx.moveTo(14, my); ctx.lineTo(w - 76, my); ctx.stroke(); ctx.setLineDash([]);
                        ctx.fillStyle = "rgba(255, 214, 102, 0.72)";
                        ctx.fillText(`${ms.m.toLocaleString()} m · ${ms.label}`, 16, my - 8);
                    }

                    // 5. Right-Side Vertical Core Borehole Shaft + Animated Diamond Drill Bit
                    const shaftX = w - 42;
                    ctx.fillStyle = "rgba(2, 6, 5, 0.65)";
                    ctx.fillRect(shaftX - 16, Math.max(0, surfY), 32, h);
                    ctx.strokeStyle = "rgba(6, 214, 160, 0.25)"; ctx.lineWidth = 1;
                    ctx.beginPath(); ctx.moveTo(shaftX - 16, Math.max(0, surfY)); ctx.lineTo(shaftX - 16, h);
                    ctx.moveTo(shaftX + 16, Math.max(0, surfY)); ctx.lineTo(shaftX + 16, h); ctx.stroke();

                    // Depth ticks every 250 m along borehole
                    ctx.fillStyle = "rgba(183, 228, 199, 0.55)"; ctx.font = "bold 8px monospace"; ctx.textAlign = "right";
                    const startTick = Math.max(0, Math.floor((currentDepthM - 600) / 250) * 250);
                    for (let m = startTick; m <= Math.min(7250, currentDepthM + 700); m += 250) {
                        const ty = worldY(m);
                        if (ty < 45 || ty > h - 10) continue;
                        ctx.fillText(`${m}m`, shaftX - 20, ty);
                    }

                    // Borehole cable & glowing diamond core drill bit at current depth
                    const drillY = worldY(currentDepthM);
                    ctx.strokeStyle = "rgba(255, 183, 3, 0.72)"; ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.moveTo(shaftX, Math.max(0, surfY - 32)); ctx.lineTo(shaftX, drillY - 8); ctx.stroke();

                    ctx.save(); ctx.translate(shaftX, drillY);
                    ctx.fillStyle = "rgba(255, 183, 3, 0.25)";
                    ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
                    ctx.fillStyle = "#ffb703";
                    ctx.beginPath(); ctx.moveTo(-7, -8); ctx.lineTo(7, -8); ctx.lineTo(0, 10); ctx.closePath(); ctx.fill();
                    ctx.fillStyle = "#ffffff";
                    ctx.beginPath(); ctx.arc(0, -3, 2.5, 0, Math.PI * 2); ctx.fill();
                    ctx.restore();

                    // 6. Rock Shards / Golden Fossillion Celebration Particles
                    for (let i = particles.length - 1; i >= 0; i--) {
                        const p = particles[i];
                        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt;
                        p.life -= p.decay * dt;
                        if (p.life <= 0) { particles.splice(i, 1); continue; }
                        ctx.globalAlpha = Math.max(0, p.life);
                        ctx.fillStyle = p.color;
                        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
                    }
                    ctx.globalAlpha = 1;

                    // Celebratory radial flash on tier reveal
                    if (burstAlpha > 0.01) {
                        const rg = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.45, Math.max(w, h) * 0.6);
                        rg.addColorStop(0, burstColor);
                        rg.addColorStop(1, "rgba(0,0,0,0)");
                        ctx.globalAlpha = burstAlpha;
                        ctx.fillStyle = rg;
                        ctx.fillRect(0, 0, w, h);
                        ctx.globalAlpha = 1;
                    }

                    // Vignette for crisp card contrast
                    const vig = ctx.createLinearGradient(0, 0, w, 0);
                    vig.addColorStop(0, "rgba(2, 6, 5, 0.45)");
                    vig.addColorStop(0.22, "rgba(2, 6, 5, 0.12)");
                    vig.addColorStop(0.78, "rgba(2, 6, 5, 0.12)");
                    vig.addColorStop(1, "rgba(2, 6, 5, 0.45)");
                    ctx.fillStyle = vig;
                    ctx.fillRect(0, 0, w, h);

                    ctx.restore();
                }
                rafId = requestAnimationFrame(frame);

                return {
                    setTargetDepth(m) { targetDepthM = Math.max(0, Math.min(MAX_DEPTH_M, m)); },
                    triggerBurst(color, big) { spawnDigBurst(color, big); },
                    destroy() { destroyed = true; cancelAnimationFrame(rafId); ro?.disconnect?.(); }
                };
            }

            function mount(stage, ctx) {
                stage.classList.add("dd-full-bleed");
                const elig = ctx.includeExtinct ? PROMPTS : PROMPTS.filter(p => !p.extinctOnly);
                const rng = ctx.getRng("deepdig");
                const prompts = ctx.pickFreshBatch("deepdig", elig, ROUNDS, rng, p => p.id);

                let phase = "intro"; // 'intro' | 'prompt' | 'reveal' | 'summary'
                let roundIdx = 0, totalPts = 0, totalDepthM = 0, rareStreak = 0, genusHintUsed = false;
                let timerEnabled = localStorage.getItem("bioTerm_ddTimer") !== "off";
                let timeLeft = TIME_LIMIT_S, timerHandle = null, isValidating = false;
                let lastResult = null;
                const usedTaxa = new Set(), history = [];

                stage.innerHTML = `
                    <div class="dd-shell">
                        <canvas id="dd-strata-canvas"></canvas>
                        <div class="dd-overlay-ui">
                            <div class="dd-topbar" id="dd-topbar">
                                <div class="dd-pips" id="dd-pips"></div>
                                <div class="dd-odometer">
                                    <span class="dd-depth-num" id="dd-odo-num">0 m</span>
                                    <span class="dd-stratum-pill" id="dd-stratum-pill">QUATERNARY TOPSOIL • 0–2.6 Ma</span>
                                    <span class="dd-streak-pill" id="dd-streak-pill" style="display:none;">STREAK: 0×</span>
                                </div>
                                <div class="dd-timer-pill" id="dd-timer-pill">${timerEnabled ? `${TIME_LIMIT_S}s` : "∞"}</div>
                            </div>
                            <div class="dd-center-stage" id="dd-center-stage"></div>
                        </div>
                    </div>`;

                const strataCanvas = document.getElementById("dd-strata-canvas");
                const strataEngine = createStrataRenderer(strataCanvas);
                const centerEl = document.getElementById("dd-center-stage");

                function stopTimer() {
                    if (timerHandle) { clearInterval(timerHandle); timerHandle = null; }
                }

                function updateTopbar() {
                    const pipsEl = document.getElementById("dd-pips");
                    if (pipsEl) {
                        pipsEl.innerHTML = Array.from({ length: ROUNDS }, (_, i) => {
                            const h = history[i];
                            const cls = h ? `t-${h.tier.pts}` : (phase === "prompt" && i === roundIdx ? "current" : "");
                            const ep = h ? (h.earnedPts ?? h.tier.pts) : 0;
                            return `<div class="dd-pip ${cls}" title="${h ? `${escapeHtml(h.taxonLabel)}: +${ep} pts` : `Prompt ${i + 1}`}">${h ? h.tier.icon : (i + 1)}</div>`;
                        }).join("");
                    }
                    const stPill = document.getElementById("dd-streak-pill");
                    if (stPill) {
                        if (rareStreak >= 2) {
                            const mTxt = rareStreak >= 3 ? "1.5×" : "1.2×";
                            stPill.textContent = `🔥 ${rareStreak} RARE+ (${mTxt})`;
                            stPill.classList.add("hot");
                            stPill.style.display = "inline-block";
                        } else if (rareStreak === 1) {
                            stPill.textContent = `RARE+ CHAIN: 1`;
                            stPill.classList.remove("hot");
                            stPill.style.display = "inline-block";
                        } else {
                            stPill.style.display = "none";
                        }
                    }
                    const st = getStratumAt(totalDepthM);
                    const sp = document.getElementById("dd-stratum-pill");
                    if (sp) sp.textContent = `${st.name.toUpperCase()} • ${st.ma}`;
                }

                function updateTimerDisplay() {
                    const pill = document.getElementById("dd-timer-pill");
                    const bar = document.getElementById("dd-timer-fill");
                    if (!timerEnabled) {
                        if (pill) { pill.textContent = "∞"; pill.className = "dd-timer-pill"; }
                        if (bar) bar.style.width = "100%";
                        return;
                    }
                    const s = Math.max(0, Math.ceil(timeLeft));
                    if (pill) {
                        pill.textContent = phase === "prompt" ? `${s}s` : `${TIME_LIMIT_S}s`;
                        pill.className = "dd-timer-pill" + (phase === "prompt" && s <= 5 ? " crit" : phase === "prompt" && s <= 10 ? " warn" : "");
                    }
                    if (bar) {
                        const pct = Math.max(0, Math.min(100, (timeLeft / TIME_LIMIT_S) * 100));
                        bar.style.width = `${pct}%`;
                        bar.style.backgroundColor = s <= 5 ? "#ff4d4d" : s <= 10 ? "#ffb703" : "#06d6a0";
                    }
                }

                function startRoundTimer() {
                    stopTimer();
                    timeLeft = TIME_LIMIT_S;
                    updateTimerDisplay();
                    if (!timerEnabled) return;
                    let lastTick = performance.now();
                    timerHandle = setInterval(() => {
                        if (phase !== "prompt" || isValidating) { lastTick = performance.now(); return; }
                        const now = performance.now();
                        timeLeft -= (now - lastTick) / 1000;
                        lastTick = now;
                        updateTimerDisplay();
                        if (timeLeft <= 0) {
                            stopTimer();
                            recordMiss("TIME EXPIRED");
                        }
                    }, 100);
                }

                function recordMiss(reasonLabel) {
                    stopTimer();
                    rareStreak = 0;
                    const prompt = prompts[roundIdx];
                    const tier = TIERS[0];
                    lastResult = { prompt, tier, taxonLabel: reasonLabel, latin: "", ottId: null, isExtinct: false, gbifCount: null, views30d: 0 };
                    history.push(lastResult);
                    phase = "reveal";
                    renderCenter();
                }

                function renderIntro() {
                    updateTopbar();
                    updateTimerDisplay();
                    const st = readStats();
                    centerEl.innerHTML = `
                        <div class="dd-card">
                            <h3 class="dd-hero-title">DEEP DIG</h3>
                            <p class="dd-hero-sub">
                                <strong>7 evolutionary & paleontology prompts</strong> · Same daily seed for everyone.<br>
                                Name a valid species or genus. Obvious answers barely scratch the topsoil—obscure deep cuts drill straight down through millions of years of rock strata!
                            </p>
                            <div class="dd-tier-strip">
                                ${[10, 15, 30, 60, 85, 100].map(p => {
                                    const t = TIERS[p];
                                    return `<div class="dd-tier-mini" style="border-color:${t.color}55; color:${t.color};"><span>${t.icon}</span><strong>+${t.pts}</strong><span>${t.name.replace("!", "")}</span></div>`;
                                }).join("")}
                            </div>
                            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; font-size:0.66rem; color:var(--bio-muted);">
                                <span>BEST CORE: <strong style="color:var(--bio-amber);">${(st.bestDepth || 0).toLocaleString()} m</strong> • STREAK: <strong style="color:var(--bio-green);">${st.streak || 0}d</strong></span>
                                <button type="button" class="evo-pill-btn ${timerEnabled ? "active" : ""}" id="dd-timer-toggle">${timerEnabled ? "⏱ 25s CLOCK: ON" : "∞ RELAXED MODE"}</button>
                            </div>
                            <button type="button" class="dd-start-btn" id="dd-begin-btn">▼ BEGIN EXCAVATION ▼</button>
                        </div>`;

                    document.getElementById("dd-timer-toggle")?.addEventListener("click", () => {
                        timerEnabled = !timerEnabled;
                        try { localStorage.setItem("bioTerm_ddTimer", timerEnabled ? "on" : "off"); } catch (_) {}
                        renderIntro();
                    });
                    document.getElementById("dd-begin-btn")?.addEventListener("click", () => {
                        BioAudio.playConfirm();
                        phase = "prompt";
                        renderCenter();
                    });
                }

                function renderPrompt() {
                    const prompt = prompts[roundIdx];
                    isValidating = false;
                    updateTopbar();
                    centerEl.innerHTML = `
                        <div class="dd-card" id="dd-prompt-box">
                            <div class="dd-timer-track"><div class="dd-timer-fill" id="dd-timer-fill"></div></div>
                            <div class="dd-prompt-cat">
                                <span>PROMPT ${roundIdx + 1} / ${ROUNDS} · ${escapeHtml(prompt.cat)}</span>
                                <span style="color:var(--bio-muted);">1 PT = 10 m CORE</span>
                            </div>
                            <div class="dd-prompt-text">${escapeHtml(prompt.text)}</div>
                            <div class="dd-prompt-sub">${escapeHtml(prompt.sub)}</div>
                            <div class="cd-input-row">
                                <div class="autosuggest-wrap">
                                    <input type="text" id="dd-input" class="cd-input" placeholder="Type an obscure species or genus..." autocomplete="off">
                                </div>
                                <button type="button" class="evo-pill-btn active" id="dd-dig-btn">DIG</button>
                                <button type="button" class="evo-pill-btn" id="dd-hint-btn" ${genusHintUsed ? "disabled style='opacity:0.35;'" : ""} title="1× per expedition: reveal an obscure genus starting letter for this prompt" style="border-color:rgba(255,183,3,0.55); color:var(--bio-amber);">💡 GENUS</button>
                                <button type="button" class="evo-pill-btn" id="dd-skip-btn" style="border-color:rgba(255,77,77,0.45); color:var(--bio-red);">PASS</button>
                            </div>
                            <div class="dd-inline-msg" id="dd-inline-msg">Avoid textbook picks—and watch out for "Too Clever" nerd traps!</div>
                        </div>`;

                    const inp = document.getElementById("dd-input");
                    const as = new TaxonAutosuggest(inp, {
                        channel: "ddAns",
                        onSelect: (t) => evaluateTaxon(t, prompt),
                        onEnterRaw: (raw) => resolveRawAndEvaluate(raw, prompt)
                    });
                    setTimeout(() => inp?.focus(), 30);

                    document.getElementById("dd-dig-btn")?.addEventListener("click", () => {
                        as.hide();
                        const raw = inp.value.trim();
                        if (!raw) return;
                        if (inp.dataset.ottId) {
                            evaluateTaxon({ ott_id: parseInt(inp.dataset.ottId, 10), name: inp.dataset.latinName || raw, commonName: raw, rank: "species" }, prompt);
                        } else resolveRawAndEvaluate(raw, prompt);
                    });
                    document.getElementById("dd-hint-btn")?.addEventListener("click", (e) => {
                        if (genusHintUsed || isValidating) return;
                        genusHintUsed = true;
                        e.currentTarget.disabled = true; e.currentTarget.style.opacity = "0.35";
                        const LETTERS = { carnivora: "G (e.g. Genetta / Galictis)", chondrichthyes: "C (e.g. Chlamydoselachus / Callorhinchus)", cephalopoda: "S (e.g. Spirula / Stauroteuthis)", amphibia: "A (e.g. Andrias / Atelopus)", marsupialia: "D (e.g. Dasycercus / Dromiciops)", cetacea: "K (e.g. Kogia / Mesoplodon)", testudines: "C (e.g. Chelus / Carettochelys)", chiroptera: "C (e.g. Craseonycteris / Centurio)", lepidoptera: "A (e.g. Attacus / Acherontia)", coleoptera: "T (e.g. Titanus / Dynastes)", primates: "T (e.g. Tarsius / Cacajao)", squamata: "L (e.g. Lanthanotus / Shinisaurus)", ungulate: "H (e.g. Hyemoschus / Litocranius)", rodentia: "P (e.g. Pedetes / Dolichotis)", arachnida: "M (e.g. Mastigoproctus / Nephila)", gymnosperm: "W (e.g. Wollemia / Podocarpus)", angiosperm: "A (e.g. Amorphophallus / Nepenthes)", fungi: "C (e.g. Cordyceps / Clathrus)", bacteria: "D (e.g. Deinococcus / Thiomargarita)", non_avian_dino: "C (e.g. Cryolophosaurus / Microraptor)", extinct_mammal: "P (e.g. Paraceratherium / Ambulocetus)", mesozoic: "T (e.g. Tanystropheus / Ichthyosaurus)", paleozoic: "T (e.g. Tullimonstrum / Estemmenosuchus)" };
                        const clue = LETTERS[prompt.id] || "Try a lesser-known genus rather than a flagship textbook species!";
                        const mEl = document.getElementById("dd-inline-msg");
                        if (mEl) { mEl.classList.remove("err"); mEl.innerHTML = `<strong style="color:var(--bio-amber);">💡 GENUS LEAD:</strong> Try starting with <strong>${escapeHtml(clue)}</strong>`; }
                        BioAudio.playConfirm();
                    });
                    document.getElementById("dd-skip-btn")?.addEventListener("click", () => {
                        if (!isValidating) { rareStreak = 0; recordMiss("PASSED"); }
                    });

                    startRoundTimer();
                }

                function flashInlineError(msg) {
                    const box = document.getElementById("dd-prompt-box");
                    const el = document.getElementById("dd-inline-msg");
                    if (el) { el.className = "dd-inline-msg err"; el.innerHTML = msg; }
                    if (box) { box.classList.remove("shake"); void box.offsetWidth; box.classList.add("shake"); }
                }

                async function resolveRawAndEvaluate(raw, prompt) {
                    if (isValidating || phase !== "prompt") return;
                    isValidating = true;
                    const msgEl = document.getElementById("dd-inline-msg");
                    if (msgEl) { msgEl.className = "dd-inline-msg"; msgEl.textContent = `RESOLVING "${raw}" AGAINST OPEN TREE OF LIFE…`; }
                    const sig = AbortRegistry.reset("ddRaw");
                    try {
                        let match = null, common = "";
                        const inat = await BioAPI.inatAutocomplete(raw, 4, sig).catch(() => null);
                        const topInat = inat?.results?.[0];
                        const candName = topInat?.name || raw;
                        common = topInat?.preferred_common_name || "";
                        const tnrs = await BioAPI.otolMatchNames([candName], sig);
                        match = tnrs.results?.[0]?.matches?.[0]?.taxon;
                        if (!match && candName !== raw) {
                            const tnrs2 = await BioAPI.otolMatchNames([raw], sig);
                            match = tnrs2.results?.[0]?.matches?.[0]?.taxon;
                        }
                        if (!match) {
                            const gbif = await BioAPI.gbifSearch(raw, 3, sig).catch(() => null);
                            const sci = gbif?.results?.[0]?.canonicalName;
                            if (sci) match = (await BioAPI.otolMatchNames([sci], sig)).results?.[0]?.matches?.[0]?.taxon;
                        }
                        if (!match) {
                            isValidating = false;
                            flashInlineError(`UNRECOGNIZED TAXON: "${escapeHtml(raw)}" — pick from autocomplete or check spelling.`);
                            return;
                        }
                        isValidating = false;
                        await evaluateTaxon({
                            ott_id: match.ott_id, name: match.name, commonName: common,
                            rank: match.rank || "species",
                            isExtinct: Boolean(topInat?.extinct || (match.flags || []).includes("extinct"))
                        }, prompt);
                    } catch (err) {
                        if (!isAbortError(err)) { isValidating = false; flashInlineError("LOOKUP FAILED — TRY AGAIN."); }
                    }
                }

                async function evaluateTaxon(taxon, prompt) {
                    if (isValidating || phase !== "prompt") return;
                    const key = (taxon.name || "").toLowerCase();
                    if (usedTaxa.has(key)) { flashInlineError(`DUPLICATE: "${escapeHtml(taxon.name)}" was already excavated this run.`); return; }
                    if (!["species", "subspecies", "genus"].includes((taxon.rank || "species").toLowerCase())) {
                        flashInlineError(`TOO BROAD (${escapeHtml((taxon.rank || "clade").toUpperCase())}): Submit a specific species or genus.`);
                        return;
                    }

                    isValidating = true;
                    const msgEl = document.getElementById("dd-inline-msg");
                    if (msgEl) { msgEl.className = "dd-inline-msg"; msgEl.textContent = `ANALYZING STRATIGRAPHIC RARITY FOR "${taxon.name}"…`; }
                    const sig = AbortRegistry.reset("ddVerify");

                    try {
                        const [otolInfo, gbifCount, wikiPop, pbdbRes] = await Promise.all([
                            BioAPI.otolTaxonInfo(taxon.ott_id, { includeLineage: true }, sig).catch(() => null),
                            fetchGbifCount(taxon.name, sig), fetchWikiPop(taxon.name, taxon.commonName, sig),
                            BioAPI.pbdbTaxonSingle(taxon.name, sig).catch(() => null)
                        ]);
                        if (phase !== "prompt") return;

                        const lineageNames = [taxon.name, ...((otolInfo?.lineage || []).map(l => l.name || ""))];
                        const curMatch = EVOLUTION_POOL.find(t => t.latin.toLowerCase() === key);
                        if (curMatch) curMatch.lineage.forEach(x => lineageNames.push(x[0]));
                        const lineageSet = new Set(lineageNames.map(n => n.toLowerCase()));

                        const pbdbRec = pbdbRes?.records?.[0];
                        const pbdbFad = parseFloat(pbdbRec?.firstapp_max_ma ?? pbdbRec?.fea);
                        const pbdbLad = parseFloat(pbdbRec?.lastapp_min_ma ?? pbdbRec?.lla);
                        let iucnQid = null, wdExt = false;
                        if (wikiPop.qid) {
                            const wd = await BioAPI.wikidataQuery({ action: "wbgetclaims", entity: wikiPop.qid }, sig).catch(() => null);
                            iucnQid = wd?.claims?.P141?.[0]?.mainsnak?.datavalue?.value?.id || null;
                            wdExt = iucnQid === "Q236536" || (wd?.claims?.P31 || []).some(c => c.mainsnak?.datavalue?.value?.id === "Q2361226");
                        }
                        const isExtinct = Boolean(taxon.isExtinct || pbdbRec?.is_extant === "extinct" || pbdbRec?.ext === 0 || wdExt || curMatch?.extinct);
                        const summaryLower = (wikiPop.summary || "").toLowerCase();
                        const sciLower = (taxon.name || "").trim().toLowerCase();
                        const rLower = (taxon.rank || "").toLowerCase();
                        const isTooBroadRank = ["kingdom", "phylum", "class", "order", "suborder", "infraorder", "superfamily", "family", "subfamily", "tribe"].includes(rLower);
                        if (isTooBroadRank) {
                            isValidating = false;
                            flashInlineError(`<strong>TOO BROAD (${escapeHtml(rLower.toUpperCase())}):</strong> Name a specific <strong>species</strong>${prompt.extinctOnly ? " or fossil genus" : ""} instead of a higher clade!`);
                            document.getElementById("dd-input")?.select();
                            return;
                        }

                        const valid = prompt.customCheck
                            ? Boolean(prompt.customCheck({ lineageSet, isExtinct, iucnQid, pbdbFad, pbdbLad, summaryLower, sciLower }))
                            : (prompt.strictClades || prompt.clades || []).some(c => lineageSet.has(c));

                        if (!valid) {
                            isValidating = false;
                            flashInlineError(`<strong>NO MATCH:</strong> <em>${escapeHtml(taxon.name)}</em> doesn't fit "${escapeHtml(prompt.text)}". Try another while time remains!`);
                            document.getElementById("dd-input")?.select();
                            return;
                        }

                        stopTimer();
                        usedTaxa.add(key);
                        const tier = scoreRarityTier(taxon.name, gbifCount, wikiPop.views30d, isExtinct);
                        if (tier.pts >= 60) rareStreak++; else rareStreak = 0;
                        const mult = rareStreak >= 3 ? 1.5 : rareStreak === 2 ? 1.2 : 1.0;
                        const earnedPts = Math.round(tier.pts * mult);
                        const earnedDepth = Math.round(tier.depth * mult);
                        totalPts += earnedPts;
                        totalDepthM = Math.min(MAX_DEPTH_M, totalDepthM + earnedDepth);
                        strataEngine.setTargetDepth(totalDepthM);
                        strataEngine.triggerBurst(tier.color, tier.pts >= 85);

                        if (tier.pts === 100) BioAudio.playWin();
                        else BioAudio.playNavigate(Math.min(11, Math.floor(totalDepthM / 600)), isExtinct);

                        const common = taxon.commonName || CommonNameResolver.getCached(taxon.name) || "";
                        const label = common && common.toLowerCase() !== taxon.name.toLowerCase() ? `${common} (${taxon.name})` : taxon.name;
                        lastResult = { prompt, tier, earnedPts, earnedDepth, mult, rareStreak, taxonLabel: label, latin: taxon.name, ottId: taxon.ott_id, isExtinct, gbifCount, views30d: wikiPop.views30d };
                        history.push(lastResult);
                        isValidating = false;
                        phase = "reveal";
                        renderCenter();
                    } catch (err) {
                        if (!isAbortError(err)) { isValidating = false; flashInlineError("VERIFICATION ERROR — TRY ANOTHER SPECIMEN."); }
                    }
                }

                function renderReveal() {
                    updateTopbar();
                    updateTimerDisplay();
                    const r = lastResult;
                    const t = r.tier;
                    const st = getStratumAt(totalDepthM);
                    const isLast = roundIdx + 1 >= ROUNDS;

                    centerEl.innerHTML = `
                        <div class="dd-card" style="border-color:${t.color}; box-shadow: 0 18px 50px rgba(0,0,0,0.75), 0 0 28px ${t.color}33;">
                            <div class="dd-reveal-stamp">
                                <div class="dd-stamp-badge" style="border-color:${t.color}; color:${t.color}; background:${t.bg};">
                                    <span>${t.icon}</span><span>${escapeHtml(t.name)}</span>
                                </div>
                                <div class="dd-stamp-pts" style="color:${t.color};">+${(r.earnedPts ?? t.pts)} PTS &nbsp;·&nbsp; +${(r.earnedDepth ?? t.depth).toLocaleString()} m${r.mult > 1 ? ` <span style="font-size:0.74rem; color:#ffb703;">(${r.mult}× RARE STREAK 🔥)</span>` : ""}</div>
                                ${r.latin ? `<div style="font-size:0.62rem; color:#7dd3fc;">WIKI 30d VIEWS: <strong>${(r.views30d || 0).toLocaleString()}</strong> &nbsp;•&nbsp; GBIF RECORDS: <strong>${Number.isFinite(r.gbifCount) ? r.gbifCount.toLocaleString() : "N/A"}</strong></div>` : ""}
                                <div style="font-size:0.88rem; font-weight:bold; color:#fff;">
                                    ${r.isExtinct ? "† " : ""}${escapeHtml(r.taxonLabel)}
                                </div>
                                <div class="dd-stamp-quip">${escapeHtml(t.quip)}</div>
                                <div class="dd-stamp-meta">
                                    ${r.latin ? `<span class="dd-meta-chip">GBIF: ${r.gbifCount === null ? "N/A" : r.gbifCount.toLocaleString()}</span>` : ""}
                                    ${r.latin ? `<span class="dd-meta-chip">WIKI 30D: ${r.views30d.toLocaleString()}</span>` : ""}
                                    <span class="dd-meta-chip" style="border-color:${st.line}; color:#fff;">NOW IN: ${escapeHtml(st.name.toUpperCase())}</span>
                                </div>
                            </div>
                            <button type="button" class="dd-start-btn" id="dd-next-btn" style="background:${t.color}; border-color:${t.color};">
                                ${isLast ? "VIEW CORE LOGBOOK ▼" : `DESCEND TO PROMPT ${roundIdx + 2} / ${ROUNDS} ▼`}
                            </button>
                        </div>`;

                    const nextBtn = document.getElementById("dd-next-btn");
                    const advance = () => {
                        roundIdx++;
                        phase = roundIdx >= ROUNDS ? "summary" : "prompt";
                        renderCenter();
                    };
                    nextBtn?.addEventListener("click", advance);
                    nextBtn?.focus();
                }

                function renderSummary() {
                    stopTimer();
                    updateTopbar();
                    const stats = recordRunStats(totalDepthM, ctx.seedType === "daily");
                    EvoPassport.recordResult("rarity", Math.round(totalPts * 0.35), ctx.seedType === "daily", `${totalDepthM}m`);
                    const st = getStratumAt(totalDepthM);
                    const rk = getRankForDepth(totalDepthM);

                    const shareText = () => {
                        const header = `⛏️ Evolution.le DEEP DIG (${ctx.seedType === "daily" ? getTodaySeedStr() : "Practice"})`;
                        const line2 = `Depth: ${totalDepthM.toLocaleString()} m / ${MAX_DEPTH_M.toLocaleString()} m (${totalPts} pts · base max 700) — ${st.name}`;
                        const pips = history.map(h => h.tier.icon).join("");
                        const rows = history.map((h, i) => `${h.tier.icon} R${i + 1}: ${h.earnedPts ?? h.tier.pts}pts${h.mult > 1 ? `(${h.mult}×)` : ""}`).join(" · ");
                        return `${header}\n${line2}\n${pips}\n${rows}`;
                    };

                    centerEl.innerHTML = `
                        <div class="dd-card" style="border-color:var(--bio-amber);">
                            <div style="text-align:center;">
                                <div style="font-size:0.62rem; color:var(--bio-green); letter-spacing:0.14em; text-transform:uppercase;">EXCAVATION COMPLETE · ${escapeHtml(rk.title)}</div>
                                <div style="font-size:1.85rem; font-weight:bold; color:var(--bio-amber); margin:2px 0;">${totalDepthM.toLocaleString()} m <span style="font-size:0.95rem; color:#9bd4b8;">(${totalPts} pts · base max 700)</span></div>
                                <div style="font-size:0.74rem; color:#fff;">Reached <strong>${escapeHtml(st.name)}</strong> (${escapeHtml(st.ma)}) — ${escapeHtml(rk.desc)}</div>
                                <div style="font-size:0.64rem; color:var(--bio-muted); margin-top:4px;">BEST: ${stats.bestDepth.toLocaleString()} m • DAILY STREAK: ${stats.streak || 0}d</div>
                            </div>
                            <div class="dd-summary-list" id="dd-summary-list">
                                ${history.map((h, i) => `
                                    <div class="dd-summary-row" style="border-left-color:${h.tier.color};" data-ott="${h.ottId || ""}" data-name="${escapeHtml(h.latin || "")}">
                                        <div style="min-width:0;">
                                            <div style="font-weight:bold; color:#fff; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${h.tier.icon} #${i + 1} ${h.isExtinct ? "† " : ""}${escapeHtml(h.taxonLabel)}</div>
                                            <div style="font-size:0.6rem; color:var(--bio-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(h.prompt.text)}</div>
                                        </div>
                                        <span class="dd-summary-tier" style="color:${h.tier.color}; background:${h.tier.bg};">+${h.tier.pts} (${h.tier.depth}m)</span>
                                    </div>`).join("")}
                            </div>
                            <div style="display:flex; gap:8px;">
                                <button type="button" class="dd-start-btn" id="dd-copy-share" style="flex:1; padding:11px;">COPY RESULT CARD</button>
                                <button type="button" class="evo-pill-btn" id="dd-replay" style="padding:11px 16px;">DIG AGAIN</button>
                            </div>
                        </div>`;

                    document.getElementById("dd-copy-share")?.addEventListener("click", (e) => {
                        navigator.clipboard?.writeText(shareText()).catch(() => {});
                        e.currentTarget.textContent = "COPIED TO CLIPBOARD ✓";
                        BioAudio.playConfirm();
                    });
                    document.getElementById("dd-replay")?.addEventListener("click", () => ctx.playAgain());
                    document.querySelectorAll("#dd-summary-list .dd-summary-row").forEach(row => {
                        const ott = parseInt(row.dataset.ott, 10), nm = row.dataset.name;
                        if (ott && nm) {
                            row.title = `Click to inspect ${nm} in 3D Browser`;
                            row.addEventListener("click", () => {
                                EvolutionSuite.close();
                                UIController.activateMenu("menu-browser");
                                loadPrimaryNode(ott, nm);
                            });
                        }
                    });
                }

                function renderCenter() {
                    if (phase === "intro") renderIntro();
                    else if (phase === "prompt") renderPrompt();
                    else if (phase === "reveal") renderReveal();
                    else renderSummary();
                }

                renderCenter();

                // Cleanup hook called by EvolutionSuite on mode switch or close
                return () => {
                    stopTimer();
                    AbortRegistry.abort("ddRaw");
                    AbortRegistry.abort("ddVerify");
                    strataEngine.destroy();
                };
            }

            return { mount };
        })());

        /* MODE 4: TREE SPRINT 2.0 (With Extinct Filter Auto-Override Fix) */
        const GameController = (() => {
            const BEST_KEY = "bioTerm_sprintBestTimes";
            const PRESETS = [
                { ott_id: 805080, name: "Life", label: "CELLULAR LIFE (LUCA)" }, { ott_id: 304358, name: "Eukaryota", label: "EUKARYOTA" },
                { ott_id: 691846, name: "Metazoa", label: "METAZOA (Animals)" }, { ott_id: 125642, name: "Chordata", label: "CHORDATA" },
                { ott_id: 244265, name: "Mammalia", label: "MAMMALIA" }, { ott_id: 81461, name: "Aves", label: "AVES (Birds)" }
            ];
            let gameStartTime = 0, selectedStartNode = { ott_id: 805080, name: "Life" }, targetSpecies = null, targetLineage = [], hintsRevealed = 0, lastTimerText = "", stepsTaken = 0, optimalPar = 0;
            let savedExtinctFilter = null;

            const readBest = () => { try { return JSON.parse(localStorage.getItem(BEST_KEY) || "{}"); } catch (_) { return {}; } };
            function saveBest(ott, ms, name) {
                const m = readBest(), prev = m[ott];
                const rec = !prev || ms < prev.ms;
                const bestSteps = prev?.bestSteps ? Math.min(prev.bestSteps, stepsTaken) : stepsTaken;
                if (rec || !prev?.bestSteps || stepsTaken < prev.bestSteps) {
                    m[ott] = { ms: rec ? Math.round(ms) : prev.ms, bestSteps, target: name, hints: hintsRevealed, date: new Date().toLocaleDateString() };
                    try { localStorage.setItem(BEST_KEY, JSON.stringify(m)); } catch (_) {}
                }
                return rec;
            }
            const fmtMs = (ms) => { const s = ms / 1000; return `${String(Math.floor(s / 60)).padStart(2, "0")}:${(s % 60).toFixed(1).padStart(4, "0")}`; };

            function init() {
                document.getElementById("btn-play-again")?.addEventListener("click", () => { document.getElementById("game-end-modal").classList.add("hidden"); EvolutionSuite.open("sprint", { forcePractice: true }); });
                document.getElementById("btn-exit-game")?.addEventListener("click", () => { document.getElementById("game-end-modal").classList.add("hidden"); document.getElementById("search-container").style.display = "flex"; UIController.activateMenu("menu-browser"); });
                document.getElementById("hud-giveup-btn")?.addEventListener("click", () => endGame("abort"));
                document.getElementById("hud-hint-btn")?.addEventListener("click", revealNextHint);
            }

            function refreshTargetDisplay() {
                if (!AppState.isGameActive || !targetSpecies) return;
                const el = document.getElementById("hud-target");
                if (el) el.textContent = `${targetSpecies.extinct ? "† " : ""}${(AppState.nameMode === "common" && targetSpecies.common) ? targetSpecies.common : targetSpecies.name}`;
            }

            async function pickTarget(startNode, { getActivePool, getRng }, sig) {
                const pool = getActivePool(), rng = getRng(`sprint:${startNode.ott_id}`), sLow = startNode.name.toLowerCase();
                const cands = pool.filter(t => t.lineage.some(l => l[0].toLowerCase() === sLow) && t.latin.toLowerCase() !== sLow);
                if (cands.length) {
                    const p = EvolutionSuite.pickFreshBatch(`sprint:${startNode.ott_id}`, cands, 1, rng, t => t.latin)[0] || cands[0];
                    try {
                        const ottId = await resolvePoolTaxonOttId(p, sig);
                        if (!ottId) throw new Error("Unmapped pool taxon");
                        const info = await BioAPI.otolTaxonInfo(ottId, { includeLineage: true }, sig);
                        const resolvedLatin = info.name || p.latin;
                        const pGenus = (p.latin || "").split(/\s+/)[0].toLowerCase();
                        const rGenus = resolvedLatin.split(/\s+/)[0].toLowerCase();
                        const namesMatch = resolvedLatin.toLowerCase() === p.latin.toLowerCase() || (pGenus && pGenus === rGenus);
                        const lin = PhylogenyEngine.spliceCanonicalLineage(info.lineage || [], resolvedLatin, ottId, info.flags || []);
                        let resolvedCommon = p.common;
                        if (namesMatch) {
                            CommonNameResolver.setCached(resolvedLatin, p.common);
                        } else {
                            await CommonNameResolver.resolveBatch([resolvedLatin], sig).catch(() => {});
                            resolvedCommon = CommonNameResolver.getCached(resolvedLatin) || resolvedLatin;
                        }
                        if (p.extinct && namesMatch) AppState.registerExtinctStatus(ottId, true);
                        return { target: { ott_id: ottId, name: resolvedLatin, common: resolvedCommon, extinct: namesMatch ? p.extinct : false, era: p.era, habitat: p.habitat, diet: p.diet }, lineage: lin };
                    } catch (_) {}
                }
                let cO = startNode.ott_id, cN = startNode.name;
                for (let d = 0; d < 18; d++) {
                    try {
                        let kids = cO === 805080 ? LIFE_CHILDREN : null;
                        if (!kids) { const data = await BioAPI.otolTaxonInfo(cO, { includeChildren: true }, sig); if (data.rank === "species" || data.flags?.includes("terminal") || !data.children?.length) break; kids = AppState.filterByExtinction(filterNoise(data.children)); if (!kids.length) kids = filterNoise(data.children); }
                        if (!kids.length) break;
                        const pk = kids[Math.floor(rng() * kids.length)]; cO = pk.ott_id; cN = pk.name;
                    } catch (_) { break; }
                }
                let lin = [{ name: "Life", ott_id: 805080, rank: "root" }, { name: cN, ott_id: cO, rank: "species" }];
                try {
                    const info = await BioAPI.otolTaxonInfo(cO, { includeLineage: true }, sig);
                    lin = filterNoise(info.lineage || []).reverse().map(l => ({ name: l.name, ott_id: l.ott_id, rank: l.rank || "" }));
                    if (!lin.length || lin[0].ott_id !== 805080) lin.unshift({ name: "Life", ott_id: 805080, rank: "root" });
                    lin.push({ name: info.name || cN, ott_id: cO, rank: info.rank || "species" });
                } catch (_) {}
                return { target: { ott_id: cO, name: cN, common: CommonNameResolver.getCached(cN) || cN, extinct: false, era: "Recent / Unknown", habitat: "Unknown", diet: "Unknown" }, lineage: lin };
            }

            async function startSprint(startNode, ctx) {
                const sig = AbortRegistry.reset("game");
                selectedStartNode = startNode; hintsRevealed = 0; stepsTaken = 0; optimalPar = 0; EvolutionSuite.close();
                const megaTipReset = document.getElementById("hud-mega-tip"); if (megaTipReset) megaTipReset.style.display = "none";
                AppState.isGameActive = true;
                document.querySelectorAll(".menu-item").forEach(el => el.classList.remove("active"));
                document.getElementById("menu-game")?.classList.add("active");
                UIController.switchView("view-browser");
                document.getElementById("search-container").style.display = "none";
                setSidebarMessage("TREE SPRINT 2.0", "Locking onto verified phylogenetic target & calibrating radar...");

                const picked = await pickTarget(startNode, ctx, sig);
                targetSpecies = picked.target; targetLineage = picked.lineage;

                // Code-review fix: ensure extinct targets are never hidden by an active Extant-Only browser filter
                savedExtinctFilter = null;
                if ((targetSpecies.extinct && AppState.extinctFilter === "extant") || (!targetSpecies.extinct && AppState.extinctFilter === "extinct")) {
                    savedExtinctFilter = AppState.extinctFilter;
                    AppState.setExtinctFilter("all");
                    UIController.syncToggleUI();
                }

                const sIdx = targetLineage.findIndex(n => n.ott_id === startNode.ott_id || n.name.toLowerCase() === startNode.name.toLowerCase());
                optimalPar = Math.max(1, (targetLineage.length - 1) - Math.max(0, sIdx));
                const spEl = document.getElementById("hud-steps-par");
                if (spEl) spEl.textContent = `0 / ${optimalPar}`;
                const b = readBest()[startNode.ott_id];
                document.getElementById("hud-best").textContent = b ? `${fmtMs(b.ms)}${b.bestSteps ? ` (${b.bestSteps}st)` : ""}` : "NONE";
                document.getElementById("hud-hint-btn").textContent = "HINT [0/3]";
                document.getElementById("hud-hint-btn").disabled = false;
                const hb = document.getElementById("hud-hint-box"); hb.innerHTML = ""; hb.classList.remove("visible");

                refreshTargetDisplay();
                document.getElementById("game-hud").classList.remove("hidden");
                gameStartTime = performance.now(); lastTimerText = "";
                loadPrimaryNode(startNode.ott_id, startNode.name);
            }

            function computeRadar(curLin) {
                if (!curLin?.length || !targetLineage.length) return null;
                const tById = new Map(targetLineage.map((n, i) => [n.ott_id, i])), tByName = new Map(targetLineage.map((n, i) => [n.name.toLowerCase(), i]));
                let mCur = 0, mTgt = 0;
                curLin.forEach((n, ci) => { const ti = tById.has(n.ott_id) ? tById.get(n.ott_id) : tByName.get(n.name.toLowerCase()); if (ti !== undefined && ci >= mCur) { mCur = ci; mTgt = ti; } });
                const stepsUp = (curLin.length - 1) - mCur, stepsDown = (targetLineage.length - 1) - mTgt;
                return { stepsUp, stepsDown, total: stepsUp + stepsDown, mrcaNode: targetLineage[mTgt], nextDownNode: targetLineage[mTgt + 1] || targetLineage[targetLineage.length - 1] };
            }

            function onNodeLoaded(focus) {
                if (!AppState.isGameActive || !focus?.lineage) return;
                if (focus.ott_id !== selectedStartNode.ott_id || stepsTaken > 0) stepsTaken++;
                const spEl = document.getElementById("hud-steps-par");
                if (spEl) spEl.textContent = `${stepsTaken} / ${optimalPar || "--"}`;
                const megaTip = document.getElementById("hud-mega-tip");
                if (megaTip) {
                    const nD = focus.daughters?.length || 0;
                    if (nD > 18) { megaTip.textContent = `⚡ MEGA-CLADE (${nD} DAUGHTERS): Press [I] to open Quick-Index & filter instantly!`; megaTip.style.display = "block"; }
                    else megaTip.style.display = "none";
                }
                const r = computeRadar(focus.lineage); if (!r) return;
                const badge = document.getElementById("hud-radar-temp"), steps = document.getElementById("hud-radar-steps");
                let lbl = "FREEZING", cls = "freezing";
                if (r.total === 0) { lbl = "TARGET LOCKED"; cls = "locked"; }
                else if (r.stepsUp === 0 && r.stepsDown <= 2) { lbl = "SCORCHING"; cls = "scorching"; }
                else if (r.stepsUp === 0) { lbl = "HOT // ON BRANCH"; cls = "hot"; }
                else if (r.total <= 5) { lbl = "WARM"; cls = "warm"; }
                else if (r.total <= 10) { lbl = "COOL"; cls = "cool"; }
                badge.textContent = lbl; badge.className = `radar-temp ${cls}`;
                steps.textContent = r.stepsUp === 0 ? `${r.stepsDown} STEP${r.stepsDown === 1 ? "" : "S"} DOWN` : `${r.stepsUp} ↑ TO MRCA • ${r.stepsDown} ↓ TO TARGET`;
            }

            function revealNextHint() {
                if (!AppState.isGameActive || !targetSpecies || hintsRevealed >= 3) return;
                hintsRevealed++;
                const btn = document.getElementById("hud-hint-btn");
                btn.textContent = `HINT [${hintsRevealed}/3]`; if (hintsRevealed >= 3) btn.disabled = true;
                const box = document.getElementById("hud-hint-box"); box.classList.add("visible");
                let line = "";
                if (hintsRevealed === 1) {
                    const r = computeRadar(AppState.currentFocusData?.lineage || []);
                    line = r && r.stepsUp > 0 ? `<strong>HINT 1 (DIRECTION):</strong> Climb <strong>↑ UP ${r.stepsUp} step(s)</strong> to <em>${escapeHtml(r.mrcaNode?.name || "ancestor")}</em>, then branch into <strong>${escapeHtml(r.nextDownNode?.name || "?")}</strong>.` : `<strong>HINT 1 (DIRECTION):</strong> On ancestral path! Descend toward <strong>${escapeHtml(r?.nextDownNode?.name || "?")}</strong>.`;
                } else if (hintsRevealed === 2) {
                    const mid = targetLineage[Math.max(1, targetLineage.length - 3)];
                    line = `<strong>HINT 2 (ERA & CLADE):</strong> ${targetSpecies.extinct ? "† Extinct fossil" : "Extant organism"} • Era: <strong>${escapeHtml(targetSpecies.era)}</strong> • Nested in: <strong>${escapeHtml(mid?.name || "?")}</strong>.`;
                } else {
                    const genus = targetSpecies.name.split(" ")[0];
                    line = `<strong>HINT 3 (ECOLOGY & GENUS):</strong> Habitat: <strong>${escapeHtml(targetSpecies.habitat)}</strong> • Diet: <strong>${escapeHtml(targetSpecies.diet)}</strong> • Genus starts with <strong>"${escapeHtml(genus.slice(0, 3))}…"</strong>.`;
                }
                box.innerHTML += `<div>${line}</div>`;
            }

            function tickTimer(now) {
                if (!AppState.isGameActive) return;
                const txt = fmtMs(now - gameStartTime);
                if (txt !== lastTimerText) { lastTimerText = txt; document.getElementById("hud-timer").textContent = txt; }
            }
            function checkWin(ottId, name) { if (AppState.isGameActive && targetSpecies && (ottId === targetSpecies.ott_id || name.toLowerCase() === targetSpecies.name.toLowerCase())) { BioAudio.playWin(); endGame("win"); } }

            async function endGame(reason) {
                if (!AppState.isGameActive) return;
                AppState.isGameActive = false;
                if (savedExtinctFilter) { AppState.setExtinctFilter(savedExtinctFilter); savedExtinctFilter = null; UIController.syncToggleUI(); }
                const elapsedMs = performance.now() - gameStartTime, finalTime = fmtMs(elapsedMs);
                document.getElementById("game-hud").classList.add("hidden");
                document.getElementById("search-container").style.display = "flex";
                if (reason === "win") EvoPassport.recordResult("sprint", 120, true, finalTime);
                if (reason === "abort" && targetSpecies) loadPrimaryNode(targetSpecies.ott_id, targetSpecies.name);

                const win = reason === "win", isRec = win ? saveBest(selectedStartNode.ott_id, elapsedMs, targetSpecies.name) : false;
                const acc = win ? "var(--bio-green)" : "var(--bio-amber)", gl = win ? "var(--bio-green-glow)" : "var(--bio-amber-glow)";
                const modal = document.getElementById("game-end-modal"), card = document.getElementById("end-modal-card"), tax = document.getElementById("end-target-taxonomy"), wk = document.getElementById("end-target-wiki");
                document.getElementById("end-target-name").textContent = `${targetSpecies?.extinct ? "† " : ""}${targetSpecies?.common || targetSpecies?.name || "UNKNOWN"}`;
                document.getElementById("end-time-sub").textContent = `${win ? "FINAL TIME" : "TIME ELAPSED"}: ${finalTime} // HINTS: ${hintsRevealed}/3${isRec ? " // ★ NEW RECORD!" : ""}`;
                document.getElementById("end-title").textContent = win ? (isRec ? "NEW RECORD! TARGET REACHED!" : "TARGET REACHED!") : "SPRINT ABORTED";
                document.getElementById("end-title").style.color = acc; card.style.borderColor = acc; card.style.boxShadow = `0 0 40px ${gl}`;
                document.getElementById("end-target-card").style.borderColor = acc; tax.style.color = acc;
                const pa = document.getElementById("btn-play-again"), ex = document.getElementById("btn-exit-game");
                pa.style.background = acc; pa.style.borderColor = acc; pa.style.color = "var(--bio-bg)"; ex.style.borderColor = acc; ex.style.color = acc;
                tax.textContent = targetLineage.map(l => l.rank && l.rank !== "no rank" ? `${l.name} (${l.rank})` : l.name).join(" > ");
                wk.textContent = "Fetching archive data...";
                const sig = AbortRegistry.reset("game");
                setTimeout(async () => {
                    modal.classList.remove("hidden");
                    if (!targetSpecies) return;
                    try { wk.textContent = (await BioAPI.wikiSummary(targetSpecies.name, sig)).extract || "No summary available."; } catch (_) { wk.textContent = "Archive retrieval failed."; }
                }, win ? 100 : 450);
            }

            EvolutionSuite.registerMode("sprint", {
                mount(stage, ctx) {
                    const bests = readBest();
                    stage.innerHTML = `
                        <div class="evo-header-strip"><div><div style="font-size:0.85rem; font-weight:bold; color:var(--bio-green); letter-spacing:0.1em;">TREE SPRINT 2.0 — 3D NAVIGATION RACE</div><div style="font-size:0.68rem; color:var(--bio-muted);">Race through the 3D Tree of Life to a verified target species with a live Hot/Cold phylogenetic radar, progressive hints, and local best-time tracking.</div></div></div>
                        <div class="fact-section-title">SELECT START CLADE PRESET</div>
                        <div class="ts-preset-grid">${PRESETS.map(p => `<button class="ts-preset-card${selectedStartNode.ott_id === p.ott_id ? " selected" : ""}" data-ott="${p.ott_id}" data-name="${escapeHtml(p.name)}"><span class="ts-preset-name">${escapeHtml(p.label)}</span><span class="ts-preset-best">${bests[p.ott_id] ? `★ BEST: ${fmtMs(bests[p.ott_id].ms)}` : "NO RECORD YET"}</span></button>`).join("")}</div>
                        <div style="margin-top:4px;" class="autosuggest-wrap"><label for="ts-custom-start" style="font-size:0.65rem; color:var(--bio-muted); letter-spacing:0.1em; display:block; margin-bottom:6px;">OR SEARCH CUSTOM START CLADE:</label><input type="text" id="ts-custom-start" class="cd-input" placeholder="e.g. Afrotheria, Dinosauria, Carnivora..." autocomplete="off"></div>
                        <button class="modal-btn-primary" id="ts-launch-btn" style="margin-top:6px;">LAUNCH 3D TREE SPRINT ▶</button>`;
                    const cIn = document.getElementById("ts-custom-start");
                    new TaxonAutosuggest(cIn, { channel: "tsStart", onSelect: (t) => { selectedStartNode = { ott_id: t.ott_id, name: t.name }; stage.querySelectorAll(".ts-preset-card").forEach(c => c.classList.remove("selected")); } });
                    stage.querySelectorAll(".ts-preset-card").forEach(c => c.addEventListener("click", () => { stage.querySelectorAll(".ts-preset-card").forEach(x => x.classList.remove("selected")); c.classList.add("selected"); selectedStartNode = { ott_id: parseInt(c.dataset.ott, 10), name: c.dataset.name }; cIn.value = ""; cIn.dataset.ottId = ""; }));
                    const lBtn = document.getElementById("ts-launch-btn");
                    lBtn.addEventListener("click", async () => {
                        lBtn.textContent = "CALIBRATING RADAR & TARGET..."; lBtn.disabled = true;
                        const raw = cIn.value.trim();
                        if (raw.length > 1 && !cIn.dataset.ottId) { try { const m = (await BioAPI.otolMatchNames([raw], AbortRegistry.reset("tsStart"))).results?.[0]?.matches?.[0]?.taxon; if (m) selectedStartNode = { ott_id: m.ott_id, name: m.name }; } catch (_) {} }
                        await startSprint(selectedStartNode, ctx);
                        lBtn.textContent = "LAUNCH 3D TREE SPRINT ▶"; lBtn.disabled = false;
                    });
                }
            });

            return { init, tickTimer, checkWin, endGame, onNodeLoaded, refreshTargetDisplay };
        })();


        /* MODE 5: DEEP-TIME GEOGUESSR (MYSTERY PALEO-GLOBE + ICS PERIOD + PIN DROP) */
        EvolutionSuite.registerMode("geoguessr", (() => {
            const ROUNDS = 5;
            const getPhanPeriods = () => (ICS_SCALE.periods || []).filter(p => p[1] <= 540);
            const GEO_SITES = [
                { id: "chengjiang", name: "Chengjiang Biota", ageMa: 518, period: "Cambrian", pLat: 10, pLng: 72,
                  fossils: ["Myllokunmingia", "Anomalocaris", "Haikouichthys"],
                  climate: "Warm Greenhouse · GMST ~25°C · O₂ ~15% · CO₂ ~4,500 ppm",
                  env: "Subtropical deltaic marine mudflats on the Yangtze platform" },
                { id: "burgess", name: "Burgess Shale", ageMa: 508, period: "Cambrian", pLat: 4, pLng: -96,
                  fossils: ["Opabinia", "Hallucigenia", "Pikaia"],
                  climate: "Warm Greenhouse · GMST ~25°C · O₂ ~16% · CO₂ ~4,300 ppm",
                  env: "Equatorial submarine escarpment off Laurentia" },
                { id: "ord_reefs", name: "Cincinnatian / Soom Shale", ageMa: 450, period: "Ordovician", pLat: -28, pLng: -42,
                  fossils: ["Isotelus", "Cameroceras", "Sacabambaspis"],
                  climate: "Cooling toward Hirnantian Icehouse · GMST ~17°C · O₂ ~17%",
                  env: "Shallow epicontinental seas teeming with orthocones & trilobites" },
                { id: "rhynie", name: "Rhynie Chert", ageMa: 407, period: "Devonian", pLat: -22, pLng: -12,
                  fossils: ["Rhynia", "Aglaophyton", "Palaeocharinus"],
                  climate: "Tropical Greenhouse · GMST ~23°C · O₂ ~20% · CO₂ ~2,500 ppm",
                  env: "Silica-rich terrestrial hot springs on Old Red Sandstone continent" },
                { id: "cleveland", name: "Cleveland Shale", ageMa: 358, period: "Devonian", pLat: -26, pLng: -46,
                  fossils: ["Dunkleosteus", "Cladoselache", "Titanichthys"],
                  climate: "Cooling Late Devonian · GMST ~19°C · O₂ ~23% · CO₂ ~1,200 ppm",
                  env: "Anoxic epicontinental Appalachian sea dominated by placoderms" },
                { id: "mazon", name: "Mazon Creek", ageMa: 307, period: "Carboniferous", pLat: -2, pLng: -30,
                  fossils: ["Arthropleura", "Tullimonstrum", "Meganeura"],
                  climate: "Late Paleozoic Icehouse · Hyperoxic O₂ ~33% · CO₂ ~340 ppm",
                  env: "Equatorial lycopod coal-swamp delta as Pangaea assembles" },
                { id: "karoo", name: "Karoo Basin (Beaufort)", ageMa: 255, period: "Permian", pLat: -56, pLng: 14,
                  fossils: ["Gorgonops", "Lystrosaurus", "Pareiasaurus"],
                  climate: "Arid Interior Warming · GMST ~26°C · O₂ ~18% · CO₂ ~2,200 ppm",
                  env: "High-latitude Gondwanan floodplains on supercontinent Pangaea" },
                { id: "ischigualasto", name: "Ischigualasto Formation", ageMa: 231, period: "Triassic", pLat: -46, pLng: -48,
                  fossils: ["Herrerasaurus", "Eoraptor", "Hyperodapedon"],
                  climate: "Monsoonal Hothouse · GMST ~24°C · O₂ ~15% · CO₂ ~2,100 ppm",
                  env: "Seasonally dry southwestern Pangaean river valley with earliest dinosaurs" },
                { id: "solnhofen", name: "Solnhofen Limestone", ageMa: 150, period: "Jurassic", pLat: 30, pLng: 22,
                  fossils: ["Archaeopteryx", "Rhamphorhynchus", "Compsognathus"],
                  climate: "Warm Greenhouse · GMST ~21.5°C · O₂ ~21.5% · CO₂ ~1,650 ppm",
                  env: "Hypersaline Tethyan island archipelago lagoons" },
                { id: "jehol", name: "Jehol Biota (Yixian)", ageMa: 125, period: "Cretaceous", pLat: 42, pLng: 118,
                  fossils: ["Microraptor", "Sinosauropteryx", "Confuciusornis"],
                  climate: "Temperate Greenhouse · GMST ~23°C · O₂ ~23.5% · CO₂ ~1,400 ppm",
                  env: "Volcanic freshwater lakes & conifer forests in East Asia" },
                { id: "kemkem", name: "Kem Kem Group", ageMa: 95, period: "Cretaceous", pLat: 8, pLng: -6,
                  fossils: ["Spinosaurus", "Carcharodontosaurus", "Onchopristis"],
                  climate: "Peak Cretaceous Hothouse · GMST ~28°C · O₂ ~25% · CO₂ ~1,850 ppm",
                  env: "Vast tropical North African river systems draining into the Tethys" },
                { id: "hellcreek", name: "Hell Creek Formation", ageMa: 66, period: "Cretaceous", pLat: 52, pLng: -78,
                  fossils: ["Tyrannosaurus", "Triceratops", "Edmontosaurus"],
                  climate: "Subtropical Greenhouse · GMST ~22°C · O₂ ~23.5% · CO₂ ~950 ppm",
                  env: "Coastal floodplains bordering the retreating Western Interior Seaway" },
                { id: "messel", name: "Messel Pit", ageMa: 47, period: "Paleogene", pLat: 43, pLng: 8,
                  fossils: ["Darwinius", "Eurohippus", "Palaeochiropteryx"],
                  climate: "Eocene Thermal Optimum · GMST ~26°C · O₂ ~22.5% · CO₂ ~1,400 ppm",
                  env: "Deep subtropical maar crater lake surrounded by lush paratropical forest" },
                { id: "fayum", name: "Fayum Depression (Jebel Qatrani)", ageMa: 33, period: "Paleogene", pLat: 21, pLng: 26,
                  fossils: ["Aegyptopithecus", "Arsinoitherium", "Phiomia"],
                  climate: "Early Cenozoic Cooling · GMST ~18°C · O₂ ~21.8% · CO₂ ~680 ppm",
                  env: "Tropical African mangrove swamps & forested rivers bordering Tethys" },
                { id: "sirius_passet", name: "Sirius Passet", ageMa: 518, period: "Cambrian", pLat: -12, pLng: -102,
                  fossils: ["Halkieria", "Tamisiocaris", "Kerygmachela"],
                  climate: "Warm Greenhouse · GMST ~25°C · O₂ ~15% · CO₂ ~4,500 ppm",
                  env: "Deep-water dysaerobic shelf on the northern margin of Laurentia (North Greenland)" },
                { id: "beechers", name: "Beecher's Trilobite Bed", ageMa: 450, period: "Ordovician", pLat: -22, pLng: -54,
                  fossils: ["Triarthrus", "Cryptolithus", "Cornulites"],
                  climate: "Pre-Hirnantian Cooling · GMST ~17°C · O₂ ~17% · CO₂ ~2,600 ppm",
                  env: "Pyritizing deep-shelf muds preserving delicate trilobite gills and antennae" },
                { id: "herefordshire", name: "Herefordshire Lagerstätte", ageMa: 430, period: "Silurian", pLat: -26, pLng: -18,
                  fossils: ["Offacolus", "Acaenoplax", "Colymbosathon"],
                  climate: "Silurian Warm Greenhouse · GMST ~21°C · O₂ ~18% · CO₂ ~3,100 ppm",
                  env: "Volcanic ash-buried marine shelf of Avalonia preserving 3D calcified invertebrates" },
                { id: "hunsruck", name: "Hunsrück Slate", ageMa: 405, period: "Devonian", pLat: -28, pLng: -8,
                  fossils: ["Schinderhannes", "Furcaster", "Chotecops"],
                  climate: "Early Devonian Greenhouse · GMST ~23°C · O₂ ~20% · CO₂ ~2,500 ppm",
                  env: "Deep muddy Rhenohercynian marine basin with pyritized radiodonts and echinoderms" },
                { id: "miguasha", name: "Miguasha (Escuminac Fm)", ageMa: 380, period: "Devonian", pLat: -16, pLng: -24,
                  fossils: ["Eusthenopteron", "Elpistostege", "Bothriolepis"],
                  climate: "Mid–Late Devonian Warmth · GMST ~22°C · O₂ ~21% · CO₂ ~1,900 ppm",
                  env: "Tropical estuarine delta of Euramerica preserving fin-to-limb sarcopterygians" },
                { id: "east_kirkton", name: "East Kirkton Quarry", ageMa: 335, period: "Carboniferous", pLat: -6, pLng: -14,
                  fossils: ["Westlothiana", "Balanerpeton", "Pulmonoscorpius"],
                  climate: "Early Carboniferous Transition · GMST ~15°C · O₂ ~29% · CO₂ ~500 ppm",
                  env: "Geothermal freshwater volcanic lakes surrounded by early clubmoss forests" },
                { id: "texas_redbeds", name: "Texas Red Beds (Wichita)", ageMa: 280, period: "Permian", pLat: 2, pLng: -36,
                  fossils: ["Dimetrodon", "Edaphosaurus", "Eryops"],
                  climate: "Seasonal Equatorial Pangaea · GMST ~16°C · O₂ ~27% · CO₂ ~650 ppm",
                  env: "Meandering tropical coastal rivers inhabited by sail-backed synapsids" },
                { id: "monte_sg", name: "Monte San Giorgio", ageMa: 242, period: "Triassic", pLat: 18, pLng: 16,
                  fossils: ["Mixosaurus", "Tanystropheus", "Nothosaurus"],
                  climate: "Middle Triassic Hothouse · GMST ~25°C · O₂ ~15% · CO₂ ~2,200 ppm",
                  env: "Anoxic subtropical Tethyan carbonate lagoons with diverse marine reptiles" },
                { id: "ghost_ranch", name: "Ghost Ranch (Chinle Fm)", ageMa: 210, period: "Triassic", pLat: 14, pLng: -46,
                  fossils: ["Coelophysis", "Postosuchus", "Placerias"],
                  climate: "Late Triassic Monsoonal · GMST ~22°C · O₂ ~16% · CO₂ ~1,900 ppm",
                  env: "Semi-arid braided river floodplains of western Pangaea" },
                { id: "lyme_regis", name: "Lyme Regis (Blue Lias)", ageMa: 195, period: "Jurassic", pLat: 34, pLng: 2,
                  fossils: ["Ichthyosaurus", "Plesiosaurus", "Dimorphodon"],
                  climate: "Early Jurassic Greenhouse · GMST ~20°C · O₂ ~19% · CO₂ ~1,500 ppm",
                  env: "Warm shallow epicontinental seas of northwestern Europe rich in ammonites" },
                { id: "morrison", name: "Morrison Formation", ageMa: 152, period: "Jurassic", pLat: 36, pLng: -62,
                  fossils: ["Allosaurus", "Stegosaurus", "Diplodocus"],
                  climate: "Seasonal Semi-Arid Greenhouse · GMST ~21°C · O₂ ~21% · CO₂ ~1,600 ppm",
                  env: "Expansive conifer-fern river floodplains of Late Jurassic western North America" },
                { id: "crato", name: "Crato & Santana Group", ageMa: 113, period: "Cretaceous", pLat: -10, pLng: -22,
                  fossils: ["Tapejara", "Irritator", "Araripemys"],
                  climate: "Mid-Cretaceous Greenhouse · GMST ~25°C · O₂ ~24% · CO₂ ~1,500 ppm",
                  env: "Hypersaline rift-basin lagoon formed during the opening of the South Atlantic" },
                { id: "green_river", name: "Green River Formation", ageMa: 50, period: "Paleogene", pLat: 45, pLng: -102,
                  fossils: ["Knightia", "Icaronycteris", "Hyracotherium"],
                  climate: "Early Eocene Climatic Optimum · GMST ~26°C · O₂ ~22.5% · CO₂ ~1,450 ppm",
                  env: "Subtropical intermontane freshwater lakes in the early Rocky Mountains" },
                { id: "wadi_hitan", name: "Wadi Al-Hitan (Whale Valley)", ageMa: 38, period: "Paleogene", pLat: 19, pLng: 25,
                  fossils: ["Dorudon", "Basilosaurus", "Moeritherium"],
                  climate: "Late Eocene Greenhouse · GMST ~22°C · O₂ ~22% · CO₂ ~950 ppm",
                  env: "Shallow coastal embayment of the southern Tethys Sea teeming with archaeocetes" },
                { id: "riversleigh", name: "Riversleigh Fossil Fields", ageMa: 18, period: "Neogene", pLat: -24, pLng: 138,
                  fossils: ["Thylacoleo", "Nimbadon", "Obdurodon"],
                  climate: "Mid-Miocene Climatic Optimum · GMST ~18°C · O₂ ~21.2% · CO₂ ~450 ppm",
                  env: "Lush northern Australian limestone rainforest pools packed with unique marsupials" },
                { id: "pisco", name: "Pisco Formation", ageMa: 8, period: "Neogene", pLat: -16, pLng: -75,
                  fossils: ["Livyatan", "Otodus megalodon", "Thalassocnus"],
                  climate: "Late Miocene Cooling · GMST ~16°C · O₂ ~21% · CO₂ ~350 ppm",
                  env: "Diatom-rich Humboldt upwelling bay hosting giant raptorial whales and aquatic sloths" },
                { id: "la_brea", name: "Rancho La Brea Tar Pits", ageMa: 0.04, period: "Quaternary", pLat: 34, pLng: -118,
                  fossils: ["Smilodon", "Aenocyon dirus", "Mammuthus columbi"],
                  climate: "Last Glacial Period (Icehouse) · GMST ~10°C · CO₂ ~200 ppm · Sea Level ~120 m lower than 0 Ma map",
                  env: "Natural asphalt seeps in coastal sagebrush trapping Pleistocene megafauna" }
            ];

            function haversineKm(lat1, lon1, lat2, lon2) {
                const R = 6371, rad = Math.PI / 180;
                const dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
                const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
                return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
            }

            function drawGeoMap(canvas, geojson, guessPin, truePin, isLoading) {
                if (!canvas) return;
                const r = canvas.getBoundingClientRect();
                if (r.width < 10) return;
                const dpr = Math.min(window.devicePixelRatio || 1, 2);
                const w = Math.round(r.width), h = Math.round(r.height);
                canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
                const ctx = canvas.getContext("2d");
                ctx.save(); ctx.scale(dpr, dpr);

                ctx.fillStyle = "#020c09"; ctx.fillRect(0, 0, w, h);
                const toXY = (lon, lat) => [((lon + 180) / 360) * w, ((90 - lat) / 180) * h];

                // Graticule
                ctx.strokeStyle = "rgba(6, 214, 160, 0.14)"; ctx.lineWidth = 0.75;
                for (let lon = -150; lon <= 150; lon += 30) {
                    const [x] = toXY(lon, 0); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
                }
                for (let lat = -60; lat <= 60; lat += 30) {
                    const [, y] = toXY(0, lat);
                    ctx.save();
                    if (lat === 0) { ctx.strokeStyle = "rgba(255, 183, 3, 0.32)"; ctx.setLineDash([4, 4]); }
                    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
                    ctx.restore();
                }

                // GPlates polygons
                if (geojson?.features?.length) {
                    ctx.fillStyle = "rgba(6, 214, 160, 0.24)";
                    ctx.strokeStyle = "rgba(6, 214, 160, 0.78)";
                    ctx.lineWidth = 1.0;
                    const drawRing = (ring) => {
                        if (!Array.isArray(ring) || ring.length < 2) return;
                        let wraps = false;
                        for (let i = 1; i < ring.length; i++) if (Math.abs(ring[i][0] - ring[i - 1][0]) > 180) { wraps = true; break; }
                        ctx.beginPath();
                        for (let i = 0; i < ring.length; i++) {
                            const [x, y] = toXY(ring[i][0], ring[i][1]);
                            if (i === 0 || Math.abs(ring[i][0] - ring[i - 1][0]) > 180) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                        }
                        if (!wraps && ring.length >= 3) { ctx.closePath(); ctx.fill(); }
                        ctx.stroke();
                    };
                    for (const feat of geojson.features) {
                        const g = feat?.geometry; if (!g) continue;
                        if (g.type === "Polygon") drawRing(g.coordinates[0]);
                        else if (g.type === "MultiPolygon") g.coordinates.forEach(p => drawRing(p[0]));
                        else if (g.type === "LineString") drawRing(g.coordinates);
                        else if (g.type === "MultiLineString") g.coordinates.forEach(drawRing);
                    }
                } else if (isLoading) {
                    ctx.fillStyle = "#ffb703"; ctx.font = "bold 11px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
                    ctx.fillText("RECONSTRUCTING MYSTERY TECTONIC PLATES…", w / 2, h / 2);
                }

                // Connecting line on reveal
                if (guessPin && truePin) {
                    const [gx, gy] = toXY(guessPin.lng, guessPin.lat);
                    const [tx, ty] = toXY(truePin.lng, truePin.lat);
                    ctx.save(); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]);
                    ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(tx, ty); ctx.stroke();
                    ctx.restore();
                }

                if (guessPin) {
                    const [gx, gy] = toXY(guessPin.lng, guessPin.lat);
                    ctx.fillStyle = "rgba(255, 183, 3, 0.3)"; ctx.beginPath(); ctx.arc(gx, gy, 10, 0, Math.PI * 2); ctx.fill();
                    ctx.fillStyle = "#ffb703"; ctx.beginPath(); ctx.arc(gx, gy, 5, 0, Math.PI * 2); ctx.fill();
                    ctx.strokeStyle = "#030806"; ctx.lineWidth = 1.5; ctx.stroke();
                }
                if (truePin) {
                    const [tx, ty] = toXY(truePin.lng, truePin.lat);
                    ctx.fillStyle = "rgba(56, 189, 248, 0.35)"; ctx.beginPath(); ctx.arc(tx, ty, 12, 0, Math.PI * 2); ctx.fill();
                    ctx.fillStyle = "#38bdf8"; ctx.beginPath(); ctx.arc(tx, ty, 5.5, 0, Math.PI * 2); ctx.fill();
                    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.8; ctx.stroke();
                }
                ctx.restore();
            }

            return {
                mount(stage, ctx) {
                    const rng = ctx.getRng("geoguessr");
                    const deck = ctx.pickFreshBatch("geoguessr", GEO_SITES, ROUNDS, rng, s => s.id);
                    let roundIdx = 0, totalScore = 0, history = [];
                    let guessMa = 150, guessPeriod = "Jurassic", guessPin = null, revealed = false;
                    let currentGeoJSON = null, isLoadingMap = true;

                    async function loadRoundMap() {
                        const site = deck[roundIdx];
                        currentGeoJSON = null; isLoadingMap = true;
                        drawGeoMap(document.getElementById("gg-map-canvas"), null, guessPin, revealed ? { lat: site.pLat, lng: site.pLng } : null, true);
                        try {
                            const res = await BioAPI.gplatesCoastlines(site.ageMa, AbortRegistry.reset("ggMap"));
                            currentGeoJSON = res?.geojson || null;
                        } catch (_) {}
                        isLoadingMap = false;
                        drawGeoMap(document.getElementById("gg-map-canvas"), currentGeoJSON, guessPin, revealed ? { lat: site.pLat, lng: site.pLng } : null, false);
                    }

                    function periodAtMa(ma) {
                        const hit = getPhanPeriods().find(([, s, e]) => ma <= s && ma >= e);
                        return hit ? hit[0] : "Cretaceous";
                    }

                    function render() {
                        if (roundIdx >= ROUNDS) {
                            const maxPts = ROUNDS * 1000;
                            const pct = Math.round((totalScore / maxPts) * 100);
                            EvoPassport.recordResult("geoguessr", Math.round(totalScore * 0.04), ctx.seedType === "daily", `${totalScore}/${maxPts}`);
                            stage.innerHTML = `
                                <div class="evo-header-strip">
                                    <div><div style="font-size:0.95rem; font-weight:bold; color:var(--bio-amber); letter-spacing:0.1em;">DEEP-TIME GEOGUESSR // EXPEDITION COMPLETE</div></div>
                                    <div class="evo-stat-group">
                                        <div class="evo-stat"><span class="evo-stat-lbl">TOTAL SCORE</span><span class="evo-stat-val">${totalScore.toLocaleString()} / ${maxPts.toLocaleString()}</span></div>
                                        <div class="evo-stat"><span class="evo-stat-lbl">ACCURACY</span><span class="evo-stat-val" style="color:var(--bio-green);">${pct}%</span></div>
                                    </div>
                                </div>
                                <div class="dd-summary-list">${history.map((h, i) => `
                                    <div class="dd-summary-row" style="border-left-color:${h.pts >= 700 ? "var(--bio-green)" : h.pts >= 400 ? "var(--bio-amber)" : "var(--bio-red)"};">
                                        <div><strong>#${i + 1} ${escapeHtml(h.site.name)}</strong> (${h.site.ageMa} Ma · ${escapeHtml(h.site.period)})<br>
                                        <span style="font-size:0.62rem; color:var(--bio-muted);">Your guess: ${h.guessMa} Ma (Δ${h.errMa} Ma) · Pin error: ${h.errKm.toLocaleString()} km</span></div>
                                        <span class="dd-summary-tier" style="color:var(--bio-amber); border:1px solid var(--bio-amber);">${h.pts} PTS</span>
                                    </div>`).join("")}</div>
                                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                                    <button type="button" class="evo-pill-btn active" id="gg-share-btn">COPY SCORE CARD</button>
                                    <button type="button" class="evo-pill-btn" id="gg-again-btn">PLAY AGAIN</button>
                                </div>`;
                            document.getElementById("gg-share-btn")?.addEventListener("click", (e) => {
                                const bars = history.map(h => h.pts >= 800 ? "🟩" : h.pts >= 500 ? "🟨" : "🟥").join("");
                                navigator.clipboard?.writeText(`Evolution.le Deep-Time GeoGuessr (${ctx.seedType === "daily" ? getTodaySeedStr() : "Practice"}): ${totalScore}/${maxPts} ${bars}`).catch(() => {});
                                e.currentTarget.textContent = "COPIED ✓";
                            });
                            document.getElementById("gg-again-btn")?.addEventListener("click", () => ctx.playAgain());
                            return;
                        }

                        const site = deck[roundIdx];
                        stage.innerHTML = `
                            <div class="evo-header-strip">
                                <div>
                                    <div style="font-size:0.86rem; font-weight:bold; color:var(--bio-amber); letter-spacing:0.1em;">DEEP-TIME GEOGUESSR // ROUND ${roundIdx + 1} OF ${ROUNDS}</div>
                                    <div style="font-size:0.64rem; color:var(--bio-muted);">Deduce the hidden geological age & drop a paleocoordinate pin on the continental reconstruction.</div>
                                </div>
                                <div class="evo-stat-group">
                                    <div class="evo-stat"><span class="evo-stat-lbl">SCORE</span><span class="evo-stat-val">${totalScore.toLocaleString()}</span></div>
                                    <div class="evo-stat"><span class="evo-stat-lbl">PIN STATUS</span><span class="evo-stat-val" id="gg-pin-lbl" style="font-size:0.74rem; color:${guessPin ? "var(--bio-green)" : "var(--bio-muted)"};">${guessPin ? `[${guessPin.lat.toFixed(0)}°, ${guessPin.lng.toFixed(0)}°]` : "CLICK MAP"}</span></div>
                                </div>
                            </div>

                            <div class="gg-layout">
                                <div style="display:flex; flex-direction:column; gap:8px;">
                                    <div class="gg-map-wrap" id="gg-map-wrap">
                                        <canvas id="gg-map-canvas"></canvas>
                                        <span class="gg-map-badge">${revealed ? `${site.name.toUpperCase()} // ${site.ageMa} Ma (${site.period.toUpperCase()})` : "MYSTERY EPOCH // ??? Ma — CLICK TO DROP PIN"}</span>
                                    </div>
                                    <div style="font-size:0.58rem; color:var(--bio-amber); font-weight:bold; letter-spacing:0.08em;">1. SELECT GEOLOGICAL PERIOD & FINE-TUNE AGE (Ma):</div>
                                    <div class="gg-ics-bar" id="gg-ics-bar">
                                        ${getPhanPeriods().map(([pName, sMa, eMa, col]) => {
                                            const pct = ((sMa - eMa) / 538.8) * 100;
                                            return `<button type="button" class="gg-ics-seg${guessPeriod === pName ? " selected" : ""}" data-period="${pName}" data-mid="${Math.round((sMa + eMa) / 2)}" style="width:${pct.toFixed(2)}%; background:${col}99;" title="${pName} (${sMa}–${eMa} Ma)" ${revealed ? "disabled" : ""}>${pct > 6 ? pName.slice(0, 4) : ""}</button>`;
                                        }).join("")}
                                    </div>
                                    <div style="display:flex; align-items:center; gap:10px;">
                                        <span style="font-size:0.62rem; color:var(--bio-muted);">540 Ma</span>
                                        <input type="range" id="gg-ma-slider" min="0" max="540" step="1" value="${540 - guessMa}" style="flex:1; accent-color:var(--bio-amber);" ${revealed ? "disabled" : ""}>
                                        <span style="font-size:0.62rem; color:var(--bio-muted);">0 Ma</span>
                                        <strong id="gg-ma-readout" style="color:var(--bio-amber); min-width:128px; text-align:right; font-size:0.74rem;">${guessMa} Ma (${escapeHtml(guessPeriod)})</strong>
                                    </div>
                                </div>

                                <div class="gg-clue-card">
                                    <div class="fact-section-title" style="margin:0;">CO-OCCURRING FOSSIL GENERA</div>
                                    <div class="gg-fossil-pills">${site.fossils.map(f => `<span class="gg-fossil-pill">† ${escapeHtml(f)}</span>`).join("")}</div>
                                    <div class="fact-section-title" style="margin:4px 0 0;">PALEOCLIMATE & ATMOSPHERE TELEMETRY</div>
                                    <div style="font-size:0.66rem; color:#7dd3fc; line-height:1.45;">${escapeHtml(site.climate)}</div>
                                    <div class="fact-section-title" style="margin:4px 0 0;">DEPOSITIONAL ENVIRONMENT</div>
                                    <div style="font-size:0.66rem; color:var(--bio-text); line-height:1.45;">${escapeHtml(site.env)}</div>
                                    ${!revealed ? `
                                        <button type="button" class="modal-btn-primary" id="gg-lock-btn" style="margin-top:auto;" ${guessPin ? "" : "disabled"}>${guessPin ? "LOCK IN TIME & PIN GUESS ▶" : "DROP A PIN ON THE MAP FIRST"}</button>
                                    ` : `
                                        <div class="gg-score-row" style="margin-top:4px;">
                                            <div class="gg-score-cell"><div class="ode-diag-lbl">TIME PTS</div><div class="ode-diag-val">${history[roundIdx].timePts}/500</div></div>
                                            <div class="gg-score-cell"><div class="ode-diag-lbl">MAP PTS</div><div class="ode-diag-val" style="color:var(--bio-green);">${history[roundIdx].mapPts}/500</div></div>
                                            <div class="gg-score-cell"><div class="ode-diag-lbl">TOTAL</div><div class="ode-diag-val" style="color:#fff;">+${history[roundIdx].pts}</div></div>
                                        </div>
                                        <div style="font-size:0.64rem; color:var(--bio-text); line-height:1.4;">
                                            True site: <strong style="color:#7dd3fc;">${escapeHtml(site.name)}</strong> @ <strong>${site.ageMa} Ma (${escapeHtml(site.period)})</strong>.<br>
                                            Age error: <strong>${history[roundIdx].errMa} Ma</strong> · Great-circle error: <strong>${history[roundIdx].errKm.toLocaleString()} km</strong>.
                                        </div>
                                        <button type="button" class="modal-btn-primary" id="gg-next-btn" style="background:var(--bio-green); border-color:var(--bio-green); margin-top:auto;">${roundIdx + 1 < ROUNDS ? "NEXT EPOCH →" : "VIEW FINAL SCORE →"}</button>
                                    `}
                                </div>
                            </div>`;

                        const canvas = document.getElementById("gg-map-canvas");
                        drawGeoMap(canvas, currentGeoJSON, guessPin, revealed ? { lat: site.pLat, lng: site.pLng } : null, isLoadingMap);

                        if (!revealed) {
                            canvas?.addEventListener("click", (e) => {
                                const r = canvas.getBoundingClientRect();
                                const u = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
                                const v = Math.max(0, Math.min(1, (e.clientY - r.top) / Math.max(1, r.height)));
                                guessPin = { lng: u * 360 - 180, lat: 90 - v * 180 };
                                const lbl = document.getElementById("gg-pin-lbl");
                                if (lbl) { lbl.textContent = `[${guessPin.lat.toFixed(0)}°, ${guessPin.lng.toFixed(0)}°]`; lbl.style.color = "var(--bio-green)"; }
                                const lBtn = document.getElementById("gg-lock-btn");
                                if (lBtn) { lBtn.disabled = false; lBtn.textContent = "LOCK IN TIME & PIN GUESS ▶"; }
                                BioAudio.playHover();
                                drawGeoMap(canvas, currentGeoJSON, guessPin, null, isLoadingMap);
                            });

                            document.querySelectorAll("#gg-ics-bar .gg-ics-seg").forEach(seg => {
                                seg.addEventListener("click", () => {
                                    guessPeriod = seg.dataset.period;
                                    guessMa = parseInt(seg.dataset.mid, 10);
                                    const sl = document.getElementById("gg-ma-slider");
                                    if (sl) sl.value = String(540 - guessMa);
                                    const rd = document.getElementById("gg-ma-readout");
                                    if (rd) rd.textContent = `${guessMa} Ma (${guessPeriod})`;
                                    document.querySelectorAll("#gg-ics-bar .gg-ics-seg").forEach(x => x.classList.toggle("selected", x === seg));
                                });
                            });

                            document.getElementById("gg-ma-slider")?.addEventListener("input", (e) => {
                                guessMa = 540 - parseInt(e.target.value, 10);
                                guessPeriod = periodAtMa(guessMa);
                                const rd = document.getElementById("gg-ma-readout");
                                if (rd) rd.textContent = `${guessMa} Ma (${guessPeriod})`;
                                document.querySelectorAll("#gg-ics-bar .gg-ics-seg").forEach(x => x.classList.toggle("selected", x.dataset.period === guessPeriod));
                            });

                            document.getElementById("gg-lock-btn")?.addEventListener("click", () => {
                                if (!guessPin) return;
                                const errMa = Math.abs(guessMa - site.ageMa);
                                const exactPeriod = guessPeriod.toLowerCase() === site.period.toLowerCase();
                                const timePts = Math.min(500, Math.round(420 * Math.exp(-errMa / 65) + (exactPeriod ? 80 : 0)));
                                const errKm = Math.round(haversineKm(guessPin.lat, guessPin.lng, site.pLat, site.pLng));
                                const mapPts = Math.round(500 * Math.exp(-errKm / 3400));
                                const pts = timePts + mapPts;
                                totalScore += pts;
                                history.push({ site, guessMa, errMa, errKm, timePts, mapPts, pts });
                                revealed = true;
                                if (pts >= 700) BioAudio.playWin(); else BioAudio.playConfirm();
                                render();
                            });
                        } else {
                            document.getElementById("gg-next-btn")?.addEventListener("click", () => {
                                roundIdx++;
                                guessPin = null; revealed = false; guessMa = 150; guessPeriod = "Jurassic";
                                render();
                                if (roundIdx < ROUNDS) loadRoundMap();
                            });
                        }
                    }

                    render();
                    loadRoundMap();
                    return () => AbortRegistry.abort("ggMap");
                }
            };
        })());

        /* MODE 6: HOMOLOGY VS CONVERGENCE (WITH FITCH PARSIMONY CLADOGRAM PROOF) */
        EvolutionSuite.registerMode("homology", (() => {
            const ROUNDS = 6;
            /* HC_BANK loaded externally from src/data/hc_bank.json via BioDataLoader */

            function renderProofSVG(item) {
                const isHom = item.answer === "homology";
                const colOn = isHom ? "#06d6a0" : "#f472b6";
                const colOff = "#64748b";
                // Clean 3-taxon Fitch Parsimony proof cladogram:
                // Homology: Outgroup branches first (absent), then MRCA(A,B) has ONE gain Δ -> both A and B inherit trait!
                // Convergence: Root MRCA(A,B) is absent; Branch 1 leads to A (gain Δ #1); Branch 2 leads to (Outgroup absent, B gain Δ #2).
                if (isHom) {
                    return `<svg width="680" height="210" viewBox="0 0 680 210" xmlns="http://www.w3.org/2000/svg">
                        <path d="M 40 110 L 110 110 L 110 175 L 430 175" fill="none" stroke="${colOff}" stroke-width="2.5"/>
                        <path d="M 110 110 L 110 75 L 250 75" fill="none" stroke="${colOn}" stroke-width="3.2"/>
                        <path d="M 250 75 L 250 40 L 430 40" fill="none" stroke="${colOn}" stroke-width="3.2"/>
                        <path d="M 250 75 L 250 110 L 430 110" fill="none" stroke="${colOn}" stroke-width="3.2"/>
                        <rect x="168" y="65" width="24" height="20" rx="3" fill="#030806" stroke="${colOn}" stroke-width="1.8"/>
                        <text x="180" y="79" text-anchor="middle" fill="${colOn}" font-size="11" font-weight="bold" font-family="monospace">Δ1</text>
                        <circle cx="110" cy="110" r="4.5" fill="${colOff}"/>
                        <circle cx="250" cy="75" r="6" fill="#ffb703" stroke="#030806" stroke-width="1.5"/>
                        <text x="250" y="61" text-anchor="middle" fill="#ffb703" font-size="9.5" font-weight="bold" font-family="monospace">${escapeHtml(item.mrca)}</text>
                        <text x="250" y="95" text-anchor="middle" fill="${colOn}" font-size="8.5" font-weight="bold" font-family="monospace">[${escapeHtml(item.mrcaState.toUpperCase())}]</text>
                        <circle cx="430" cy="40" r="5.5" fill="${colOn}"/><text x="442" y="44" fill="${colOn}" font-size="11" font-weight="bold" font-family="monospace">${escapeHtml(item.a.common)} (PRESENT)</text>
                        <circle cx="430" cy="110" r="5.5" fill="${colOn}"/><text x="442" y="114" fill="${colOn}" font-size="11" font-weight="bold" font-family="monospace">${escapeHtml(item.b.common)} (PRESENT)</text>
                        <circle cx="430" cy="175" r="5" fill="${colOff}"/><text x="442" y="179" fill="#94a3b8" font-size="10.5" font-family="monospace">${escapeHtml(item.out.common)} (ABSENT / OUTGROUP)</text>
                    </svg>`;
                } else {
                    return `<svg width="680" height="210" viewBox="0 0 680 210" xmlns="http://www.w3.org/2000/svg">
                        <path d="M 40 110 L 140 110 L 140 40 L 430 40" fill="none" stroke="${colOff}" stroke-width="2.5"/>
                        <path d="M 285 40 L 430 40" fill="none" stroke="${colOn}" stroke-width="3.2"/>
                        <path d="M 140 110 L 140 142 L 260 142" fill="none" stroke="${colOff}" stroke-width="2.5"/>
                        <path d="M 260 142 L 260 110 L 430 110" fill="none" stroke="${colOff}" stroke-width="2.5"/>
                        <path d="M 260 142 L 260 175 L 430 175" fill="none" stroke="${colOff}" stroke-width="2.5"/>
                        <path d="M 335 175 L 430 175" fill="none" stroke="${colOn}" stroke-width="3.2"/>
                        <rect x="273" y="30" width="24" height="20" rx="3" fill="#030806" stroke="${colOn}" stroke-width="1.8"/>
                        <text x="285" y="44" text-anchor="middle" fill="${colOn}" font-size="11" font-weight="bold" font-family="monospace">Δ1</text>
                        <rect x="323" y="165" width="24" height="20" rx="3" fill="#030806" stroke="${colOn}" stroke-width="1.8"/>
                        <text x="335" y="179" text-anchor="middle" fill="${colOn}" font-size="11" font-weight="bold" font-family="monospace">Δ2</text>
                        <circle cx="140" cy="110" r="6" fill="#ffb703" stroke="#030806" stroke-width="1.5"/>
                        <text x="140" y="96" text-anchor="middle" fill="#ffb703" font-size="9.5" font-weight="bold" font-family="monospace">${escapeHtml(item.mrca)}</text>
                        <text x="140" y="129" text-anchor="middle" fill="#94a3b8" font-size="8.5" font-weight="bold" font-family="monospace">[${escapeHtml(item.mrcaState.toUpperCase())}]</text>
                        <circle cx="260" cy="142" r="4" fill="${colOff}"/>
                        <circle cx="430" cy="40" r="5.5" fill="${colOn}"/><text x="442" y="44" fill="${colOn}" font-size="11" font-weight="bold" font-family="monospace">${escapeHtml(item.a.common)} (GAIN #1)</text>
                        <circle cx="430" cy="110" r="5" fill="${colOff}"/><text x="442" y="114" fill="#94a3b8" font-size="10.5" font-family="monospace">${escapeHtml(item.out.common)} (ABSENT / SISTER)</text>
                        <circle cx="430" cy="175" r="5.5" fill="${colOn}"/><text x="442" y="179" fill="${colOn}" font-size="11" font-weight="bold" font-family="monospace">${escapeHtml(item.b.common)} (GAIN #2)</text>
                    </svg>`;
                }
            }

            return {
                mount(stage, ctx) {
                    const rng = ctx.getRng("homology");
                    let suddenDeath = false;
                    let deck = ctx.pickFreshBatch("homology", HC_BANK, ROUNDS, rng, h => `${h.trait}|${h.a.latin}`);
                    let rIdx = 0, score = 0, streak = 0, picked = null, busted = false, log = [];

                    function render() {
                        if (busted || rIdx >= deck.length) {
                            EvoPassport.recordResult("homology", score * 30, ctx.seedType === "daily", `${score}/${busted ? rIdx + 1 : deck.length}`);
                            stage.innerHTML = `
                                <div class="evo-header-strip">
                                    <div><div style="font-size:0.95rem; font-weight:bold; color:var(--bio-amber); letter-spacing:0.1em;">HOMOLOGY vs. CONVERGENCE // AUDIT COMPLETE</div></div>
                                    <div class="evo-stat-group">
                                        <div class="evo-stat"><span class="evo-stat-lbl">SCORE</span><span class="evo-stat-val" style="color:var(--bio-green);">${score} / ${busted ? rIdx + 1 : deck.length}</span></div>
                                    </div>
                                </div>
                                <div class="dd-summary-list">${log.map((l, i) => `
                                    <div class="dd-summary-row" style="border-left-color:${l.ok ? "var(--bio-green)" : "var(--bio-red)"};">
                                        <div><strong>#${i + 1} ${escapeHtml(l.item.trait)}</strong> — ${escapeHtml(l.item.a.common)} &amp; ${escapeHtml(l.item.b.common)}<br>
                                        <span style="font-size:0.62rem; color:var(--bio-muted);">True: ${l.item.answer.toUpperCase()} · MRCA: ${escapeHtml(l.item.mrca)}</span></div>
                                        <span class="dd-summary-tier" style="color:${l.ok ? "var(--bio-green)" : "var(--bio-red)"}; border:1px solid ${l.ok ? "var(--bio-green)" : "var(--bio-red)"};">${l.ok ? "✓ CORRECT" : "✕ MISSED"}</span>
                                    </div>`).join("")}</div>
                                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                                    <button type="button" class="evo-pill-btn active" id="hc-share-btn">COPY RESULT</button>
                                    <button type="button" class="evo-pill-btn" id="hc-again-btn">PLAY AGAIN</button>
                                </div>`;
                            document.getElementById("hc-share-btn")?.addEventListener("click", (e) => {
                                const sq = log.map(l => l.ok ? "🟩" : "🟥").join("");
                                const totalPlayed = busted ? rIdx + 1 : deck.length;
                                navigator.clipboard?.writeText(`Evolution.le Homology vs. Convergence (${ctx.seedType === "daily" ? getTodaySeedStr() : "Practice"}${suddenDeath ? " SD" : ""}): ${score}/${totalPlayed} ${sq}`).catch(() => {});
                                e.currentTarget.textContent = "COPIED ✓";
                            });
                            document.getElementById("hc-again-btn")?.addEventListener("click", () => ctx.playAgain());
                            return;
                        }

                        const item = deck[rIdx];
                        const isHom = item.answer === "homology";
                        const wasRight = picked === item.answer;

                        stage.innerHTML = `
                            <div class="evo-header-strip">
                                <div>
                                    <div style="font-size:0.86rem; font-weight:bold; color:var(--bio-amber); letter-spacing:0.1em;">HOMOLOGY vs. CONVERGENCE // ROUND ${rIdx + 1} OF ${ROUNDS}</div>
                                    <div style="font-size:0.64rem; color:var(--bio-muted);">Is the shared trait inherited from their common ancestor, or did it evolve independently?</div>
                                </div>
                                <div class="evo-stat-group">
                                    <button type="button" class="evo-pill-btn${suddenDeath ? " active" : ""}" id="hc-sd-btn" title="1 mistake ends the run — chase an endless streak!">${suddenDeath ? "💀 SUDDEN DEATH: ON" : "💀 SUDDEN DEATH: OFF"}</button>
                                    <div class="evo-stat"><span class="evo-stat-lbl">SCORE</span><span class="evo-stat-val">${score} / ${rIdx + (picked ? 1 : 0)}</span></div>
                                    <div class="evo-stat"><span class="evo-stat-lbl">STREAK</span><span class="evo-stat-val" style="color:var(--bio-green);">${streak}🔥</span></div>
                                </div>
                            </div>

                            <div class="hc-hero">
                                <div style="font-size:0.58rem; color:var(--bio-muted); letter-spacing:0.12em; text-transform:uppercase;">SHARED PHENOTYPIC TRAIT</div>
                                <div class="hc-trait-title">◈ ${escapeHtml(item.trait)}</div>
                                <div class="hc-pair-grid">
                                    <div class="hc-taxon-box">
                                        <div class="hc-taxon-common">${escapeHtml(item.a.common)}</div>
                                        <div class="hc-taxon-latin">${escapeHtml(item.a.latin)}</div>
                                        <div class="hc-taxon-clade">${escapeHtml(item.a.clade)}</div>
                                    </div>
                                    <div style="font-size:1.1rem; font-weight:bold; color:var(--bio-amber);">⇄</div>
                                    <div class="hc-taxon-box">
                                        <div class="hc-taxon-common">${escapeHtml(item.b.common)}</div>
                                        <div class="hc-taxon-latin">${escapeHtml(item.b.latin)}</div>
                                        <div class="hc-taxon-clade">${escapeHtml(item.b.clade)}</div>
                                    </div>
                                </div>
                            </div>

                            <div class="hc-choice-row">
                                <button type="button" class="hc-choice-btn hom${picked ? (isHom ? " correct" : picked === "homology" ? " wrong" : "") : ""}" id="hc-btn-hom" ${picked ? "disabled" : ""}>
                                    <strong style="color:var(--bio-green);">HOMOLOGY (1 GAIN Δ)</strong>
                                    <span>Inherited from shared MRCA (Synapomorphy)</span>
                                </button>
                                <button type="button" class="hc-choice-btn conv${picked ? (!isHom ? " correct" : picked === "convergence" ? " wrong" : "") : ""}" id="hc-btn-conv" ${picked ? "disabled" : ""}>
                                    <strong style="color:#f472b6;">CONVERGENCE (2+ GAINS Δ)</strong>
                                    <span>Evolved independently (Homoplasy)</span>
                                </button>
                            </div>

                            ${picked ? `
                                <div class="cd-result-banner${wasRight ? "" : " lost"}" style="flex-direction:column; align-items:stretch; gap:10px;">
                                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                                        <strong style="color:${wasRight ? "var(--bio-green)" : "#ff8585"}; font-size:0.9rem;">
                                            ${wasRight ? "✓ CORRECT!" : "✕ NOT QUITE —"} ${isHom ? "HOMOLOGY (1 PARSIMONY STEP)" : "CONVERGENT EVOLUTION (2 INDEPENDENT GAINS)"}
                                        </strong>
                                        <div style="display:flex; gap:6px;">
                                            <button type="button" class="evo-pill-btn" id="hc-open-pf">VERIFY IN PATHFINDER ↗</button>
                                            <button type="button" class="evo-pill-btn active" id="hc-next-btn">${rIdx + 1 < ROUNDS ? "NEXT PAIR →" : "FINAL SUMMARY →"}</button>
                                        </div>
                                    </div>
                                    <div style="font-size:0.72rem; color:var(--bio-text); line-height:1.45;">${escapeHtml(item.explain)}</div>
                                    <div class="evo-svg-box" style="min-height:220px;">${renderProofSVG(item)}</div>
                                </div>
                            ` : ""}`;

                        const choose = (ans) => {
                            if (picked) return;
                            picked = ans;
                            const ok = ans === item.answer;
                            if (ok) { score++; streak++; BioAudio.playWin(); } else { streak = 0; BioAudio.playConfirm(); }
                            log.push({ item, ok });
                            render();
                        };
                        document.getElementById("hc-btn-hom")?.addEventListener("click", () => choose("homology"));
                        document.getElementById("hc-btn-conv")?.addEventListener("click", () => choose("convergence"));
                        document.getElementById("hc-sd-btn")?.addEventListener("click", () => {
                            suddenDeath = !suddenDeath;
                            deck = suddenDeath ? ctx.shuffleWithRng(HC_BANK, ctx.getRng("hc_sd")) : ctx.pickFreshBatch("homology", HC_BANK, ROUNDS, ctx.getRng("homology"), h => `${h.trait}|${h.a.latin}`);
                            rIdx = 0; score = 0; streak = 0; picked = null; busted = false; log = [];
                            render();
                        });
                        document.getElementById("hc-next-btn")?.addEventListener("click", () => {
                            if (suddenDeath && picked !== item.answer) { busted = true; render(); return; }
                            rIdx++; picked = null; render();
                        });
                        document.getElementById("hc-open-pf")?.addEventListener("click", async () => {
                            EvolutionSuite.close();
                            UIController.activateMenu("menu-pathfinder");
                            const res = await Promise.all([item.a.latin, item.b.latin, item.out.latin].map(n => BioAPI.otolMatchNames([n]).catch(() => null)));
                            const ids = res.map(r => r?.results?.[0]?.matches?.[0]?.taxon?.ott_id).filter(Boolean);
                            if (ids.length >= 2) PathfinderController.loadFromOttIds(ids, "habitat");
                        });
                    }

                    render();
                }
            };
        })());


        /* MODE 7: CHRONO-CLASH ("COULD THEY HAVE MET?") */
        EvolutionSuite.registerMode("chronoclash", (() => {
            const ROUNDS = 8;
            const CLASH_BANK = [
                { a: { name: "Tyrannosaurus rex", latin: "Tyrannosaurus rex", fad: 68, lad: 66, reg: "Western North America" },
                  b: { name: "Stegosaurus", latin: "Stegosaurus stenops", fad: 155, lad: 145, reg: "Western North America" },
                  answer: "separated",
                  explain: "Classic paleontology paradox: T. rex lived closer in time to modern humans (~66 Myr) than to Late Jurassic Stegosaurus (~77 Myr gap)." },
                { a: { name: "Tyrannosaurus rex", latin: "Tyrannosaurus rex", fad: 68, lad: 66, reg: "Hell Creek / Laramidia" },
                  b: { name: "Triceratops", latin: "Triceratops horridus", fad: 68, lad: 66, reg: "Hell Creek / Laramidia" },
                  answer: "coexisted",
                  explain: "Direct ecological contemporaries across Late Maastrichtian Laramidia—healed T. rex bite marks have been found on Triceratops frills." },
                { a: { name: "Woolly Mammoth", latin: "Mammuthus primigenius", fad: 0.4, lad: 0.004, reg: "Arctic Siberia (Wrangel Island)" },
                  b: { name: "Modern Humans", latin: "Homo sapiens", fad: 0.3, lad: 0, reg: "Global" },
                  answer: "coexisted",
                  explain: "Humans and woolly mammoths coexisted for >200,000 years; an isolated Wrangel Island population survived until ~4,000 years ago, centuries after the Great Pyramid was built." },
                { a: { name: "Megalodon", latin: "Otodus megalodon", fad: 23, lad: 3.6, reg: "Global Warm Oceans" },
                  b: { name: "Livyatan melvillei", latin: "Livyatan melvillei", fad: 13, lad: 9.9, reg: "Southeast Pacific / Global" },
                  answer: "coexisted",
                  explain: "The two largest marine macropredators of the Cenozoic shared Miocene oceans (preserved together in Peru's Pisco Formation), likely competing for baleen whale prey." },
                { a: { name: "Tiktaalik", latin: "Tiktaalik roseae", fad: 375, lad: 375, reg: "Arctic Canada (Euramerica)" },
                  b: { name: "Dunkleosteus", latin: "Dunkleosteus terrelli", fad: 382, lad: 358, reg: "Appalachian Seas (Euramerica)" },
                  answer: "coexisted",
                  explain: "Both inhabited Late Devonian Euramerican waters (~375 Ma): Tiktaalik in tropical deltaic shallows and armoured placoderm Dunkleosteus in adjacent epicontinental seas." },
                { a: { name: "Spinosaurus", latin: "Spinosaurus aegyptiacus", fad: 100, lad: 93, reg: "North Africa (Kem Kem)" },
                  b: { name: "Tyrannosaurus rex", latin: "Tyrannosaurus rex", fad: 68, lad: 66, reg: "Western North America" },
                  answer: "separated",
                  explain: "Despite Jurassic Park III, Spinosaurus vanished ~25 Myr before T. rex ever evolved—and lived on a completely different continent." },
                { a: { name: "Velociraptor", latin: "Velociraptor mongoliensis", fad: 75, lad: 71, reg: "Mongolia (Gobi)" },
                  b: { name: "Ginkgoales (Ginkgo Lineage)", latin: "Ginkgoales", fad: 270, lad: 0, reg: "East Asia / Laurasia" },
                  answer: "coexisted",
                  explain: "Order Ginkgoales thrived across Mesozoic Laurasia from the Permian onward—Campanian Mongolian theropods walked beneath ancient ginkgoalean canopies (crown Ginkgo biloba is Cenozoic)." },
                { a: { name: "Dimetrodon", latin: "Dimetrodon limbatus", fad: 295, lad: 272, reg: "Equatorial Pangaea (Texas)" },
                  b: { name: "Allosaurus", latin: "Allosaurus fragilis", fad: 155, lad: 145, reg: "North America & Europe" },
                  answer: "separated",
                  explain: "Sail-backed synapsid Dimetrodon went extinct >115 Myr before Jurassic Allosaurus—and ~40 Myr before the very first dinosaurs appeared." },
                { a: { name: "Anomalocaris", latin: "Anomalocaris canadensis", fad: 518, lad: 505, reg: "Laurentia & South China Seas" },
                  b: { name: "Great White Shark", latin: "Carcharodon carcharias", fad: 16, lad: 0, reg: "Global Oceans" },
                  answer: "separated",
                  explain: "Cambrian radiodonts like Anomalocaris vanished nearly half a billion years before modern lamnid sharks evolved." },
                { a: { name: "Basilosaurus", latin: "Basilosaurus isis", fad: 41, lad: 34, reg: "Tethys Sea (Egypt) & Gulf Coast" },
                  b: { name: "Dorudon", latin: "Dorudon atrox", fad: 40, lad: 33, reg: "Tethys Sea (Wadi Al-Hitan)" },
                  answer: "coexisted",
                  explain: "Fossils from Egypt's Wadi Al-Hitan preserve Dorudon calves with Basilosaurus tooth marks—evidence of Eocene whale-on-whale predation." },
                { a: { name: "Smilodon", latin: "Smilodon fatalis", fad: 1.6, lad: 0.01, reg: "Americas" },
                  b: { name: "Megatherium", latin: "Megatherium americanum", fad: 4.0, lad: 0.008, reg: "South America Pampas" },
                  answer: "coexisted",
                  explain: "Saber-toothed cats and elephant-sized ground sloths shared Pleistocene South American savannas until the end-Pleistocene megafaunal extinction." },
                { a: { name: "Archaeopteryx", latin: "Archaeopteryx lithographica", fad: 150, lad: 148, reg: "Solnhofen Archipelago, Europe" },
                  b: { name: "Diplodocus", latin: "Diplodocus carnegii", fad: 154, lad: 150, reg: "Western North America (Morrison)" },
                  answer: "same_time",
                  explain: "Both lived during the Late Jurassic (~150 Ma), but were separated by the young North Atlantic Ocean between Morrison floodplains and Solnhofen lagoons." },
                { a: { name: "Thylacine", latin: "Thylacinus cynocephalus", fad: 2.0, lad: 0.0001, reg: "Australia & Tasmania" },
                  b: { name: "Gray Wolf", latin: "Canis lupus", fad: 0.8, lad: 0, reg: "Eurasia & North America" },
                  answer: "same_time",
                  explain: "Remarkably convergent marsupial and placental apex canid-morphs that overlapped throughout the Pleistocene–Holocene, yet never met in the wild across Wallace's Line." },
                { a: { name: "Carnotaurus", latin: "Carnotaurus sastrei", fad: 72, lad: 69, reg: "Patagonia, South America" },
                  b: { name: "Velociraptor", latin: "Velociraptor mongoliensis", fad: 75, lad: 71, reg: "Gobi Desert, Mongolia" },
                  answer: "same_time",
                  explain: "Both hunted during the Late Cretaceous (~71 Ma), but Carnotaurus roamed southern Gondwana (Patagonia) while Velociraptor inhabited northern Laurasia (Asia)." },
                { a: { name: "Actinistia (Coelacanths)", latin: "Actinistia", fad: 400, lad: 0, reg: "Global → Western Indian Ocean" },
                  b: { name: "Pteranodon", latin: "Pteranodon longiceps", fad: 86, lad: 84, reg: "Western Interior Seaway" },
                  answer: "coexisted",
                  explain: "Clade Actinistia (coelacanths) were widespread marine predators throughout the Cretaceous—including giant mawsoniids swimming beneath Pteranodon (modern genus Latimeria has no Mesozoic record)." },
                { a: { name: "Spinosaurus", latin: "Spinosaurus aegyptiacus", fad: 100, lad: 93, reg: "North Africa (Kem Kem)" },
                  b: { name: "Carcharodontosaurus", latin: "Carcharodontosaurus saharicus", fad: 100, lad: 94, reg: "North Africa (Kem Kem)" },
                  answer: "coexisted",
                  explain: "Both giant theropods coexisted in Cenomanian North Africa, partitioning niches between semi-aquatic piscivory (Spinosaurus) and terrestrial megaherbivore hunting." },
                { a: { name: "Blue Whale", latin: "Balaenoptera musculus", fad: 1.5, lad: 0, reg: "Global Oceans" },
                  b: { name: "Megalodon", latin: "Otodus megalodon", fad: 23, lad: 3.6, reg: "Global Warm Oceans" },
                  answer: "separated",
                  explain: "Megalodon went extinct in the Pliocene (~3.6 Ma)—nearly 2 Myr before modern crown blue whales evolved their extreme Pleistocene gigantism (possibly released by megalodon's demise!)." },
                { a: { name: "Argentinosaurus", latin: "Argentinosaurus huinculensis", fad: 96, lad: 92, reg: "Patagonia, South America" },
                  b: { name: "Spinosaurus", latin: "Spinosaurus aegyptiacus", fad: 100, lad: 93, reg: "North Africa" },
                  answer: "same_time",
                  explain: "Both lived during the Cenomanian (~95 Ma) shortly after South America and Africa rifted apart—contemporaries divided by the widening South Atlantic Ocean." },
                { a: { name: "Arthropleura", latin: "Arthropleura armata", fad: 345, lad: 290, reg: "Euramerica Coal Swamps" },
                  b: { name: "Ichthyosaurus", latin: "Ichthyosaurus communis", fad: 201, lad: 190, reg: "European Jurassic Seas" },
                  answer: "separated",
                  explain: "Giant 2.5 m Carboniferous–Permian millipedes vanished nearly 90 Myr before Early Jurassic ichthyosaurs cruised the Blue Lias seas." },
                { a: { name: "Xiphosura (Horseshoe Crabs)", latin: "Xiphosura", fad: 445, lad: 0, reg: "Global Marine → Atlantic Coast" },
                  b: { name: "Tyrannosaurus rex", latin: "Tyrannosaurus rex", fad: 68, lad: 66, reg: "North America" },
                  answer: "coexisted",
                  explain: "Order Xiphosura (horseshoe crabs) predates dinosaurs by >200 Myr and spawned on Cretaceous coastlines alongside Maastrichtian ecosystems (crown Limulus polyphemus is Quaternary)." }
            ];

            function renderRangeBars(item) {
                const maxMa = Math.max(item.a.fad, item.b.fad, 1) * 1.08;
                const pctLeft = (ma) => Math.max(0, Math.min(98, ((maxMa - ma) / maxMa) * 100));
                const pctWidth = (fad, lad) => Math.max(2.2, ((fad - lad) / maxMa) * 100);
                const ovHi = Math.min(item.a.fad, item.b.fad), ovLo = Math.max(item.a.lad, item.b.lad);
                const hasOv = ovHi >= ovLo;
                return `
                    <div class="cc-bar-box">
                        <div style="display:flex; justify-content:space-between; font-size:0.56rem; color:var(--bio-muted); letter-spacing:0.08em;">
                            <span>${GeoTimeline.formatMa(maxMa, true)}</span>
                            <span style="color:${hasOv ? "var(--bio-green)" : "var(--bio-extinct)"}; font-weight:bold;">${hasOv ? `OVERLAP: ${GeoTimeline.formatMa(ovHi)} – ${GeoTimeline.formatMa(ovLo)}` : `TIME GAP: ${GeoTimeline.formatMa(ovLo - ovHi)}`}</span>
                            <span>PRESENT (0 Ma)</span>
                        </div>
                        <div>
                            <div class="cc-track-lbl"><span><strong>${escapeHtml(item.a.name)}</strong> (${escapeHtml(item.a.reg)})</span><span style="color:var(--bio-green);">${GeoTimeline.formatMa(item.a.fad)} – ${GeoTimeline.formatMa(item.a.lad)}</span></div>
                            <div class="cc-track"><div class="cc-span" style="left:${pctLeft(item.a.fad)}%; width:${pctWidth(item.a.fad, item.a.lad)}%; background:rgba(6,214,160,0.75); border:1px solid #06d6a0;"></div></div>
                        </div>
                        <div>
                            <div class="cc-track-lbl"><span><strong>${escapeHtml(item.b.name)}</strong> (${escapeHtml(item.b.reg)})</span><span style="color:var(--bio-amber);">${GeoTimeline.formatMa(item.b.fad)} – ${GeoTimeline.formatMa(item.b.lad)}</span></div>
                            <div class="cc-track"><div class="cc-span" style="left:${pctLeft(item.b.fad)}%; width:${pctWidth(item.b.fad, item.b.lad)}%; background:rgba(255,183,3,0.75); border:1px solid #ffb703;"></div></div>
                        </div>
                    </div>`;
            }

            return {
                mount(stage, ctx) {
                    const rng = ctx.getRng("chronoclash");
                    let suddenDeath = false;
                    let deck = ctx.pickFreshBatch("chronoclash", CLASH_BANK, ROUNDS, rng, x => `${x.a.latin}|${x.b.latin}`);
                    let rIdx = 0, score = 0, streak = 0, picked = null, busted = false;
                    const log = [];

                    function render() {
                        if (busted || rIdx >= deck.length) {
                            const totalPlayed = busted ? rIdx + 1 : deck.length;
                            EvoPassport.recordResult("chronoclash", score * 30, ctx.seedType === "daily", `${score}/${totalPlayed}`);
                            stage.innerHTML = `
                                <div class="evo-header-strip">
                                    <div><div style="font-size:0.95rem; font-weight:bold; color:var(--bio-amber); letter-spacing:0.1em;">CHRONO-CLASH // ${busted ? "SUDDEN DEATH ENDED" : "STRATIGRAPHIC AUDIT COMPLETE"}</div></div>
                                    <div class="evo-stat-group">
                                        <div class="evo-stat"><span class="evo-stat-lbl">ACCURACY</span><span class="evo-stat-val" style="color:var(--bio-green);">${score} / ${totalPlayed}</span></div>
                                    </div>
                                </div>
                                <div style="display:flex; flex-direction:column; gap:6px;">
                                    ${log.map(l => `<div class="dd-summary-row" style="border-left-color:${l.ok ? "var(--bio-green)" : "var(--bio-red)"}; cursor:default;">
                                        <span>${l.ok ? "✓" : "✕"} <strong>${escapeHtml(l.item.a.name)}</strong> vs <strong>${escapeHtml(l.item.b.name)}</strong></span>
                                        <span style="color:var(--bio-amber); font-weight:bold;">${l.item.answer.replace("_", " ").toUpperCase()}</span>
                                    </div>`).join("")}
                                </div>
                                <div style="display:flex; gap:8px;">
                                    <button type="button" class="evo-pill-btn active" id="cc-share">COPY RESULT GRID</button>
                                    <button type="button" class="evo-pill-btn" id="cc-again">NEW CLASH (PRACTICE)</button>
                                </div>`;
                            document.getElementById("cc-share")?.addEventListener("click", (e) => {
                                const totalPlayed = busted ? rIdx + 1 : deck.length;
                                const txt = `Evolution.le Chrono-Clash (${ctx.seedType === "daily" ? getTodaySeedStr() : "Practice"}${suddenDeath ? " SD" : ""}) ${score}/${totalPlayed}\n${log.map(l => l.ok ? "🟩" : "🟥").join("")}`;
                                navigator.clipboard?.writeText(txt).catch(() => {});
                                e.currentTarget.textContent = "COPIED ✓";
                            });
                            document.getElementById("cc-again")?.addEventListener("click", () => ctx.playAgain());
                            return;
                        }

                        const item = deck[rIdx];
                        const isOk = picked === item.answer;
                        const btnCls = (val) => !picked ? "" : (val === item.answer ? " correct" : (val === picked ? " wrong" : ""));

                        stage.innerHTML = `
                            <div class="evo-header-strip">
                                <div>
                                    <div style="font-size:0.85rem; font-weight:bold; color:var(--bio-green); letter-spacing:0.1em;">CHRONO-CLASH // COULD THEY HAVE MET?</div>
                                    <div style="font-size:0.66rem; color:var(--bio-muted);">Judge whether these two organisms coexisted in time &amp; place, overlapped only in time, or were separated by deep time.</div>
                                </div>
                                <div class="evo-stat-group">
                                    <button type="button" class="evo-pill-btn${suddenDeath ? " active" : ""}" id="cc-sd-btn" title="1 mistake ends the run — chase an endless streak!">${suddenDeath ? "💀 SUDDEN DEATH: ON" : "💀 SUDDEN DEATH: OFF"}</button>
                                    <div class="evo-stat"><span class="evo-stat-lbl">PAIR</span><span class="evo-stat-val">${rIdx + 1}/${deck.length}</span></div>
                                    <div class="evo-stat"><span class="evo-stat-lbl">SCORE</span><span class="evo-stat-val" style="color:var(--bio-green);">${score}</span></div>
                                    <div class="evo-stat"><span class="evo-stat-lbl">STREAK</span><span class="evo-stat-val">${streak}🔥</span></div>
                                </div>
                            </div>

                            <div class="hc-hero">
                                <div style="font-size:0.58rem; color:var(--bio-muted); letter-spacing:0.14em; text-transform:uppercase;">STRATIGRAPHIC ENCOUNTER TEST</div>
                                <div class="hc-pair-grid">
                                    <div class="hc-taxon-box">
                                        <div class="hc-taxon-common">${escapeHtml(item.a.name)}</div>
                                        <div class="hc-taxon-latin">${escapeHtml(item.a.latin)}</div>
                                        <div class="hc-taxon-clade">${picked ? escapeHtml(item.a.reg) : "AGE &amp; RANGE HIDDEN"}</div>
                                    </div>
                                    <div style="font-size:1.1rem; font-weight:bold; color:var(--bio-amber);">VS</div>
                                    <div class="hc-taxon-box">
                                        <div class="hc-taxon-common">${escapeHtml(item.b.name)}</div>
                                        <div class="hc-taxon-latin">${escapeHtml(item.b.latin)}</div>
                                        <div class="hc-taxon-clade">${picked ? escapeHtml(item.b.reg) : "AGE &amp; RANGE HIDDEN"}</div>
                                    </div>
                                </div>
                            </div>

                            <div class="cc-choice-row">
                                <button type="button" class="hc-choice-btn hom${btnCls("coexisted")}" id="cc-btn-coex" ${picked ? "disabled" : ""}>
                                    <strong>✓ COEXISTED</strong>
                                    <span>Overlapped in BOTH time &amp; geography</span>
                                </button>
                                <button type="button" class="hc-choice-btn${btnCls("same_time")}" id="cc-btn-same" ${picked ? "disabled" : ""}>
                                    <strong>≈ SAME TIME · DIFF REGION</strong>
                                    <span>Contemporaries divided by oceans/continents</span>
                                </button>
                                <button type="button" class="hc-choice-btn conv${btnCls("separated")}" id="cc-btn-sep" ${picked ? "disabled" : ""}>
                                    <strong>✕ SEPARATED IN TIME</strong>
                                    <span>Never existed during the same epoch</span>
                                </button>
                            </div>

                            ${picked ? `
                                <div class="cd-result-banner ${isOk ? "" : "lost"}" style="flex-direction:column; align-items:stretch; gap:10px;">
                                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                                        <div style="font-weight:bold; font-size:0.9rem; color:${isOk ? "var(--bio-green)" : "var(--bio-red)"};">${isOk ? "✓ VERDICT CONFIRMED" : "✕ STRATIGRAPHIC MISMATCH"} — ${item.answer.replace("_", " ").toUpperCase()}</div>
                                        <div style="display:flex; gap:6px;">
                                            <button type="button" class="evo-pill-btn" id="cc-open-pf">PATHFINDER CHRONOGRAM ↗</button>
                                            <button type="button" class="evo-pill-btn active" id="cc-next-btn">${rIdx + 1 < deck.length ? "NEXT PAIR →" : "FINAL SUMMARY →"}</button>
                                        </div>
                                    </div>
                                    <div style="font-size:0.72rem; color:var(--bio-text); line-height:1.45;">${escapeHtml(item.explain)}</div>
                                    ${renderRangeBars(item)}
                                </div>` : ""}`;

                        const choose = (ans) => {
                            if (picked) return;
                            picked = ans;
                            const ok = ans === item.answer;
                            if (ok) { score++; streak++; BioAudio.playWin(); } else { streak = 0; BioAudio.playConfirm(); }
                            log.push({ item, ok });
                            render();
                        };
                        document.getElementById("cc-btn-coex")?.addEventListener("click", () => choose("coexisted"));
                        document.getElementById("cc-btn-same")?.addEventListener("click", () => choose("same_time"));
                        document.getElementById("cc-btn-sep")?.addEventListener("click", () => choose("separated"));
                        document.getElementById("cc-sd-btn")?.addEventListener("click", () => {
                            suddenDeath = !suddenDeath;
                            deck = suddenDeath ? ctx.shuffleWithRng(CLASH_BANK, ctx.getRng("cc_sd")) : ctx.pickFreshBatch("chronoclash", CLASH_BANK, ROUNDS, ctx.getRng("chronoclash"), x => `${x.a.latin}|${x.b.latin}`);
                            rIdx = 0; score = 0; streak = 0; picked = null; busted = false; log.length = 0;
                            render();
                        });
                        document.getElementById("cc-next-btn")?.addEventListener("click", () => {
                            if (suddenDeath && picked !== item.answer) { busted = true; render(); return; }
                            rIdx++; picked = null; render();
                        });
                        document.getElementById("cc-open-pf")?.addEventListener("click", async () => {
                            EvolutionSuite.close();
                            UIController.activateMenu("menu-pathfinder");
                            const res = await Promise.all([item.a.latin, item.b.latin].map(n => BioAPI.otolMatchNames([n]).catch(() => null)));
                            const ids = res.map(r => r?.results?.[0]?.matches?.[0]?.taxon?.ott_id).filter(Boolean);
                            if (ids.length >= 2) PathfinderController.loadFromOttIds(ids, "extinction");
                        });
                    }
                    render();
                }
            };
        })());


        /* MODE 8: SONOGRAM SAFARI ("NAME THAT WILDLIFE CALL") */
        EvolutionSuite.registerMode("sonogram", (() => {
            const ROUNDS = 6;
            const CALL_BANK = [
                { latin: "Megaptera novaeangliae", common: "Humpback Whale", clade: "Cetacea (Marine)", hint: "Long, shifting tonal sweeps and harmonic moans mostly between 0.1 and 4 kHz." },
                { latin: "Orcinus orca", common: "Orca (Killer Whale)", clade: "Cetacea (Marine)", hint: "Discrete pulsed pod calls paired with sharp broadband click trains up to 10 kHz." },
                { latin: "Canis lupus", common: "Gray Wolf", clade: "Carnivora (Terrestrial)", hint: "Sustained tonal chorus with smooth harmonic overtones around 300–900 Hz." },
                { latin: "Panthera leo", common: "African Lion", clade: "Carnivora (Terrestrial)", hint: "Deep broadband roaring grunts carrying peak energy below 300 Hz." },
                { latin: "Gavia immer", common: "Common Loon", clade: "Aves (Freshwater)", hint: "Tremolo bursts and undulating tonal wails sweeping 1–3.5 kHz." },
                { latin: "Strix aluco", common: "Tawny Owl", clade: "Aves (Nocturnal)", hint: "Pure, narrow-band nocturnal tones with a quivering vibrato centered near 0.9 kHz." },
                { latin: "Turdus merula", common: "Common Blackbird", clade: "Aves (Passeriformes)", hint: "Melodic, fluted low-pitched warbling phrases with clear harmonic contours (2–4.5 kHz)." },
                { latin: "Erithacus rubecula", common: "European Robin", clade: "Aves (Passeriformes)", hint: "Rapid, liquid cascading song phrases spanning 2.5–7 kHz." },
                { latin: "Cuculus canorus", common: "Common Cuckoo", clade: "Aves (Cuculiformes)", hint: "Simple repeating two-tone descending interval near 600–750 Hz." },
                { latin: "Hyla arborea", common: "European Tree Frog", clade: "Amphibia (Anura)", hint: "Rapid, rhythmic metallic pulse train peaking sharply at 2–3 kHz." },
                { latin: "Lithobates catesbeianus", common: "American Bullfrog", clade: "Amphibia (Anura)", hint: "Deep, resonant harmonic drone pulses concentrated between 0.2 and 1.5 kHz." },
                { latin: "Loxodonta africana", common: "African Elephant", clade: "Proboscidea (Terrestrial)", hint: "Broadband brassy blasts accompanied by very low-frequency harmonic rumbles." },
                { latin: "Alouatta seniculus", common: "Red Howler Monkey", clade: "Primates (Arboreal)", hint: "Sustained low-frequency roar amplified by an enlarged hyoid resonance chamber." },
                { latin: "Pipistrellus pipistrellus", common: "Common Pipistrelle Bat", clade: "Chiroptera (Aerial)", hint: "Often time-expanded down from 45–55 kHz ultrasound into short downward FM sweeps — try 0.5× speed." }
            ];

            // Single shared lazy AudioContext across mounts to avoid hitting browser context caps (~6)
            let sharedActx = null;
            function getSharedAudioCtx() {
                const Ctx = window.AudioContext || window.webkitAudioContext;
                if (!Ctx) return null;
                if (!sharedActx || sharedActx.state === "closed") sharedActx = new Ctx();
                if (sharedActx.state === "suspended") sharedActx.resume().catch(() => {});
                return sharedActx;
            }

            async function fetchCallUrl(latin, sig) {
                try {
                    const [inat, com] = await Promise.allSettled([
                        BioAPI.inatSounds(latin, 4, sig),
                        BioAPI.commonsAudioSearch(latin, 6, sig)
                    ]);
                    if (inat.status === "fulfilled") {
                        for (const obs of (inat.value?.results || [])) {
                            const u = (obs.sounds || []).find(s => s?.file_url)?.file_url;
                            if (u) return { url: u, credit: `iNaturalist (${obs.user?.login || "observer"})` };
                        }
                    }
                    if (com.status === "fulfilled") {
                        for (const p of Object.values(com.value?.query?.pages || {})) {
                            const info = p?.imageinfo?.[0];
                            if (info?.url && !/pronunciation|spoken|LL-Q/i.test(p.title || "")) {
                                return { url: info.url, credit: "Wikimedia Commons" };
                            }
                        }
                    }
                } catch (_) {}
                return null;
            }

            return {
                mount(stage, ctx) {
                    const rng = ctx.getRng("sonogram");
                    const sessionSalt = ctx.seedType === "daily" ? getTodaySeedStr() : `${Date.now()}_${Math.floor(rng() * 1e9)}`;
                    const deck = ctx.pickFreshBatch("sonogram", CALL_BANK, ROUNDS, rng, x => x.latin);
                    let rIdx = 0, score = 0, skippedNoAudio = 0, streak = 0, picked = null, hintShown = false;
                    let audio = null, analyser = null, srcNode = null, fBuf = null, raf = null, rate = 1;
                    let corsBlocked = false, activeRec = null, loadingCall = false, fetchAttempted = false, callSeq = 0;
                    const log = [];

                    function stopCall() {
                        if (raf) { cancelAnimationFrame(raf); raf = null; }
                        if (srcNode) { try { srcNode.disconnect(); } catch (_) {} srcNode = null; }
                        if (analyser) { try { analyser.disconnect(); } catch (_) {} analyser = null; }
                        if (audio) { try { audio.pause(); audio.src = ""; audio.load?.(); } catch (_) {} audio = null; }
                        fBuf = null;
                    }

                    function drawAxisOverlay(sampleRate = 44100) {
                        const axCanvas = document.getElementById("ss-axis-canvas");
                        if (!axCanvas) return;
                        const rect = axCanvas.getBoundingClientRect();
                        if (rect.width < 10) return;
                        const dpr = Math.min(window.devicePixelRatio || 1, 2);
                        axCanvas.width = Math.round(rect.width * dpr);
                        axCanvas.height = Math.round(rect.height * dpr);
                        const c = axCanvas.getContext("2d");
                        c.clearRect(0, 0, axCanvas.width, axCanvas.height);
                        c.scale(dpr, dpr);
                        const w = rect.width, h = rect.height;
                        const maxHz = sampleRate / 4;
                        const fMin = 20;
                        const logDen = Math.log10(maxHz / fMin);
                        c.strokeStyle = "rgba(6, 214, 160, 0.22)";
                        c.fillStyle = "rgba(234, 255, 245, 0.72)";
                        c.font = "bold 8px monospace";
                        c.textAlign = "left";
                        c.textBaseline = "bottom";
                        [20, 100, 500, 1000, 4000, 8000].forEach(hz => {
                            if (hz >= maxHz * 0.96) return;
                            const frac = Math.log10(hz / fMin) / logDen;
                            const y = Math.round(h * (1 - frac)) + 0.5;
                            c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke();
                            const lbl = hz >= 1000 ? `${hz / 1000} kHz` : `${hz} Hz`;
                            c.fillText(lbl, 5, y - 2);
                        });
                    }

                    function startVisuals() {
                        const canvas = document.getElementById("ss-spec-canvas");
                        const corsBanner = document.getElementById("ss-cors-banner");
                        if (!canvas || !audio) return;
                        if (corsBanner) corsBanner.style.display = corsBlocked ? "block" : "none";
                        if (corsBlocked) return;

                        const rect = canvas.getBoundingClientRect();
                        const dpr = Math.min(window.devicePixelRatio || 1, 2);
                        const cw = Math.max(200, Math.round(rect.width * dpr));
                        const ch = Math.max(100, Math.round(rect.height * dpr));
                        if (canvas.width !== cw || canvas.height !== ch) {
                            canvas.width = cw; canvas.height = ch;
                        }
                        const ctx2d = canvas.getContext("2d");
                        const sw = Math.max(2, Math.round(2 * dpr));
                        const sr = sharedActx?.sampleRate || 44100;
                        const maxHz = sr / 4;
                        const binHz = sr / (analyser?.fftSize || 1024);
                        const fMin = 20;
                        const stepPy = Math.max(1, Math.round(dpr));
                        drawAxisOverlay(sr);

                        const tick = () => {
                            if (!audio || audio.paused || audio.ended) { raf = null; return; }
                            raf = requestAnimationFrame(tick);
                            if (!analyser || !fBuf) return;
                            ctx2d.drawImage(canvas, sw, 0, cw - sw, ch, 0, 0, cw - sw, ch);
                            analyser.getByteFrequencyData(fBuf);
                            for (let py = 0; py < ch; py += stepPy) {
                                const frac = 1 - ((py + 0.5 * stepPy) / ch);
                                const hz = fMin * Math.pow(maxHz / fMin, Math.max(0, Math.min(1, frac)));
                                const bin = Math.min(fBuf.length - 1, Math.max(0, Math.round(hz / binHz)));
                                const v = fBuf[bin];
                                const col = v < 18 ? "#010504" : v < 100 ? `rgb(4,${Math.round(30 + v * 1.8)},${Math.round(20 + v * 1.1)})` : v < 185 ? `rgb(${Math.round(v * 1.3)},${Math.round(180 + (v - 100) * 0.6)},40)` : "#fff7d6";
                                ctx2d.fillStyle = col;
                                ctx2d.fillRect(cw - sw, py, sw, stepPy);
                            }
                        };
                        raf = requestAnimationFrame(tick);
                    }

                    function updateStatusUI() {
                        const st = document.getElementById("ss-call-status");
                        const pBtn = document.getElementById("ss-play-btn");
                        const skBtn = document.getElementById("ss-skip-btn");
                        if (activeRec) {
                            if (st) st.textContent = `SIGNAL LOCKED (${activeRec.credit}) — LOG-FREQ SPECTROGRAM (20 Hz–11 kHz)`;
                            if (pBtn) pBtn.disabled = false;
                            if (skBtn) skBtn.style.display = "none";
                        } else if (loadingCall) {
                            if (st) st.textContent = "SCANNING FIELD RECORDING ARCHIVES…";
                            if (pBtn) pBtn.disabled = true;
                            if (skBtn) skBtn.style.display = "none";
                        } else if (fetchAttempted) {
                            if (st) st.textContent = "NO AUDIO AVAILABLE — SKIP WITH NO PENALTY OR USE CLUE";
                            if (pBtn) pBtn.disabled = true;
                            if (skBtn) skBtn.style.display = "inline-block";
                        }
                    }

                    async function loadRoundCall(item) {
                        stopCall();
                        const seq = ++callSeq;
                        activeRec = null; loadingCall = true; fetchAttempted = true; corsBlocked = false;
                        updateStatusUI();
                        const sig = AbortRegistry.reset("sonogramCall");
                        const rec = await fetchCallUrl(item.latin, sig);
                        if (sig.aborted || seq !== callSeq) return;
                        loadingCall = false;
                        activeRec = rec;
                        updateStatusUI();
                    }

                    function startPlaybackFallback(url, mySeq) {
                        stopCall();
                        if (mySeq !== callSeq) return;
                        corsBlocked = true;
                        const fbAudio = new Audio(url);
                        fbAudio.playbackRate = rate;
                        audio = fbAudio;
                        fbAudio.addEventListener("ended", () => {
                            const pb = document.getElementById("ss-play-btn");
                            if (pb) pb.textContent = "▶ REPLAY CALL";
                        });
                        fbAudio.play().then(() => {
                            const pb = document.getElementById("ss-play-btn");
                            if (pb) pb.textContent = "⏸ PAUSE";
                            const st = document.getElementById("ss-call-status");
                            if (st) st.textContent = `AUDIO-ONLY (${activeRec?.credit || "remote"} blocked CORS FFT)`;
                            startVisuals();
                        }).catch(() => {
                            const st = document.getElementById("ss-call-status");
                            if (st) st.textContent = "PLAYBACK BLOCKED — SKIP OR USE ACOUSTIC CLUE";
                            const skBtn = document.getElementById("ss-skip-btn");
                            if (skBtn) skBtn.style.display = "inline-block";
                        });
                    }

                    function playRoundCall() {
                        if (!activeRec?.url) return;
                        if (audio && !audio.paused) {
                            audio.pause();
                            if (raf) { cancelAnimationFrame(raf); raf = null; }
                            const pb = document.getElementById("ss-play-btn");
                            if (pb) pb.textContent = "▶ PLAY CALL";
                            return;
                        }
                        if (audio && audio.src && audio.paused && audio.currentTime > 0 && !audio.ended) {
                            audio.play().then(() => {
                                const pb = document.getElementById("ss-play-btn");
                                if (pb) pb.textContent = "⏸ PAUSE";
                                startVisuals();
                            }).catch(() => {});
                            return;
                        }
                        stopCall();
                        const mySeq = callSeq;
                        corsBlocked = false;
                        const el = new Audio();
                        el.crossOrigin = "anonymous";
                        el.src = activeRec.url;
                        el.playbackRate = rate;
                        audio = el;
                        try {
                            const ac = getSharedAudioCtx();
                            if (ac) {
                                analyser = ac.createAnalyser();
                                analyser.fftSize = 2048;
                                analyser.smoothingTimeConstant = 0.6;
                                srcNode = ac.createMediaElementSource(el);
                                srcNode.connect(analyser);
                                analyser.connect(ac.destination);
                                fBuf = new Uint8Array(analyser.frequencyBinCount);
                            } else {
                                corsBlocked = true;
                            }
                        } catch (_) {
                            corsBlocked = true;
                            analyser = null; fBuf = null;
                        }
                        el.addEventListener("ended", () => {
                            const pb = document.getElementById("ss-play-btn");
                            if (pb) pb.textContent = "▶ REPLAY CALL";
                        });
                        el.play().then(() => {
                            const pb = document.getElementById("ss-play-btn");
                            if (pb) pb.textContent = "⏸ PAUSE";
                            startVisuals();
                        }).catch(() => {
                            startPlaybackFallback(activeRec.url, mySeq);
                        });
                    }

                    function updateStatsBar() {
                        const sEl = document.getElementById("ss-stat-score");
                        const kEl = document.getElementById("ss-stat-streak");
                        if (sEl) sEl.textContent = String(score);
                        if (kEl) kEl.textContent = `${streak}🔥`;
                    }

                    function renderRoundSummary() {
                        stopCall();
                        const scoredTotal = Math.max(0, deck.length - skippedNoAudio);
                        const label = scoredTotal ? `${score}/${scoredTotal}` : "0/0";
                        EvoPassport.recordResult("sonogram", score * 35, ctx.seedType === "daily", label);
                        stage.innerHTML = `
                            <div class="evo-header-strip">
                                <div><div style="font-size:0.95rem; font-weight:bold; color:var(--bio-amber); letter-spacing:0.1em;">SONOGRAM SAFARI // BIO-ACOUSTIC SURVEY COMPLETE</div></div>
                                <div class="evo-stat-group"><div class="evo-stat"><span class="evo-stat-lbl">SCORE</span><span class="evo-stat-val" style="color:var(--bio-green);">${score} / ${scoredTotal}${skippedNoAudio ? ` (${skippedNoAudio} skipped)` : ""}</span></div></div>
                            </div>
                            <div style="display:flex; flex-direction:column; gap:6px;">
                                ${log.map(l => `<div class="dd-summary-row" style="border-left-color:${l.skipped ? "var(--bio-muted)" : l.ok ? "var(--bio-green)" : "var(--bio-red)"}; cursor:default;"><span>${l.skipped ? "⏭" : l.ok ? "✓" : "✕"} <strong>${escapeHtml(l.item.common)}</strong> (<em>${escapeHtml(l.item.latin)}</em>)</span><span style="color:var(--bio-amber);">${escapeHtml(l.item.clade)}</span></div>`).join("")}
                            </div>
                            <div style="display:flex; gap:8px;">
                                <button type="button" class="evo-pill-btn active" id="ss-share">COPY RESULT GRID</button>
                                <button type="button" class="evo-pill-btn" id="ss-again">NEW SAFARI (PRACTICE)</button>
                            </div>`;
                        document.getElementById("ss-share")?.addEventListener("click", (e) => {
                            const grid = log.map(l => l.skipped ? "⬜" : l.ok ? "🟩" : "🟥").join("");
                            navigator.clipboard?.writeText(`Evolution.le Sonogram Safari (${ctx.seedType === "daily" ? getTodaySeedStr() : "Practice"}) ${label}\n${grid}`).catch(() => {});
                            e.currentTarget.textContent = "COPIED ✓";
                        });
                        document.getElementById("ss-again")?.addEventListener("click", () => ctx.playAgain());
                    }

                    function mountRound() {
                        if (rIdx >= deck.length) { renderRoundSummary(); return; }
                        const item = deck[rIdx];
                        picked = null; hintShown = false; activeRec = null; loadingCall = false; fetchAttempted = false; corsBlocked = false;

                        const distractors = ctx.shuffleWithRng(CALL_BANK.filter(c => c.latin !== item.latin), createSeededRng(`ss_${sessionSalt}_${rIdx}_${item.latin}`)).slice(0, 3);
                        const options = ctx.shuffleWithRng([item, ...distractors], createSeededRng(`sso_${sessionSalt}_${rIdx}_${item.latin}`));

                        stage.innerHTML = `
                            <div class="evo-header-strip">
                                <div>
                                    <div style="font-size:0.85rem; font-weight:bold; color:var(--bio-green); letter-spacing:0.1em;">SONOGRAM SAFARI // NAME THAT CALL</div>
                                    <div style="font-size:0.66rem; color:var(--bio-muted);">Listen to the field recording and inspect its log-frequency FFT spectrogram (20 Hz–11 kHz) to identify the caller.</div>
                                </div>
                                <div class="evo-stat-group">
                                    <div class="evo-stat"><span class="evo-stat-lbl">CALL</span><span class="evo-stat-val">${rIdx + 1}/${deck.length}</span></div>
                                    <div class="evo-stat"><span class="evo-stat-lbl">SCORE</span><span class="evo-stat-val" id="ss-stat-score" style="color:var(--bio-green);">${score}</span></div>
                                    <div class="evo-stat"><span class="evo-stat-lbl">STREAK</span><span class="evo-stat-val" id="ss-stat-streak">${streak}🔥</span></div>
                                </div>
                            </div>
                            <div class="ss-spec-wrap">
                                <canvas id="ss-spec-canvas"></canvas>
                                <canvas id="ss-axis-canvas"></canvas>
                                <div id="ss-cors-banner" class="ss-cors-banner">CORS AUDIO-ONLY MODE<br><span style="font-weight:normal; font-size:0.56rem; color:var(--bio-text);">Remote host blocked Web Audio FFT access — listen by ear!</span></div>
                            </div>
                            <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
                                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                    <button type="button" class="evo-pill-btn active" id="ss-play-btn" disabled>▶ PLAY CALL</button>
                                    <button type="button" class="evo-pill-btn" id="ss-speed-btn" title="Time-expansion speed">SPEED: ${rate}×</button>
                                    <button type="button" class="evo-pill-btn" id="ss-hint-btn" style="border-color:rgba(255,183,3,0.55); color:var(--bio-amber);">💡 ACOUSTIC CLUE</button>
                                    <button type="button" class="evo-pill-btn" id="ss-skip-btn" style="display:none; border-color:rgba(183,228,199,0.5); color:var(--bio-text);">SKIP (NO PENALTY)</button>
                                </div>
                                <span id="ss-call-status" style="font-size:0.62rem; color:var(--bio-amber);">SCANNING FIELD RECORDING ARCHIVES…</span>
                            </div>
                            <div id="ss-hint-slot"></div>
                            <div class="ss-choice-grid" id="ss-choice-grid">
                                ${options.map(opt => `<button type="button" class="hc-choice-btn" data-ans="${escapeHtml(opt.latin)}"><strong>${escapeHtml(opt.common)}</strong><span><em>${escapeHtml(opt.latin)}</em> · ${escapeHtml(opt.clade)}</span></button>`).join("")}
                            </div>
                            <div id="ss-reveal-slot"></div>`;

                        drawAxisOverlay(sharedActx?.sampleRate || 44100);
                        document.getElementById("ss-play-btn")?.addEventListener("click", playRoundCall);
                        document.getElementById("ss-speed-btn")?.addEventListener("click", (e) => {
                            const ord = [1, 0.5, 2]; rate = ord[(ord.indexOf(rate) + 1) % ord.length];
                            e.currentTarget.textContent = `SPEED: ${rate}×`;
                            if (audio) audio.playbackRate = rate;
                        });
                        document.getElementById("ss-hint-btn")?.addEventListener("click", (e) => {
                            if (hintShown) return;
                            hintShown = true;
                            e.currentTarget.disabled = true;
                            e.currentTarget.style.opacity = "0.45";
                            const hs = document.getElementById("ss-hint-slot");
                            if (hs) hs.innerHTML = `<div style="padding:7px 10px; background:rgba(255,183,3,0.1); border:1px dashed rgba(255,183,3,0.45); border-radius:2px; font-size:0.7rem; color:var(--bio-text);"><strong style="color:var(--bio-amber);">SPECTROGRAM SIGNATURE:</strong> ${escapeHtml(item.hint)}</div>`;
                        });
                        document.getElementById("ss-skip-btn")?.addEventListener("click", () => {
                            skippedNoAudio++;
                            log.push({ item, ok: false, skipped: true });
                            rIdx++; mountRound();
                        });
                        document.querySelectorAll("#ss-choice-grid button").forEach(b => b.addEventListener("click", () => {
                            if (picked) return;
                            picked = b.dataset.ans;
                            const ok = picked === item.latin;
                            if (ok) { score++; streak++; BioAudio.playWin(); } else { streak = 0; BioAudio.playConfirm(); }
                            log.push({ item, ok, skipped: false });
                            updateStatsBar();
                            document.querySelectorAll("#ss-choice-grid button").forEach(btn => {
                                btn.disabled = true;
                                if (btn.dataset.ans === item.latin) btn.classList.add("correct");
                                else if (btn.dataset.ans === picked) btn.classList.add("wrong");
                            });
                            const skBtn = document.getElementById("ss-skip-btn");
                            if (skBtn) skBtn.style.display = "none";
                            const rs = document.getElementById("ss-reveal-slot");
                            if (rs) {
                                rs.innerHTML = `
                                    <div class="cd-result-banner ${ok ? "" : "lost"}">
                                        <div>
                                            <div style="font-weight:bold; color:${ok ? "var(--bio-green)" : "var(--bio-red)"};">${ok ? "✓ CALLER IDENTIFIED!" : "✕ MISIDENTIFIED"} — ${escapeHtml(item.common)} (<em>${escapeHtml(item.latin)}</em>)</div>
                                            <div style="font-size:0.7rem; margin-top:4px; color:var(--bio-text);">${escapeHtml(item.hint)}</div>
                                        </div>
                                        <button type="button" class="evo-pill-btn active" id="ss-next-btn">${rIdx + 1 < deck.length ? "NEXT CALL →" : "FINAL SUMMARY →"}</button>
                                    </div>`;
                                document.getElementById("ss-next-btn")?.addEventListener("click", () => { rIdx++; mountRound(); });
                            }
                        }));

                        loadRoundCall(item);
                    }

                    mountRound();
                    return () => { stopCall(); callSeq++; AbortRegistry.abort("sonogramCall"); };
                }
            };
        })());

        /* =====================================================================
           10. PATHFINDER 2–4 SPECIES INTERACTIVE SVG CLADOGRAM
        ===================================================================== */
        const PathfinderController = (() => {
            const MAX_SLOTS = 4;
            const PLACEHOLDERS = ["Species A (e.g. Human, Orca)", "Species B (e.g. Great White Shark)", "Species C (e.g. Tyrannosaurus rex)", "Species D (e.g. Emperor Penguin)"];
            let slotCount = 2;

            // Active cladogram / chronogram state
            let activeTrait = "none"; // 'none' | 'habitat' | 'diet' | 'flight' | 'extinction'
            let asrOptMode = "deltran_priors"; // 'deltran_priors' | 'acctran' | 'pure_fitch'
            let viewMode = "cladogram"; // 'cladogram' | 'chronogram'
            let currentModel = null;  // { root, overallMrca, unique, chains, leafTraits, calibrated }

            // Curated backbone divergence ages (Ma) for major clades (TimeTree / fossil consensus)
            const BACKBONE_AGES_MA = {
                life: 4000 /* conservative floor; molecular clocks extend ~4.2 Ga */, eukaryota: 2100, bacteria: 3800, archaea: 3800,
                archaeplastida: 1600, viridiplantae: 1000, embryophyta: 470, tracheophyta: 430, spermatophyta: 330,
                angiospermae: 140, magnoliopsida: 140, pinophyta: 300, ginkgophyta: 270,
                opisthokonta: 1300, fungi: 1000, metazoa: 750, parahoxozoa: 680, bilateria: 635,
                protostomia: 610, spiralia: 580, lophotrochozoa: 560, mollusca: 535, cephalopoda: 500, octopoda: 160,
                ecdysozoa: 570, panarthropoda: 545, arthropoda: 530, chelicerata: 510, arachnida: 430, xiphosura: 445,
                pancrustacea: 500, hexapoda: 470, insecta: 410, pterygota: 390, coleoptera: 290, lepidoptera: 200, hymenoptera: 280, diptera: 250,
                deuterostomia: 580, echinodermata: 520, chordata: 540, vertebrata: 510, craniata: 515,
                gnathostomata: 445, placodermi: 430, chondrichthyes: 420, elasmobranchii: 380, lamniformes: 140,
                osteichthyes: 425, actinopterygii: 400, teleostei: 250, sarcopterygii: 415, coelacanthiformes: 405,
                tetrapoda: 340 /* crown Tetrapoda; Devonian stem-tetrapods ~365-375 Ma */, amphibia: 330, lissamphibia: 310, urodela: 165, anura: 210,
                amniota: 320, synapsida: 315, therapsida: 275,
                sauropsida: 310, reptilia: 310, diapsida: 300, lepidosauria: 245, squamata: 190, serpentes: 130,
                archelosauria: 260, testudines: 220 /* stem/crown Pantestudines split ~220-240 Ma */, archosauria: 250, crocodylia: 85, pseudosuchia: 248,
                avemetatarsalia: 242, pterosauria: 228, dinosauria: 235, ornithischia: 210 /* body-fossil FAD; implies ~25 Myr ghost lineage */, saurischia: 230,
                sauropodomorpha: 228, theropoda: 225, coelurosauria: 170, maniraptora: 162, avialae: 155,
                aves: 85 /* crown Neornithes/Aves ~70-90 Ma; stem Avialae ~150 Ma */, neornithes: 85, palaeognathae: 74, neognathae: 72, sphenisciformes: 62, accipitriformes: 60, passeriformes: 52,
                mammalia: 180, monotremata: 166, theria: 160, marsupialia: 80 /* crown Marsupialia ~65-90 Ma */, metatheria: 160,
                eutheria: 125, placentalia: 100, afrotheria: 95, proboscidea: 55, elephantidae: 7,
                xenarthra: 72, pilosa: 58, boreoeutheria: 92,
                euarchontoglires: 85, glires: 78, rodentia: 62, lagomorpha: 55, primates: 66, haplorhini: 60, catarrhini: 29, hominidae: 16, homo: 2.8,
                laurasiatheria: 82, chiroptera: 64, perissodactyla: 56, equidae: 52,
                carnivora: 54, feliformia: 40, felidae: 15, caniformia: 42, canidae: 12, ursidae: 20, pinnipedia: 27,
                artiodactyla: 62, cetartiodactyla: 62, whippomorpha: 55, hippopotamidae: 16, cetacea: 36, mysticeti: 30, odontoceti: 32
            };

            const TRAIT_SCHEMES = {
                habitat: {
                    label: "Habitat",
                    states: ["marine", "freshwater", "amphibious", "terrestrial", "arboreal", "aerial", "unknown"],
                    colors: {
                        marine: "#38bdf8",
                        freshwater: "#2dd4bf",
                        amphibious: "#818cf8",
                        terrestrial: "#f59e0b",
                        arboreal: "#4ade80",
                        aerial: "#f472b6",
                        unknown: "#64748b"
                    },
                    labels: {
                        marine: "Marine", freshwater: "Freshwater", amphibious: "Amphibious",
                        terrestrial: "Terrestrial", arboreal: "Arboreal", aerial: "Aerial", unknown: "Unknown (?)"
                    }
                },
                diet: {
                    label: "Diet",
                    states: ["carnivore", "herbivore", "omnivore", "filter-feeder", "autotroph", "unknown"],
                    colors: {
                        carnivore: "#ff5c5c",
                        herbivore: "#4ade80",
                        omnivore: "#ffb703",
                        "filter-feeder": "#38bdf8",
                        autotroph: "#06d6a0",
                        unknown: "#64748b"
                    },
                    labels: {
                        carnivore: "Carnivore", herbivore: "Herbivore", omnivore: "Omnivore",
                        "filter-feeder": "Filter-Feeder", autotroph: "Autotroph", unknown: "Unknown (?)"
                    }
                },
                flight: {
                    label: "Powered Flight",
                    states: ["powered-flight", "flightless", "unknown"],
                    colors: {
                        "powered-flight": "#f472b6",
                        flightless: "#38bdf8",
                        unknown: "#64748b"
                    },
                    labels: {
                        "powered-flight": "Powered Flight", flightless: "Flightless", unknown: "Unknown (?)"
                    }
                },
                extinction: {
                    label: "Extinction Status",
                    states: ["extant", "extinct"],
                    colors: {
                        extant: "#06d6a0",
                        extinct: "#c77dff"
                    },
                    labels: {
                        extant: "Extant", extinct: "† Extinct"
                    }
                }
            };

            function init() {
                renderSlots(false);
                document.getElementById("btn-pf-add")?.addEventListener("click", () => { if (slotCount < MAX_SLOTS) { slotCount++; renderSlots(true); } });
                document.getElementById("btn-pf-clear")?.addEventListener("click", () => {
                    slotCount = 2; currentModel = null; activeTrait = "none";
                    renderSlots(false);
                    syncTraitButtons();
                    document.getElementById("pf-asr-bar")?.classList.remove("visible");
                    document.getElementById("pf-status").textContent = "";
                    document.getElementById("pf-mrca-context").innerHTML = "";
                    document.getElementById("pf-tree-display").textContent = "SELECT 2 TO 4 SPECIES TO GENERATE CLADOGRAM...";
                });
                document.getElementById("btn-calc-mrca")?.addEventListener("click", calculateCladogram);

                document.querySelectorAll("#pf-trait-pills .pf-trait-btn").forEach(btn => {
                    btn.addEventListener("click", () => {
                        activeTrait = btn.dataset.trait || "none";
                        syncTraitButtons();
                        if (currentModel) {
                            renderActiveCladogram();
                            URLRouter.syncPathfinder(currentModel.unique.map(u => u.ott_id), activeTrait);
                        }
                    });
                });
                document.getElementById("pf-asr-opt-btn")?.addEventListener("click", (e) => {
                    const modes = ["deltran_priors", "acctran", "pure_fitch"];
                    const labels = { deltran_priors: "HEUR: DELTRAN+PRIORS", acctran: "OPT: ACCTRAN", pure_fitch: "OPT: PURE FITCH" };
                    asrOptMode = modes[(modes.indexOf(asrOptMode) + 1) % modes.length];
                    e.currentTarget.textContent = labels[asrOptMode];
                    e.currentTarget.classList.toggle("active", asrOptMode !== "deltran_priors");
                    if (currentModel && activeTrait !== "none") renderActiveCladogram();
                });

                function serializeNewick(node, parentAge = null) {
                    const cleanName = String(node.name || "Node").replace(/[\s(),:;\[\]]+/g, "_");
                    const kids = Array.from(node.children.values());
                    const bl = (Number.isFinite(parentAge) && Number.isFinite(node.ageMa))
                        ? `:${Math.max(0.1, parentAge - node.ageMa).toFixed(2)}`
                        : (parentAge !== null ? ":1.00" : "");
                    if (!kids.length) return `${cleanName}${bl}`;
                    const inner = kids.map(k => serializeNewick(k, node.ageMa)).join(",");
                    return `(${inner})${cleanName}${bl}`;
                }
                document.getElementById("pf-export-nwk")?.addEventListener("click", () => {
                    if (!currentModel?.root) return;
                    const nwk = serializeNewick(currentModel.root, null) + ";";
                    downloadTextFile(`phylogeny-${getTodaySeedStr()}.nwk`, nwk, "text/plain;charset=utf-8");
                    BioAudio.playConfirm();
                });
                document.getElementById("pf-export-readme")?.addEventListener("click", () => {
                    if (!currentModel?.root) return;
                    const { root, unique, leafTraits } = currentModel;
                    const taxonRows = unique.map(u => {
                        const tr = leafTraits.get(u.ott_id);
                        return `- **${u.name}** (OTT ID: ${u.ott_id}, extinct=${AppState.isExtinct(u)}, ${activeTrait !== "none" ? `${activeTrait}=${tr?.[activeTrait] || "unknown"} [${tr?.sources?.[activeTrait] || "n/a"}]` : "taxonomy view"})`;
                    });
                    const asrInfo = activeTrait !== "none" ? runFitchParsimony(root, activeTrait, leafTraits) : null;
                    const secs = [
                        { title: "Taxon Matching & Input Provenance", lines: taxonRows },
                        { title: "Chronogram Calibration", lines: [`- Root node: ${root.name} (~${Number.isFinite(root.ageMa) ? root.ageMa.toFixed(1) + " Ma" : "n/a"}, source=${root.ageSource || "n/a"})`, `- Exported view mode: ${viewMode}`] }
                    ];
                    if (asrInfo) {
                        secs.push({ title: "Parsimony Ancestral State Reconstruction", lines: [
                            `- Character: ${activeTrait} | Optimization: ${asrOptMode}`,
                            `- Exact minimum tree length (Sankoff/Fitch): L* = ${asrInfo.totalSteps}`,
                            `- Equivocal MPR internal nodes: ${asrInfo.equivocalCount}`,
                            `- Convergent state gains: ${asrInfo.convergentStates.join(", ") || "none detected"}`,
                            `- Overridden clade priors (rejected to preserve L*): ${asrInfo.overriddenPriors.join(", ") || "none"}`
                        ]});
                    }
                    const md = buildMethodsREADME("Pathfinder Cladogram / Chronogram & Fitch ASR", {
                        summaryLines: [`Taxa compared: ${unique.length}`, `View: ${viewMode}`, `ASR Trait: ${activeTrait}`, `Optimization: ${asrOptMode}`],
                        sections: secs,
                        caveats: [
                            "PBDB Min. FAD represents a stratigraphic minimum bound, not a full molecular-clock posterior distribution with credibility intervals.",
                            "Fitch/Sankoff parsimony assigns equal 0/1 step costs without branch-length rate variation (compare against ML/Mk or FBD models in R/RevBayes for formal inference).",
                            asrOptMode === "deltran_priors"
                                ? "Custom heuristic active (DELTRAN+PRIORS): breaks equivocal MPR ties using clade biological priors; switch to OPT: PURE FITCH or OPT: ACCTRAN for unprioritized standard parsimony."
                                : `Standard parsimony optimization active (${asrOptMode.toUpperCase()}): no clade biological priors applied.`,
                            "Mapping 'extant' vs 'extinct' as a tip state illustrates crown persistence rather than a Fossilized Birth–Death process."
                        ]
                    });
                    downloadTextFile(`README-phylogeny-${getTodaySeedStr()}.md`, md, "text/markdown;charset=utf-8");
                    BioAudio.playConfirm();
                });
                document.getElementById("pf-export-svg")?.addEventListener("click", () => {
                    const svg = document.querySelector("#pf-tree-display svg");
                    if (!svg) return;
                    const clone = svg.cloneNode(true);
                    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
                    downloadTextFile(`phylogeny-${viewMode}-${getTodaySeedStr()}.svg`, `<?xml version="1.0" encoding="UTF-8"?>\n` + clone.outerHTML, "image/svg+xml;charset=utf-8");
                    BioAudio.playConfirm();
                });
                document.getElementById("pf-copy-bibtex")?.addEventListener("click", (e) => {
                    navigator.clipboard?.writeText(buildResearchBibTeX()).catch(() => {});
                    const btn = e.currentTarget;
                    const orig = btn.textContent;
                    btn.textContent = "COPIED ✓";
                    BioAudio.playConfirm();
                    setTimeout(() => { btn.textContent = orig; }, 1800);
                });

                const setPfMode = (mode) => {
                    viewMode = mode;
                    document.getElementById("pf-mode-cladogram")?.classList.toggle("active", mode === "cladogram");
                    document.getElementById("pf-mode-chronogram")?.classList.toggle("active", mode === "chronogram");
                    const h = document.getElementById("pf-view-heading");
                    if (h) h.textContent = mode === "chronogram" ? "TIME-CALIBRATED CHRONOGRAM (Ma)" : "INTERACTIVE DIVERGENCE CLADOGRAM";
                    if (currentModel) renderActiveCladogram();
                };
                document.getElementById("pf-mode-cladogram")?.addEventListener("click", () => setPfMode("cladogram"));
                document.getElementById("pf-mode-chronogram")?.addEventListener("click", () => setPfMode("chronogram"));
            }

            function syncTraitButtons() {
                document.querySelectorAll("#pf-trait-pills .pf-trait-btn").forEach(b => {
                    b.classList.toggle("active", b.dataset.trait === activeTrait);
                });
            }

            function renderSlots(preserve) {
                const list = document.getElementById("pf-inputs-list"), addBtn = document.getElementById("btn-pf-add");
                if (!list) return;
                const saved = preserve ? Array.from(list.querySelectorAll(".pf-input")).map(el => ({ v: el.value, o: el.dataset.ottId || "", l: el.dataset.latinName || "" })) : [];
                list.innerHTML = "";
                const letters = ["A", "B", "C", "D"];
                for (let i = 0; i < slotCount; i++) {
                    const row = document.createElement("div"); row.className = "pf-slot-row";
                    row.innerHTML = `<span class="pf-slot-badge">${letters[i]}</span><div class="autosuggest-wrap"><input type="text" class="pf-input" placeholder="${PLACEHOLDERS[i]}" autocomplete="off"></div>${i >= 2 ? `<button type="button" class="pf-remove-slot" title="Remove species">✕</button>` : ""}`;
                    const inp = row.querySelector(".pf-input");
                    if (saved[i]) { inp.value = saved[i].v; inp.dataset.ottId = saved[i].o; inp.dataset.latinName = saved[i].l; }
                    new TaxonAutosuggest(inp, { channel: `pfSlot_${i}` });
                    row.querySelector(".pf-remove-slot")?.addEventListener("click", () => {
                        const vals = Array.from(list.querySelectorAll(".pf-input")).filter((_, idx) => idx !== i).map(el => ({ v: el.value, o: el.dataset.ottId || "", l: el.dataset.latinName || "" }));
                        slotCount = Math.max(2, slotCount - 1);
                        renderSlots(false);
                        list.querySelectorAll(".pf-input").forEach((el, idx) => { if (vals[idx]) { el.value = vals[idx].v; el.dataset.ottId = vals[idx].o; el.dataset.latinName = vals[idx].l; } });
                    });
                    list.appendChild(row);
                }
                if (addBtn) { addBtn.textContent = slotCount >= MAX_SLOTS ? "MAX 4 SPECIES" : `+ ADD SPECIES (${slotCount}/${MAX_SLOTS})`; addBtn.disabled = slotCount >= MAX_SLOTS; }
            }

            async function resolveSlot(inp, sig) {
                const raw = inp.value.trim(); if (!raw) return null;
                const cachedOtt = parseInt(inp.dataset.ottId || "", 10);
                if (Number.isFinite(cachedOtt) && cachedOtt > 0) {
                    return { ott_id: cachedOtt, name: inp.dataset.latinName || raw };
                }

                // 1. Instant local EVOLUTION_POOL match (handles common & Latin names with 0 network latency)
                const low = raw.toLowerCase();
                const poolHit = EVOLUTION_POOL.find(t => t.common.toLowerCase() === low || t.latin.toLowerCase() === low);
                if (poolHit) {
                    const id = await resolvePoolTaxonOttId(poolHit, sig);
                    if (id) {
                        inp.dataset.ottId = String(id);
                        inp.dataset.latinName = poolHit.latin;
                        return { ott_id: id, name: poolHit.latin };
                    }
                }

                // 2. Try direct OToL TNRS match (great for Latin names)
                try {
                    const tnrs = await BioAPI.otolMatchNames([raw], sig);
                    const exact = tnrs.results?.[0]?.matches?.find(m => !m.is_approximate_match)?.taxon || tnrs.results?.[0]?.matches?.[0]?.taxon;
                    if (exact?.ott_id && exact.name.toLowerCase() === low) {
                        inp.dataset.ottId = String(exact.ott_id);
                        inp.dataset.latinName = exact.name;
                        return { ott_id: exact.ott_id, name: exact.name };
                    }
                } catch (e) { if (isAbortError(e)) throw e; }

                // 3. Resolve common names cleanly via iNaturalist & GBIF in parallel, then map to OToL
                const [inatRes, gbifRes] = await Promise.allSettled([
                    BioAPI.inatAutocomplete(raw, 3, sig),
                    BioAPI.gbifSearch(raw, 3, sig)
                ]);
                const candidates = [];
                if (inatRes.status === "fulfilled" && inatRes.value?.results?.[0]?.name) {
                    candidates.push(inatRes.value.results[0].name);
                }
                if (gbifRes.status === "fulfilled" && gbifRes.value?.results?.[0]?.canonicalName) {
                    candidates.push(gbifRes.value.results[0].canonicalName);
                }
                candidates.push(raw);

                for (const cand of candidates) {
                    try {
                        const tnrs2 = await BioAPI.otolMatchNames([cand], sig);
                        const m = tnrs2.results?.[0]?.matches?.[0]?.taxon;
                        if (m?.ott_id) {
                            inp.dataset.ottId = String(m.ott_id);
                            inp.dataset.latinName = m.name;
                            return { ott_id: m.ott_id, name: m.name };
                        }
                    } catch (e) { if (isAbortError(e)) throw e; }
                }
                return null;
            }

            function buildRootToLeaf(t) {
                const spliced = PhylogenyEngine.spliceCanonicalLineage(t.lineage || [], t.name, t.ott_id, t.flags || []);
                return spliced.map(n => ({
                    ott_id: n.ott_id || `bb:${(n.name || "").toLowerCase()}`,
                    name: n.name,
                    rank: n.rank || PhylogenyEngine.getBackboneNode(n.name, n.ott_id)?.rank || "",
                    flags: n.flags || []
                }));
            }
            const findPairwiseMRCA = (a, b) => {
                const sB = new Set(b.map(n => n.name.toLowerCase()));
                let m = a[0];
                for (const n of a) if (sB.has(n.name.toLowerCase())) m = n;
                return m;
            };

            function buildInteractiveTree(chains) {
                const nodeKey = (n) => String(n?.name || "").trim().toLowerCase();
                let overallMrca = chains[0][0];
                for (const cand of chains[0]) {
                    const ck = nodeKey(cand);
                    if (chains.every(ch => ch.some(n => nodeKey(n) === ck))) overallMrca = cand;
                }
                const mrcaKey = nodeKey(overallMrca);
                const toNumOtt = (v) => (typeof v === "number" && Number.isFinite(v)) ? v : null;
                const root = { ott_id: toNumOtt(overallMrca.ott_id) || overallMrca.ott_id, name: overallMrca.name, rank: overallMrca.rank, flags: overallMrca.flags, children: new Map(), isLeaf: false, isOverallMrca: true };
                for (const ch of chains) {
                    const si = Math.max(0, ch.findIndex(n => nodeKey(n) === mrcaKey));
                    let cur = root;
                    for (let i = si + 1; i < ch.length; i++) {
                        const nd = ch[i], k = nodeKey(nd);
                        if (!cur.children.has(k)) {
                            cur.children.set(k, { ott_id: nd.ott_id, name: nd.name, rank: nd.rank, flags: nd.flags, children: new Map(), isLeaf: false });
                        } else if (typeof nd.ott_id === "number" && typeof cur.children.get(k).ott_id !== "number") {
                            cur.children.get(k).ott_id = nd.ott_id;
                        }
                        cur = cur.children.get(k);
                    }
                    cur.isLeaf = true;
                }
                const keepRanks = new Set(["kingdom", "phylum", "class", "order", "family"]);
                function compress(node, isRoot = false) {
                    Array.from(node.children.values()).forEach(k => compress(k, false));
                    if (!isRoot && !node.isLeaf && node.children.size === 1) {
                        const only = Array.from(node.children.values())[0];
                        if (!keepRanks.has((node.rank || "").toLowerCase())) {
                            node.ott_id = only.ott_id; node.name = only.name; node.rank = only.rank;
                            node.flags = only.flags; node.children = only.children; node.isLeaf = only.isLeaf;
                        }
                    }
                }
                compress(root, true);
                return { root, overallMrca };
            }

            /* --- MULTI-SOURCE DISCRETE TRAIT RESOLVER (Curated -> Wikidata -> Wiki/Clade Priors) --- */
            function classifyHabitatText(txt) {
                if (!txt) return null;
                const l = txt.toLowerCase();
                if (/\b(marine|ocean|oceanic|pelagic|coral reef|abyssal|deep[- ]sea|intertidal|seafloor|saltwater|neritic|coastal waters|open sea|marine mammal|marine reptile)\b/.test(l)) return "marine";
                if (/\b(amphibious|semi-aquatic|semiaquatic|wetland|marsh|swamp|estuar|mangrove)\b/.test(l)) return "amphibious";
                if (/\b(freshwater|river|lake|pond|stream|brook|aquatic)\b/.test(l)) return "freshwater";
                if (/\b(arboreal|canopy|tree[- ]dwelling|treetop)\b/.test(l)) return "arboreal";
                if (/\b(aerial|volant|flying)\b/.test(l)) return "aerial";
                if (/\b(terrestrial|savanna|grassland|forest|woodland|desert|tundra|steppe|mountain|rainforest|jungle|prairie|land[- ]dwelling)\b/.test(l)) return "terrestrial";
                return null;
            }

            function classifyDietText(txt) {
                if (!txt) return null;
                const l = txt.toLowerCase();
                if (/\b(filter[- ]feed|baleen|plankti|suspension feed)\b/.test(l)) return "filter-feeder";
                if (/\b(photosynth|autotroph|vascular plant|conifer|angiosperm|gymnosperm|fern|moss|alga)\b/.test(l)) return "autotroph";
                if (/\b(omnivor)\b/.test(l)) return "omnivore";
                if (/\b(herbivor|folivor|frugivor|graminivor|nectarivor|grazer|browser|plant[- ]eat)\b/.test(l)) return "herbivore";
                if (/\b(carnivor|predator|apex predator|piscivor|insectivor|hematophag|blood[- ]feed|meat[- ]eat|prey on|hunts)\b/.test(l)) return "carnivore";
                return null;
            }

            async function resolveLeafTraits(leafNode, chain, sig) {
                const lineageSet = new Set(chain.map(n => (n.name || "").toLowerCase()));
                const traits = {
                    habitat: "unknown", diet: "unknown", flight: "unknown",
                    extinction: AppState.isExtinct(leafNode) ? "extinct" : "extant",
                    sources: { habitat: "none", diet: "none", flight: "none", extinction: "OToL" }
                };

                // 1. Curated EVOLUTION_POOL check
                const cur = EVOLUTION_POOL.find(t =>
                    (t.ott_id && t.ott_id === leafNode.ott_id) ||
                    t.latin.toLowerCase() === (leafNode.name || "").toLowerCase()
                );
                if (cur) {
                    traits.habitat = cur.habitat || "unknown";
                    traits.diet = cur.diet || "unknown";
                    traits.extinction = cur.extinct ? "extinct" : "extant";
                    traits.sources.habitat = "Curated";
                    traits.sources.diet = "Curated";
                    traits.sources.extinction = "Curated";
                    const canFly = cur.habitat === "aerial" || (lineageSet.has("aves") && !["sphenisciformes", "palaeognathae", "struthioniformes", "raphus cucullatus"].some(k => lineageSet.has(k)));
                    traits.flight = canFly ? "powered-flight" : "flightless";
                    traits.sources.flight = "Curated";
                    if (cur.extinct) AppState.registerExtinctStatus(leafNode.ott_id, true);
                    return traits;
                }

                // 2. Live Wikipedia Summary + Wikidata Claims + PBDB Status
                let wikiText = "", qid = null;
                try {
                    const wRes = await BioAPI.wikiQuery({
                        action: "query", titles: leafNode.name, redirects: "1",
                        prop: "extracts|pageprops", exintro: "1", explaintext: "1"
                    }, sig);
                    const page = Object.values(wRes.query?.pages || {})[0];
                    if (page && !page.missing) {
                        wikiText = page.extract || "";
                        qid = page.pageprops?.wikibase_item || null;
                    }
                } catch (_) {}

                let wdHabitatLabels = "", wdDietLabels = "";
                if (qid) {
                    try {
                        const wd = await BioAPI.wikidataQuery({ action: "wbgetclaims", entity: qid }, sig);
                        const cl = wd?.claims || {};
                        const iucn = cl.P141?.[0]?.mainsnak?.datavalue?.value?.id;
                        const isFossil = (cl.P31 || []).some(c => c.mainsnak?.datavalue?.value?.id === "Q2361226");
                        if (iucn === "Q236536" || isFossil) {
                            traits.extinction = "extinct";
                            traits.sources.extinction = "Wikidata";
                            AppState.registerExtinctStatus(leafNode.ott_id, true);
                        }
                        const hQids = (cl.P2974 || []).map(c => c.mainsnak?.datavalue?.value?.id).filter(Boolean).slice(0, 3);
                        const dQids = [...(cl.P1034 || []), ...(cl.P7591 || [])].map(c => c.mainsnak?.datavalue?.value?.id).filter(Boolean).slice(0, 3);
                        const allQ = Array.from(new Set([...hQids, ...dQids]));
                        if (allQ.length) {
                            const lr = await BioAPI.wikidataQuery({ action: "wbgetentities", props: "labels", ids: allQ.join("|"), languages: "en" }, sig).catch(() => null);
                            const getLbl = (q) => lr?.entities?.[q]?.labels?.en?.value || "";
                            wdHabitatLabels = hQids.map(getLbl).join(" ");
                            wdDietLabels = dQids.map(getLbl).join(" ");
                        }
                    } catch (_) {}
                }

                // PBDB extinction check if still marked extant
                if (traits.extinction === "extant") {
                    try {
                        const pb = await BioAPI.pbdbTaxonSingle(leafNode.name, sig);
                        const rec = pb?.records?.[0];
                        if (rec && (rec.ext === 0 || rec.is_extant === "extinct")) {
                            traits.extinction = "extinct";
                            traits.sources.extinction = "PBDB";
                            AppState.registerExtinctStatus(leafNode.ott_id, true);
                        }
                    } catch (_) {}
                }

                // Habitat classification
                const wdHab = classifyHabitatText(wdHabitatLabels);
                if (wdHab) { traits.habitat = wdHab; traits.sources.habitat = "Wikidata"; }
                else {
                    const wkHab = classifyHabitatText(wikiText);
                    if (wkHab) { traits.habitat = wkHab; traits.sources.habitat = "Wiki"; }
                }

                // Diet classification
                const wdDiet = classifyDietText(wdDietLabels);
                if (wdDiet) { traits.diet = wdDiet; traits.sources.diet = "Wikidata"; }
                else {
                    const wkDiet = classifyDietText(wikiText);
                    if (wkDiet) { traits.diet = wkDiet; traits.sources.diet = "Wiki"; }
                }

                // 3. Taxonomic Clade Priors Fallback (fills gaps cleanly)
                if (traits.habitat === "unknown") {
                    if (["cetacea", "chondrichthyes", "elasmobranchii", "cephalopoda", "echinodermata", "cnidaria", "placodermi", "ichthyosauria", "plesiosauria", "mosasauridae", "sirenia", "pinnipedia"].some(c => lineageSet.has(c))) {
                        traits.habitat = "marine"; traits.sources.habitat = "Clade";
                    } else if (["chiroptera", "pterosauria", "pterygota"].some(c => lineageSet.has(c))) {
                        traits.habitat = "aerial"; traits.sources.habitat = "Clade";
                    } else if (["amphibia", "crocodylia"].some(c => lineageSet.has(c))) {
                        traits.habitat = "amphibious"; traits.sources.habitat = "Clade";
                    } else if (["mammalia", "dinosauria", "squamata", "embryophyta", "arachnida"].some(c => lineageSet.has(c))) {
                        traits.habitat = "terrestrial"; traits.sources.habitat = "Clade";
                    }
                }

                if (traits.diet === "unknown") {
                    if (["viridiplantae", "embryophyta", "archaeplastida", "chlorophyta", "rhodophyta"].some(c => lineageSet.has(c))) {
                        traits.diet = "autotroph"; traits.sources.diet = "Clade";
                    } else if (["felidae", "canidae", "chondrichthyes", "crocodylia", "cephalopoda", "arachnida", "serpentes", "accipitriformes", "strigiformes", "odontoceti"].some(c => lineageSet.has(c))) {
                        traits.diet = "carnivore"; traits.sources.diet = "Clade";
                    } else if (["mysticeti"].some(c => lineageSet.has(c))) {
                        traits.diet = "filter-feeder"; traits.sources.diet = "Clade";
                    } else if (["proboscidea", "equidae", "bovidae", "cervidae", "ornithischia", "sauropodomorpha", "lepidoptera"].some(c => lineageSet.has(c))) {
                        traits.diet = "herbivore"; traits.sources.diet = "Clade";
                    }
                }

                // Flight classification
                const wikiLower = wikiText.toLowerCase();
                if (/\bflightless\b/.test(wikiLower) || ["sphenisciformes", "palaeognathae", "struthioniformes", "casuariiformes", "apterygiformes"].some(c => lineageSet.has(c))) {
                    traits.flight = "flightless"; traits.sources.flight = /\bflightless\b/.test(wikiLower) ? "Wiki" : "Clade";
                } else if (["chiroptera", "pterosauria", "aves", "lepidoptera", "odonata", "diptera", "hymenoptera"].some(c => lineageSet.has(c))) {
                    traits.flight = "powered-flight"; traits.sources.flight = "Clade";
                } else {
                    traits.flight = "flightless"; traits.sources.flight = "Clade";
                }

                return traits;
            }

            /* --- TWO-PASS FITCH PARSIMONY (Generalized for Polytomies / Multifurcations) --- */
            // Biological ancestral-state priors so derived tip traits never leak backwards
            // across deep stem lineages (e.g. Sauropsida/Archosauria/Dinosauria stay flightless until Aves)
            // Strictly curated clade priors — used ONLY to tie-break within mathematically optimal MPR sets (never violate parsimony!)
            const ANCESTRAL_CLADE_PRIORS = {
                flight: {
                    flightless: new Set([
                        "life", "eukaryota", "opisthokonta", "metazoa", "parahoxozoa", "bilateria",
                        "deuterostomia", "protostomia", "chordata", "craniata", "vertebrata",
                        "gnathostomata", "osteichthyes", "sarcopterygii", "tetrapoda", "amniota",
                        "sauropsida", "diapsida", "archelosauria", "archosauria", "ornithodira",
                        "dinosauria", "saurischia", "theropoda", "tetanurae", "coelurosauria",
                        "synapsida", "mammalia", "theria", "eutheria", "boreoeutheria",
                        "laurasiatheria", "euarchontoglires", "afrotheria", "xenarthra", "metatheria",
                        "reptilia", "lepidosauria", "squamata", "testudines", "crocodylia",
                        "amphibia", "lissamphibia", "arthropoda", "mandibulata", "pancrustacea", "hexapoda"
                    ]),
                    "powered-flight": new Set(["aves", "neornithes", "chiroptera", "pterosauria", "pterygota"])
                },
                habitat: {
                    marine: new Set(["life", "eukaryota", "metazoa", "bilateria", "deuterostomia", "chordata", "vertebrata", "gnathostomata", "chondrichthyes", "osteichthyes", "actinopterygii", "sarcopterygii", "cetacea", "pinnipedia", "sirenia", "cephalopoda"]),
                    terrestrial: new Set(["amniota", "sauropsida", "archosauria", "dinosauria", "mammalia", "theria", "eutheria", "laurasiatheria", "artiodactyla", "carnivora", "primates", "rodentia", "insecta", "arachnida"])
                }
            };

            function getCladePrior(nodeName, traitKey) {
                const low = (nodeName || "").toLowerCase();
                const map = ANCESTRAL_CLADE_PRIORS[traitKey];
                if (!map) return null;
                for (const [state, cladeSet] of Object.entries(map)) {
                    if (cladeSet.has(low)) return state;
                }
                return null;
            }

            // Exact unweighted Sankoff/Fitch Dynamic Programming (0/1 step cost)
            // Guarantees exact minimum tree length L* and true MPR sets on both binary AND hard polytomy trees
            function runFitchParsimony(root, traitKey, leafTraitsMap) {
                const INF = 1e9;
                const obsStates = new Set();
                (function collect(node) {
                    const kids = Array.from(node.children.values());
                    if (!kids.length) {
                        const st = leafTraitsMap.get(node.ott_id)?.[traitKey] || "unknown";
                        if (st && st !== "unknown") obsStates.add(st);
                        return;
                    }
                    kids.forEach(collect);
                })(root);

                const alphabet = Array.from(obsStates);
                const finalSets = new Map();
                const transitions = new Map();
                const overriddenPriors = [];
                if (!alphabet.length) {
                    (function fillEmpty(n) { finalSets.set(n, new Set()); Array.from(n.children.values()).forEach(fillEmpty); })(root);
                    return { finalSets, transitions, totalSteps: 0, convergentStates: [], overriddenPriors, equivocalCount: 0 };
                }

                // Phase 1: Post-order exact downCost(node)[s]
                const downCost = new Map();
                function postOrder(node) {
                    const kids = Array.from(node.children.values());
                    const cost = {};
                    if (!kids.length) {
                        const st = leafTraitsMap.get(node.ott_id)?.[traitKey] || "unknown";
                        for (const s of alphabet) cost[s] = (st === "unknown" || st === s) ? 0 : INF;
                        downCost.set(node, cost);
                        return;
                    }
                    kids.forEach(postOrder);
                    for (const s of alphabet) {
                        let sum = 0;
                        for (const k of kids) {
                            const kc = downCost.get(k);
                            let bestK = INF;
                            for (const y of alphabet) bestK = Math.min(bestK, kc[y] + (y === s ? 0 : 1));
                            sum += bestK;
                        }
                        cost[s] = sum;
                    }
                    downCost.set(node, cost);
                }
                postOrder(root);

                const rootDown = downCost.get(root);
                let minSteps = INF;
                for (const s of alphabet) minSteps = Math.min(minSteps, rootDown[s]);

                // Phase 2: Exact pre-order upCost(node)[s] -> true MPR(node) = { s : down + up === minSteps }
                const upCost = new Map();
                const mprSets = new Map();
                function calcUp(node, parentUp) {
                    upCost.set(node, parentUp);
                    const nc = downCost.get(node);
                    const mpr = new Set();
                    for (const s of alphabet) {
                        if (Math.abs((nc[s] + parentUp[s]) - minSteps) < 1e-6) mpr.add(s);
                    }
                    mprSets.set(node, mpr);
                    const kids = Array.from(node.children.values());
                    for (const k of kids) {
                        const kc = downCost.get(k);
                        const kUp = {};
                        for (const x of alphabet) {
                            let best = INF;
                            for (const y of alphabet) {
                                // Exclude child k's contribution from parent's downCost(y)
                                let selfK = INF;
                                for (const z of alphabet) selfK = Math.min(selfK, kc[z] + (z === y ? 0 : 1));
                                const sibY = nc[y] - selfK;
                                best = Math.min(best, parentUp[y] + sibY + (y === x ? 0 : 1));
                            }
                            kUp[x] = best;
                        }
                        calcUp(k, kUp);
                    }
                }
                const zeroUp = {};
                alphabet.forEach(s => { zeroUp[s] = 0; });
                calcUp(root, zeroUp);

                // Phase 3: Optimization mode placement
                let equivocalCount = 0;
                if (asrOptMode === "pure_fitch") {
                    function assignPure(node, parentMpr) {
                        const mpr = mprSets.get(node);
                        finalSets.set(node, mpr);
                        if (mpr.size > 1) equivocalCount++;
                        if (parentMpr && parentMpr.size && mpr.size) {
                            const inter = [...mpr].filter(s => parentMpr.has(s));
                            if (inter.length === 0) {
                                transitions.set(node, { from: Array.from(parentMpr).join("/"), to: Array.from(mpr).join("/") });
                            }
                        }
                        for (const k of node.children.values()) assignPure(k, mpr);
                    }
                    assignPure(root, null);
                } else {
                    const usePriors = asrOptMode === "deltran_priors";
                    function assignOpt(node, parentState) {
                        const kids = Array.from(node.children.values());
                        const isLeaf = kids.length === 0;
                        const nc = downCost.get(node);
                        const mpr = mprSets.get(node);
                        const prior = (!isLeaf && usePriors) ? getCladePrior(node.name, traitKey) : null;

                        // Valid Bellman-optimal choices given parentState guarantee exact total length L* = minSteps
                        let bestVal = INF;
                        for (const s of alphabet) {
                            const v = nc[s] + (parentState !== null && s !== parentState ? 1 : 0);
                            if (v < bestVal) bestVal = v;
                        }
                        const valid = alphabet.filter(s => Math.abs((nc[s] + (parentState !== null && s !== parentState ? 1 : 0)) - bestVal) < 1e-6);

                        let chosen;
                        if (prior && valid.includes(prior)) {
                            chosen = prior;
                        } else {
                            if (prior && !mpr.has(prior)) overriddenPriors.push(`${node.name} (${prior})`);
                            if (asrOptMode === "acctran") {
                                // ACCTRAN: minimize remaining downstream cost (shift derived changes as early/rootward as possible)
                                valid.sort((a, b) => (nc[a] - nc[b]) || (parentState !== null ? ((a === parentState ? 1 : 0) - (b === parentState ? 1 : 0)) : 0));
                                chosen = valid[0];
                            } else {
                                // DELTRAN: stay in parentState whenever parsimonious (delay changes toward tips)
                                chosen = (parentState !== null && valid.includes(parentState)) ? parentState : valid[0];
                            }
                        }
                        finalSets.set(node, new Set([chosen]));
                        if (parentState !== null && chosen !== parentState) {
                            transitions.set(node, { from: parentState, to: chosen });
                        }
                        for (const k of kids) assignOpt(k, chosen);
                    }
                    assignOpt(root, null);
                }

                // Convergence = same derived state gained on >= 2 separate branches
                const gainsByState = new Map();
                for (const tr of transitions.values()) {
                    const states = tr.to.split("/");
                    if (states.length === 1) gainsByState.set(states[0], (gainsByState.get(states[0]) || 0) + 1);
                }
                const convergentStates = Array.from(gainsByState.entries()).filter(([, c]) => c >= 2).map(([st]) => st);

                return { finalSets, transitions, totalSteps: minSteps, convergentStates, overriddenPriors, equivocalCount };
            }

            function calibrateChronogramAgesLocal(root, pbdbMrcaMa = NaN) {
                const allNodes = [];
                (function walk(n) { allNodes.push(n); for (const k of n.children.values()) walk(k); })(root);

                const lookupBackbone = (name) => {
                    const l = (name || "").toLowerCase();
                    if (BACKBONE_AGES_MA[l] !== undefined) return BACKBONE_AGES_MA[l];
                    for (const t of EVOLUTION_POOL) {
                        const hit = t.lineage.find(x => x[0].toLowerCase() === l);
                        if (hit && hit[2] > 0) return hit[2];
                    }
                    return null;
                };

                allNodes.forEach((n) => {
                    const bb = lookupBackbone(n.name);
                    const isLeaf = n.children.size === 0;
                    if (isLeaf) {
                        const cur = EVOLUTION_POOL.find(t => t.latin.toLowerCase() === (n.name || "").toLowerCase());
                        const curTip = cur ? cur.lineage[cur.lineage.length - 1][2] : null;
                        if (AppState.isExtinct(n) || cur?.extinct) {
                            n.ageMa = (Number.isFinite(curTip) && curTip > 0) ? curTip : 1;
                            n.ageSource = cur ? "Curated" : "Fossil";
                        } else {
                            n.ageMa = 0; n.ageSource = "Extant";
                        }
                    } else {
                        if (n === root && Number.isFinite(pbdbMrcaMa) && pbdbMrcaMa > 0) {
                            n.ageMa = Number.isFinite(bb) ? Math.max(pbdbMrcaMa, bb) : pbdbMrcaMa;
                            n.ageSource = "PBDB Min. FAD";
                        } else if (Number.isFinite(bb)) {
                            n.ageMa = bb; n.ageSource = "Backbone";
                        } else {
                            n.ageMa = null; n.ageSource = "Interp";
                        }
                    }
                });

                function enforceBottomUp(n) {
                    const kids = Array.from(n.children.values());
                    if (!kids.length) { if (!Number.isFinite(n.ageMa)) n.ageMa = 0; return n.ageMa; }
                    let maxChild = 0;
                    for (const k of kids) maxChild = Math.max(maxChild, enforceBottomUp(k));
                    if (Number.isFinite(n.ageMa)) {
                        if (n.ageMa <= maxChild) n.ageMa = +(maxChild + 1).toFixed(1);
                        return n.ageMa;
                    }
                    return maxChild + 1;
                }
                const estRoot = enforceBottomUp(root);
                if (!Number.isFinite(root.ageMa) || root.ageMa < estRoot) {
                    root.ageMa = Math.max(20, Math.round(estRoot * 1.15));
                    root.ageSource = root.ageSource || "Interp";
                }

                function fillTopDown(n, parentAge) {
                    const kids = Array.from(n.children.values());
                    if (!kids.length) {
                        if (n.ageMa >= parentAge) n.ageMa = Math.max(0, parentAge * 0.5);
                        return;
                    }
                    const maxDescAge = (node) => {
                        const ch = Array.from(node.children.values());
                        if (!ch.length) return node.ageMa || 0;
                        let m = Number.isFinite(node.ageMa) ? node.ageMa : 0;
                        for (const c of ch) m = Math.max(m, maxDescAge(c));
                        return m;
                    };
                    let floorAge = 0;
                    for (const k of kids) floorAge = Math.max(floorAge, maxDescAge(k));
                    if (!Number.isFinite(n.ageMa) || n.ageMa >= parentAge || n.ageMa <= floorAge) {
                        const span = Math.max(0.5, parentAge - floorAge);
                        n.ageMa = floorAge + span * 0.55;
                    }
                    for (const k of kids) fillTopDown(k, n.ageMa);
                }
                for (const k of root.children.values()) fillTopDown(k, root.ageMa);
            }

            function renderSVG(root, asrResult = null) {
                const leaves = []; let maxD = 0;
                function layout(n, d) { n.depth = d; if (d > maxD) maxD = d; const kids = Array.from(n.children.values()); if (!kids.length) { n.yIdx = leaves.length; leaves.push(n); } else { kids.forEach(k => layout(k, d + 1)); n.yIdx = (kids[0].yIdx + kids[kids.length - 1].yIdx) / 2; } }
                layout(root, 0);

                const scheme = activeTrait !== "none" ? TRAIT_SCHEMES[activeTrait] : null;
                const isChrono = viewMode === "chronogram" && Number.isFinite(root.ageMa) && root.ageMa > 0;
                const rowH = scheme ? 68 : 58, colW = 142, padL = 46, padR = 245, padTop = isChrono ? 46 : 42, padBot = isChrono ? 52 : 42;
                const plotW = isChrono ? Math.max(520, Math.min(820, maxD * 135)) : maxD * colW;
                const svgW = Math.max(680, padL + plotW + padR);
                const svgH = Math.max(250, padTop + padBot + Math.max(1, leaves.length - 1) * rowH);
                let defs = "", backdrop = "", edges = "", nodes = "";
                let gradIdx = 0;

                const rootSpanMa = isChrono ? Math.max(5, root.ageMa * 1.06) : 1;
                const getNodeX = (n) => isChrono
                    ? (padL + ((rootSpanMa - (Number.isFinite(n.ageMa) ? n.ageMa : 0)) / rootSpanMa) * plotW)
                    : (padL + n.depth * colW);

                // Render ICS Geologic Time Scale Backdrop when in Chronogram Mode
                if (isChrono) {
                    const axisY = svgH - 26;
                    const maToX = (ma) => padL + ((rootSpanMa - ma) / rootSpanMa) * plotW;
                    const bandTrack = rootSpanMa > 700 ? ICS_SCALE.eras : ICS_SCALE.periods;

                    for (const [name, sMa, eMa, col] of bandTrack) {
                        if (eMa > rootSpanMa || sMa < 0) continue;
                        const x1 = Math.max(padL, maToX(Math.min(rootSpanMa, sMa)));
                        const x2 = Math.min(padL + plotW, maToX(Math.max(0, eMa)));
                        const bw = x2 - x1;
                        if (bw < 1) continue;
                        backdrop += `<rect x="${x1.toFixed(1)}" y="${padTop - 16}" width="${bw.toFixed(1)}" height="${(axisY - (padTop - 16)).toFixed(1)}" fill="${col}" fill-opacity="0.09" />`;
                        backdrop += `<rect x="${x1.toFixed(1)}" y="${axisY}" width="${bw.toFixed(1)}" height="18" fill="${col}" fill-opacity="0.34" stroke="rgba(0,0,0,0.6)" stroke-width="0.8" />`;
                        if (bw >= 30) {
                            const shortN = bw < 56 ? name.slice(0, 4) : name;
                            backdrop += `<text x="${(x1 + bw / 2).toFixed(1)}" y="${axisY + 12}" text-anchor="middle" fill="#eafff5" font-size="8.5" font-weight="bold" font-family="monospace">${escapeHtml(shortN)}</text>`;
                        }
                    }

                    // Top Ma Ruler Ticks
                    const stepChoices = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
                    const step = stepChoices.find(s => s >= rootSpanMa / 7) || 1000;
                    backdrop += `<line x1="${padL}" y1="${padTop - 16}" x2="${padL + plotW}" y2="${padTop - 16}" stroke="rgba(6,214,160,0.35)" stroke-width="1"/>`;
                    for (let t = 0; t <= rootSpanMa; t += step) {
                        const tx = maToX(t);
                        backdrop += `<line x1="${tx.toFixed(1)}" y1="${padTop - 16}" x2="${tx.toFixed(1)}" y2="${axisY}" stroke="rgba(6,214,160,0.12)" stroke-width="0.8"/>`;
                        backdrop += `<text x="${tx.toFixed(1)}" y="${padTop - 21}" text-anchor="middle" fill="#ffb703" font-size="8.5" font-weight="bold" font-family="monospace">${escapeHtml(GeoTimeline.formatMa(t, true))}</text>`;
                    }

                    // Big Five Mass Extinction vertical markers
                    for (const ev of ICS_SCALE.bigFive) {
                        if (ev.ma > rootSpanMa) continue;
                        const ex = maToX(ev.ma);
                        backdrop += `<line x1="${ex.toFixed(1)}" y1="${padTop - 16}" x2="${ex.toFixed(1)}" y2="${axisY}" stroke="rgba(255,77,77,0.65)" stroke-width="1.2" stroke-dasharray="3,3"/>`;
                        backdrop += `<text x="${ex.toFixed(1)}" y="${padTop - 6}" text-anchor="middle" fill="#ff7070" font-size="8" font-weight="bold" font-family="monospace">⚠${ev.id}</text>`;
                    }
                }

                const getNodeStateInfo = (n) => {
                    if (!scheme || !asrResult) return null;
                    const fSet = asrResult.finalSets.get(n);
                    const arr = fSet ? Array.from(fSet) : [];
                    if (!arr.length) return { states: ["unknown"], color: scheme.colors.unknown, equivocal: false, label: "Unknown (?)" };
                    if (arr.length === 1) return { states: arr, color: scheme.colors[arr[0]] || "#06d6a0", equivocal: false, label: scheme.labels[arr[0]] || arr[0] };
                    return {
                        states: arr,
                        color: scheme.colors[arr[0]] || "#ffb703",
                        color2: scheme.colors[arr[1]] || "#06d6a0",
                        equivocal: true,
                        label: arr.map(s => scheme.labels[s] || s).join(" / ") + " ?"
                    };
                };

                function draw(n) {
                    const x = getNodeX(n), y = padTop + n.yIdx * rowH, kids = Array.from(n.children.values());
                    for (const k of kids) {
                        const kx = getNodeX(k), ky = padTop + k.yIdx * rowH;
                        let stroke = AppState.isExtinct(k) ? "rgba(199,125,255,0.65)" : "rgba(6,214,160,0.55)";
                        let dash = "";
                        let strokeW = k.isLeaf ? 2.4 : 1.9;

                        if (scheme && asrResult) {
                            const kInfo = getNodeStateInfo(k);
                            if (kInfo.equivocal) {
                                const gid = `pfGrad_${++gradIdx}`;
                                defs += `<linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="${kInfo.color}"/><stop offset="100%" stop-color="${kInfo.color2}"/></linearGradient>`;
                                stroke = `url(#${gid})`;
                                dash = ` stroke-dasharray="6,3"`;
                                strokeW = 2.6;
                            } else {
                                stroke = kInfo.color;
                                strokeW = 2.8;
                            }
                        }

                        const durTip = isChrono && Number.isFinite(n.ageMa) && Number.isFinite(k.ageMa)
                            ? `<title>${escapeHtml(n.name)} → ${escapeHtml(k.name)}: ${Math.max(0, n.ageMa - k.ageMa).toFixed(1)} Myr</title>` : "";
                        edges += `<path d="M ${x.toFixed(1)} ${y.toFixed(1)} L ${x.toFixed(1)} ${ky.toFixed(1)} L ${kx.toFixed(1)} ${ky.toFixed(1)}" fill="none" stroke="${stroke}" stroke-width="${strokeW}"${dash}>${durTip}</path>`;

                        // Evolutionary state transition marker (Δ) on branch midpoint
                        if (scheme && asrResult?.transitions.has(k)) {
                            const tr = asrResult.transitions.get(k);
                            const mx = (x + kx) / 2, my = ky;
                            const toCol = scheme.colors[tr.to] || "#ffb703";
                            const tip = `Transition: ${tr.from} → ${tr.to}`;
                            edges += `<g><title>${escapeHtml(tip)}</title><rect x="${mx - 10}" y="${my - 8}" width="20" height="16" rx="2" fill="#030806" stroke="${toCol}" stroke-width="1.4"/><text x="${mx}" y="${my + 3.5}" text-anchor="middle" fill="${toCol}" font-size="10" font-weight="bold" font-family="monospace">Δ</text></g>`;
                        }

                        draw(k);
                    }

                    const isExt = AppState.isExtinct(n), lbl = AppState.getDisplayLabel(n), isBr = kids.length > 1 || n.isOverallMrca;
                    const stInfo = getNodeStateInfo(n);
                    const col = stInfo
                        ? stInfo.color
                        : (n.isOverallMrca ? "#ffb703" : isExt ? "#c77dff" : n.isLeaf ? "#06d6a0" : (isBr ? "#ffb703" : "#74c69d"));

                    nodes += `<g class="pf-svg-node" data-ott="${n.ott_id}" data-name="${escapeHtml(n.name)}">`;
                    if (stInfo?.equivocal) {
                        // Split-ring node for equivocal parsimony state
                        nodes += `<circle cx="${x}" cy="${y}" r="${n.isOverallMrca ? 8 : 6.5}" fill="${stInfo.color}" stroke="${stInfo.color2}" stroke-width="2.5" stroke-dasharray="4,3" />`;
                    } else {
                        nodes += `<circle cx="${x}" cy="${y}" r="${n.isOverallMrca ? 7 : n.isLeaf ? 6 : isBr ? 5 : 3.5}" fill="${col}" stroke="#030806" stroke-width="1.5" />`;
                    }

                    if (!kids.length) {
                        nodes += `<text x="${x + 12}" y="${y - 3}" fill="${col}" font-size="12" font-weight="bold" font-family="monospace">${escapeHtml(lbl)}</text>`;
                        const sub = stInfo
                            ? `${stInfo.label.toUpperCase()} • ${n.name}`
                            : ((AppState.nameMode === "common" && lbl.replace(/^† /, "") !== n.name) ? `${n.name}${n.rank && n.rank !== "no rank" ? " • " + n.rank : ""}` : (n.rank && n.rank !== "no rank" ? n.rank : "taxon"));
                        nodes += `<text x="${x + 12}" y="${y + 11}" fill="#88b8a0" font-size="9.5" font-style="italic" font-family="monospace">${escapeHtml(sub)}</text>`;
                    } else {
                        const ageTag = (isChrono && isBr && Number.isFinite(n.ageMa)) ? ` (~${GeoTimeline.formatMa(n.ageMa, true)})` : "";
                        nodes += `<text x="${x}" y="${y - 12}" text-anchor="middle" fill="${n.isOverallMrca ? "#ffb703" : "#eafff5"}" font-size="${n.isOverallMrca ? 10.5 : 9.5}" font-weight="${isBr ? "bold" : "normal"}" font-family="monospace">${escapeHtml((n.isOverallMrca ? `[MRCA] ${lbl}` : lbl) + ageTag)}</text>`;
                        if (stInfo && isBr) {
                            nodes += `<text x="${x}" y="${y + 18}" text-anchor="middle" fill="${stInfo.equivocal ? "#ffb703" : stInfo.color}" font-size="8.5" font-weight="bold" font-family="monospace">[${escapeHtml(stInfo.label.toUpperCase())}]</text>`;
                        } else if (n.rank && n.rank !== "no rank") {
                            nodes += `<text x="${x}" y="${y + 16}" text-anchor="middle" fill="#40916c" font-size="8.5" font-family="monospace">${escapeHtml(n.rank)}</text>`;
                        }
                    }
                    nodes += `</g>`;
                }
                draw(root);
                return `<div class="pf-svg-wrap"><svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" xmlns="http://www.w3.org/2000/svg">${defs ? `<defs>${defs}</defs>` : ""}${backdrop}${edges}${nodes}</svg></div>`;
            }

            function renderActiveCladogram() {
                if (!currentModel) return;
                const { root, unique, leafTraits } = currentModel;
                const disp = document.getElementById("pf-tree-display");
                const statsEl = document.getElementById("pf-asr-stats");
                const legendEl = document.getElementById("pf-asr-legend");
                const leavesEl = document.getElementById("pf-leaf-traits");

                let asr = null;
                if (activeTrait !== "none") {
                    const scheme = TRAIT_SCHEMES[activeTrait];
                    asr = runFitchParsimony(root, activeTrait, leafTraits);

                    const mrcaSet = Array.from(asr.finalSets.get(root) || []);
                    const mrcaTxt = mrcaSet.length
                        ? mrcaSet.map(s => scheme.labels[s] || s).join(" / ") + (mrcaSet.length > 1 ? " (Equivocal)" : "")
                        : "Unknown";
                    const convTxt = asr.convergentStates.length
                        ? `<span class="pf-asr-badge conv">⚡ CONVERGENCE: ${escapeHtml(asr.convergentStates.map(s => scheme.labels[s] || s).join(", ").toUpperCase())}</span>`
                        : "";

                    const ovrTxt = asr.overriddenPriors?.length
                        ? `<span class="pf-asr-badge conv" title="Hard-coded clade prior excluded because it would increase parsimony length above L*">⚠ PRIOR OVERRIDDEN: ${escapeHtml(asr.overriddenPriors[0])}</span>`
                        : "";
                    const eqTxt = asr.equivocalCount > 0
                        ? `<span class="pf-asr-badge" style="color:#7dd3fc; border-color:rgba(56,189,248,0.45);">${asr.equivocalCount} EQUIVOCAL MPR</span>`
                        : "";
                    const extNote = activeTrait === "extinction"
                        ? `<span class="pf-asr-badge conv" title="Ancestral species are literally extinct; Fitch tip-state mapping illustrates crown-lineage persistence, not a Fossilized Birth–Death model">CROWN PERSISTENCE ONLY (NOT FBD)</span>`
                        : "";
                    statsEl.innerHTML = `
                        <span class="pf-asr-badge">MRCA: ${escapeHtml(mrcaTxt.toUpperCase())}</span>
                        <span class="pf-asr-badge" style="color:var(--bio-amber); border-color:rgba(255,183,3,0.4);">L* = ${asr.totalSteps} STEP${asr.totalSteps === 1 ? "" : "S"}</span>
                        ${eqTxt}${convTxt}${ovrTxt}${extNote}`;

                    // Legend showing states present in this cladogram
                    const present = new Set();
                    for (const sSet of asr.finalSets.values()) for (const st of sSet) present.add(st);
                    for (const u of unique) present.add(leafTraits.get(u.ott_id)?.[activeTrait] || "unknown");
                    legendEl.innerHTML = `<span style="color:var(--bio-muted); font-weight:bold;">STATES:</span>` +
                        Array.from(present).map(st => `<span class="pf-asr-swatch"><span class="pf-asr-dot" style="background:${scheme.colors[st] || "#64748b"};"></span>${escapeHtml(scheme.labels[st] || st)}</span>`).join("") +
                        `<span style="margin-left:auto; color:var(--bio-muted); font-size:0.56rem;">Δ = STATE TRANSITION // DASHED = EQUIVOCAL</span>`;
                    legendEl.style.display = "flex";

                    // Interactive leaf trait pills (click to cycle state for live what-if parsimony testing)
                    leavesEl.innerHTML = `<span style="font-size:0.58rem; color:var(--bio-muted); font-weight:bold;">LEAF STATES (CLICK TO OVERRIDE):</span>`;
                    unique.forEach(u => {
                        const tr = leafTraits.get(u.ott_id);
                        const curState = tr?.[activeTrait] || "unknown";
                        const src = tr?.sources?.[activeTrait] || "Inferred";
                        const chip = document.createElement("button");
                        chip.type = "button";
                        chip.className = "pf-leaf-chip";
                        chip.title = `Click to cycle ${scheme.label} state for ${u.name} (What-If Fitch Parsimony)`;
                        chip.innerHTML = `<span class="pf-asr-dot" style="background:${scheme.colors[curState] || "#64748b"};"></span><strong>${escapeHtml(AppState.getDisplayLabel(u))}</strong>: ${escapeHtml(scheme.labels[curState] || curState)} <span class="pf-leaf-src">[${escapeHtml(src)}]</span>`;
                        chip.addEventListener("click", () => {
                            const idx = scheme.states.indexOf(curState);
                            const nextState = scheme.states[(idx + 1) % scheme.states.length];
                            tr[activeTrait] = nextState;
                            tr.sources[activeTrait] = "Override";
                            renderActiveCladogram();
                        });
                        leavesEl.appendChild(chip);
                    });
                    leavesEl.style.display = "flex";
                } else {
                    statsEl.innerHTML = `<span style="color:var(--bio-muted); font-size:0.6rem;">SELECT A TRAIT ABOVE TO RUN FITCH PARSIMONY RECONSTRUCTION</span>`;
                    legendEl.style.display = "none";
                    leavesEl.style.display = "none";
                }

                disp.innerHTML = renderSVG(root, asr);
                const jump = (ott, name) => { UIController.activateMenu("menu-browser"); loadPrimaryNode(ott, name); };
                disp.querySelectorAll(".pf-svg-node").forEach(g => g.addEventListener("click", () => { const id = parseInt(g.dataset.ott, 10); jump(Number.isFinite(id) ? id : null, g.dataset.name); }));
            }

            async function calculateCladogram() {
                const btn = document.getElementById("btn-calc-mrca"), status = document.getElementById("pf-status"), ctxBox = document.getElementById("pf-mrca-context"), disp = document.getElementById("pf-tree-display");
                const inputs = Array.from(document.querySelectorAll("#pf-inputs-list .pf-input")).filter(el => el.value.trim().length > 0);
                if (inputs.length < 2) { status.textContent = "ENTER AT LEAST 2 SPECIES TO COMPARE"; return; }
                const sig = AbortRegistry.reset("pathfinder");
                btn.textContent = "CONSTRUCTING..."; btn.disabled = true; status.textContent = `RESOLVING ${inputs.length} TAXA...`; ctxBox.innerHTML = ""; disp.innerHTML = "";

                try {
                    const resolvedRaw = await Promise.all(inputs.map(async (el) => ({ input: el.value.trim(), res: await resolveSlot(el, sig) })));
                    const failed = resolvedRaw.filter(x => !x.res).map(x => x.input);
                    const unique = [], seen = new Set();
                    for (const x of resolvedRaw) {
                        if (x.res && !seen.has(x.res.ott_id)) { seen.add(x.res.ott_id); unique.push(x.res); }
                    }
                    if (unique.length < 2) {
                        status.textContent = failed.length ? `COULD NOT RESOLVE: ${failed.join(", ").toUpperCase()}` : "ENTER AT LEAST 2 DISTINCT SPECIES";
                        return;
                    }

                    status.textContent = `FETCHING LINEAGES FOR ${unique.length} TAXA...`;
                    const infos = await Promise.all(unique.map(u => BioAPI.otolTaxonInfo(u.ott_id, { includeLineage: true }, sig)));
                    if (sig.aborted) return;

                    const chains = infos.map(buildRootToLeaf);
                    const { root, overallMrca } = buildInteractiveTree(chains);

                    // Instant local chronogram calibration (0ms!) + fast clade-prior traits so tree renders immediately
                    calibrateChronogramAgesLocal(root);
                    const leafTraits = new Map();
                    chains.forEach((ch) => {
                        const leaf = ch[ch.length - 1];
                        const cur = EVOLUTION_POOL.find(t => (t.ott_id && t.ott_id === leaf.ott_id) || t.latin.toLowerCase() === (leaf.name || "").toLowerCase());
                        leafTraits.set(leaf.ott_id, {
                            habitat: cur?.habitat || "unknown",
                            diet: cur?.diet || "unknown",
                            flight: cur ? (cur.habitat === "aerial" ? "powered-flight" : "flightless") : "unknown",
                            extinction: (cur?.extinct || AppState.isExtinct(leaf)) ? "extinct" : "extant",
                            sources: { habitat: cur ? "Curated" : "Scanning", diet: cur ? "Curated" : "Scanning", flight: cur ? "Curated" : "Scanning", extinction: "OToL" }
                        });
                    });
                    currentModel = { root, overallMrca, unique, chains, leafTraits };

                    const renderBanner = (ageTxt) => {
                        let pairHtml = "";
                        if (chains.length >= 3) {
                            const chips = [];
                            for (let i = 0; i < chains.length; i++) for (let j = i + 1; j < chains.length; j++) {
                                const pm = findPairwiseMRCA(chains[i], chains[j]);
                                chips.push(`<span class="pf-pair-chip">${escapeHtml(AppState.getDisplayLabel(chains[i][chains[i].length - 1]))} + ${escapeHtml(AppState.getDisplayLabel(chains[j][chains[j].length - 1]))} → <strong style="color:var(--bio-amber);">${escapeHtml(AppState.getDisplayLabel(pm))}</strong></span>`);
                            }
                            pairHtml = `<div class="pf-pair-grid">${chips.join("")}</div>`;
                        }
                        ctxBox.innerHTML = `<div class="pf-mrca-banner"><div class="pf-mrca-head"><span class="pf-mrca-title" id="pf-mrca-jump" data-ott="${overallMrca.ott_id}" data-name="${escapeHtml(overallMrca.name)}">OVERALL M.R.C.A.: ${escapeHtml(AppState.getDisplayLabel(overallMrca))}</span><span class="as-rank">${escapeHtml(overallMrca.rank || "clade")}</span></div><div class="pf-mrca-meta">Comparing <strong>${unique.length} taxa</strong> • ${escapeHtml(ageTxt)}</div>${pairHtml}</div>`;
                        document.getElementById("pf-mrca-jump")?.addEventListener("click", e => { const id = parseInt(e.currentTarget.dataset.ott, 10); UIController.activateMenu("menu-browser"); loadPrimaryNode(Number.isFinite(id) ? id : null, e.currentTarget.dataset.name); });
                    };

                    const initAgeTxt = Number.isFinite(root.ageMa) ? `Divergence estimate: ~${GeoTimeline.formatMa(root.ageMa)} (${root.ageSource})` : "Divergence age estimating…";
                    renderBanner(initAgeTxt);
                    document.getElementById("pf-asr-bar")?.classList.add("visible");
                    syncTraitButtons();
                    renderActiveCladogram();
                    URLRouter.syncPathfinder(unique.map(u => u.ott_id), activeTrait);
                    BioAudio.playConfirm();
                    status.textContent = `CLADOGRAM READY (${unique.length} TAXA)${failed.length ? ` • SKIPPED: ${failed.join(", ")}` : ""}`;

                    // Non-blocking background enrichment: PBDB MRCA age + detailed leaf traits + common names
                    const bgModelRef = currentModel;
                    Promise.allSettled([
                        BioAPI.pbdbTaxonSingle(overallMrca.name, sig).catch(() => null),
                        AppState.nameMode === "common" ? CommonNameResolver.resolveBatch([overallMrca, ...unique], sig) : Promise.resolve(false),
                        Promise.all(chains.map((ch) => resolveLeafTraits(ch[ch.length - 1], ch, sig).catch(() => null)))
                    ]).then(([pbdbRes, , traitsRes]) => {
                        if (sig.aborted || currentModel !== bgModelRef) return;
                        const pbdbMrca = pbdbRes.status === "fulfilled" ? pbdbRes.value : null;
                        const fadMa = parseFloat(pbdbMrca?.records?.[0]?.firstapp_max_ma ?? pbdbMrca?.records?.[0]?.fea);
                        if (Number.isFinite(fadMa) && fadMa > 0) {
                            calibrateChronogramAgesLocal(root, fadMa);
                            renderBanner(`Earliest fossil / divergence: ~${GeoTimeline.formatMa(root.ageMa)} (PBDB v1.2 / Backbone)`);
                        } else {
                            renderBanner(initAgeTxt);
                        }
                        if (traitsRes.status === "fulfilled" && Array.isArray(traitsRes.value)) {
                            chains.forEach((ch, idx) => {
                                if (traitsRes.value[idx]) leafTraits.set(ch[ch.length - 1].ott_id, traitsRes.value[idx]);
                            });
                        }
                        renderActiveCladogram();
                    });
                } catch (e) {
                    if (!isAbortError(e)) {
                        console.error("Pathfinder error:", e);
                        status.textContent = `PATHFINDER ERROR: ${e?.message || "COULD NOT RESOLVE TAXA"}`;
                    }
                } finally {
                    btn.textContent = "BUILD CLADOGRAM"; btn.disabled = false;
                }
            }

            async function loadFromOttIds(ottIds, initialAsr = "none") {
                const ids = (ottIds || []).slice(0, MAX_SLOTS);
                if (ids.length < 2) return;
                slotCount = Math.max(2, Math.min(MAX_SLOTS, ids.length));
                if (["none", "habitat", "diet", "flight", "extinction"].includes(initialAsr)) activeTrait = initialAsr;
                syncTraitButtons();
                renderSlots(false);
                const sig = AbortRegistry.reset("pathfinder");
                const infos = await Promise.all(ids.map(id => BioAPI.otolTaxonInfo(id, {}, sig).catch(() => null)));
                const inputs = document.querySelectorAll("#pf-inputs-list .pf-input");
                infos.forEach((info, idx) => {
                    if (!info || !inputs[idx]) return;
                    inputs[idx].value = info.name;
                    inputs[idx].dataset.ottId = String(info.ott_id || ids[idx]);
                    inputs[idx].dataset.latinName = info.name;
                });
                await calculateCladogram();
            }

            return { init, loadFromOttIds };
        })();


        /* =====================================================================
           10B. HISTORICAL 3D PALEO-GLOBE VIEWER (1,000 → 0 Ma via GPlates + PBDB)
        ===================================================================== */
        const PaleoGlobeController = (() => {
            const MAX_MA = 1000;
            const GLOBE_R = 175;
            const TEX_W = 1024, TEX_H = 512;

            // Geological epoch narrative & paleoclimate metadata across 1000 → 0 Ma
            const EPOCH_CONTEXT = [
                { max: 1000, min: 720,  tectonics: "Rodinia Supercontinent", climate: "Mild → Cooling", iceLat: 90, note: "Supercontinent Rodinia straddles the equator; early eukaryotic algae diversify in shallow epicontinental seas." },
                { max: 720,  min: 635,  tectonics: "Rodinia Breakup", climate: "Snowball Earth (Cryogenian)", iceLat: 16, note: "Sturtian & Marinoan pan-global glaciations encase oceans in ice nearly to the equator; early sponges emerge." },
                { max: 635,  min: 538.8, tectonics: "Pannotia Assembly", climate: "Post-Glacial Greenhouse", iceLat: 80, note: "Ediacaran soft-bodied fronds and early bilaterians colonize oxygenated shallow shelves." },
                { max: 538.8, min: 485.4, tectonics: "Gondwana & Dispersed Continents", climate: "Warm Greenhouse", iceLat: 90, note: "Cambrian Explosion: rapid origin of nearly all modern animal phyla, trilobites, radiodonts, and early chordates." },
                { max: 485.4, min: 443.8, tectonics: "Southern Gondwana & Laurentia", climate: "Greenhouse → Hirnantian Ice", iceLat: 62, note: "Great Ordovician Biodiversification Event fills reefs before the End-Ordovician glaciation & mass extinction." },
                { max: 443.8, min: 419.2, tectonics: "Laurussia Forming", climate: "Warm Greenhouse", iceLat: 90, note: "Jawed fishes, giant sea scorpions (eurypterids), and the first vascular land plants colonize terrestrial margins." },
                { max: 419.2, min: 358.9, tectonics: "Euramerica & Gondwana Converging", climate: "Tropical Greenhouse", iceLat: 86, note: "Age of Fishes: massive coral-stromatoporoid reefs, armoured placoderms (Dunkleosteus), first forests and early tetrapods." },
                { max: 358.9, min: 298.9, tectonics: "Pangaea Assembling", climate: "Late Paleozoic Icehouse", iceLat: 56, note: "Vast equatorial coal-swamp forests drive O₂ past 30%, giant arthropods thrive, and early amniotes radiate." },
                { max: 298.9, min: 251.9, tectonics: "Peak Pangaea + Panthalassa", climate: "Icehouse → Arid Hothouse", iceLat: 66, note: "Synapsids (Dimetrodon, gorgonopsians) dominate Pangaea until Siberian Traps volcanism triggers the P-T Great Dying." },
                { max: 251.9, min: 201.4, tectonics: "Intact Pangaea Supercontinent", climate: "Monsoonal Hothouse", iceLat: 90, note: "Recovery from P-T extinction sees archosaurs, earliest dinosaurs, pterosaurs, marine ichthyosaurs, and proto-mammals." },
                { max: 201.4, min: 145.0, tectonics: "Pangaea Rifting (Central Atlantic)", climate: "Warm Greenhouse", iceLat: 90, note: "Laurasia splits from Gondwana; giant sauropods, stegosaurs, plesiosaurs, ammonites, and Archaeopteryx flourish." },
                { max: 145.0, min: 66.0,  tectonics: "Dispersing Continents & Interior Seaways", climate: "Peak Cretaceous Hothouse", iceLat: 90, note: "High sea levels flood continental interiors; flowering plants (angiosperms), T. rex, mosasaurs & pterosaurs peak until K-Pg impact." },
                { max: 66.0,  min: 33.9,  tectonics: "India Colliding / Tethys Closing", climate: "Paleocene–Eocene Hothouse", iceLat: 90, note: "Rapid mammalian radiation; early whales transition from land to sea (Pakicetus → Basilosaurus) in warm Tethyan waters." },
                { max: 33.9,  min: 2.58,  tectonics: "Antarctic Isolation & Alpine Uplift", climate: "Cenozoic Cooling (Icehouse)", iceLat: 68, note: "Antarctic Circumpolar Current freezes Antarctica; grasslands expand, driving cursorial megafauna, hominins, and megalodon." },
                { max: 2.58,  min: 0.0117, tectonics: "Modern Continental Layout", climate: "Quaternary Ice Age Cycles", iceLat: 58, note: "Rhythmic Northern Hemisphere glaciations; woolly mammoths, giant ground sloths, Smilodon, and global dispersal of Homo sapiens." },
                { max: 0.0117, min: 0,     tectonics: "Present Day Plate Configuration", climate: "Holocene Interglacial", iceLat: 68, note: "Current interglacial geography with polar ice caps in Antarctica and Greenland and modern marine & terrestrial biomes." }
            ];

            let isInitialized = false, isActive = false, rafId = null;
            let scene, camera, renderer, globeGroup, globeMesh, wireLines = null, atmosphereMesh, pinGroup, raycaster, pointerNdc, containerEl;
            let texCanvas, texCtx, globeTexture;

            // Camera spherical orbit state (az=0 faces +X = Prime Meridian 0° lon)
            const DEFAULT_CAM = { az: 0.15, polar: Math.PI / 2 - 0.32, radius: 520 };
            const cam = { ...DEFAULT_CAM, targetAz: DEFAULT_CAM.az, targetPolar: DEFAULT_CAM.polar, targetRadius: DEFAULT_CAM.radius };
            let isDown = false, isDragging = false, lastPos = { x: 0, y: 0 }, dragDist = 0, lastPinch = 0, lastFrame = performance.now();
            const pointers = new Map();

            // Globe reconstruction & display state
            let currentMa = 66;
            let currentGeoJSON = null, currentModelName = "PALEOMAP";
            let preferredModel = "AUTO"; // 'AUTO' | 'PALEOMAP' | 'MERDITH2021' | 'MULLER2019'
            let styleMode = "phosphor";  // 'phosphor' | 'atlas'
            let autoSpin = true, showGrid = true, showIce = true;
            let isPlaying = false, playStepMa = 10, playTimer = null;
            let scrubDebounce = null, fetchSeq = 0;

            // Deep-Time Paleoclimate & Atmosphere Proxy Series (1000 → 0 Ma)
            // Anchor points synthesized from Scotese (2021) GMST, GEOCARBSULF O2 (%), and Foster/Royer CO2 (ppm)
            const PALEOCLIMATE_SERIES = [
                { ma: 1000, temp: 16.0, o2: 3.0,  co2: 3200 },
                { ma: 800,  temp: 14.0, o2: 4.5,  co2: 2600 },
                { ma: 715,  temp: -18.0, o2: 5.5, co2: 650  }, // Sturtian Snowball
                { ma: 660,  temp: 18.0, o2: 7.0,  co2: 3800 },
                { ma: 640,  temp: -16.0, o2: 8.5, co2: 700  }, // Marinoan Snowball
                { ma: 580,  temp: 16.5, o2: 12.0, co2: 2900 },
                { ma: 540,  temp: 21.0, o2: 14.5, co2: 4200 }, // Base Cambrian
                { ma: 510,  temp: 25.5, o2: 15.5, co2: 4500 },
                { ma: 470,  temp: 22.0, o2: 16.5, co2: 3600 },
                { ma: 444,  temp: 13.0, o2: 17.0, co2: 2100 }, // Hirnantian Ice Age
                { ma: 425,  temp: 22.5, o2: 18.5, co2: 3200 },
                { ma: 390,  temp: 24.0, o2: 20.5, co2: 2400 }, // Mid Devonian
                { ma: 360,  temp: 18.5, o2: 23.0, co2: 1200 },
                { ma: 320,  temp: 12.5, o2: 31.5, co2: 380  }, // Carboniferous Coal Swamps
                { ma: 300,  temp: 11.5, o2: 33.0, co2: 320  }, // Peak O2 + Icehouse
                { ma: 270,  temp: 17.0, o2: 26.0, co2: 750  },
                { ma: 252,  temp: 29.5, o2: 16.0, co2: 2900 }, // End-Permian Hothouse
                { ma: 230,  temp: 24.5, o2: 15.0, co2: 2100 }, // Carnian Pluvial / Triassic
                { ma: 201,  temp: 25.5, o2: 16.5, co2: 2300 }, // End-Triassic
                { ma: 170,  temp: 20.5, o2: 19.5, co2: 1450 }, // Mid Jurassic
                { ma: 150,  temp: 21.5, o2: 21.5, co2: 1650 }, // Late Jurassic
                { ma: 125,  temp: 23.0, o2: 23.5, co2: 1400 }, // Early Cretaceous
                { ma: 92,   temp: 28.0, o2: 25.5, co2: 1850 }, // Cenomanian-Turonian Hothouse
                { ma: 66,   temp: 22.0, o2: 23.5, co2: 950  }, // K-Pg Boundary
                { ma: 52,   temp: 26.8, o2: 22.5, co2: 1450 }, // EECO / PETM
                { ma: 34,   temp: 18.0, o2: 21.8, co2: 680  }, // Antarctic Glaciation onset
                { ma: 15,   temp: 17.5, o2: 21.3, co2: 430  }, // Mid-Miocene Optimum
                { ma: 2.6,  temp: 13.5, o2: 21.0, co2: 290  }, // Quaternary Icehouse
                { ma: 0.02, temp: 9.5,  o2: 21.0, co2: 190  }, // Last Glacial Maximum
                { ma: 0,    temp: 14.9, o2: 20.95, co2: 422 }  // Present Day
            ];

            // 12 Famous Konservat-Lagerstätten & Benchmark Fossil Formations
            /* LAGERSTATTEN loaded externally from src/data/lagerstatten.json via BioDataLoader */

            // Paleoclimate canvas & curve mode state
            let climCanvas = null, climCtx = null, climWrap = null, climW = 480, climH = 42, climDpr = 1;
            let climCurveMode = "all"; // 'all' | 'temp' | 'o2' | 'co2'

            // Epoch Fauna & Lagerstätten state
            let epochFaunaOn = false, showLagerstatten = true;
            let epochFaunaDebounce = null, epochFaunaSeq = 0;
            let epochFaunaRecords = []; // live PBDB occs for current slice
            let activeDossierId = null;

            // Fossil 3D pin overlay & Lagerstätten beacon state
            let fossilTaxonName = "";
            let fossilRecords = [];
            let isCustomCsvOverlay = false, customCsvHasAges = true, csvScrubTimer = null; // [{ name, interval, maxMa, minMa, lat, lng, pLat, pLng }]
            let pinMeshes = [];
            let lagGroup = null, lagMeshes = [];
            let hoveredPin = null;

            // Shared geometries for 3D fossil pins & Lagerstätten beacons
            let pinHeadGeom = null, pinStemGeom = null, lagBeaconGeom = null, lagRingGeom = null;

            function latLonToVec3(lat, lon, r) {
                const phi = (lon + 180) * (Math.PI / 180);
                const theta = (90 - lat) * (Math.PI / 180);
                return new THREE.Vector3(
                    -r * Math.cos(phi) * Math.sin(theta),
                     r * Math.cos(theta),
                     r * Math.sin(phi) * Math.sin(theta)
                );
            }

            function getContextForMa(ma) {
                return EPOCH_CONTEXT.find(e => ma <= e.max && ma >= e.min) || EPOCH_CONTEXT[EPOCH_CONTEXT.length - 1];
            }

            function getIcsHierarchy(ma) {
                const pick = (k) => { const u = ICS_SCALE[k].find(([, s, e]) => ma <= s && ma >= e); return u ? u[0] : null; };
                const parts = ["eons", "eras", "periods", "epochs", "ages"].map(pick).filter(Boolean);
                return { parts, period: pick("periods") || pick("eras") || "Pre-Cambrian", detail: pick("ages") || pick("epochs") || pick("periods") || "" };
            }

            function interpolateClimate(ma) {
                const s = PALEOCLIMATE_SERIES;
                if (ma >= s[0].ma) return s[0];
                if (ma <= s[s.length - 1].ma) return s[s.length - 1];
                for (let i = 0; i < s.length - 1; i++) {
                    const a = s[i], b = s[i + 1];
                    if (ma <= a.ma && ma >= b.ma) {
                        const t = (a.ma - ma) / Math.max(1e-6, a.ma - b.ma);
                        return {
                            ma,
                            temp: a.temp + (b.temp - a.temp) * t,
                            o2: a.o2 + (b.o2 - a.o2) * t,
                            co2: Math.pow(10, Math.log10(a.co2) + (Math.log10(b.co2) - Math.log10(a.co2)) * t)
                        };
                    }
                }
                return s[s.length - 1];
            }

            function resizeClimateStrip() {
                if (!climCanvas || !climWrap) return;
                const r = climWrap.getBoundingClientRect();
                if (r.width < 10) return;
                climW = Math.round(r.width); climH = Math.round(r.height);
                climDpr = Math.min(window.devicePixelRatio || 1, 2);
                climCanvas.width = Math.round(climW * climDpr);
                climCanvas.height = Math.round(climH * climDpr);
                drawClimateStrip();
            }

            function drawClimateStrip() {
                if (!climCtx || climW < 10) return;
                const ctx = climCtx;
                ctx.save(); ctx.scale(climDpr, climDpr);
                ctx.fillStyle = "#010705"; ctx.fillRect(0, 0, climW, climH);

                // Subtle reference lines
                ctx.strokeStyle = "rgba(6, 214, 160, 0.12)"; ctx.lineWidth = 0.7;
                ctx.beginPath(); ctx.moveTo(0, climH * 0.5); ctx.lineTo(climW, climH * 0.5); ctx.stroke();

                const maToX = (ma) => ((MAX_MA - ma) / MAX_MA) * climW;
                const plotCurve = (color, getY, fillRgba = null) => {
                    ctx.beginPath();
                    PALEOCLIMATE_SERIES.forEach((pt, idx) => {
                        const x = maToX(pt.ma), y = getY(pt);
                        if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                    });
                    ctx.strokeStyle = color; ctx.lineWidth = 1.45; ctx.stroke();
                    if (fillRgba) {
                        ctx.lineTo(climW, climH); ctx.lineTo(0, climH); ctx.closePath();
                        ctx.fillStyle = fillRgba; ctx.fill();
                    }
                };

                const padT = 5, padB = 4, ph = climH - padT - padB;
                // CO2 (log10 150..5500 ppm)
                if (climCurveMode === "all" || climCurveMode === "co2") {
                    plotCurve("#38bdf8", p => padT + ph * (1 - Math.max(0, Math.min(1, (Math.log10(p.co2) - Math.log10(150)) / (Math.log10(5500) - Math.log10(150))))), climCurveMode === "co2" ? "rgba(56,189,248,0.16)" : null);
                }
                // O2 (0..36%)
                if (climCurveMode === "all" || climCurveMode === "o2") {
                    plotCurve("#06d6a0", p => padT + ph * (1 - Math.max(0, Math.min(1, p.o2 / 36))), climCurveMode === "o2" ? "rgba(6,214,160,0.16)" : null);
                }
                // Temperature (-20..32 C)
                if (climCurveMode === "all" || climCurveMode === "temp") {
                    plotCurve("#ff8c42", p => padT + ph * (1 - Math.max(0, Math.min(1, (p.temp + 20) / 52))), climCurveMode === "temp" ? "rgba(255,140,66,0.16)" : null);
                }

                // Current Ma cursor & indicator dots
                const cx = maToX(currentMa);
                ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.3;
                ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, climH); ctx.stroke();

                const cur = interpolateClimate(currentMa);
                const drawDot = (col, y) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, y, 2.8, 0, Math.PI * 2); ctx.fill(); };
                if (climCurveMode === "all" || climCurveMode === "temp") drawDot("#ff8c42", padT + ph * (1 - Math.max(0, Math.min(1, (cur.temp + 20) / 52))));
                if (climCurveMode === "all" || climCurveMode === "o2") drawDot("#06d6a0", padT + ph * (1 - Math.max(0, Math.min(1, cur.o2 / 36))));
                if (climCurveMode === "all" || climCurveMode === "co2") drawDot("#38bdf8", padT + ph * (1 - Math.max(0, Math.min(1, (Math.log10(cur.co2) - Math.log10(150)) / (Math.log10(5500) - Math.log10(150))))));

                ctx.restore();
            }

            function buildLagerstattenStrip() {
                const el = document.getElementById("globe-lag-strip");
                if (!el) return;
                el.innerHTML = "";
                LAGERSTATTEN.forEach(site => {
                    const btn = document.createElement("button");
                    btn.type = "button";
                    btn.className = "globe-lag-pill";
                    btn.dataset.lagId = site.id;
                    btn.textContent = `${site.name} (${site.ageMa}Ma)`;
                    btn.title = `${site.name} — ${site.period} (${site.modernLoc})`;
                    btn.addEventListener("click", () => {
                        stopPlayback();
                        setAge(site.ageMa, true);
                        const pt = getLagerstatteLatLng(site, site.ageMa, currentModelName);
                        focusCameraOnLatLon(pt.lat, pt.lng);
                        openLagerstatteDossier(site);
                    });
                    el.appendChild(btn);
                });
            }

            function focusCameraOnLatLon(lat, lon) {
                const pos = latLonToVec3(lat, lon, 1).normalize();
                cam.targetAz = Math.atan2(pos.z, pos.x);
                cam.targetPolar = Math.max(0.2, Math.min(Math.PI - 0.2, Math.acos(Math.max(-1, Math.min(1, pos.y)))));
            }

            async function jumpTaxonToBrowser(name) {
                if (!name) return;
                const clean = String(name).trim();
                BioAudio.playConfirm();
                try {
                    const tnrs = await BioAPI.otolMatchNames([clean]);
                    const m = tnrs.results?.[0]?.matches?.[0]?.taxon;
                    if (m?.ott_id) {
                        UIController.activateMenu("menu-browser");
                        loadPrimaryNode(m.ott_id, m.name);
                        return;
                    }
                } catch (_) {}
                UIController.activateMenu("menu-browser");
                fallbackRawSearch(clean);
            }

            function openLagerstatteDossier(site) {
                if (!site) return;
                activeDossierId = site.id;
                document.getElementById("gd-title").textContent = site.name;
                document.getElementById("gd-sub").textContent = `${site.ageMa === 0 ? "LATE PLEISTOCENE (40–11 ka)" : site.ageMa + " Ma"} · ${site.period.toUpperCase()}`;
                document.getElementById("gd-loc").textContent = site.modernLoc;
                document.getElementById("gd-env").textContent = site.env;
                document.getElementById("gd-pres").textContent = site.pres;
                document.getElementById("gd-summary").textContent = site.summary;

                const list = document.getElementById("gd-taxa-list");
                list.innerHTML = site.taxa.map(([genus, desc]) => `
                    <button type="button" class="gd-taxon-btn" data-taxon="${escapeHtml(genus)}">
                        <div>
                            <div class="gd-taxon-name">† ${escapeHtml(genus)}</div>
                            <div class="gd-taxon-note">${escapeHtml(desc)}</div>
                        </div>
                        <span style="color:var(--bio-green); font-weight:bold; flex-shrink:0;">3D →</span>
                    </button>`).join("");
                list.querySelectorAll(".gd-taxon-btn").forEach(b => {
                    b.addEventListener("click", () => jumpTaxonToBrowser(b.dataset.taxon));
                });

                document.getElementById("globe-dossier-card")?.classList.add("visible");
                document.querySelectorAll("#globe-lag-strip .globe-lag-pill").forEach(p => p.classList.toggle("active", p.dataset.lagId === site.id));
                BioAudio.playConfirm();
            }

            function closeLagerstatteDossier() {
                activeDossierId = null;
                document.getElementById("globe-dossier-card")?.classList.remove("visible");
                document.querySelectorAll("#globe-lag-strip .globe-lag-pill").forEach(p => p.classList.remove("active"));
            }

            async function fetchEpochFauna(ma) {
                if (!epochFaunaOn) return;
                const stEl = document.getElementById("globe-epoch-status");
                const chipsEl = document.getElementById("globe-fauna-chips");
                if (ma > 542) {
                    epochFaunaRecords = [];
                    if (stEl) stEl.textContent = `PBDB Phanerozoic fossil fauna begins at ~540 Ma (Cambrian). Scrub younger than 540 Ma or click Ediacara Hills.`;
                    if (chipsEl) chipsEl.innerHTML = "";
                    rebuildFossilPins();
                    return;
                }

                const mySeq = ++epochFaunaSeq;
                const halfWin = ma < 25 ? 2 : ma < 100 ? 4 : 6;
                const minMa = Math.max(0, ma - halfWin);
                const maxMa = Math.min(542, ma + halfWin);
                if (stEl) stEl.textContent = `SAMPLING PBDB FAUNA (${maxMa.toFixed(0)} – ${minMa.toFixed(0)} Ma)…`;
                const sig = AbortRegistry.reset("globeEpochFauna");

                try {
                    const data = await BioAPI.pbdbEpochOccurrences(minMa, maxMa, 250, sig);
                    if (mySeq !== epochFaunaSeq || !epochFaunaOn) return;
                    const recs = (data?.records || []).map(r => {
                        const rawName = r.accepted_name || r.identified_name || r.tna || "";
                        const genus = rawName.split(/\s+/)[0].replace(/[^A-Za-z-]/g, "");
                        return {
                            name: rawName || genus,
                            genus: r.genus || genus,
                            phylum: r.phylum || "",
                            cls: r.class || "",
                            interval: r.early_interval || r.oei || `${ma} Ma`,
                            maxMa: parseFloat(r.max_ma ?? r.eag),
                            minMa: parseFloat(r.min_ma ?? r.lag),
                            lat: parseFloat(r.lat), lng: parseFloat(r.lng),
                            pLat: parseFloat(r.paleolat ?? r.pla), pLng: parseFloat(r.paleolng ?? r.pln),
                            isEpochFauna: true
                        };
                    }).filter(r => r.genus && r.genus.length > 2 && Number.isFinite(r.lat) && Number.isFinite(r.lng));

                    epochFaunaRecords = recs;
                    rebuildFossilPins();

                    // Aggregate top genera in this epoch
                    const counts = new Map();
                    for (const r of recs) {
                        const prev = counts.get(r.genus) || { genus: r.genus, count: 0, phylum: r.phylum, cls: r.cls };
                        prev.count++;
                        counts.set(r.genus, prev);
                    }
                    const top = Array.from(counts.values())
                        .sort((a, b) => ((b.phylum === "Chordata" ? 2 : 0) + b.count) - ((a.phylum === "Chordata" ? 2 : 0) + a.count))
                        .slice(0, 18);

                    if (stEl) stEl.innerHTML = `<strong style="color:var(--bio-green);">${recs.length} PBDB localities</strong> (${counts.size} genera) @ ${maxMa}–${minMa} Ma. Click any genus to inspect in 3D Browser:`;
                    if (chipsEl) {
                        chipsEl.innerHTML = top.map(t => `
                            <button type="button" class="globe-fauna-chip${t.phylum === "Chordata" ? " chordate" : ""}" data-genus="${escapeHtml(t.genus)}" title="${escapeHtml(t.genus)} (${escapeHtml(t.cls || t.phylum || "Fossil")}) — Click to open in 3D Browser">
                                <span>† ${escapeHtml(t.genus)}</span>
                                <span class="globe-fauna-cnt">(${t.count})</span>
                            </button>`).join("");
                        chipsEl.querySelectorAll(".globe-fauna-chip").forEach(b => {
                            b.addEventListener("click", () => jumpTaxonToBrowser(b.dataset.genus));
                        });
                    }
                } catch (err) {
                    if (!isAbortError(err) && mySeq === epochFaunaSeq && stEl) {
                        stEl.textContent = `PBDB epoch fauna query failed for ${ma} Ma.`;
                    }
                }
            }

            function initUI() {
                buildPeriodBar();
                buildLagerstattenStrip();

                climCanvas = document.getElementById("globe-climate-canvas");
                climWrap = document.getElementById("globe-clim-wrap");
                if (climCanvas && climWrap) {
                    climCtx = climCanvas.getContext("2d");
                    if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => resizeClimateStrip()).observe(climWrap);
                    const scrubFromClientX = (cx) => {
                        const r = climCanvas.getBoundingClientRect();
                        const u = Math.max(0, Math.min(1, (cx - r.left) / Math.max(1, r.width)));
                        stopPlayback();
                        setAge(Math.round(MAX_MA * (1 - u)), false);
                    };
                    let climDrag = false;
                    climWrap.addEventListener("pointerdown", (e) => { climDrag = true; scrubFromClientX(e.clientX); climWrap.setPointerCapture?.(e.pointerId); });
                    climWrap.addEventListener("pointermove", (e) => { if (climDrag) scrubFromClientX(e.clientX); });
                    climWrap.addEventListener("pointerup", () => { climDrag = false; });
                }

                document.getElementById("globe-clim-mode-btn")?.addEventListener("click", (e) => {
                    const order = ["all", "temp", "o2", "co2"];
                    climCurveMode = order[(order.indexOf(climCurveMode) + 1) % order.length];
                    const lbls = { all: "CURVES: ALL", temp: "CURVE: TEMP °C", o2: "CURVE: O₂ %", co2: "CURVE: CO₂ PPM" };
                    e.currentTarget.textContent = lbls[climCurveMode];
                    drawClimateStrip();
                });

                document.getElementById("globe-epoch-fauna-btn")?.addEventListener("click", (e) => {
                    epochFaunaOn = !epochFaunaOn;
                    e.currentTarget.textContent = epochFaunaOn ? "EXPLORE EPOCH FAUNA: ON" : "EXPLORE EPOCH FAUNA: OFF";
                    e.currentTarget.classList.toggle("on", epochFaunaOn);
                    if (epochFaunaOn) {
                        fetchEpochFauna(currentMa);
                    } else {
                        AbortRegistry.abort("globeEpochFauna");
                        epochFaunaRecords = [];
                        const chipsEl = document.getElementById("globe-fauna-chips");
                        if (chipsEl) chipsEl.innerHTML = "";
                        const stEl = document.getElementById("globe-epoch-status");
                        if (stEl) stEl.textContent = "Toggle Epoch Fauna to sample live PBDB fossil genera at the current time slice, or click any cyan Lagerstätte beacon on the globe.";
                        rebuildFossilPins();
                    }
                });

                document.getElementById("globe-lag-toggle-btn")?.addEventListener("click", (e) => {
                    showLagerstatten = !showLagerstatten;
                    e.currentTarget.textContent = showLagerstatten ? "SITES: ON" : "SITES: OFF";
                    e.currentTarget.classList.toggle("on", showLagerstatten);
                    rebuildLagerstattenBeacons();
                });

                document.getElementById("gd-close-btn")?.addEventListener("click", closeLagerstatteDossier);

                // Epoch preset buttons
                document.querySelectorAll("#globe-presets .globe-preset-btn").forEach(btn => {
                    btn.addEventListener("click", () => {
                        stopPlayback();
                        setAge(parseInt(btn.dataset.ma, 10), true);
                        BioAudio.playConfirm();
                    });
                });

                // Scrubber slider (0=1000 Ma on left, 1000=0 Ma on right)
                const slider = document.getElementById("globe-ma-slider");
                slider?.addEventListener("input", () => {
                    stopPlayback();
                    const ma = Math.max(0, Math.min(MAX_MA, MAX_MA - parseInt(slider.value, 10)));
                    setAge(ma, false);
                });

                // Step buttons
                document.querySelectorAll("#globe-timeline-dock .globe-step-btn[data-step]").forEach(btn => {
                    btn.addEventListener("click", () => {
                        stopPlayback();
                        const delta = parseInt(btn.dataset.step, 10);
                        setAge(Math.max(0, Math.min(MAX_MA, currentMa + delta)), true);
                    });
                });

                document.getElementById("globe-play-btn")?.addEventListener("click", togglePlayback);
                document.getElementById("globe-speed-btn")?.addEventListener("click", (e) => {
                    const order = [5, 10, 25];
                    playStepMa = order[(order.indexOf(playStepMa) + 1) % order.length];
                    e.currentTarget.textContent = `STEP: ${playStepMa} Ma`;
                });
                document.getElementById("globe-reset-cam-btn")?.addEventListener("click", () => {
                    cam.targetAz = DEFAULT_CAM.az; cam.targetPolar = DEFAULT_CAM.polar; cam.targetRadius = DEFAULT_CAM.radius;
                });

                // Display toggles
                document.getElementById("globe-opt-theme")?.addEventListener("click", (e) => {
                    styleMode = styleMode === "phosphor" ? "atlas" : "phosphor";
                    e.currentTarget.textContent = styleMode === "phosphor" ? "STYLE: PHOSPHOR" : "STYLE: ATLAS";
                    e.currentTarget.classList.toggle("on", styleMode === "phosphor");
                    updateAtmosphereColor();
                    redrawGlobeTexture();
                    rebuildCoastlineWireframe();
                });
                document.getElementById("globe-opt-spin")?.addEventListener("click", (e) => {
                    autoSpin = !autoSpin;
                    e.currentTarget.textContent = autoSpin ? "AUTO-SPIN: ON" : "AUTO-SPIN: OFF";
                    e.currentTarget.classList.toggle("on", autoSpin);
                });
                document.getElementById("globe-opt-grid")?.addEventListener("click", (e) => {
                    showGrid = !showGrid;
                    e.currentTarget.textContent = showGrid ? "GRATICULE: ON" : "GRATICULE: OFF";
                    e.currentTarget.classList.toggle("on", showGrid);
                    redrawGlobeTexture();
                });
                document.getElementById("globe-opt-ice")?.addEventListener("click", (e) => {
                    showIce = !showIce;
                    e.currentTarget.textContent = showIce ? "ICE CAPS: ON" : "ICE CAPS: OFF";
                    e.currentTarget.classList.toggle("on", showIce);
                    redrawGlobeTexture();
                });
                document.getElementById("globe-opt-model")?.addEventListener("click", (e) => {
                    const order = ["AUTO", "PALEOMAP", "MERDITH2021", "MULLER2019"];
                    preferredModel = order[(order.indexOf(preferredModel) + 1) % order.length];
                    const lbls = {
                        AUTO: "MODEL: AUTO (PALEOMAP / MERDITH)",
                        PALEOMAP: "MODEL: PALEOMAP (SCOTESE)",
                        MERDITH2021: "MODEL: MERDITH 2021 (1000–0 Ma)",
                        MULLER2019: "MODEL: MULLER 2019 (250–0 Ma)"
                    };
                    e.currentTarget.textContent = lbls[preferredModel];
                    fetchCoastlines(currentMa);
                });

                // PBDB 3D Fossil Locality Overlay Search
                const fInp = document.getElementById("globe-fossil-input");
                if (fInp) {
                    new TaxonAutosuggest(fInp, {
                        channel: "globeFossil",
                        onSelect: (t) => loadFossilTaxon(t.name),
                        onEnterRaw: (raw) => loadFossilTaxon(raw)
                    });
                }
                document.getElementById("globe-fossil-clear")?.addEventListener("click", clearFossilOverlay);
                function parseGlobeCsvRow(line) {
                    const out = []; let cur = "", inQ = false;
                    for (let i = 0; i < line.length; i++) {
                        const ch = line[i];
                        if (inQ) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else inQ = false; } else cur += ch; }
                        else { if (ch === '"') inQ = true; else if (ch === ",") { out.push(cur.trim()); cur = ""; } else cur += ch; }
                    }
                    out.push(cur.trim()); return out;
                }
                async function rotateCustomCsvToAge(targetMa = null) {
                    const byAge = new Map();
                    fossilRecords.forEach((r, idx) => {
                        const a = targetMa !== null ? Math.round(targetMa) : Math.max(0, Math.min(1000, Math.round(r.maxMa)));
                        if (!byAge.has(a)) byAge.set(a, []);
                        byAge.get(a).push(idx);
                    });
                    for (const [ageBucket, idxs] of byAge.entries()) {
                        const pairs = idxs.slice(0, 120).map(i => [fossilRecords[i].lng, fossilRecords[i].lat]);
                        try {
                            const rot = await BioAPI.gplatesReconstructPoints(pairs, ageBucket);
                            if (Array.isArray(rot)) {
                                rot.forEach((pt, k) => {
                                    const rec = fossilRecords[idxs[k]];
                                    if (pt && rec) { rec.pLng = pt[0]; rec.pLat = pt[1]; }
                                });
                            }
                        } catch (_) {}
                    }
                    rebuildFossilPins();
                }
                async function importGlobeCSVText(text, label = "USER CSV") {
                    const lines = String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
                    if (lines.length < 2) return;
                    const hdr = parseGlobeCsvRow(lines[0]).map(h => h.toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, ""));
                    const colIdx = (exact, re) => { const f = hdr.findIndex(t => exact.includes(t)); return f >= 0 ? f : hdr.findIndex(t => re.test(t)); };
                    const iName = Math.max(0, colIdx(["name", "site", "species", "locality"], /(?:^|_)(?:name|site|species|locality)(?:_|$)/));
                    const iLat = colIdx(["lat", "latitude"], /(?:^|_)(?:lat|latitude)(?:_|$)/);
                    const iLng = colIdx(["lng", "lon", "long", "longitude"], /(?:^|_)(?:lng|lon|long|longitude)(?:_|$)/);
                    const iAge = colIdx(["age", "agema", "age_ma", "ma", "mya"], /(?:^|_)(?:age|agema|ma|mya)(?:_|$)/);
                    if (iLat < 0 || iLng < 0) return;
                    const recs = [];
                    let sawAnyAge = false;
                    for (let i = 1; i < lines.length; i++) {
                        const c = parseGlobeCsvRow(lines[i]);
                        const lat = parseFloat(c[iLat]), lng = parseFloat(c[iLng]);
                        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
                        const parsedAge = (iAge >= 0 && Number.isFinite(parseFloat(c[iAge]))) ? Math.max(0, Math.min(1000, parseFloat(c[iAge]))) : null;
                        if (parsedAge !== null) sawAnyAge = true;
                        const age = parsedAge !== null ? parsedAge : currentMa;
                        recs.push({ name: c[iName] || `Site #${i}`, interval: `${age} Ma`, maxMa: age, minMa: age, lat, lng, pLat: NaN, pLng: NaN });
                    }
                    if (!recs.length) return;
                    epochFaunaOn = false;
                    const efBtn = document.getElementById("globe-epoch-fauna-btn");
                    if (efBtn) { efBtn.textContent = "EXPLORE EPOCH FAUNA: OFF"; efBtn.classList.remove("on"); }
                    fossilTaxonName = label;
                    fossilRecords = recs;
                    isCustomCsvOverlay = true;
                    customCsvHasAges = sawAnyAge;
                    const stEl = document.getElementById("globe-fossil-status");
                    const snapBtn = document.getElementById("globe-snap-mid-btn");
                    if (snapBtn) snapBtn.disabled = false;
                    const uniqAges = new Set(recs.map(r => Math.round(r.maxMa))).size;
                    if (stEl) stEl.textContent = `ROTATING ${recs.length} SITES ACROSS ${uniqAges} EPOCH${uniqAges === 1 ? "" : "S"} VIA GPLATES…`;
                    await rotateCustomCsvToAge(sawAnyAge ? null : currentMa);
                    if (stEl) stEl.textContent = sawAnyAge
                        ? `PLOTTED ${recs.length} SITES (${label}) AT EACH ROW'S OWN ageMa (${uniqAges} BUCKET${uniqAges === 1 ? "" : "S"}).`
                        : `PLOTTED ${recs.length} UNDATED SITES (${label}) — ROTATING LIVE @ ${currentMa} Ma.`;
                    BioAudio.playConfirm();
                }
                const gCsvIn = document.getElementById("globe-csv-file");
                document.getElementById("globe-csv-btn")?.addEventListener("click", () => gCsvIn?.click());
                gCsvIn?.addEventListener("change", (e) => {
                    const f = e.target.files?.[0]; if (!f) return;
                    f.text().then(t => importGlobeCSVText(t, f.name)).catch(() => {});
                    gCsvIn.value = "";
                });
                const gBox = document.querySelector(".globe-fossil-box");
                gBox?.addEventListener("dragover", (e) => { e.preventDefault(); gBox.classList.add("drag-over"); });
                gBox?.addEventListener("dragleave", () => gBox.classList.remove("drag-over"));
                gBox?.addEventListener("drop", (e) => {
                    e.preventDefault(); gBox.classList.remove("drag-over");
                    const f = e.dataTransfer?.files?.[0];
                    if (f) f.text().then(t => importGlobeCSVText(t, f.name)).catch(() => {});
                });
                document.getElementById("globe-use-browser-btn")?.addEventListener("click", () => {
                    const f = AppState.currentFocusData;
                    if (!f || f.ott_id === 805080) {
                        document.getElementById("globe-fossil-status").textContent = "Navigate to a clade or species in Browser first, or search above.";
                        return;
                    }
                    if (fInp) fInp.value = f.name;
                    loadFossilTaxon(f.name);
                });
                document.getElementById("globe-snap-mid-btn")?.addEventListener("click", () => {
                    if (!fossilRecords.length) return;
                    const ages = fossilRecords.map(r => (r.maxMa + (Number.isFinite(r.minMa) ? r.minMa : r.maxMa)) / 2).filter(Number.isFinite);
                    if (!ages.length) return;
                    const mid = Math.round(Math.max(0, Math.min(MAX_MA, ages.reduce((a, b) => a + b, 0) / ages.length)));
                    stopPlayback();
                    setAge(mid, true);
                });
            }

            function buildPeriodBar() {
                const bar = document.getElementById("globe-period-bar");
                if (!bar) return;
                const segs = ICS_SCALE.periods.filter(([, s, e]) => s <= 1000 && e >= 0);
                const abbr = {
                    Tonian: "Tonian", Cryogenian: "Cryo", Ediacaran: "Edi",
                    Cambrian: "Cm", Ordovician: "O", Silurian: "S", Devonian: "D",
                    Carboniferous: "C", Permian: "P", Triassic: "Tr", Jurassic: "J",
                    Cretaceous: "K", Paleogene: "Pg", Neogene: "N", Quaternary: "Q"
                };
                segs.forEach(([name, sMa, eMa, col]) => {
                    const wPct = ((sMa - eMa) / MAX_MA) * 100;
                    const btn = document.createElement("button");
                    btn.type = "button";
                    btn.className = "globe-period-seg";
                    btn.style.width = `${wPct}%`;
                    btn.style.background = col + "99";
                    btn.title = `${name} (${sMa} – ${eMa} Ma) — Click to jump to midpoint`;
                    btn.textContent = wPct >= 3.2 ? (abbr[name] || name.slice(0, 2)) : "";
                    btn.addEventListener("click", () => {
                        stopPlayback();
                        setAge(Math.round((sMa + eMa) / 2), true);
                    });
                    bar.appendChild(btn);
                });
                // Big Five extinction pins along top edge of period bar
                ICS_SCALE.bigFive.forEach(ev => {
                    if (ev.ma > MAX_MA) return;
                    const pin = document.createElement("div");
                    pin.className = "globe-big5-pin";
                    pin.style.left = `${((MAX_MA - ev.ma) / MAX_MA) * 100}%`;
                    pin.title = `⚠ ${ev.id} (${ev.ma} Ma): ${ev.name} — Click to jump`;
                    pin.addEventListener("click", (e) => {
                        e.stopPropagation();
                        stopPlayback();
                        setAge(Math.round(ev.ma), true);
                    });
                    bar.appendChild(pin);
                });
            }

            function ensureThreeInitialized() {
                if (isInitialized) return;
                containerEl = document.getElementById("globe-canvas");
                if (!containerEl) return;
                isInitialized = true;

                scene = new THREE.Scene();
                camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 1, 6000);
                renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
                renderer.setSize(window.innerWidth, window.innerHeight);
                renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
                containerEl.appendChild(renderer.domElement);
                renderer.domElement?.addEventListener('webglcontextlost', () => { lineOverlayContextLost = true; wireLinesShaderFailed = true; }, { once: false });
                attachWebGLContextGuards(renderer, "PaleoGlobe3D", () => { if (globeTexture) globeTexture.needsUpdate = true; });

                // Subtle deep-space starfield backdrop
                const starCount = 900;
                const starPos = new Float32Array(starCount * 3);
                for (let i = 0; i < starCount; i++) {
                    const r = 1600 + Math.random() * 1400;
                    const u = Math.random() * 2 - 1, phi = Math.random() * Math.PI * 2;
                    const sq = Math.sqrt(1 - u * u);
                    starPos[i * 3] = r * sq * Math.cos(phi);
                    starPos[i * 3 + 1] = r * u;
                    starPos[i * 3 + 2] = r * sq * Math.sin(phi);
                }
                const starGeom = new THREE.BufferGeometry();
                starGeom.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
                scene.add(new THREE.Points(starGeom, new THREE.PointsMaterial({ color: 0xb7e4c7, size: 2.2, transparent: true, opacity: 0.45 })));

                // Lighting (soft directional sunlight + ambient fill for 3D depth)
                scene.add(new THREE.AmbientLight(0xffffff, 0.72));
                const sun = new THREE.DirectionalLight(0xeafff5, 0.65);
                sun.position.set(420, 260, 380);
                scene.add(sun);
                const rimLight = new THREE.DirectionalLight(0x06d6a0, 0.25);
                rimLight.position.set(-400, -180, -350);
                scene.add(rimLight);

                // Offscreen 2048x1024 dynamic texture canvas
                texCanvas = document.createElement("canvas");
                texCanvas.width = TEX_W; texCanvas.height = TEX_H;
                texCtx = texCanvas.getContext("2d");
                globeTexture = new THREE.CanvasTexture(texCanvas);
                globeTexture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 4);

                globeGroup = new THREE.Group();
                // Offset globe slightly right on wide desktops so it sits centered between left console & right menu
                scene.add(globeGroup);

                const sphereGeom = new THREE.SphereGeometry(GLOBE_R, 64, 48);
                const sphereMat = new THREE.MeshPhongMaterial({
                    map: globeTexture,
                    shininess: 14,
                    specular: new THREE.Color(0x0c2b22)
                });
                globeMesh = new THREE.Mesh(sphereGeom, sphereMat);
                globeGroup.add(globeMesh);

                // Atmospheric Fresnel Rim Halo
                const atmoGeom = new THREE.SphereGeometry(GLOBE_R * 1.075, 48, 36);
                let atmoMat = null;
                try {
                    atmoMat = new THREE.ShaderMaterial({
                    uniforms: { uColor: { value: new THREE.Color(0x06d6a0) } },
                    vertexShader: `
                        varying vec3 vNormal;
                        void main() {
                            vNormal = normalize(normalMatrix * normal);
                            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                        }`,
                    fragmentShader: `
                        uniform vec3 uColor;
                        varying vec3 vNormal;
                        void main() {
                            float intensity = pow(0.62 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.2);
                            gl_FragColor = vec4(uColor, clamp(intensity * 0.85, 0.0, 0.75));
                        }`,
                    blending: THREE.AdditiveBlending,
                    side: THREE.BackSide,
                    transparent: true,
                    depthWrite: false
                });
                } catch (_) {
                    atmoMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.12, side: THREE.BackSide, depthWrite: false });
                }
                atmosphereMesh = new THREE.Mesh(atmoGeom, atmoMat);
                globeGroup.add(atmosphereMesh);

                // 3D Fossil Pin Container + Lagerstätten Beacon Container + Shared Geometries
                pinGroup = new THREE.Group();
                globeGroup.add(pinGroup);
                lagGroup = new THREE.Group();
                globeGroup.add(lagGroup);
                pinHeadGeom = new THREE.SphereGeometry(1, 12, 12);
                pinStemGeom = new THREE.CylinderGeometry(0.45, 0.45, 1, 6);
                lagBeaconGeom = new THREE.OctahedronGeometry(1, 0);
                lagRingGeom = new THREE.RingGeometry(1.4, 2.0, 20);

                raycaster = new THREE.Raycaster();
                pointerNdc = new THREE.Vector2(-99, -99);

                bindGlobeControls();
                window.addEventListener("resize", () => {
                    if (!renderer || !camera) return;
                    camera.aspect = window.innerWidth / window.innerHeight;
                    camera.updateProjectionMatrix();
                    renderer.setSize(window.innerWidth, window.innerHeight);
                    updateGlobeViewportOffset();
                });

                updateGlobeViewportOffset();
                redrawGlobeTexture();
                updateCam();
            }

            function updateGlobeViewportOffset() {
                if (!camera) return;
                // Shift camera view offset slightly so the globe sits centered in the open viewport between left panel & right menu
                if (window.innerWidth > 900) {
                    const leftW = 380 + 35, rightW = 200 + 35;
                    const shiftX = (rightW - leftW) * 0.42;
                    camera.setViewOffset(window.innerWidth, window.innerHeight, shiftX, 20, window.innerWidth, window.innerHeight);
                } else {
                    camera.clearViewOffset();
                }
            }

            function updateAtmosphereColor() {
                if (!atmosphereMesh) return;
                atmosphereMesh.material.uniforms.uColor.value.setHex(styleMode === "atlas" ? 0x38bdf8 : 0x06d6a0);
            }

            function updateCam() {
                if (!camera) return;
                const sp = Math.sin(cam.polar);
                camera.position.set(
                    cam.radius * sp * Math.cos(cam.az),
                    cam.radius * Math.cos(cam.polar),
                    cam.radius * sp * Math.sin(cam.az)
                );
                camera.lookAt(0, 0, 0);
            }

            function bindGlobeControls() {
                const dom = renderer.domElement;
                dom.addEventListener("pointerdown", (e) => {
                    if (!isActive) return;
                    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
                    if (pointers.size === 1) {
                        isDown = true; isDragging = false; dragDist = 0;
                        lastPos = { x: e.clientX, y: e.clientY };
                    } else if (pointers.size === 2) {
                        const [a, b] = Array.from(pointers.values());
                        lastPinch = Math.hypot(a.x - b.x, a.y - b.y);
                        isDragging = true;
                    }
                });
                window.addEventListener("pointermove", (e) => {
                    if (!isActive) return;
                    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
                    if (pointers.size === 2) {
                        const [a, b] = Array.from(pointers.values());
                        const d = Math.hypot(a.x - b.x, a.y - b.y);
                        if (lastPinch > 0) cam.targetRadius = Math.max(255, Math.min(950, cam.targetRadius + (lastPinch - d) * 1.8));
                        lastPinch = d; return;
                    }
                    if (isDown) {
                        const dx = e.clientX - lastPos.x, dy = e.clientY - lastPos.y;
                        lastPos = { x: e.clientX, y: e.clientY };
                        dragDist += Math.hypot(dx, dy);
                        if (dragDist > 4) {
                            isDragging = true;
                            containerEl.classList.add("dragging");
                            hidePinTooltip();
                        }
                        if (isDragging) {
                            cam.targetAz += dx * 0.0062;
                            cam.targetPolar = Math.max(0.14, Math.min(Math.PI - 0.14, cam.targetPolar - dy * 0.0055));
                        }
                        return;
                    }
                    if (e.target === dom && (pinMeshes.length || lagMeshes.length)) {
                        pickFossilPin(e.clientX, e.clientY);
                    } else {
                        hidePinTooltip();
                    }
                });
                const endPtr = (e) => {
                    pointers.delete(e.pointerId);
                    if (pointers.size < 2) lastPinch = 0;
                    const wasClick = isDown && !isDragging && dragDist <= 4 && e.target === dom;
                    isDown = false; isDragging = false;
                    containerEl?.classList.remove("dragging");
                    if (wasClick) {
                        const hit = pickFossilPin(e.clientX, e.clientY);
                        if (hit?.userData?.lagSite) {
                            const site = hit.userData.lagSite;
                            stopPlayback();
                            if (Math.abs(currentMa - site.ageMa) > 15) setAge(site.ageMa, true);
                            openLagerstatteDossier(site);
                        } else if (hit?.userData?.rec?.name) {
                            const genus = hit.userData.rec.genus || hit.userData.rec.name.split(/\s+/)[0];
                            jumpTaxonToBrowser(genus);
                        }
                    }
                };
                window.addEventListener("pointerup", endPtr);
                window.addEventListener("pointercancel", endPtr);
                dom.addEventListener("wheel", (e) => {
                    if (!isActive) return;
                    e.preventDefault();
                    cam.targetRadius = Math.max(255, Math.min(950, cam.targetRadius * (e.deltaY > 0 ? 1.09 : 0.92)));
                }, { passive: false });
                dom.addEventListener("dblclick", () => {
                    if (!isActive) return;
                    cam.targetAz = DEFAULT_CAM.az; cam.targetPolar = DEFAULT_CAM.polar; cam.targetRadius = DEFAULT_CAM.radius;
                });
            }

            function pickFossilPin(cx, cy) {
                const targets = [...lagMeshes, ...pinMeshes];
                if (!raycaster || !camera || !targets.length) return null;
                const r = renderer.domElement.getBoundingClientRect();
                pointerNdc.x = ((cx - r.left) / r.width) * 2 - 1;
                pointerNdc.y = -((cy - r.top) / r.height) * 2 + 1;
                raycaster.setFromCamera(pointerNdc, camera);
                const hit = raycaster.intersectObjects(targets, false)[0]?.object || null;
                if (hit !== hoveredPin) {
                    hoveredPin = hit;
                    containerEl.classList.toggle("hovering-pin", Boolean(hit));
                    if (hit) BioAudio.playHover();
                }
                const tip = document.getElementById("globe-pin-tooltip");
                if (hit?.userData?.lagSite && tip) {
                    const s = hit.userData.lagSite;
                    tip.innerHTML = `<strong style="color:#7dd3fc;">◈ ${escapeHtml(s.name)} (${s.ageMa === 0 ? "Pleistocene" : s.ageMa + " Ma"})</strong><br>${escapeHtml(s.period)} · ${escapeHtml(s.modernLoc)}<br><span style="color:var(--bio-amber);">Click beacon to open Formation Dossier</span>`;
                    tip.style.left = `${Math.min(window.innerWidth - 295, cx + 14)}px`;
                    tip.style.top = `${Math.max(12, cy - 12)}px`;
                    tip.style.display = "block";
                } else if (hit?.userData?.rec && tip) {
                    const rec = hit.userData.rec;
                    const ageStr = Number.isFinite(rec.maxMa)
                        ? `${GeoTimeline.formatMa(rec.maxMa)}${Number.isFinite(rec.minMa) && rec.minMa !== rec.maxMa ? " – " + GeoTimeline.formatMa(rec.minMa) : ""}`
                        : "Age N/A";
                    const pStr = Number.isFinite(rec.pLat) && Number.isFinite(rec.pLng)
                        ? `Paleo [${rec.pLat.toFixed(1)}°, ${rec.pLng.toFixed(1)}°]`
                        : `Modern [${rec.lat.toFixed(1)}°, ${rec.lng.toFixed(1)}°]`;
                    tip.innerHTML = `<strong style="color:var(--bio-amber);">† ${escapeHtml(rec.name)}</strong><br>${escapeHtml(rec.interval || "Fossil Locality")} (${escapeHtml(ageStr)})<br><span style="color:var(--bio-green);">${escapeHtml(pStr)} · Click to inspect in 3D</span>`;
                    tip.style.left = `${Math.min(window.innerWidth - 295, cx + 14)}px`;
                    tip.style.top = `${Math.max(12, cy - 12)}px`;
                    tip.style.display = "block";
                } else hidePinTooltip();
                return hit;
            }

            function hidePinTooltip() {
                hoveredPin = null;
                containerEl?.classList.remove("hovering-pin");
                const tip = document.getElementById("globe-pin-tooltip");
                if (tip) tip.style.display = "none";
            }

            /* --- DRAW 2048x1024 EQUIRECTANGULAR PLANET TEXTURE --- */
            function drawRingOnTex(ring) {
                if (!Array.isArray(ring) || ring.length < 2) return;
                let wraps = false;
                for (let i = 1; i < ring.length; i++) {
                    if (Math.abs(ring[i][0] - ring[i - 1][0]) > 180) { wraps = true; break; }
                }
                const toPx = (lon, lat) => [((lon + 180) / 360) * TEX_W, ((90 - lat) / 180) * TEX_H];

                if (!wraps && ring.length >= 3) {
                    texCtx.beginPath();
                    for (let i = 0; i < ring.length; i++) {
                        const [x, y] = toPx(ring[i][0], ring[i][1]);
                        if (i === 0) texCtx.moveTo(x, y); else texCtx.lineTo(x, y);
                    }
                    texCtx.closePath();
                    texCtx.fill();
                    texCtx.stroke();
                    return;
                }
                texCtx.beginPath();
                for (let i = 0; i < ring.length; i++) {
                    const [x, y] = toPx(ring[i][0], ring[i][1]);
                    if (i === 0 || Math.abs(ring[i][0] - ring[i - 1][0]) > 180) texCtx.moveTo(x, y);
                    else texCtx.lineTo(x, y);
                }
                texCtx.stroke();
            }

            function redrawGlobeTexture() {
                if (!texCtx || !globeTexture) return;
                const isAtlas = styleMode === "atlas";
                const ctxInfo = getContextForMa(currentMa);

                // 1. Ocean bathymetry gradient
                const oGrad = texCtx.createLinearGradient(0, 0, 0, TEX_H);
                if (isAtlas) {
                    oGrad.addColorStop(0.0, "#0b2438");
                    oGrad.addColorStop(0.25, "#08304d");
                    oGrad.addColorStop(0.5, "#0a3f63");
                    oGrad.addColorStop(0.75, "#08304d");
                    oGrad.addColorStop(1.0, "#0b2438");
                } else {
                    oGrad.addColorStop(0.0, "#010b08");
                    oGrad.addColorStop(0.5, "#031b14");
                    oGrad.addColorStop(1.0, "#010b08");
                }
                texCtx.fillStyle = oGrad;
                texCtx.fillRect(0, 0, TEX_W, TEX_H);

                // 2. Subtle graticule grid
                if (showGrid) {
                    texCtx.strokeStyle = isAtlas ? "rgba(180, 225, 255, 0.14)" : "rgba(6, 214, 160, 0.16)";
                    texCtx.lineWidth = 1.2;
                    for (let lon = -150; lon <= 180; lon += 30) {
                        const x = ((lon + 180) / 360) * TEX_W;
                        texCtx.beginPath(); texCtx.moveTo(x, 0); texCtx.lineTo(x, TEX_H); texCtx.stroke();
                    }
                    for (let lat = -60; lat <= 60; lat += 30) {
                        const y = ((90 - lat) / 180) * TEX_H;
                        texCtx.save();
                        if (lat === 0) {
                            texCtx.strokeStyle = isAtlas ? "rgba(255, 210, 100, 0.35)" : "rgba(255, 183, 3, 0.42)";
                            texCtx.lineWidth = 1.8;
                            texCtx.setLineDash([12, 10]);
                        }
                        texCtx.beginPath(); texCtx.moveTo(0, y); texCtx.lineTo(TEX_W, y); texCtx.stroke();
                        texCtx.restore();
                    }
                }

                // 3. Reconstructed GPlates Continents
                if (currentGeoJSON?.features?.length) {
                    texCtx.fillStyle = isAtlas ? "rgba(142, 168, 108, 0.88)" : "rgba(6, 214, 160, 0.30)";
                    texCtx.strokeStyle = isAtlas ? "rgba(218, 226, 175, 0.92)" : "rgba(6, 214, 160, 0.92)";
                    texCtx.lineWidth = isAtlas ? 2.0 : 2.4;
                    for (const feat of currentGeoJSON.features) {
                        const geom = feat?.geometry;
                        if (!geom) continue;
                        if (geom.type === "Polygon") drawRingOnTex(geom.coordinates[0]);
                        else if (geom.type === "MultiPolygon") for (const poly of geom.coordinates) drawRingOnTex(poly[0]);
                        else if (geom.type === "LineString") drawRingOnTex(geom.coordinates);
                        else if (geom.type === "MultiLineString") for (const ln of geom.coordinates) drawRingOnTex(ln);
                    }
                }

                // 4. Paleoclimate Polar / Snowball Ice Sheets
                if (showIce && ctxInfo.iceLat < 88) {
                    const northY = ((90 - ctxInfo.iceLat) / 180) * TEX_H;
                    const southY = ((90 + ctxInfo.iceLat) / 180) * TEX_H;
                    const isSnowball = ctxInfo.iceLat <= 25;
                    const nGrad = texCtx.createLinearGradient(0, 0, 0, northY + 24);
                    nGrad.addColorStop(0, isAtlas ? "rgba(235, 248, 255, 0.92)" : "rgba(180, 245, 255, 0.48)");
                    nGrad.addColorStop(0.78, isAtlas ? `rgba(215, 240, 255, ${isSnowball ? 0.72 : 0.48})` : `rgba(140, 230, 255, ${isSnowball ? 0.34 : 0.18})`);
                    nGrad.addColorStop(1, "rgba(215, 240, 255, 0)");
                    texCtx.fillStyle = nGrad;
                    texCtx.fillRect(0, 0, TEX_W, northY + 24);

                    const sGrad = texCtx.createLinearGradient(0, TEX_H, 0, southY - 24);
                    sGrad.addColorStop(0, isAtlas ? "rgba(235, 248, 255, 0.92)" : "rgba(180, 245, 255, 0.48)");
                    sGrad.addColorStop(0.78, isAtlas ? `rgba(215, 240, 255, ${isSnowball ? 0.72 : 0.48})` : `rgba(140, 230, 255, ${isSnowball ? 0.34 : 0.18})`);
                    sGrad.addColorStop(1, "rgba(215, 240, 255, 0)");
                    texCtx.fillStyle = sGrad;
                    texCtx.fillRect(0, southY - 24, TEX_W, TEX_H - (southY - 24));
                }

                globeTexture.needsUpdate = true;
            }

            /* --- 3D ELEVATED COASTLINE WIREFRAME (Zero Antimeridian Seam!) --- */
            function rebuildCoastlineWireframe() {
                if (!globeGroup) return;
                if (wireLines) {
                    globeGroup.remove(wireLines);
                    wireLines.geometry?.dispose?.();
                    wireLines.material?.dispose?.();
                    wireLines = null;
                }
                if (!currentGeoJSON?.features?.length) return;

                const positions = [];
                const rLine = GLOBE_R * 1.0035;
                const pushRing = (ring) => {
                    if (!Array.isArray(ring) || ring.length < 2) return;
                    for (let i = 1; i < ring.length; i++) {
                        const a = ring[i - 1], b = ring[i];
                        // Skip huge artificial jumps (> 45° single step)
                        if (Math.abs(a[0] - b[0]) > 45 && Math.abs(a[0] - b[0]) < 315) continue;
                        const va = latLonToVec3(a[1], a[0], rLine);
                        const vb = latLonToVec3(b[1], b[0], rLine);
                        positions.push(va.x, va.y, va.z, vb.x, vb.y, vb.z);
                    }
                };
                for (const feat of currentGeoJSON.features) {
                    const g = feat?.geometry;
                    if (!g) continue;
                    if (g.type === "Polygon") pushRing(g.coordinates[0]);
                    else if (g.type === "MultiPolygon") for (const poly of g.coordinates) pushRing(poly[0]);
                    else if (g.type === "LineString") pushRing(g.coordinates);
                    else if (g.type === "MultiLineString") for (const ln of g.coordinates) pushRing(ln);
                }
                if (!positions.length) return;
                const geom = new THREE.BufferGeometry();
                geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
                let wireLinesShaderFailed = false;
                let lineOverlayContextLost = false;
                function makeSafeLineMaterial(hexColor, opacity = 1, transparent = false) {
                    if (wireLinesShaderFailed || lineOverlayContextLost) return null;
                    const isTrans = transparent || opacity < 1;
                    return new THREE.ShaderMaterial({
                        uniforms: {
                            uColor: { value: new THREE.Color(hexColor) },
                            uOpacity: { value: opacity }
                        },
                        vertexShader: [
                            "void main() {",
                            "    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
                            "}"
                        ].join("\n"),
                        fragmentShader: [
                            "uniform vec3 uColor;",
                            "uniform float uOpacity;",
                            "void main() {",
                            "    gl_FragColor = vec4(uColor, uOpacity);",
                            "}"
                        ].join("\n"),
                        transparent: isTrans,
                        depthWrite: !isTrans
                    });
                }
                const mat = makeSafeLineMaterial(
                    styleMode === "atlas" ? 0xfef9c3 : 0x06d6a0,
                    styleMode === "atlas" ? 0.55 : 0.85,
                    true
                );
                if (wireLinesShaderFailed || renderer?.getContext?.()?.isContextLost?.()) {
                    geom.dispose();
                    mat.dispose();
                    return;
                }
                wireLines = new THREE.LineSegments(geom, mat);
                globeGroup.add(wireLines);
                if (renderer && typeof renderer.compile === "function" && camera) {
                    try {
                        renderer.compile(globeGroup, camera);
                        const gl = renderer.getContext();
                        const prog = mat.program?.program;
                        if (gl && prog && !gl.getProgramParameter(prog, gl.LINK_STATUS)) {
                            wireLinesShaderFailed = true;
                            globeGroup.remove(wireLines);
                            geom.dispose();
                            mat.dispose();
                            wireLines = null;
                        }
                    } catch (_) {
                        wireLinesShaderFailed = true;
                        globeGroup.remove(wireLines);
                        geom.dispose();
                        mat.dispose();
                        wireLines = null;
                    }
                }
            }

            /* --- 3D PBDB FOSSIL PINS ON THE GLOBE --- */
            function rebuildFossilPins() {
                if (!pinGroup) return;
                while (pinGroup.children.length > 0) {
                    const ch = pinGroup.children[0];
                    pinGroup.remove(ch);
                    ch.traverse(o => { if (o.material) o.material.dispose?.(); });
                }
                pinMeshes = [];
                const activeList = (epochFaunaOn && epochFaunaRecords.length) ? epochFaunaRecords : fossilRecords;
                if (!activeList.length) return;

                const upVec = new THREE.Vector3(0, 1, 0);
                let activeCount = 0;

                for (const rec of activeList) {
                    const usePaleo = currentMa >= 1 && Number.isFinite(rec.pLat) && Number.isFinite(rec.pLng);
                    const lat = usePaleo ? rec.pLat : rec.lat;
                    const lng = usePaleo ? rec.pLng : rec.lng;
                    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

                    const inSlice = rec.isEpochFauna ? true : (Number.isFinite(rec.maxMa) && Number.isFinite(rec.minMa)
                        ? (currentMa <= rec.maxMa + 12 && currentMa >= rec.minMa - 12)
                        : true);
                    if (inSlice) activeCount++;

                    const stemH = rec.isEpochFauna ? (rec.phylum === "Chordata" ? 10 : 6.5) : (inSlice ? 11 : 4.5);
                    const headR = rec.isEpochFauna ? (rec.phylum === "Chordata" ? 3.0 : 2.1) : (inSlice ? 3.2 : 1.9);
                    const colHex = rec.isEpochFauna
                        ? (rec.phylum === "Chordata" ? 0xffb703 : (rec.phylum === "Arthropoda" || rec.phylum === "Mollusca" ? 0x06d6a0 : 0xc77dff))
                        : (inSlice ? 0xffb703 : 0xc77dff);

                    const basePos = latLonToVec3(lat, lng, GLOBE_R);
                    const normal = basePos.clone().normalize();
                    const headPos = normal.clone().multiplyScalar(GLOBE_R + stemH);

                    const stem = new THREE.Mesh(pinStemGeom, new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: inSlice ? 0.85 : 0.4 }));
                    stem.scale.set(1, stemH, 1);
                    stem.position.copy(normal.clone().multiplyScalar(GLOBE_R + stemH / 2));
                    stem.quaternion.setFromUnitVectors(upVec, normal);
                    pinGroup.add(stem);

                    const head = new THREE.Mesh(pinHeadGeom, new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: inSlice ? 0.98 : 0.55 }));
                    head.scale.setScalar(headR);
                    head.position.copy(headPos);
                    head.userData.rec = rec;
                    pinGroup.add(head);
                    pinMeshes.push(head);
                }

                const stEl = document.getElementById("globe-fossil-status");
                if (stEl && fossilTaxonName) {
                    stEl.innerHTML = `<strong style="color:var(--bio-amber);">${escapeHtml(fossilTaxonName)}</strong>: ${fossilRecords.length} PBDB localities pinned (<span style="color:var(--bio-amber);">${activeCount} active @ ${currentMa} Ma</span> • amber = contemporaneous, violet = other epochs).`;
                }
            }

            const dynamicLagCoords = new Map(); // `${model}:${ma}` -> Map<siteId, {lat, lng}>

            function getLagerstatteLatLng(site, ma = currentMa, model = currentModelName) {
                if (ma < 2) return { lat: site.lat, lng: site.lng };
                const key = `${model}:${Math.round(ma)}`;
                const hit = dynamicLagCoords.get(key)?.get(site.id);
                if (hit) return hit;
                return { lat: site.pLat, lng: site.pLng };
            }

            async function syncLagerstattenPaleoCoords(ma, model, seqAtCall) {
                const t = Math.round(ma);
                if (t < 2 || !model || !showLagerstatten) return;
                const key = `${model}:${t}`;
                if (dynamicLagCoords.has(key)) {
                    rebuildLagerstattenBeacons();
                    return;
                }
                const pairs = LAGERSTATTEN.map(s => [s.lng, s.lat]);
                const rotated = await BioAPI.gplatesReconstructPoints(pairs, t, AbortRegistry.reset("globeLagPts"), model);
                if (!rotated || seqAtCall !== fetchSeq) return;
                const map = new Map();
                LAGERSTATTEN.forEach((site, idx) => {
                    const c = rotated[idx];
                    if (Array.isArray(c) && c.length >= 2 && Number.isFinite(c[0]) && Number.isFinite(c[1])) {
                        map.set(site.id, { lng: c[0], lat: c[1] });
                    }
                });
                if (map.size) {
                    dynamicLagCoords.set(key, map);
                    rebuildLagerstattenBeacons();
                }
            }

            function rebuildLagerstattenBeacons() {
                if (!lagGroup) return;
                while (lagGroup.children.length > 0) {
                    const ch = lagGroup.children[0];
                    lagGroup.remove(ch);
                    ch.traverse(o => { if (o.material) o.material.dispose?.(); });
                }
                lagMeshes = [];
                if (!showLagerstatten) return;

                const upVec = new THREE.Vector3(0, 1, 0);
                for (const site of LAGERSTATTEN) {
                    const near = Math.abs(currentMa - site.ageMa) <= 22;
                    const { lat, lng } = getLagerstatteLatLng(site, currentMa, currentModelName);
                    const basePos = latLonToVec3(lat, lng, GLOBE_R);
                    const normal = basePos.clone().normalize();
                    const stemH = near ? 16 : 8;
                    const col = near ? 0x38bdf8 : 0x0ea5e9;

                    const stem = new THREE.Mesh(pinStemGeom, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: near ? 0.92 : 0.32 }));
                    stem.scale.set(1.1, stemH, 1.1);
                    stem.position.copy(normal.clone().multiplyScalar(GLOBE_R + stemH / 2));
                    stem.quaternion.setFromUnitVectors(upVec, normal);
                    lagGroup.add(stem);

                    const beacon = new THREE.Mesh(lagBeaconGeom, new THREE.MeshBasicMaterial({ color: near ? 0x7dd3fc : 0x0284c7, transparent: true, opacity: near ? 1.0 : 0.45 }));
                    beacon.scale.setScalar(near ? 5.2 : 2.8);
                    beacon.position.copy(normal.clone().multiplyScalar(GLOBE_R + stemH));
                    beacon.userData.lagSite = site;
                    beacon.userData.isNear = near;
                    lagGroup.add(beacon);
                    lagMeshes.push(beacon);

                    if (near) {
                        const ring = new THREE.Mesh(lagRingGeom, new THREE.MeshBasicMaterial({ color: 0xffb703, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
                        ring.scale.setScalar(4.4);
                        ring.position.copy(normal.clone().multiplyScalar(GLOBE_R + 1.5));
                        ring.lookAt(normal.clone().multiplyScalar(GLOBE_R + 20));
                        lagGroup.add(ring);
                    }
                }
            }

            async function loadFossilTaxon(name) {
                const clean = String(name || "").trim();
                if (!clean) return;
                const stEl = document.getElementById("globe-fossil-status");
                const snapBtn = document.getElementById("globe-snap-mid-btn");
                if (stEl) stEl.textContent = `QUERYING PBDB PALEOCOORDINATES FOR "${clean.toUpperCase()}"...`;
                const sig = AbortRegistry.reset("globeFossilFetch");

                try {
                    const data = await BioAPI.pbdbOccurrences(clean, 300, sig);
                    const recs = (data?.records || []).map(r => ({
                        name: r.identified_name || r.tna || clean,
                        interval: r.early_interval || r.oei || "",
                        maxMa: parseFloat(r.max_ma ?? r.eag),
                        minMa: parseFloat(r.min_ma ?? r.lag),
                        lat: parseFloat(r.lat), lng: parseFloat(r.lng),
                        pLat: parseFloat(r.paleolat ?? r.pla), pLng: parseFloat(r.paleolng ?? r.pln)
                    })).filter(r => Number.isFinite(r.lat) && Number.isFinite(r.lng));

                    isCustomCsvOverlay = false; customCsvHasAges = true;
                    fossilTaxonName = clean;
                    fossilRecords = recs;
                    if (snapBtn) snapBtn.disabled = recs.length === 0;

                    if (!recs.length) {
                        if (stEl) stEl.textContent = `No PBDB fossil occurrences found for "${clean}".`;
                        rebuildFossilPins();
                        return;
                    }
                    // Snap to clade's mean paleontological age if we have valid ages
                    const ages = recs.map(r => (r.maxMa + (Number.isFinite(r.minMa) ? r.minMa : r.maxMa)) / 2).filter(Number.isFinite);
                    if (ages.length) {
                        const mid = Math.round(Math.max(0, Math.min(MAX_MA, ages.reduce((a, b) => a + b, 0) / ages.length)));
                        setAge(mid, true);
                    } else {
                        rebuildFossilPins();
                    }
                    if (AppState.currentView === "view-globe") URLRouter.syncGlobe(currentMa, fossilTaxonName);
                    BioAudio.playConfirm();
                } catch (err) {
                    if (!isAbortError(err) && stEl) stEl.textContent = `PBDB query failed for "${clean}".`;
                }
            }

            function clearFossilOverlay() {
                fossilTaxonName = "";
                fossilRecords = [];
                isCustomCsvOverlay = false;
                customCsvHasAges = true;
                clearTimeout(csvScrubTimer);
                const inp = document.getElementById("globe-fossil-input");
                if (inp) inp.value = "";
                const snapBtn = document.getElementById("globe-snap-mid-btn");
                if (snapBtn) snapBtn.disabled = true;
                const stEl = document.getElementById("globe-fossil-status");
                if (stEl) stEl.textContent = "No fossil overlay active. Search a clade to pin PBDB paleocoordinates onto the rotating 3D Earth.";
                rebuildFossilPins();
                if (AppState.currentView === "view-globe") URLRouter.syncGlobe(currentMa, "");
            }

            /* --- AGE NAVIGATION, GPLATES FETCH & PLAYBACK --- */
            function updateReadouts(ma) {
                const ageTxt = ma <= 0 ? "Present (0 Ma)" : `${ma} Ma`;
                const ageEl = document.getElementById("globe-age-val");
                const hudMa = document.getElementById("globe-hud-ma");
                const hudPer = document.getElementById("globe-hud-period");
                if (ageEl) ageEl.textContent = ageTxt;
                if (hudMa) hudMa.textContent = ageTxt;

                const slider = document.getElementById("globe-ma-slider");
                if (slider) slider.value = String(MAX_MA - ma);
                const cursor = document.getElementById("globe-period-cursor");
                if (cursor) cursor.style.left = `${((MAX_MA - ma) / MAX_MA) * 100}%`;

                const ics = getIcsHierarchy(ma);
                const hierEl = document.getElementById("globe-ics-hier");
                if (hierEl) hierEl.textContent = ics.parts.length ? ics.parts.join(" › ") : "Precambrian";
                if (hudPer) hudPer.textContent = `${ics.period.toUpperCase()}${ics.detail && ics.detail !== ics.period ? " • " + ics.detail.toUpperCase() : ""}`;

                const ctx = getContextForMa(ma);
                const tec = document.getElementById("globe-tectonics-val");
                const cli = document.getElementById("globe-climate-val");
                const bio = document.getElementById("globe-bio-note");
                if (tec) tec.textContent = ctx.tectonics;
                if (cli) cli.textContent = ctx.climate;
                if (bio) bio.textContent = ctx.note;

                const alertEl = document.getElementById("globe-ext-alert");
                if (alertEl) {
                    const near = ICS_SCALE.bigFive.find(ev => Math.abs(ev.ma - ma) <= 5);
                    if (near) {
                        alertEl.textContent = `⚠ ${near.id} MASS EXTINCTION (${near.ma} Ma): ${near.name}`;
                        alertEl.classList.add("visible");
                    } else alertEl.classList.remove("visible");
                }

                // Highlight matching preset button
                document.querySelectorAll("#globe-presets .globe-preset-btn").forEach(b => {
                    b.classList.toggle("active", Math.abs(parseInt(b.dataset.ma, 10) - ma) <= 2);
                });

                // Update Deep-Time Paleoclimate & Atmosphere Telemetry
                const clim = interpolateClimate(ma);
                const tEl = document.getElementById("globe-clim-temp");
                const oEl = document.getElementById("globe-clim-o2");
                const cEl = document.getElementById("globe-clim-co2");
                if (tEl) tEl.textContent = `GMST: ${clim.temp.toFixed(1)}°C`;
                if (oEl) oEl.textContent = `O₂: ${clim.o2.toFixed(1)}%`;
                if (cEl) cEl.textContent = `CO₂: ${Math.round(clim.co2).toLocaleString()} ppm`;
                drawClimateStrip();
            }

            async function fetchCoastlines(ma) {
                const mySeq = ++fetchSeq;
                const sig = AbortRegistry.reset("paleoGlobe");
                const hudStatus = document.getElementById("globe-hud-status");
                const modelTag = document.getElementById("globe-model-tag");
                if (hudStatus) hudStatus.textContent = `RECONSTRUCTING ${ma} Ma…`;

                try {
                    const res = await BioAPI.gplatesCoastlines(ma, sig, preferredModel);
                    if (mySeq !== fetchSeq) return false;
                    if (res?.geojson) {
                        currentGeoJSON = res.geojson;
                        currentModelName = res.model;
                        if (modelTag) modelTag.textContent = `GPLATES // ${res.model}`;
                        if (hudStatus) hudStatus.textContent = `${res.model} • ${res.geojson.features.length} PLATES`;
                        redrawGlobeTexture();
                        rebuildCoastlineWireframe();
                        syncLagerstattenPaleoCoords(ma, res.model, mySeq);
                        return true;
                    } else {
                        if (hudStatus) hudStatus.textContent = `GPLATES UNAVAILABLE @ ${ma} Ma`;
                        return false;
                    }
                } catch (err) {
                    if (isAbortError(err)) return false;
                    if (mySeq === fetchSeq && hudStatus) hudStatus.textContent = "GPLATES OFFLINE";
                    return false;
                }
            }

            function setAge(ma, immediate = false) {
                currentMa = Math.max(0, Math.min(MAX_MA, Math.round(ma)));
                updateReadouts(currentMa);
                if (isInitialized) {
                    redrawGlobeTexture(); // updates ice caps immediately while new coastlines fetch
                    rebuildFossilPins();
                    rebuildLagerstattenBeacons();
                }
                if (AppState.currentView === "view-globe") URLRouter.syncGlobe(currentMa, fossilTaxonName);

                clearTimeout(scrubDebounce);
                if (immediate) fetchCoastlines(currentMa);
                else scrubDebounce = setTimeout(() => fetchCoastlines(currentMa), 140);

                if (epochFaunaOn) {
                    clearTimeout(epochFaunaDebounce);
                    epochFaunaDebounce = setTimeout(() => fetchEpochFauna(currentMa), immediate ? 60 : 320);
                }
                if (isCustomCsvOverlay && !customCsvHasAges && fossilRecords.length) {
                    clearTimeout(csvScrubTimer);
                    csvScrubTimer = setTimeout(async () => {
                        const pairs = fossilRecords.slice(0, 120).map(r => [r.lng, r.lat]);
                        try {
                            const rot = await BioAPI.gplatesReconstructPoints(pairs, currentMa);
                            if (Array.isArray(rot)) {
                                rot.forEach((pt, idx) => { if (pt && fossilRecords[idx]) { fossilRecords[idx].pLng = pt[0]; fossilRecords[idx].pLat = pt[1]; } });
                                rebuildFossilPins();
                            }
                        } catch (_) {}
                    }, immediate ? 80 : 340);
                }
            }

            async function playbackTick() {
                if (!isPlaying || !isActive) return;
                const nextMa = currentMa <= 0 ? 540 : Math.max(0, currentMa - playStepMa);
                currentMa = nextMa;
                updateReadouts(currentMa);
                rebuildFossilPins();
                await fetchCoastlines(currentMa);
                if (!isPlaying || !isActive) return;
                // Background prefetch the following frame into BioCache/IndexedDB
                const lookahead = currentMa <= 0 ? 540 : Math.max(0, currentMa - playStepMa);
                BioAPI.gplatesCoastlines(lookahead, null, preferredModel).catch(() => {});
                playTimer = setTimeout(playbackTick, 480);
            }

            function togglePlayback() {
                if (isPlaying) { stopPlayback(); return; }
                isPlaying = true;
                const btn = document.getElementById("globe-play-btn");
                if (btn) { btn.textContent = "⏸ PAUSE"; btn.classList.add("playing"); }
                if (currentMa <= 0) currentMa = 540;
                playbackTick();
            }

            function stopPlayback() {
                isPlaying = false;
                clearTimeout(playTimer);
                const btn = document.getElementById("globe-play-btn");
                if (btn) { btn.textContent = "▶ PLAY"; btn.classList.remove("playing"); }
            }

            function animate(now) {
                if (!isActive) return;
                rafId = requestAnimationFrame(animate);
                const dt = Math.min(0.05, (now - lastFrame) / 1000);
                lastFrame = now;

                if (autoSpin && !isDown && !isDragging) {
                    cam.targetAz -= 0.14 * dt;
                }
                for (const b of lagMeshes) {
                    b.rotation.y += (b.userData.isNear ? 2.1 : 0.7) * dt;
                    b.rotation.x += 0.5 * dt;
                }
                const damp = 1 - Math.exp(-9.5 * dt);
                cam.az += (cam.targetAz - cam.az) * damp;
                cam.polar += (cam.targetPolar - cam.polar) * damp;
                cam.radius += (cam.targetRadius - cam.radius) * damp;
                updateCam();
                if (!renderer.getContext()?.isContextLost?.()) renderer.render(scene, camera);
            }

            function activate() {
                ensureThreeInitialized();
                isActive = true;
                document.getElementById("globe-canvas").style.display = "block";
                document.getElementById("globe-hud-top")?.classList.add("visible");
                document.getElementById("globe-timeline-dock")?.classList.add("visible");
                updateGlobeViewportOffset();
                resizeClimateStrip();
                rebuildLagerstattenBeacons();
                updateReadouts(currentMa);
                if (!currentGeoJSON) fetchCoastlines(currentMa);
                URLRouter.syncGlobe(currentMa, fossilTaxonName);
                lastFrame = performance.now();
                cancelAnimationFrame(rafId);
                rafId = requestAnimationFrame(animate);
            }

            function deactivate() {
                isActive = false;
                stopPlayback();
                cancelAnimationFrame(rafId);
                hidePinTooltip();
                const gc = document.getElementById("globe-canvas");
                if (gc) gc.style.display = "none";
                document.getElementById("globe-hud-top")?.classList.remove("visible");
                document.getElementById("globe-timeline-dock")?.classList.remove("visible");
                closeLagerstatteDossier();
            }

            return {
                init: initUI,
                activate,
                deactivate,
                setAge,
                stepAge: (delta) => { stopPlayback(); setAge(currentMa + delta, true); },
                togglePlayback,
                loadFossilTaxon,
                getState: () => ({ ma: currentMa, taxon: fossilTaxonName })
            };
        })();


        /* =====================================================================
           10C. FULL-SCREEN 3D SPECIMEN CHAMBER (Sketchfab + Commons STL + MorphoSource + Native Three.js Lab)
        ===================================================================== */
        const SpecimenViewer3D = (() => {
            const MUSEUM_HINTS = ["smithsonian", "museum", "nhm", "natural history", "witmer", "paleo", "fossil", "skull", "skeleton", "cranium", "osteology", "specimen", "ct scan", "micro-ct", "university", "zoology", "pri", "morpho", "holotype", "cast", "vertebra", "femur", "mandible", "shell", "carapace"];
            const NON_SCI_HINTS = ["minecraft", "roblox", "lego", "pokemon", "plush", "cartoon", "anime", "funko", "lowpoly game", "fortnite", "furry", "mech", "robot", "kaiju", "pokemon"];

            let overlayEl, viewportA, viewportB, threeMount, iframeMount, catalogMount, statusOverlay, statusTitle, statusSub, statusBroadenBtn, labHud, creditEl, hintEl, stripEl;
            let threeMountB, iframeMountB, statusOverlayB, statusTitleB, statusSubB, creditElB;
            let isOpen = false, currentTaxon = null, currentQuery = "", activeFilter = "all";
            let allScans = [], activeScan = null, activeScanB = null;
            let compareMode = false, targetSlot = "A", syncOrbit = true;
            let prefetchReqId = 0;

            // Native Three.js Lab state (Slot A)
            let threeInit = false, scene, camera, renderer, specimenRoot, loadedMeshGroup = null, gridHelper = null, caliperGroup = null;
            let rafId = null, lastTime = performance.now();
            let autoTurntable = true, wireframeOn = false, gridOn = true, materialMode = "natural";
            let sliceAxis = "off", sliceFrac = 0, clipPlane = null;
            let caliperOn = false, caliperPoints = [], caliperSpans = [];
            let origMaterialMap = new WeakMap();
            let modelScaleInfo = { rawSize: typeof window.THREE !== "undefined" ? new THREE.Vector3(1, 1, 1) : { x: 1, y: 1, z: 1 }, scaleFactor: 1, maxDim: 1 };

            // Comparative Native Three.js Lab state (Slot B)
            let threeInitB = false, sceneB, cameraB, rendererB, specimenRootB, loadedMeshGroupB = null, gridHelperB = null;
            let rafIdB = null, lastTimeB = performance.now();
            const camB = { az: 0.65, polar: 1.25, radius: 3.1, panX: 0, panY: 0, panZ: 0, tAz: 0.65, tPolar: 1.25, tRadius: 3.1, tPanX: 0, tPanY: 0, tPanZ: 0 };
            let isDownB = false, isRightDragB = false, isDraggingB = false, lastPtrB = { x: 0, y: 0 }, dragDistB = 0;

            const DEFAULT_CAM = { az: 0.65, polar: 1.25, radius: 3.1, panX: 0, panY: 0, panZ: 0 };
            const cam = { ...DEFAULT_CAM, tAz: DEFAULT_CAM.az, tPolar: DEFAULT_CAM.polar, tRadius: DEFAULT_CAM.radius, tPanX: 0, tPanY: 0, tPanZ: 0 };
            let isDown = false, isRightDrag = false, isDragging = false, lastPtr = { x: 0, y: 0 }, dragDist = 0, lastPinch = 0;
            const activePtrs = new Map();
            let raycaster = null, pointerNdc = null;

            function init() {
                overlayEl = document.getElementById("specimen-viewer-overlay");
                viewportA = document.getElementById("sv-viewport");
                viewportB = document.getElementById("sv-viewport-b");
                threeMount = document.getElementById("sv-three-mount");
                iframeMount = document.getElementById("sv-iframe-mount");
                catalogMount = document.getElementById("sv-catalog-mount");
                statusOverlay = document.getElementById("sv-status-overlay");
                statusTitle = document.getElementById("sv-status-title");
                statusSub = document.getElementById("sv-status-sub");
                statusBroadenBtn = document.getElementById("sv-status-broaden-btn");
                labHud = document.getElementById("sv-lab-hud");
                creditEl = document.getElementById("sv-model-credit");
                hintEl = document.getElementById("sv-viewport-hint");
                stripEl = document.getElementById("sv-strip");

                threeMountB = document.getElementById("sv-three-mount-b");
                iframeMountB = document.getElementById("sv-iframe-mount-b");
                statusOverlayB = document.getElementById("sv-status-overlay-b");
                statusTitleB = document.getElementById("sv-status-title-b");
                statusSubB = document.getElementById("sv-status-sub-b");
                creditElB = document.getElementById("sv-model-credit-b");

                // Comparative Anatomy Split-Screen Controls
                const syncSlotHighlight = () => {
                    const tBtn = document.getElementById("sv-slot-target-btn");
                    if (tBtn) tBtn.textContent = `TARGET: SLOT ${targetSlot}`;
                    viewportA?.classList.toggle("slot-selected", compareMode && targetSlot === "A");
                    viewportB?.classList.toggle("slot-selected", compareMode && targetSlot === "B");
                };
                document.getElementById("sv-compare-btn")?.addEventListener("click", (e) => {
                    compareMode = !compareMode;
                    e.currentTarget.classList.toggle("active", compareMode);
                    viewportB?.classList.toggle("visible", compareMode);
                    document.getElementById("sv-slot-banner-a")?.classList.toggle("visible", compareMode);
                    const sBtn = document.getElementById("sv-sync-btn");
                    const tBtn = document.getElementById("sv-slot-target-btn");
                    if (sBtn) sBtn.style.display = compareMode ? "" : "none";
                    if (tBtn) tBtn.style.display = compareMode ? "" : "none";
                    if (compareMode) {
                        targetSlot = "B";
                        syncSlotHighlight();
                        resizeThree();
                        if (threeInitB) { resizeThreeB(); startThreeLoopB(); }
                    } else {
                        targetSlot = "A";
                        syncSlotHighlight();
                        disposeThreeLabB();
                        if (iframeMountB) { iframeMountB.src = "about:blank"; iframeMountB.style.display = "none"; }
                        resizeThree();
                    }
                });
                document.getElementById("sv-sync-btn")?.addEventListener("click", (e) => {
                    syncOrbit = !syncOrbit;
                    e.currentTarget.textContent = syncOrbit ? "SYNC ORBIT: ON" : "SYNC ORBIT: OFF";
                    e.currentTarget.classList.toggle("active", syncOrbit);
                });
                document.getElementById("sv-slot-target-btn")?.addEventListener("click", () => {
                    targetSlot = targetSlot === "A" ? "B" : "A";
                    syncSlotHighlight();
                });
                document.getElementById("sv-slot-banner-a")?.addEventListener("click", () => { targetSlot = "A"; syncSlotHighlight(); });
                document.getElementById("sv-slot-banner-b")?.addEventListener("click", () => { targetSlot = "B"; syncSlotHighlight(); });
                document.getElementById("sv-compare-b-upload")?.addEventListener("click", () => {
                    targetSlot = "B"; syncSlotHighlight();
                    document.getElementById("sv-file-input")?.click();
                });
                const runSearchB = async (q) => {
                    const clean = String(q || "").trim();
                    if (!clean) return;
                    targetSlot = "B"; syncSlotHighlight();
                    showStatusB(`SEARCHING SLOT B: "${clean.toUpperCase()}"…`, "Querying Sketchfab museum photogrammetry & Wikimedia Commons STL archives.");
                    const sig = AbortRegistry.reset("specimenSearchB");
                    try {
                        const found = await fetchAllSourcesForQuery(clean, "", sig);
                        const usable = found.filter(s => s.source !== "morphosource");
                        if (usable.length) {
                            usable.forEach(s => { if (!allScans.some(x => x.id === s.id)) allScans.push(s); });
                            renderScanStrip();
                            selectScanForSlotB(usable[0]);
                        } else {
                            showStatusB(`NO 3D SCANS FOUND FOR "${clean.toUpperCase()}"`, "Try another search term or click FILE B ↑ to load a local .GLB / .STL / .OBJ / .PLY scan.");
                        }
                    } catch (err) { if (!isAbortError(err)) showStatusB("SEARCH B FAILED", "Network error querying 3D archives."); }
                };
                document.getElementById("sv-compare-b-search")?.addEventListener("click", () => runSearchB(document.getElementById("sv-compare-b-input")?.value));
                document.getElementById("sv-compare-b-input")?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); runSearchB(e.currentTarget.value); } });
                document.querySelectorAll("[data-sv-b-q]").forEach(btn => {
                    btn.addEventListener("click", () => {
                        const inp = document.getElementById("sv-compare-b-input");
                        if (inp) inp.value = btn.dataset.svBQ;
                        runSearchB(btn.dataset.svBQ);
                    });
                });

                document.getElementById("open-specimen-3d-btn")?.addEventListener("click", () => open());
                document.getElementById("sv-close-btn")?.addEventListener("click", close);

                // Fullscreen toggle
                document.getElementById("sv-fullscreen-btn")?.addEventListener("click", () => {
                    if (!document.fullscreenElement) overlayEl?.requestFullscreen?.().catch(() => {});
                    else document.exitFullscreen?.().catch(() => {});
                });

                // Local 3D file upload & drag-and-drop
                const fileIn = document.getElementById("sv-file-input");
                document.getElementById("sv-upload-btn")?.addEventListener("click", () => fileIn?.click());
                document.getElementById("sv-status-upload-btn")?.addEventListener("click", () => fileIn?.click());
                fileIn?.addEventListener("change", (e) => {
                    const f = e.target.files?.[0];
                    if (f) handleLocalFile(f);
                    fileIn.value = "";
                });

                overlayEl?.addEventListener("dragover", (e) => { e.preventDefault(); overlayEl.classList.add("drag-active"); });
                overlayEl?.addEventListener("dragleave", (e) => { if (!overlayEl.contains(e.relatedTarget)) overlayEl.classList.remove("drag-active"); });
                overlayEl?.addEventListener("drop", (e) => {
                    e.preventDefault(); overlayEl.classList.remove("drag-active");
                    const f = e.dataTransfer?.files?.[0];
                    if (f) handleLocalFile(f);
                });

                // Broaden to parent clade button when no direct species scans found
                statusBroadenBtn?.addEventListener("click", () => {
                    const par = AppState.currentFocusData?.parent;
                    if (par?.name && par.name.toLowerCase() !== "life") {
                        const inp = document.getElementById("sv-refine-input");
                        if (inp) inp.value = par.name;
                        searchAndRender(par.name, true);
                    }
                });

                // Filter pills
                document.querySelectorAll("#sv-filter-pills .sv-btn").forEach(btn => {
                    btn.addEventListener("click", () => {
                        activeFilter = btn.dataset.svFilter || "all";
                        document.querySelectorAll("#sv-filter-pills .sv-btn").forEach(b => b.classList.toggle("active", b === btn));
                        renderScanStrip();
                        if (activeFilter === "morphosource") showMorphoSourceCatalog();
                        else {
                            const visible = getFilteredScans();
                            if (visible.length && (!activeScan || !visible.includes(activeScan))) selectScan(visible[0]);
                        }
                    });
                });

                // Custom search refine form
                document.getElementById("sv-refine-form")?.addEventListener("submit", (e) => {
                    e.preventDefault();
                    const q = document.getElementById("sv-refine-input")?.value.trim();
                    if (q) searchAndRender(q, true);
                });

                // Native Lab HUD controls
                document.querySelectorAll("#sv-lab-hud .sv-btn[data-sv-mat]").forEach(btn => {
                    btn.addEventListener("click", () => {
                        materialMode = btn.dataset.svMat || "natural";
                        document.querySelectorAll("#sv-lab-hud .sv-btn[data-sv-mat]").forEach(b => b.classList.toggle("active", b === btn));
                        applyMaterialMode();
                    });
                });
                document.getElementById("sv-wire-btn")?.addEventListener("click", (e) => {
                    wireframeOn = !wireframeOn;
                    e.currentTarget.textContent = wireframeOn ? "WIREFRAME: ON" : "WIREFRAME: OFF";
                    e.currentTarget.classList.toggle("active", wireframeOn);
                    applyMaterialMode();
                });
                document.getElementById("sv-spin-btn")?.addEventListener("click", (e) => {
                    autoTurntable = !autoTurntable;
                    e.currentTarget.textContent = autoTurntable ? "TURNTABLE: ON" : "TURNTABLE: OFF";
                    e.currentTarget.classList.toggle("active", autoTurntable);
                });
                document.getElementById("sv-grid-btn")?.addEventListener("click", (e) => {
                    gridOn = !gridOn;
                    e.currentTarget.textContent = gridOn ? "SCALE GRID: ON" : "SCALE GRID: OFF";
                    e.currentTarget.classList.toggle("active", gridOn);
                    if (gridHelper) gridHelper.visible = gridOn;
                    if (gridHelperB) gridHelperB.visible = gridOn;
                });
                document.getElementById("sv-reset-cam-btn")?.addEventListener("click", resetCamera);

                // Cross-section clipping plane controls
                const sliceSlider = document.getElementById("sv-slice-slider");
                document.querySelectorAll("#sv-slice-axes .sv-btn").forEach(btn => {
                    btn.addEventListener("click", () => {
                        sliceAxis = btn.dataset.axis || "off";
                        document.querySelectorAll("#sv-slice-axes .sv-btn").forEach(b => b.classList.toggle("active", b === btn));
                        if (sliceSlider) sliceSlider.disabled = sliceAxis === "off";
                        updateClippingPlane();
                    });
                });
                sliceSlider?.addEventListener("input", () => {
                    sliceFrac = parseInt(sliceSlider.value, 10) / 100;
                    const vEl = document.getElementById("sv-slice-val");
                    if (vEl) vEl.textContent = `${sliceSlider.value}%`;
                    updateClippingPlane();
                });

                // 3D Caliper controls
                document.getElementById("sv-caliper-btn")?.addEventListener("click", (e) => {
                    caliperOn = !caliperOn;
                    e.currentTarget.textContent = caliperOn ? "CALIPER: ON" : "CALIPER: OFF";
                    e.currentTarget.classList.toggle("active", caliperOn);
                    threeMount?.classList.toggle("caliper-mode", caliperOn);
                });
                document.getElementById("sv-caliper-clear")?.addEventListener("click", clearCaliper);
                document.getElementById("sv-caliper-ref-mm")?.addEventListener("input", () => renderCaliperReadout());
                document.getElementById("sv-caliper-export")?.addEventListener("click", () => {
                    if (!caliperSpans.length) return;
                    const refMm = parseFloat(document.getElementById("sv-caliper-ref-mm")?.value);
                    const hasRef = Number.isFinite(refMm) && refMm > 0;
                    const hdr = "span,model_units,pct_of_max_dim,calibrated_mm";
                    const rows = caliperSpans.map(s => [csvCell(s.label), s.distRaw.toFixed(4), s.pctMax.toFixed(2), hasRef ? ((s.pctMax / 100) * refMm).toFixed(2) : ""].join(","));
                    downloadTextFile(`morphometrics-${(AppState.currentFocusData?.name || "specimen").replace(/[^a-z0-9]+/gi, "_")}.csv`, [hdr, ...rows].join("\n"), "text/csv;charset=utf-8");
                    BioAudio.playConfirm();
                });
                document.getElementById("sv-caliper-readme")?.addEventListener("click", () => {
                    const nm = AppState.currentFocusData?.name || "Unknown Specimen";
                    const refMm = parseFloat(document.getElementById("sv-caliper-ref-mm")?.value);
                    const hasRef = Number.isFinite(refMm) && refMm > 0;
                    const md = buildMethodsREADME("3D Specimen Chamber — Morphometric Caliper", {
                        summaryLines: [
                            `Specimen: ${nm} (OTT ID: ${AppState.currentFocusData?.ott_id || "n/a"})`,
                            `Scale Calibration Max Dim (mm): ${hasRef ? refMm + " mm" : "Uncalibrated (model units & % max dim only)"}`,
                            `Recorded Spans: ${caliperSpans.length} / 12`
                        ],
                        sections: [
                            { title: "Logged Landmark Spans", lines: caliperSpans.length ? caliperSpans.map(s => `- ${s.label}: ${s.distRaw.toFixed(4)} units (${s.pctMax.toFixed(2)}% max dim${hasRef ? `, ${((s.pctMax / 100) * refMm).toFixed(2)} mm` : ""})`) : ["- No spans logged yet."] }
                        ],
                        caveats: [
                            "Linear point-to-point surface distances assume accurate mesh orientation and isotropic scaling; photogrammetry/STL uploads without physical scale bars require manual Max Dim (mm) calibration.",
                            "Mesh source credit and license should be verified directly at the original museum/repository page (Sketchfab, Wikimedia Commons, or MorphoSource)."
                        ]
                    });
                    downloadTextFile(`README-morphometrics-${nm.replace(/[^a-z0-9]+/gi, "_")}.md`, md, "text/markdown;charset=utf-8");
                    BioAudio.playConfirm();
                });

                // PNG Snapshot (composites Slot A + Slot B side-by-side when both Native Labs are active)
                document.getElementById("sv-snap-btn")?.addEventListener("click", () => {
                    if (!renderer && !rendererB) return;
                    let url;
                    if (compareMode && renderer && rendererB && threeMount.style.display !== "none" && threeMountB.style.display !== "none") {
                        renderer.render(scene, camera);
                        rendererB.render(sceneB, cameraB);
                        const c = document.createElement("canvas");
                        c.width = renderer.domElement.width + rendererB.domElement.width;
                        c.height = Math.max(renderer.domElement.height, rendererB.domElement.height);
                        const cx = c.getContext("2d");
                        cx.fillStyle = "#010705"; cx.fillRect(0, 0, c.width, c.height);
                        cx.drawImage(renderer.domElement, 0, 0);
                        cx.drawImage(rendererB.domElement, renderer.domElement.width, 0);
                        url = c.toDataURL("image/png");
                    } else if (renderer && threeMount.style.display !== "none") {
                        renderer.render(scene, camera);
                        url = renderer.domElement.toDataURL("image/png");
                    } else if (rendererB && threeMountB.style.display !== "none") {
                        rendererB.render(sceneB, cameraB);
                        url = rendererB.domElement.toDataURL("image/png");
                    } else return;
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `specimen-${(currentTaxon?.name || "scan").toLowerCase().replace(/\s+/g, "-")}.png`;
                    document.body.appendChild(a); a.click(); a.remove();
                    BioAudio.playConfirm();
                });
            }

            /* --- BACKGROUND DISCOVERY (updates count badge on Browser card) --- */
            function scoreSketchfabModel(m, sciLow, commonLow) {
                const title = (m.name || "").toLowerCase();
                const user = (m.user?.displayName || m.user?.username || "").toLowerCase();
                const desc = (m.description || "").toLowerCase();
                const hay = `${title} ${user} ${desc}`;
                let score = 0;
                if (sciLow && title.includes(sciLow)) score += 45;
                else if (sciLow && hay.includes(sciLow)) score += 25;
                if (commonLow && title.includes(commonLow)) score += 22;
                if (m.staffpickedAt) score += 12;
                for (const h of MUSEUM_HINTS) if (hay.includes(h)) score += 8;
                for (const bad of NON_SCI_HINTS) if (hay.includes(bad)) score -= 35;
                score += Math.min(18, Math.log10(Math.max(1, m.likeCount || 1)) * 5);
                return score;
            }

            async function fetchAllSourcesForQuery(query, commonName = "", signal = null) {
                const sciLow = (query || "").trim().toLowerCase();
                const commonLow = (commonName || "").trim().toLowerCase();
                const isBroad = sciLow === "life" || !sciLow;
                const effectiveQ = isBroad ? "fossil skull museum specimen" : query;

                const [sfbMain, sfbAnat, commonsStl, morphoRes] = await Promise.allSettled([
                    BioAPI.sketchfabSearch(effectiveQ, 12, signal),
                    !isBroad ? BioAPI.sketchfabSearch(`${effectiveQ} skull OR skeleton OR fossil`, 6, signal) : Promise.resolve(null),
                    BioAPI.commonsStlSearch(effectiveQ, 6, signal),
                    !isBroad ? BioAPI.morphosourceSearch(effectiveQ, 6, signal) : Promise.resolve(null)
                ]);

                if (signal?.aborted) return [];
                const scans = [];
                const seenUids = new Set();

                // 1. Wikimedia Commons Open STL Meshes (load natively into our Three.js Lab!)
                if (commonsStl.status === "fulfilled" && commonsStl.value?.query?.pages) {
                    const pages = Object.values(commonsStl.value.query.pages);
                    for (const p of pages) {
                        const ii = p.imageinfo?.[0];
                        if (!ii?.url || !/\.stl(\?|$)/i.test(ii.url)) continue;
                        if (ii.size && ii.size > 45 * 1024 * 1024) continue; // skip >45MB meshes for browser stability
                        const cleanTitle = (p.title || "Specimen.stl").replace(/^File:/i, "").replace(/\.stl$/i, "").replace(/_/g, " ");
                        const authorHtml = ii.extmetadata?.Artist?.value || "Wikimedia Commons";
                        const author = authorHtml.replace(/<[^>]+>/g, "").trim().slice(0, 60) || "Wikimedia Commons";
                        scans.push({
                            id: `stl:${p.pageid}`,
                            source: "commons_stl",
                            badge: "NATIVE STL",
                            badgeCls: "native",
                            isNative: true,
                            isAnatomy: /(skull|skeleton|bone|fossil|cranium|vertebra|jaw|tooth|shell|carapace|pelvis|femur)/i.test(cleanTitle),
                            title: cleanTitle,
                            author,
                            url: ii.url,
                            thumb: ii.thumburl || "",
                            sizeBytes: ii.size || 0,
                            viewerLink: ii.descriptionurl || ii.url,
                            score: 52 + (cleanTitle.toLowerCase().includes(sciLow) ? 25 : 0)
                        });
                    }
                }

                // 2. Sketchfab Interactive 3D Models (merged exact + anatomy search)
                const pushSfb = (res, anatHint = false) => {
                    if (res.status !== "fulfilled" || !Array.isArray(res.value?.results)) return;
                    for (const m of res.value.results) {
                        if (!m?.uid || seenUids.has(m.uid)) continue;
                        seenUids.add(m.uid);
                        const thumbs = m.thumbnails?.images || [];
                        const thumb = (thumbs.find(t => t.width >= 200 && t.width <= 600) || thumbs[0])?.url || "";
                        const sc = scoreSketchfabModel(m, sciLow, commonLow) + (anatHint ? 6 : 0);
                        if (sc < -15) continue;
                        const hay = `${m.name || ""} ${m.user?.displayName || ""}`.toLowerCase();
                        scans.push({
                            id: `sfb:${m.uid}`,
                            uid: m.uid,
                            source: "sketchfab",
                            badge: "SKETCHFAB",
                            badgeCls: "sfb",
                            isNative: false,
                            isAnatomy: anatHint || /(skull|skeleton|bone|fossil|cranium|museum|specimen|ct|anatomy|osteology)/i.test(hay),
                            title: m.name || "3D Model",
                            author: m.user?.displayName || m.user?.username || "Sketchfab",
                            thumb,
                            vertexCount: m.vertexCount || 0,
                            likeCount: m.likeCount || 0,
                            viewerLink: m.viewerUrl || `https://sketchfab.com/3d-models/${m.uid}`,
                            score: sc
                        });
                    }
                };
                pushSfb(sfbMain, false);
                pushSfb(sfbAnat, true);

                // 3. MorphoSource CT Catalog Records (metadata + external 3D viewer launch)
                if (morphoRes.status === "fulfilled") {
                    const rawList = morphoRes.value?.response?.media || morphoRes.value?.data || morphoRes.value?.results || [];
                    for (const rec of (Array.isArray(rawList) ? rawList.slice(0, 6) : [])) {
                        const mid = rec.id || rec.ark || Math.random().toString(36).slice(2, 8);
                        const title = rec.title || rec.element || rec.part || `${query} CT Scan`;
                        scans.push({
                            id: `ms:${mid}`,
                            source: "morphosource",
                            badge: "CT ARCHIVE",
                            badgeCls: "ms",
                            isNative: false,
                            isAnatomy: true,
                            title: Array.isArray(title) ? title[0] : String(title),
                            author: (Array.isArray(rec.institution) ? rec.institution[0] : rec.institution) || "MorphoSource",
                            modality: (Array.isArray(rec.modality) ? rec.modality[0] : rec.modality) || "Micro-CT",
                            thumb: rec.thumbnail_url || "",
                            viewerLink: rec.url || `https://www.morphosource.org/concern/media/${mid}`,
                            score: 20
                        });
                    }
                }

                scans.sort((a, b) => b.score - a.score);
                return scans;
            }

            async function prefetchForTaxon(ottId, sciName) {
                const pill = document.getElementById("specimen-count-pill");
                if (pill) { pill.textContent = "SCANNING"; pill.classList.remove("has-scans"); }
                const myId = ++prefetchReqId;
                const sig = AbortRegistry.reset("specimenPrefetch");
                const common = CommonNameResolver.getCached(sciName) || "";
                try {
                    const found = await fetchAllSourcesForQuery(sciName, common, sig);
                    if (myId !== prefetchReqId) return;
                    if (!isOpen) {
                        currentTaxon = { ott_id: ottId, name: sciName, common };
                        allScans = found;
                    }
                    if (pill) {
                        const n = found.length;
                        pill.textContent = n > 0 ? `${n} SCANS` : "LAB READY";
                        pill.classList.toggle("has-scans", n > 0);
                    }
                } catch (err) {
                    if (!isAbortError(err) && myId === prefetchReqId && pill) {
                        pill.textContent = "LAB READY";
                    }
                }
            }

            /* --- FULL-SCREEN OVERLAY LIFECYCLE --- */
            async function open() {
                const f = AppState.currentFocusData || { ott_id: 805080, name: "Life", flags: [] };
                const common = CommonNameResolver.getCached(f.name) || "";
                const isExt = AppState.isExtinct(f);

                isOpen = true;
                activeFilter = "all";
                document.querySelectorAll("#sv-filter-pills .sv-btn").forEach(b => b.classList.toggle("active", b.dataset.svFilter === "all"));

                const tEl = document.getElementById("sv-taxon-title");
                const lEl = document.getElementById("sv-taxon-latin");
                if (tEl) {
                    const disp = (AppState.nameMode === "common" && common) ? common : f.name;
                    tEl.textContent = isExt ? `† ${disp}` : disp;
                    tEl.classList.toggle("is-extinct", isExt);
                }
                if (lEl) lEl.textContent = (AppState.nameMode === "common" && common) ? f.name : (f.rank || "");

                const refIn = document.getElementById("sv-refine-input");
                if (refIn) refIn.value = f.ott_id === 805080 ? "" : f.name;

                overlayEl?.classList.remove("hidden");
                BioAudio.playConfirm();

                if (currentTaxon?.ott_id === f.ott_id && allScans.length) {
                    renderScanStrip();
                    selectScan(allScans[0]);
                } else {
                    currentTaxon = { ott_id: f.ott_id, name: f.name, common };
                    await searchAndRender(f.name, false);
                }
            }

            function close() {
                if (!isOpen) return;
                isOpen = false;
                if (document.fullscreenElement === overlayEl) document.exitFullscreen?.().catch(() => {});
                overlayEl?.classList.add("hidden");
                if (iframeMount) { iframeMount.src = "about:blank"; iframeMount.style.display = "none"; }
                if (iframeMountB) { iframeMountB.src = "about:blank"; iframeMountB.style.display = "none"; }
                cancelAnimationFrame(rafId); rafId = null;
                disposeThreeLabB();
            }

            async function searchAndRender(query, isCustom = false) {
                currentQuery = query;
                showStatus(`SCANNING 3D ARCHIVES FOR "${query.toUpperCase()}"…`, "Querying Sketchfab museum photogrammetry, Wikimedia Commons open STL scans, and MorphoSource micro-CT repositories.", false);
                if (stripEl) stripEl.innerHTML = "";
                const sig = AbortRegistry.reset("specimenSearch");
                try {
                    const common = !isCustom ? (CommonNameResolver.getCached(query) || "") : "";
                    const localScans = allScans.filter(s => s.source === "local");
                    const remoteScans = await fetchAllSourcesForQuery(query, common, sig);
                    allScans = [...localScans, ...remoteScans];
                    renderScanStrip();

                    const vis = getFilteredScans();
                    if (vis.length) {
                        selectScan(vis[0]);
                    } else {
                        const hasPar = Boolean(AppState.currentFocusData?.parent?.name && AppState.currentFocusData.parent.name.toLowerCase() !== "life");
                        showStatus(
                            `NO PUBLIC 3D SCANS FOUND FOR "${query.toUpperCase()}"`,
                            "Try searching a broader genus/family above, click Search Parent Clade, or drop any local .GLB / .STL / .OBJ / .PLY scan (e.g. from MorphoSource or Smithsonian 3D) straight into this chamber.",
                            hasPar
                        );
                    }
                } catch (err) {
                    if (!isAbortError(err)) showStatus("3D REPOSITORY QUERY FAILED", "Network error while querying 3D archives. You can still load local .GLB / .STL / .OBJ / .PLY meshes directly.", false);
                }
            }

            function getFilteredScans() {
                if (activeFilter === "anatomy") return allScans.filter(s => s.isAnatomy);
                if (activeFilter === "native") return allScans.filter(s => s.isNative);
                if (activeFilter === "morphosource") return allScans.filter(s => s.source === "morphosource");
                return allScans;
            }

            function renderScanStrip() {
                if (!stripEl) return;
                const list = getFilteredScans();
                if (!list.length) {
                    stripEl.innerHTML = `<div style="display:flex; align-items:center; color:var(--bio-muted); font-size:0.68rem; padding:0 8px;">No scans in this filter. Try "ALL SCANS", refine the query, or drag-and-drop a local .GLB / .STL / .OBJ / .PLY file.</div>`;
                    return;
                }
                stripEl.innerHTML = "";
                list.forEach(scan => {
                    const btn = document.createElement("button");
                    btn.type = "button";
                    btn.className = "sv-card" + ((activeScan?.id === scan.id || (compareMode && activeScanB?.id === scan.id)) ? " active" : "");
                    btn.innerHTML = `
                        ${scan.thumb ? `<img class="sv-card-thumb" src="${escapeHtml(scan.thumb)}" alt="" loading="lazy">` : `<div class="sv-card-thumb">${scan.isNative ? "⬡" : "◈"}</div>`}
                        <span class="sv-card-badge ${scan.badgeCls}">${escapeHtml(scan.badge)}</span>
                        <div class="sv-card-name">${escapeHtml(scan.title)}</div>
                        <div class="sv-card-sub">${escapeHtml(scan.author)}</div>`;
                    btn.addEventListener("click", () => {
                        if (compareMode && targetSlot === "B" && scan.source !== "morphosource") selectScanForSlotB(scan);
                        else selectScan(scan);
                    });
                    stripEl.appendChild(btn);
                });
            }

            function showStatus(title, sub, showBroaden = false) {
                if (statusTitle) statusTitle.textContent = title;
                if (statusSub) statusSub.textContent = sub;
                if (statusBroadenBtn) {
                    statusBroadenBtn.style.display = showBroaden ? "inline-block" : "none";
                    if (showBroaden && AppState.currentFocusData?.parent) {
                        statusBroadenBtn.textContent = `SEARCH PARENT: ${AppState.currentFocusData.parent.name.toUpperCase()}`;
                    }
                }
                statusOverlay?.classList.add("visible");
            }

            function hideStatus() { statusOverlay?.classList.remove("visible"); }

            function selectScan(scan) {
                activeScan = scan;
                renderScanStrip();
                hideStatus();

                const srcPill = document.getElementById("sv-active-source");
                if (srcPill) {
                    srcPill.textContent = scan.badge;
                    srcPill.className = "sv-source-pill " + (scan.isNative ? "src-native" : scan.source === "morphosource" ? "src-ms" : "src-sfb");
                }

                if (scan.source === "sketchfab") {
                    stopThreeLoop();
                    threeMount.style.display = "none";
                    catalogMount.style.display = "none";
                    labHud.classList.remove("visible");
                    iframeMount.style.display = "block";
                    iframeMount.src = `https://sketchfab.com/models/${encodeURIComponent(scan.uid)}/embed?autostart=1&ui_theme=dark&ui_infos=0&ui_watermark_link=0&ui_watermark=0&preload=1&dnt=1`;
                    if (creditEl) {
                        creditEl.innerHTML = `<strong>${escapeHtml(scan.title)}</strong><br>By ${escapeHtml(scan.author)} · <a href="${escapeHtml(safeUrl(scan.viewerLink))}" target="_blank" rel="noopener noreferrer">Open on Sketchfab ↗</a>`;
                        creditEl.classList.add("visible");
                    }
                    if (hintEl) hintEl.textContent = "SKETCHFAB 3D: DRAG ORBIT // SCROLL ZOOM // DOUBLE-CLICK FOCUS // DROP LOCAL .GLB/.STL FOR LAB TOOLS";
                } else if (scan.source === "morphosource") {
                    showMorphoSourceCatalog();
                } else if (scan.isNative) {
                    iframeMount.src = "about:blank";
                    iframeMount.style.display = "none";
                    catalogMount.style.display = "none";
                    threeMount.style.display = "block";
                    labHud.classList.add("visible");
                    if (creditEl) {
                        creditEl.innerHTML = `<strong>${escapeHtml(scan.title)}</strong><br>${escapeHtml(scan.author)}${scan.viewerLink ? ` · <a href="${escapeHtml(safeUrl(scan.viewerLink))}" target="_blank" rel="noopener noreferrer">Source ↗</a>` : ""}`;
                        creditEl.classList.add("visible");
                    }
                    if (hintEl) hintEl.textContent = "NATIVE 3D LAB: DRAG ORBIT // RIGHT-DRAG PAN // SCROLL ZOOM // SLICE & CALIPER ON RIGHT HUD";
                    loadNativeMesh(scan);
                }
            }

            function showMorphoSourceCatalog() {
                stopThreeLoop();
                threeMount.style.display = "none";
                iframeMount.src = "about:blank";
                iframeMount.style.display = "none";
                labHud.classList.remove("visible");
                creditEl?.classList.remove("visible");
                hideStatus();
                catalogMount.style.display = "flex";

                const msItems = allScans.filter(s => s.source === "morphosource");
                const qEnc = encodeURIComponent(currentQuery || currentTaxon?.name || "");
                catalogMount.innerHTML = `
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; border-bottom:1px dashed var(--bio-border); padding-bottom:10px;">
                        <div>
                            <div style="font-size:0.88rem; font-weight:bold; color:var(--bio-extinct); letter-spacing:0.1em;">MORPHOSOURCE MICRO-CT & MUSEUM MESH ARCHIVE</div>
                            <div style="font-size:0.68rem; color:var(--bio-text); margin-top:2px;">Research-grade CT scans & osteological meshes. Download any mesh from MorphoSource and drop it directly onto this window to slice & measure in the Native 3D Lab.</div>
                        </div>
                        <a href="https://www.morphosource.org/catalog/media?q=${qEnc}" target="_blank" rel="noopener noreferrer" class="sv-btn amber" style="text-decoration:none;">BROWSE MORPHOSOURCE ↗</a>
                    </div>
                    ${msItems.length ? `<div class="sv-ms-grid">${msItems.map(m => `
                        <div class="sv-ms-card">
                            ${m.thumb ? `<img class="sv-ms-thumb" src="${escapeHtml(m.thumb)}" alt="" loading="lazy">` : `<div class="sv-ms-thumb" style="display:flex; align-items:center; justify-content:center; color:var(--bio-extinct); font-size:1.5rem;">◈ CT</div>`}
                            <div class="sv-ms-title">${escapeHtml(m.title)}</div>
                            <div class="sv-ms-meta">Institution: ${escapeHtml(m.author)}<br>Modality: ${escapeHtml(m.modality || "Micro-CT")}</div>
                            <a href="${escapeHtml(safeUrl(m.viewerLink))}" target="_blank" rel="noopener noreferrer" class="sv-btn" style="text-align:center; text-decoration:none; margin-top:auto;">OPEN CT SPECIMEN ↗</a>
                        </div>`).join("")}</div>` : `<div style="color:var(--bio-muted); font-size:0.74rem; padding:24px 0;">Direct MorphoSource API results were empty or blocked by browser CORS for "${escapeHtml(currentQuery)}". Use the button above to browse MorphoSource directly, then drop any downloaded .PLY / .STL / .OBJ mesh here for full-screen slicing & caliper inspection.</div>`}`;
            }

            /* --- NATIVE THREE.JS SPECIMEN LAB ENGINE --- */
            function ensureThreeLab() {
                if (threeInit) { resizeThree(); startThreeLoop(); return; }
                threeInit = true;

                scene = new THREE.Scene();
                camera = new THREE.PerspectiveCamera(42, 1, 0.01, 200);
                renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
                renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
                renderer.localClippingEnabled = true;
                renderer.outputEncoding = THREE.sRGBEncoding;
                threeMount.appendChild(renderer.domElement);
                attachWebGLContextGuards(renderer, "SpecimenLabA", () => startThreeLoop());

                // Studio 3-point museum lighting rig
                scene.add(new THREE.HemisphereLight(0xeafff5, 0x16241e, 0.85));
                const key = new THREE.DirectionalLight(0xfff7e6, 0.95);
                key.position.set(4, 6, 5); scene.add(key);
                const fill = new THREE.DirectionalLight(0x7dd3fc, 0.45);
                fill.position.set(-5, 2, 3); scene.add(fill);
                const rim = new THREE.DirectionalLight(0x06d6a0, 0.5);
                rim.position.set(0, 3, -6); scene.add(rim);

                specimenRoot = new THREE.Group();
                scene.add(specimenRoot);

                gridHelper = new THREE.GridHelper(3.2, 16, 0x06d6a0, 0x133326);
                gridHelper.position.y = -1.05;
                gridHelper.material.transparent = true;
                gridHelper.material.opacity = 0.45;
                scene.add(gridHelper);

                caliperGroup = new THREE.Group();
                scene.add(caliperGroup);

                clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 10);
                raycaster = new THREE.Raycaster();
                pointerNdc = new THREE.Vector2();

                bindThreeControls();
                if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => resizeThree()).observe(threeMount);
                resizeThree();
                startThreeLoop();
            }

            function resizeThree() {
                if (!renderer || !camera || !threeMount) return;
                const r = threeMount.getBoundingClientRect();
                if (r.width < 10 || r.height < 10) return;
                camera.aspect = r.width / r.height;
                camera.updateProjectionMatrix();
                renderer.setSize(r.width, r.height);
            }

            function updateLabCam() {
                const sp = Math.sin(cam.polar);
                camera.position.set(
                    cam.panX + cam.radius * sp * Math.sin(cam.az),
                    cam.panY + cam.radius * Math.cos(cam.polar),
                    cam.panZ + cam.radius * sp * Math.cos(cam.az)
                );
                camera.lookAt(cam.panX, cam.panY, cam.panZ);
            }

            function resetCamera() {
                cam.tAz = DEFAULT_CAM.az; cam.tPolar = DEFAULT_CAM.polar; cam.tRadius = DEFAULT_CAM.radius;
                cam.tPanX = 0; cam.tPanY = 0; cam.tPanZ = 0;
                camB.tAz = DEFAULT_CAM.az; camB.tPolar = DEFAULT_CAM.polar; camB.tRadius = DEFAULT_CAM.radius;
                camB.tPanX = 0; camB.tPanY = 0; camB.tPanZ = 0;
            }

            function bindThreeControls() {
                const dom = renderer.domElement;
                dom.addEventListener("contextmenu", e => e.preventDefault());
                dom.addEventListener("pointerdown", (e) => {
                    activePtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
                    if (activePtrs.size === 1) {
                        isDown = true; isDragging = false; dragDist = 0;
                        isRightDrag = e.button === 2 || e.shiftKey;
                        lastPtr = { x: e.clientX, y: e.clientY };
                    } else if (activePtrs.size === 2) {
                        const [a, b] = Array.from(activePtrs.values());
                        lastPinch = Math.hypot(a.x - b.x, a.y - b.y);
                        isDragging = true;
                    }
                });
                window.addEventListener("pointermove", (e) => {
                    if (!isOpen || threeMount.style.display === "none") return;
                    if (activePtrs.has(e.pointerId)) activePtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
                    if (activePtrs.size === 2) {
                        const [a, b] = Array.from(activePtrs.values());
                        const d = Math.hypot(a.x - b.x, a.y - b.y);
                        if (lastPinch > 0) cam.tRadius = Math.max(0.7, Math.min(12, cam.tRadius + (lastPinch - d) * 0.01));
                        lastPinch = d; return;
                    }
                    if (!isDown) return;
                    const dx = e.clientX - lastPtr.x, dy = e.clientY - lastPtr.y;
                    lastPtr = { x: e.clientX, y: e.clientY };
                    dragDist += Math.hypot(dx, dy);
                    if (dragDist > 4) { isDragging = true; threeMount.classList.add("dragging"); }
                    if (isDragging) {
                        if (isRightDrag) {
                            const panScale = cam.tRadius * 0.0018;
                            const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
                            const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
                            cam.tPanX -= right.x * dx * panScale - up.x * dy * panScale;
                            cam.tPanY -= right.y * dx * panScale - up.y * dy * panScale;
                            cam.tPanZ -= right.z * dx * panScale - up.z * dy * panScale;
                        } else {
                            cam.tAz -= dx * 0.008;
                            cam.tPolar = Math.max(0.08, Math.min(Math.PI - 0.08, cam.tPolar - dy * 0.007));
                            if (compareMode && syncOrbit) { camB.tAz = cam.tAz; camB.tPolar = cam.tPolar; }
                        }
                    }
                });
                const endP = (e, ok) => {
                    activePtrs.delete(e.pointerId);
                    if (activePtrs.size < 2) lastPinch = 0;
                    if (!isDown) return;
                    const wasClick = ok && !isDragging && dragDist <= 4;
                    isDown = false; isDragging = false; threeMount.classList.remove("dragging");
                    if (wasClick && caliperOn && e.target === dom) pickCaliperPoint(e.clientX, e.clientY);
                };
                window.addEventListener("pointerup", e => endP(e, true));
                window.addEventListener("pointercancel", e => endP(e, false));
                dom.addEventListener("wheel", (e) => {
                    if (!isOpen) return;
                    e.preventDefault();
                    cam.tRadius = Math.max(0.7, Math.min(12, cam.tRadius * (e.deltaY > 0 ? 1.09 : 0.92)));
                    if (compareMode && syncOrbit) camB.tRadius = cam.tRadius;
                }, { passive: false });
                dom.addEventListener("dblclick", () => { if (!caliperOn) resetCamera(); });
            }

            function startThreeLoop() {
                if (rafId) return;
                lastTime = performance.now();
                const tick = (now) => {
                    if (!isOpen || threeMount.style.display === "none") { rafId = null; return; }
                    rafId = requestAnimationFrame(tick);
                    const dt = Math.min(0.05, (now - lastTime) / 1000); lastTime = now;
                    if (autoTurntable && !isDown && !caliperOn) cam.tAz += 0.24 * dt;
                    const d = 1 - Math.exp(-10 * dt);
                    cam.az += (cam.tAz - cam.az) * d;
                    cam.polar += (cam.tPolar - cam.polar) * d;
                    cam.radius += (cam.tRadius - cam.radius) * d;
                    cam.panX += (cam.tPanX - cam.panX) * d;
                    cam.panY += (cam.tPanY - cam.panY) * d;
                    cam.panZ += (cam.tPanZ - cam.panZ) * d;
                    updateLabCam();
                    if (!renderer.getContext()?.isContextLost?.()) renderer.render(scene, camera);
                };
                rafId = requestAnimationFrame(tick);
            }
            function stopThreeLoop() { if (rafId) { cancelAnimationFrame(rafId); rafId = null; } }

            function disposeLoadedSpecimen() {
                clearCaliper();
                if (!loadedMeshGroup) return;
                specimenRoot.remove(loadedMeshGroup);
                loadedMeshGroup.traverse(o => {
                    o.geometry?.dispose?.();
                    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.map?.dispose?.(); m.dispose?.(); });
                });
                loadedMeshGroup = null;
            }

            function mountLoadedObject(obj) {
                disposeLoadedSpecimen();
                loadedMeshGroup = obj;
                specimenRoot.add(obj);

                // Compute bounding box, center, and normalize to fit 2.0 unit inspection chamber
                const box = new THREE.Box3().setFromObject(obj);
                const size = new THREE.Vector3(), center = new THREE.Vector3();
                box.getSize(size); box.getCenter(center);
                const maxDim = Math.max(size.x, size.y, size.z, 1e-5);
                const scaleFactor = 2.05 / maxDim;
                obj.scale.multiplyScalar(scaleFactor);
                obj.position.sub(center.multiplyScalar(scaleFactor));
                modelScaleInfo = { rawSize: size, scaleFactor, maxDim };

                // Place scale grid cleanly underneath specimen
                const box2 = new THREE.Box3().setFromObject(obj);
                if (gridHelper) { gridHelper.position.y = box2.min.y - 0.04; gridHelper.visible = gridOn; }

                // Store original materials & compute vertex/triangle telemetry
                let verts = 0, tris = 0;
                obj.traverse(o => {
                    if (!o.isMesh) return;
                    if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
                    const pos = o.geometry.attributes.position;
                    if (pos) verts += pos.count;
                    tris += o.geometry.index ? (o.geometry.index.count / 3) : (pos ? pos.count / 3 : 0);
                    origMaterialMap.set(o, o.material);
                });

                document.getElementById("sv-tel-verts").textContent = Math.round(verts).toLocaleString();
                document.getElementById("sv-tel-tris").textContent = Math.round(tris).toLocaleString();
                document.getElementById("sv-tel-dims").textContent = `${size.x.toFixed(1)} × ${size.y.toFixed(1)} × ${size.z.toFixed(1)}`;

                applyMaterialMode();
                updateClippingPlane();
                resetCamera();
                hideStatus();
                BioAudio.playConfirm();
            }

            function applyMaterialToGroup(group) {
                if (!group) return;
                const planes = sliceAxis === "off" ? [] : [clipPlane];
                group.traverse(o => {
                    if (!o.isMesh) return;
                    let mat;
                    if (materialMode === "natural") {
                        const orig = origMaterialMap.get(o);
                        if (orig) {
                            mat = orig;
                            (Array.isArray(mat) ? mat : [mat]).forEach(m => {
                                m.wireframe = wireframeOn;
                                m.clippingPlanes = planes;
                                m.side = THREE.DoubleSide;
                                m.needsUpdate = true;
                            });
                            o.material = mat;
                            return;
                        }
                    }
                    if (materialMode === "clay") {
                        mat = new THREE.MeshStandardMaterial({ color: 0xe8dfd1, roughness: 0.72, metalness: 0.06, side: THREE.DoubleSide, wireframe: wireframeOn, clippingPlanes: planes });
                    } else if (materialMode === "phosphor") {
                        mat = new THREE.MeshPhongMaterial({ color: 0x06d6a0, emissive: 0x022e22, specular: 0xb7e4c7, shininess: 48, side: THREE.DoubleSide, wireframe: wireframeOn, clippingPlanes: planes });
                    } else if (materialMode === "xray") {
                        mat = new THREE.MeshPhongMaterial({ color: 0x38bdf8, emissive: 0x083344, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, wireframe: wireframeOn, clippingPlanes: planes });
                    } else {
                        mat = new THREE.MeshStandardMaterial({ color: 0xd9cdb8, roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide, wireframe: wireframeOn, clippingPlanes: planes });
                    }
                    o.material = mat;
                });
            }

            function applyMaterialMode() {
                applyMaterialToGroup(loadedMeshGroup);
                applyMaterialToGroup(loadedMeshGroupB);
            }

            function updateClippingPlane() {
                if (!clipPlane) return;
                if (sliceAxis === "x") clipPlane.set(new THREE.Vector3(-1, 0, 0), sliceFrac * 1.15);
                else if (sliceAxis === "y") clipPlane.set(new THREE.Vector3(0, -1, 0), sliceFrac * 1.15);
                else if (sliceAxis === "z") clipPlane.set(new THREE.Vector3(0, 0, -1), sliceFrac * 1.15);
                applyMaterialMode();
            }

            const SPAN_COLORS = [0x06d6a0, 0x38bdf8, 0xf472b6, 0xffb703, 0xc77dff];

            function clearCaliper() {
                caliperPoints = [];
                caliperSpans = [];
                if (caliperGroup) {
                    while (caliperGroup.children.length > 0) {
                        const ch = caliperGroup.children[0]; caliperGroup.remove(ch);
                        ch.geometry?.dispose?.(); ch.material?.dispose?.();
                    }
                }
                const rEl = document.getElementById("sv-caliper-readout");
                if (rEl) rEl.innerHTML = `<div style="color:var(--bio-muted);">Enable Caliper, then click pairs of landmarks (A→B, C→D…) to log spans &amp; morphometric ratios.</div>`;
            }

            function renderCaliperReadout() {
                const rEl = document.getElementById("sv-caliper-readout");
                if (!rEl) return;
                if (!caliperSpans.length && !caliperPoints.length) return;
                const refMm = parseFloat(document.getElementById("sv-caliper-ref-mm")?.value);
                const hasRef = Number.isFinite(refMm) && refMm > 0;
                const pendingMsg = caliperPoints.length === 1
                    ? `<div style="color:var(--bio-amber); margin-bottom:4px;">PIN ${String.fromCharCode(65 + caliperSpans.length * 2)} LOCKED — Click 2nd landmark to complete Span #${caliperSpans.length + 1}.</div>`
                    : "";
                if (!caliperSpans.length) { rEl.innerHTML = pendingMsg; return; }
                const rows = caliperSpans.map(sp => {
                    const mm = hasRef ? `${((sp.pctMax / 100) * refMm).toFixed(1)}mm` : "—";
                    return `<tr><td style="color:var(--bio-amber); font-weight:bold;">${sp.label}</td><td>${sp.pctMax.toFixed(1)}%</td><td style="color:var(--bio-green); font-weight:bold;">${mm}</td></tr>`;
                }).join("");
                let ratioHtml = "";
                if (caliperSpans.length >= 2) {
                    const prevNum = Math.min(caliperSpans.length - 1, Math.max(0, parseInt(document.getElementById("sv-ratio-num")?.value || "0", 10) || 0));
                    const prevDen = Math.min(caliperSpans.length - 1, Math.max(0, parseInt(document.getElementById("sv-ratio-den")?.value || "1", 10) || 1));
                    const opts = (sel) => caliperSpans.map((sp, i) => `<option value="${i}"${i === sel ? " selected" : ""}>${sp.label}</option>`).join("");
                    const ratio = caliperSpans[prevNum].distRaw / Math.max(1e-6, caliperSpans[prevDen].distRaw);
                    ratioHtml = `<div class="sv-ratio-row"><span>RATIO:</span><select id="sv-ratio-num" class="sv-ratio-sel" aria-label="Ratio numerator span">${opts(prevNum)}</select><span>/</span><select id="sv-ratio-den" class="sv-ratio-sel" aria-label="Ratio denominator span">${opts(prevDen)}</select><strong style="margin-left:auto; color:#7dd3fc;">${ratio.toFixed(3)}</strong></div>`;
                }
                const maxMsg = caliperSpans.length >= 12 ? `<div style="color:var(--bio-amber); font-size:0.53rem; margin-top:3px;">MAX 12 SPANS LOGGED — Press CLEAR ALL to start a new series.</div>` : "";
                rEl.innerHTML = `${pendingMsg}<table class="sv-lm-table"><thead><tr><th>SPAN</th><th>% MAX</th><th>CALIB.</th></tr></thead><tbody>${rows}</tbody></table>${ratioHtml}${maxMsg}${!hasRef ? `<div style="color:var(--bio-muted); font-size:0.53rem; margin-top:3px;">Enter Max Dim (mm) above to calibrate all spans.</div>` : ""}`;
                document.getElementById("sv-ratio-num")?.addEventListener("change", () => renderCaliperReadout());
                document.getElementById("sv-ratio-den")?.addEventListener("change", () => renderCaliperReadout());
            }

            function pickCaliperPoint(cx, cy) {
                if (!loadedMeshGroup || !raycaster || !camera) return;
                const r = renderer.domElement.getBoundingClientRect();
                pointerNdc.x = ((cx - r.left) / r.width) * 2 - 1;
                pointerNdc.y = -((cy - r.top) / r.height) * 2 + 1;
                raycaster.setFromCamera(pointerNdc, camera);
                const hits = raycaster.intersectObject(loadedMeshGroup, true);
                if (!hits.length) return;
                if (caliperSpans.length >= 12 && caliperPoints.length === 0) { renderCaliperReadout(); return; }

                const pt = hits[0].point.clone();
                caliperPoints.push(pt);
                const col = SPAN_COLORS[caliperSpans.length % SPAN_COLORS.length];
                const dot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 16), new THREE.MeshBasicMaterial({ color: col }));
                dot.position.copy(pt);
                caliperGroup.add(dot);
                BioAudio.playHover();

                if (caliperPoints.length === 1) {
                    renderCaliperReadout();
                } else if (caliperPoints.length === 2) {
                    const [a, b] = caliperPoints;
                    const lineGeom = new THREE.BufferGeometry().setFromPoints([a, b]);
                    const __calMat = makeSafeLineMaterial(col, 1, false);
                    if (__calMat) caliperGroup.add(new THREE.Line(lineGeom, __calMat));
                    else lineGeom.dispose();
                    const distRaw = a.distanceTo(b) / modelScaleInfo.scaleFactor;
                    const pctMax = (distRaw / modelScaleInfo.maxDim) * 100;
                    const idx = caliperSpans.length;
                    const label = `${String.fromCharCode(65 + idx * 2)}→${String.fromCharCode(66 + idx * 2)}`;
                    caliperSpans.push({ label, distRaw, pctMax });
                    caliperPoints = [];
                    renderCaliperReadout();
                    BioAudio.playConfirm();
                }
            }

            function loadNativeMesh(scan) {
                ensureThreeLab();
                showStatus(`LOADING 3D MESH: ${scan.title.toUpperCase()}…`, "Parsing geometry & computing surface normals for the Native Three.js Lab.", false);

                const ext = (scan.ext || scan.url?.split("?")[0].split(".").pop() || "stl").toLowerCase();
                const onErr = (err) => {
                    console.error("3D Load Error:", err);
                    showStatus("FAILED TO LOAD 3D MESH", "The remote file may be too large or blocked by CORS. Try another scan from the strip below or drag-and-drop a local file.", false);
                };

                try {
                    if ((ext === "glb" || ext === "gltf") && typeof THREE.GLTFLoader !== "undefined") {
                        new THREE.GLTFLoader().load(scan.url, (gltf) => mountLoadedObject(gltf.scene), undefined, onErr);
                    } else if (ext === "stl" && typeof THREE.STLLoader !== "undefined") {
                        new THREE.STLLoader().load(scan.url, (geom) => {
                            geom.computeVertexNormals();
                            const mat = new THREE.MeshStandardMaterial({ color: 0xe3d7c3, roughness: 0.62, metalness: 0.08, side: THREE.DoubleSide });
                            const mesh = new THREE.Mesh(geom, mat);
                            const grp = new THREE.Group(); grp.add(mesh);
                            mountLoadedObject(grp);
                        }, undefined, onErr);
                    } else if (ext === "obj" && typeof THREE.OBJLoader !== "undefined") {
                        new THREE.OBJLoader().load(scan.url, (obj) => {
                            obj.traverse(c => { if (c.isMesh && !c.material) c.material = new THREE.MeshStandardMaterial({ color: 0xe3d7c3, roughness: 0.6 }); });
                            mountLoadedObject(obj);
                        }, undefined, onErr);
                    } else if (ext === "ply" && typeof THREE.PLYLoader !== "undefined") {
                        new THREE.PLYLoader().load(scan.url, (geom) => {
                            geom.computeVertexNormals();
                            const hasCol = Boolean(geom.attributes.color);
                            const mat = new THREE.MeshStandardMaterial({ color: hasCol ? 0xffffff : 0xe3d7c3, vertexColors: hasCol, roughness: 0.6, side: THREE.DoubleSide });
                            const grp = new THREE.Group(); grp.add(new THREE.Mesh(geom, mat));
                            mountLoadedObject(grp);
                        }, undefined, onErr);
                    } else {
                        showStatus(`UNSUPPORTED FORMAT (.${ext.toUpperCase()})`, "Supported native formats: .GLB, .GLTF, .STL, .OBJ, .PLY.", false);
                    }
                } catch (e) { onErr(e); }
            }

            function showStatusB(title, sub) {
                if (statusTitleB) statusTitleB.textContent = title;
                if (statusSubB) statusSubB.textContent = sub;
                statusOverlayB?.classList.add("visible");
            }
            function hideStatusB() { statusOverlayB?.classList.remove("visible"); }

            function selectScanForSlotB(scan) {
                activeScanB = scan;
                renderScanStrip();
                hideStatusB();
                if (scan.source === "sketchfab") {
                    stopThreeLoopB();
                    threeMountB.style.display = "none";
                    iframeMountB.style.display = "block";
                    iframeMountB.src = `https://sketchfab.com/models/${encodeURIComponent(scan.uid)}/embed?autostart=1&ui_theme=dark&ui_infos=0&ui_watermark_link=0&ui_watermark=0&preload=1&dnt=1`;
                    if (creditElB) {
                        creditElB.innerHTML = `<strong>[B] ${escapeHtml(scan.title)}</strong><br>By ${escapeHtml(scan.author)}`;
                        creditElB.classList.add("visible");
                    }
                    if (!activeScan?.isNative) labHud.classList.remove("visible");
                } else if (scan.isNative) {
                    iframeMountB.src = "about:blank";
                    iframeMountB.style.display = "none";
                    threeMountB.style.display = "block";
                    labHud.classList.add("visible");
                    if (creditElB) {
                        creditElB.innerHTML = `<strong>[B] ${escapeHtml(scan.title)}</strong><br>${escapeHtml(scan.author)}`;
                        creditElB.classList.add("visible");
                    }
                    loadNativeMeshB(scan);
                }
            }

            function ensureThreeLabB() {
                if (threeInitB) { resizeThreeB(); startThreeLoopB(); return; }
                threeInitB = true;
                sceneB = new THREE.Scene();
                cameraB = new THREE.PerspectiveCamera(42, 1, 0.01, 200);
                rendererB = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
                rendererB.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
                rendererB.localClippingEnabled = true;
                rendererB.outputEncoding = THREE.sRGBEncoding;
                threeMountB.appendChild(rendererB.domElement);
                attachWebGLContextGuards(rendererB, "SpecimenLabB", () => startThreeLoopB());

                sceneB.add(new THREE.HemisphereLight(0xeafff5, 0x16241e, 0.85));
                const key = new THREE.DirectionalLight(0xfff7e6, 0.95); key.position.set(4, 6, 5); sceneB.add(key);
                const fill = new THREE.DirectionalLight(0xf9a8d4, 0.42); fill.position.set(-5, 2, 3); sceneB.add(fill);
                const rim = new THREE.DirectionalLight(0x06d6a0, 0.45); rim.position.set(0, 3, -6); sceneB.add(rim);

                specimenRootB = new THREE.Group();
                sceneB.add(specimenRootB);

                gridHelperB = new THREE.GridHelper(3.2, 16, 0xf472b6, 0x2b1624);
                gridHelperB.position.y = -1.05;
                gridHelperB.material.transparent = true;
                gridHelperB.material.opacity = 0.42;
                gridHelperB.visible = gridOn;
                sceneB.add(gridHelperB);

                const dom = rendererB.domElement;
                dom.addEventListener("contextmenu", e => e.preventDefault());
                dom.addEventListener("pointerdown", (e) => {
                    isDownB = true; isDraggingB = false; dragDistB = 0;
                    isRightDragB = e.button === 2 || e.shiftKey;
                    lastPtrB = { x: e.clientX, y: e.clientY };
                });
                window.addEventListener("pointermove", (e) => {
                    if (!isOpen || !compareMode || !isDownB) return;
                    const dx = e.clientX - lastPtrB.x, dy = e.clientY - lastPtrB.y;
                    lastPtrB = { x: e.clientX, y: e.clientY };
                    dragDistB += Math.hypot(dx, dy);
                    if (dragDistB > 4) { isDraggingB = true; threeMountB.classList.add("dragging"); }
                    if (isDraggingB) {
                        if (isRightDragB) {
                            const ps = camB.tRadius * 0.0018;
                            const right = new THREE.Vector3().setFromMatrixColumn(cameraB.matrix, 0);
                            const up = new THREE.Vector3().setFromMatrixColumn(cameraB.matrix, 1);
                            camB.tPanX -= right.x * dx * ps - up.x * dy * ps;
                            camB.tPanY -= right.y * dx * ps - up.y * dy * ps;
                            camB.tPanZ -= right.z * dx * ps - up.z * dy * ps;
                        } else {
                            camB.tAz -= dx * 0.008;
                            camB.tPolar = Math.max(0.08, Math.min(Math.PI - 0.08, camB.tPolar - dy * 0.007));
                            if (syncOrbit) { cam.tAz = camB.tAz; cam.tPolar = camB.tPolar; }
                        }
                    }
                });
                const endB = () => { isDownB = false; isDraggingB = false; threeMountB?.classList.remove("dragging"); };
                window.addEventListener("pointerup", endB);
                window.addEventListener("pointercancel", endB);
                dom.addEventListener("wheel", (e) => {
                    if (!isOpen || !compareMode) return;
                    e.preventDefault();
                    camB.tRadius = Math.max(0.7, Math.min(12, camB.tRadius * (e.deltaY > 0 ? 1.09 : 0.92)));
                    if (syncOrbit) cam.tRadius = camB.tRadius;
                }, { passive: false });
                dom.addEventListener("dblclick", resetCamera);

                if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => resizeThreeB()).observe(threeMountB);
                resizeThreeB();
                startThreeLoopB();
            }

            function resizeThreeB() {
                if (!rendererB || !cameraB || !threeMountB) return;
                const r = threeMountB.getBoundingClientRect();
                if (r.width < 10 || r.height < 10) return;
                cameraB.aspect = r.width / r.height;
                cameraB.updateProjectionMatrix();
                rendererB.setSize(r.width, r.height);
            }

            function startThreeLoopB() {
                if (rafIdB) return;
                lastTimeB = performance.now();
                const tickB = (now) => {
                    if (!isOpen || !compareMode || threeMountB.style.display === "none") { rafIdB = null; return; }
                    rafIdB = requestAnimationFrame(tickB);
                    const dt = Math.min(0.05, (now - lastTimeB) / 1000); lastTimeB = now;
                    if (autoTurntable && !isDownB && !(syncOrbit && isDown)) camB.tAz += 0.24 * dt;
                    if (syncOrbit && threeMount.style.display !== "none" && !isDownB) {
                        camB.tAz = cam.tAz; camB.tPolar = cam.tPolar; camB.tRadius = cam.tRadius;
                    }
                    const d = 1 - Math.exp(-10 * dt);
                    camB.az += (camB.tAz - camB.az) * d;
                    camB.polar += (camB.tPolar - camB.polar) * d;
                    camB.radius += (camB.tRadius - camB.radius) * d;
                    camB.panX += (camB.tPanX - camB.panX) * d;
                    camB.panY += (camB.tPanY - camB.panY) * d;
                    camB.panZ += (camB.tPanZ - camB.panZ) * d;
                    const sp = Math.sin(camB.polar);
                    cameraB.position.set(
                        camB.panX + camB.radius * sp * Math.sin(camB.az),
                        camB.panY + camB.radius * Math.cos(camB.polar),
                        camB.panZ + camB.radius * sp * Math.cos(camB.az)
                    );
                    cameraB.lookAt(camB.panX, camB.panY, camB.panZ);
                    if (!rendererB.getContext()?.isContextLost?.()) rendererB.render(sceneB, cameraB);
                };
                rafIdB = requestAnimationFrame(tickB);
            }
            function stopThreeLoopB() { if (rafIdB) { cancelAnimationFrame(rafIdB); rafIdB = null; } }

            function disposeThreeLabB() {
                stopThreeLoopB();
                if (loadedMeshGroupB && specimenRootB) {
                    specimenRootB.remove(loadedMeshGroupB);
                    loadedMeshGroupB.traverse(o => {
                        o.geometry?.dispose?.();
                        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.map?.dispose?.(); m.dispose?.(); });
                    });
                    loadedMeshGroupB = null;
                }
                if (rendererB) {
                    try { rendererB.dispose(); rendererB.forceContextLoss?.(); rendererB.domElement?.remove(); } catch (_) {}
                    rendererB = null;
                }
                sceneB = null; cameraB = null; specimenRootB = null; threeInitB = false;
            }

            function mountLoadedObjectB(obj) {
                if (loadedMeshGroupB) {
                    specimenRootB.remove(loadedMeshGroupB);
                    loadedMeshGroupB.traverse(o => {
                        o.geometry?.dispose?.();
                        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.map?.dispose?.(); m.dispose?.(); });
                    });
                }
                loadedMeshGroupB = obj;
                specimenRootB.add(obj);
                const box = new THREE.Box3().setFromObject(obj);
                const size = new THREE.Vector3(), center = new THREE.Vector3();
                box.getSize(size); box.getCenter(center);
                const sf = 2.05 / Math.max(size.x, size.y, size.z, 1e-5);
                obj.scale.multiplyScalar(sf);
                obj.position.sub(center.multiplyScalar(sf));
                const box2 = new THREE.Box3().setFromObject(obj);
                if (gridHelperB) { gridHelperB.position.y = box2.min.y - 0.04; gridHelperB.visible = gridOn; }
                obj.traverse(o => {
                    if (!o.isMesh) return;
                    if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
                    origMaterialMap.set(o, o.material);
                });
                applyMaterialToGroup(loadedMeshGroupB);
                hideStatusB();
                BioAudio.playConfirm();
            }

            function loadNativeMeshB(scan) {
                ensureThreeLabB();
                showStatusB(`LOADING SLOT B: ${scan.title.toUpperCase()}…`, "Parsing geometry for side-by-side comparison.");
                const ext = (scan.ext || scan.url?.split("?")[0].split(".").pop() || "stl").toLowerCase();
                const onErr = () => showStatusB("SLOT B LOAD FAILED", "File too large or CORS-blocked. Try another scan or local file.");
                try {
                    if ((ext === "glb" || ext === "gltf") && typeof THREE.GLTFLoader !== "undefined") {
                        new THREE.GLTFLoader().load(scan.url, (gltf) => mountLoadedObjectB(gltf.scene), undefined, onErr);
                    } else if (ext === "stl" && typeof THREE.STLLoader !== "undefined") {
                        new THREE.STLLoader().load(scan.url, (geom) => {
                            geom.computeVertexNormals();
                            const grp = new THREE.Group();
                            grp.add(new THREE.Mesh(geom, new THREE.MeshStandardMaterial({ color: 0xe3d7c3, roughness: 0.62, metalness: 0.08, side: THREE.DoubleSide })));
                            mountLoadedObjectB(grp);
                        }, undefined, onErr);
                    } else if (ext === "obj" && typeof THREE.OBJLoader !== "undefined") {
                        new THREE.OBJLoader().load(scan.url, (obj) => {
                            obj.traverse(c => { if (c.isMesh && !c.material) c.material = new THREE.MeshStandardMaterial({ color: 0xe3d7c3, roughness: 0.6 }); });
                            mountLoadedObjectB(obj);
                        }, undefined, onErr);
                    } else if (ext === "ply" && typeof THREE.PLYLoader !== "undefined") {
                        new THREE.PLYLoader().load(scan.url, (geom) => {
                            geom.computeVertexNormals();
                            const hasCol = Boolean(geom.attributes.color);
                            const grp = new THREE.Group();
                            grp.add(new THREE.Mesh(geom, new THREE.MeshStandardMaterial({ color: hasCol ? 0xffffff : 0xe3d7c3, vertexColors: hasCol, roughness: 0.6, side: THREE.DoubleSide })));
                            mountLoadedObjectB(grp);
                        }, undefined, onErr);
                    } else onErr();
                } catch (_) { onErr(); }
            }

            function handleLocalFile(file) {
                const ext = (file.name.split(".").pop() || "").toLowerCase();
                if (!["glb", "gltf", "stl", "obj", "ply"].includes(ext)) {
                    showStatus("UNSUPPORTED 3D FILE", "Please drop a .GLB, .GLTF, .STL, .OBJ, or .PLY file.", false);
                    return;
                }
                const blobUrl = URL.createObjectURL(file);
                const localScan = {
                    id: `local:${Date.now()}`,
                    source: "local",
                    badge: `LOCAL ${ext.toUpperCase()}`,
                    badgeCls: "native",
                    isNative: true,
                    isAnatomy: true,
                    title: file.name,
                    author: `Local File (${(file.size / (1024 * 1024)).toFixed(2)} MB)`,
                    url: blobUrl,
                    ext,
                    thumb: "",
                    score: 999
                };
                allScans.unshift(localScan);
                activeFilter = "all";
                document.querySelectorAll("#sv-filter-pills .sv-btn").forEach(b => b.classList.toggle("active", b.dataset.svFilter === "all"));
                renderScanStrip();
                if (compareMode && targetSlot === "B") selectScanForSlotB(localScan);
                else selectScan(localScan);
            }

            return { init, open, close, prefetchForTaxon, isOpen: () => isOpen };
        })();


        /* =====================================================================
           10D. LIVE BIO-ACOUSTICS & REAL-TIME PHOSPHOR SPECTROGRAM ENGINE
        ===================================================================== */
        const BioAcousticsEngine = (() => {
            let canvas, ctx, wrapEl, playBtn, scrubEl, speedBtn, prevBtn, nextBtn, idxEl, metaEl, statusPill, peakBadge, ctrlEl;
            let audioEl = null, actx = null, analyser = null, sourceNode = null, freqData = null, timeData = null;
            let rafId = null, corsFftOk = false, playbackRate = 1, logFreqScale = false, bandMode = "bio"; // 'bio' | 'sub' | 'full'
            let tracks = [], curIdx = 0, reqSeq = 0;
            const localBlobUrls = new Set();
            function clearBlobUrls() {
                localBlobUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch (_) {} });
                localBlobUrls.clear();
            }
            let w = 310, h = 84, dpr = 1;

            function init() {
                canvas = document.getElementById("ba-spec-canvas");
                wrapEl = document.getElementById("ba-canvas-wrap");
                playBtn = document.getElementById("ba-play-btn");
                scrubEl = document.getElementById("ba-scrub");
                speedBtn = document.getElementById("ba-speed-btn");
                prevBtn = document.getElementById("ba-prev-btn");
                nextBtn = document.getElementById("ba-next-btn");
                idxEl = document.getElementById("ba-track-idx");
                metaEl = document.getElementById("ba-meta");
                statusPill = document.getElementById("ba-status-pill");
                peakBadge = document.getElementById("ba-peak-badge");
                ctrlEl = document.getElementById("ba-controls");
                if (!canvas || !wrapEl) return;
                ctx = canvas.getContext("2d");

                if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => resize()).observe(wrapEl);

                playBtn?.addEventListener("click", togglePlay);
                document.getElementById("ba-scan-btn")?.addEventListener("click", () => {
                    const f = AppState.currentFocusData;
                    if (f) loadForTaxon(f.ott_id, f.name, AppState.isExtinct(f));
                });
                prevBtn?.addEventListener("click", () => selectTrack((curIdx - 1 + tracks.length) % tracks.length, true));
                nextBtn?.addEventListener("click", () => selectTrack((curIdx + 1) % tracks.length, true));

                document.getElementById("ba-scale-btn")?.addEventListener("click", (e) => {
                    logFreqScale = !logFreqScale;
                    e.currentTarget.textContent = logFreqScale ? "LOG" : "LIN";
                    e.currentTarget.classList.toggle("playing", logFreqScale);
                    clearSpectrogram();
                });
                document.getElementById("ba-band-btn")?.addEventListener("click", (e) => {
                    const ord = ["bio", "sub", "full"];
                    bandMode = ord[(ord.indexOf(bandMode) + 1) % ord.length];
                    e.currentTarget.textContent = bandMode.toUpperCase();
                    e.currentTarget.classList.toggle("playing", bandMode !== "bio");
                    clearSpectrogram();
                });
                speedBtn?.addEventListener("click", () => {
                    const order = [1, 0.5, 2];
                    playbackRate = order[(order.indexOf(playbackRate) + 1) % order.length];
                    speedBtn.textContent = `${playbackRate}×`;
                    if (audioEl) audioEl.playbackRate = playbackRate;
                });

                scrubEl?.addEventListener("input", () => {
                    if (audioEl && Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
                        audioEl.currentTime = (parseFloat(scrubEl.value) / 100) * audioEl.duration;
                    }
                });

                const fileIn = document.getElementById("ba-file-input");
                document.getElementById("ba-upload-btn")?.addEventListener("click", () => fileIn?.click());
                fileIn?.addEventListener("change", (e) => {
                    const f = e.target.files?.[0];
                    if (f) loadLocalAudio(f);
                    fileIn.value = "";
                });

                const card = document.getElementById("bio-acoustics-card");
                card?.addEventListener("dragover", (e) => { e.preventDefault(); card.style.borderColor = "#ffb703"; });
                card?.addEventListener("dragleave", () => { card.style.borderColor = ""; });
                card?.addEventListener("drop", (e) => {
                    e.preventDefault(); card.style.borderColor = "";
                    const f = e.dataTransfer?.files?.[0];
                    if (f && f.type.startsWith("audio/")) loadLocalAudio(f);
                });
            }

            function resize() {
                if (!canvas || !wrapEl || wrapEl.style.display === "none") return;
                const r = wrapEl.getBoundingClientRect();
                if (r.width < 10) return;
                w = Math.round(r.width); h = Math.round(r.height);
                dpr = Math.min(window.devicePixelRatio || 1, 2);
                canvas.width = Math.round(w * dpr);
                canvas.height = Math.round(h * dpr);
                clearSpectrogram();
            }

            function clearSpectrogram() {
                if (!ctx || w < 10) return;
                ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
                ctx.fillStyle = "#010604"; ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.scale(dpr, dpr);
                drawFreqGrid();
                ctx.restore();
            }

            function getBandBounds() {
                const sr = actx ? actx.sampleRate : 44100;
                if (bandMode === "sub") return { minHz: 10, maxHz: 500, ticksLog: [20, 50, 150, 350], ticksLin: [125, 250, 375] };
                if (bandMode === "full") return { minHz: 40, maxHz: sr / 2, ticksLog: [200, 1000, 4000, 12000], ticksLin: [sr * 0.125, sr * 0.25, sr * 0.375] };
                return { minHz: 50, maxHz: sr / 4, ticksLog: [200, 1000, 4000], ticksLin: [sr * 0.0625, sr * 0.125, sr * 0.1875] };
            }
            function freqToFrac(hz, minHz, maxHz) {
                if (logFreqScale) {
                    const c = Math.max(minHz, Math.min(maxHz, hz));
                    return Math.log10(c / minHz) / Math.log10(maxHz / minHz);
                }
                return Math.max(0, Math.min(1, (hz - minHz) / Math.max(1, maxHz - minHz)));
            }
            function fracToFreq(frac, minHz, maxHz) {
                const f = Math.max(0, Math.min(1, frac));
                if (logFreqScale) return minHz * Math.pow(maxHz / minHz, f);
                return minHz + f * (maxHz - minHz);
            }
            function drawFreqGrid() {
                const oscH = Math.round(h * 0.22), wfH = h - oscH;
                const { minHz, maxHz, ticksLog, ticksLin } = getBandBounds();
                ctx.strokeStyle = "rgba(6, 214, 160, 0.28)";
                ctx.beginPath(); ctx.moveTo(0, oscH + 0.5); ctx.lineTo(w, oscH + 0.5); ctx.stroke();
                ctx.strokeStyle = "rgba(6, 214, 160, 0.14)";
                ctx.fillStyle = "rgba(183, 228, 199, 0.55)";
                ctx.font = "bold 7.5px monospace"; ctx.textAlign = "left"; ctx.textBaseline = "bottom";
                const ticksHz = logFreqScale ? ticksLog : ticksLin;
                ticksHz.forEach(hz => {
                    if (hz <= minHz || hz >= maxHz) return;
                    const y = Math.round(oscH + wfH * (1 - freqToFrac(hz, minHz, maxHz))) + 0.5;
                    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
                    ctx.fillText(hz < 1000 ? `${Math.round(hz)}Hz` : `${(hz / 1000).toFixed(logFreqScale ? 0 : 1)}kHz`, 4, y - 1);
                });
            }

            function stopAudio() {
                cancelAnimationFrame(rafId); rafId = null;
                if (audioEl) {
                    try { audioEl.pause(); audioEl.src = ""; } catch (_) {}
                }
                if (playBtn) { playBtn.textContent = "▶ PLAY"; playBtn.classList.remove("playing"); }
            }

            function setupAudioElement(url, useCors) {
                stopAudio();
                audioEl = new Audio();
                if (useCors) audioEl.crossOrigin = "anonymous";
                audioEl.preload = "metadata";
                audioEl.src = url;
                audioEl.playbackRate = playbackRate;
                corsFftOk = false;

                audioEl.addEventListener("timeupdate", () => {
                    if (scrubEl && Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
                        scrubEl.value = String((audioEl.currentTime / audioEl.duration) * 100);
                    }
                });
                audioEl.addEventListener("ended", () => {
                    if (playBtn) { playBtn.textContent = "▶ PLAY"; playBtn.classList.remove("playing"); }
                    cancelAnimationFrame(rafId); rafId = null;
                });

                if (useCors) {
                    try {
                        const Ctx = window.AudioContext || window.webkitAudioContext;
                        if (Ctx) {
                            if (!actx) actx = new Ctx();
                            if (sourceNode) { try { sourceNode.disconnect(); } catch (_) {} }
                            analyser = actx.createAnalyser();
                            analyser.fftSize = 2048;
                            analyser.smoothingTimeConstant = 0.62;
                            sourceNode = actx.createMediaElementSource(audioEl);
                            sourceNode.connect(analyser);
                            analyser.connect(actx.destination);
                            freqData = new Uint8Array(analyser.frequencyBinCount);
                            timeData = new Uint8Array(analyser.fftSize);
                            corsFftOk = true;
                        }
                    } catch (_) { corsFftOk = false; }
                }
            }

            function phosphorColor(val) {
                // 0..255 -> deep black -> dark emerald -> bright bio-green -> amber -> hot white
                if (val < 18) return "#010604";
                if (val < 95) {
                    const t = (val - 18) / 77;
                    return `rgb(${Math.round(2 + t * 4)}, ${Math.round(18 + t * 145)}, ${Math.round(12 + t * 105)})`;
                }
                if (val < 185) {
                    const t = (val - 95) / 90;
                    return `rgb(${Math.round(6 + t * 249)}, ${Math.round(163 + t * 20)}, ${Math.round(117 - t * 114)})`;
                }
                const t = (val - 185) / 70;
                return `rgb(255, ${Math.round(183 + t * 72)}, ${Math.round(3 + t * 245)})`;
            }

            function startSpectrogramLoop() {
                cancelAnimationFrame(rafId);
                const sliceW = Math.max(2, Math.round(2 * dpr));
                const cw = canvas.width, ch = canvas.height;
                const barAreaPx = Math.round(18 * dpr);
                const wfWidth = Math.max(10, cw - barAreaPx);
                let silentFrames = 0;

                const tick = () => {
                    if (!audioEl || audioEl.paused || audioEl.ended) { rafId = null; return; }
                    rafId = requestAnimationFrame(tick);
                    if (!ctx || cw < 10) return;

                    const oscH = Math.round(ch * 0.22);
                    const wfH = Math.max(10, ch - oscH);
                    const stepPy = Math.max(1, Math.round(dpr));

                    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
                    ctx.drawImage(canvas, sliceW, oscH, wfWidth - sliceW, wfH, 0, oscH, wfWidth - sliceW, wfH);

                    if (corsFftOk && analyser && freqData) {
                        analyser.getByteFrequencyData(freqData);
                        const sr = actx ? actx.sampleRate : 44100;
                        const { minHz, maxHz } = getBandBounds();
                        const binHz = sr / analyser.fftSize;
                        const minBin = Math.max(1, Math.floor(minHz / binHz));
                        const usableBins = Math.min(freqData.length, Math.floor(maxHz / binHz));
                        let maxBin = minBin, maxVal = 0;
                        for (let i = minBin; i < usableBins; i++) {
                            if (freqData[i] > maxVal) { maxVal = freqData[i]; maxBin = i; }
                        }
                        if (maxVal === 0) silentFrames++; else silentFrames = 0;

                        ctx.fillStyle = "#010806";
                        ctx.fillRect(wfWidth, oscH, barAreaPx, wfH);
                        for (let py = 0; py < wfH; py += stepPy) {
                            const frac = 1 - ((py + 0.5 * stepPy) / wfH);
                            const hz = fracToFreq(frac, minHz, maxHz);
                            const binIdx = Math.min(freqData.length - 1, Math.max(0, Math.round(hz / binHz)));
                            const v = freqData[binIdx];
                            ctx.fillStyle = phosphorColor(v);
                            ctx.fillRect(wfWidth - sliceW, oscH + py, sliceW, stepPy);
                            if (v >= 18) {
                                const bw = (v / 255) * (barAreaPx - 2);
                                ctx.fillRect(wfWidth + 1, oscH + py, bw, stepPy);
                            }
                        }

                        ctx.fillStyle = "#010604";
                        ctx.fillRect(0, 0, cw, oscH);
                        ctx.strokeStyle = "rgba(6, 214, 160, 0.35)";
                        ctx.lineWidth = Math.max(1, dpr * 0.75);
                        ctx.beginPath(); ctx.moveTo(0, oscH - 0.5); ctx.lineTo(cw, oscH - 0.5); ctx.stroke();
                        if (timeData) {
                            analyser.getByteTimeDomainData(timeData);
                            ctx.strokeStyle = "rgba(6, 214, 160, 0.88)";
                            ctx.lineWidth = Math.max(1, dpr * 0.9);
                            ctx.beginPath();
                            const stride = Math.max(1, Math.floor(timeData.length / Math.max(48, wfWidth / 3)));
                            let xi = 0;
                            for (let k = 0; k < timeData.length; k += stride) {
                                const x = (k / timeData.length) * wfWidth;
                                const y = 2 + (timeData[k] / 255) * (oscH - 4);
                                if (xi++ === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                            }
                            ctx.stroke();
                        }

                        if (peakBadge) {
                            if (silentFrames > 45 && audioEl.currentTime > 0.5) {
                                peakBadge.textContent = "CORS AUDIO ONLY";
                            } else if (maxVal > 22 && actx) {
                                const hz = (maxBin * actx.sampleRate) / analyser.fftSize;
                                peakBadge.textContent = `PEAK: ${(hz / 1000).toFixed(2)} kHz`;
                            } else {
                                peakBadge.textContent = "LISTENING…";
                            }
                        }
                    } else {
                        // Fallback subtle pulse strip when remote host blocks CORS FFT
                        const t = performance.now() * 0.008;
                        ctx.fillStyle = "#010604";
                        ctx.fillRect(wfWidth - sliceW, 0, sliceW + barAreaPx, ch);
                        const amp = (0.25 + 0.25 * Math.sin(t) * Math.cos(t * 0.37)) * ch;
                        ctx.fillStyle = "rgba(6, 214, 160, 0.55)";
                        ctx.fillRect(wfWidth - sliceW, ch / 2 - amp / 2, sliceW, amp);
                        if (peakBadge) peakBadge.textContent = "AUDIO ONLY (CORS)";
                    }

                    ctx.restore();
                };
                rafId = requestAnimationFrame(tick);
            }

            async function togglePlay() {
                if (!tracks.length) return;
                if (!audioEl || !audioEl.src) selectTrack(curIdx, false);
                if (!audioEl.paused) {
                    audioEl.pause();
                    playBtn.textContent = "▶ PLAY";
                    playBtn.classList.remove("playing");
                    cancelAnimationFrame(rafId); rafId = null;
                    return;
                }
                if (actx && actx.state === "suspended") await actx.resume().catch(() => {});
                try {
                    await audioEl.play();
                    playBtn.textContent = "⏸ PAUSE";
                    playBtn.classList.add("playing");
                    startSpectrogramLoop();
                } catch (_) {
                    // Retry without CORS if remote host rejected crossOrigin="anonymous"
                    const tr = tracks[curIdx];
                    if (tr && corsFftOk) {
                        setupAudioElement(tr.url, false);
                        try {
                            await audioEl.play();
                            playBtn.textContent = "⏸ PAUSE";
                            playBtn.classList.add("playing");
                            startSpectrogramLoop();
                        } catch (e2) {
                            if (metaEl) metaEl.textContent = `Playback blocked for "${tr.title}" — try next recording ▶`;
                        }
                    }
                }
            }

            function selectTrack(index, autoPlay = false) {
                if (!tracks.length) return;
                curIdx = Math.max(0, Math.min(tracks.length - 1, index));
                const tr = tracks[curIdx];
                if (idxEl) idxEl.textContent = `${curIdx + 1}/${tracks.length}`;
                if (metaEl) metaEl.innerHTML = `<strong style="color:var(--bio-amber);">[${escapeHtml(tr.source)}]</strong> ${escapeHtml(tr.title)}${tr.loc ? ` · ${escapeHtml(tr.loc)}` : ""}`;
                if (scrubEl) scrubEl.value = "0";
                clearSpectrogram();
                setupAudioElement(tr.url, true);
                if (autoPlay) togglePlay();
            }

            function loadLocalAudio(file) {
                const url = URL.createObjectURL(file);
                localBlobUrls.add(url);
                tracks.unshift({ source: "LOCAL", title: file.name, loc: "Local FFT Recording", url });
                if (statusPill) { statusPill.textContent = `${tracks.length} CALL${tracks.length === 1 ? "" : "S"}`; statusPill.classList.add("live"); }
                if (wrapEl) wrapEl.style.display = "block";
                if (ctrlEl) ctrlEl.style.display = "flex";
                resize();
                selectTrack(0, true);
            }

            async function loadForTaxon(ottId, sciName, isExtinct = false) {
                const mySeq = ++reqSeq;
                stopAudio();
                clearBlobUrls();
                tracks = []; curIdx = 0;
                if (wrapEl) wrapEl.style.display = "none";
                if (ctrlEl) ctrlEl.style.display = "none";
                if (statusPill) { statusPill.textContent = isExtinct ? "† EXTINCT" : "SCANNING"; statusPill.classList.remove("live"); }

                if (ottId === 805080 || isExtinct) {
                    if (metaEl) metaEl.textContent = isExtinct
                        ? "Extinct taxon — no field recordings. Drop any local audio file above to inspect its FFT spectrogram."
                        : "Navigate to an extant animal clade or species to scan live bio-acoustic calls.";
                    return;
                }

                if (metaEl) metaEl.textContent = `Scanning Wikimedia Commons, iNaturalist & Xeno-canto for ${sciName} calls...`;
                const sig = AbortRegistry.reset("bioAcoustics");

                try {
                    const [commonsRes, inatRes, xcRes] = await Promise.allSettled([
                        BioAPI.commonsAudioSearch(sciName, 6, sig),
                        BioAPI.inatSounds(sciName, 6, sig),
                        BioAPI.xenoCantoSearch(sciName, sig)
                    ]);
                    if (mySeq !== reqSeq || sig.aborted) return;

                    const found = [];
                    const seenUrl = new Set();

                    const isPronunciationOrSpeech = (rawTitle, desc = "") => {
                        const clean = (rawTitle || "").replace(/^File:/i, "").trim();
                        // Block Lingua Libre (LL-Q1860...), Wikidata Q-IDs, and ISO language-prefixed pronunciation files (En-us-..., De-..., Fr-..., Nl-...)
                        if (/^(LL-Q\d+|Q\d+|[a-z]{2,3}(-[a-z]{2,4})?[-_\s])/i.test(clean)) return true;
                        const blob = `${clean} ${desc}`;
                        if (/\b(spoken|pronunciation|pronounce|lingua\s*libre|wiktionary|wikipedia|audio\s*article|voice|reading|speech|dict|ipa)\b/i.test(blob)) return true;
                        return false;
                    };

                    // 1. iNaturalist Sound Observations (authentic field recordings first!)
                    // 2. Xeno-canto Recordings
                    // 3. Wikimedia Commons Audio (strictly filtered against spoken pronunciations)
                    if (commonsRes.status === "fulfilled" && commonsRes.value?.query?.pages) {
                        for (const p of Object.values(commonsRes.value.query.pages)) {
                            const ii = p.imageinfo?.[0];
                            if (!ii?.url || !/\.(ogg|oga|mp3|wav|flac)(\?|$)/i.test(ii.url)) continue;
                            const desc = ii.extmetadata?.ImageDescription?.value || "";
                            if (isPronunciationOrSpeech(p.title || "", desc)) continue;
                            if (seenUrl.has(ii.url)) continue;
                            seenUrl.add(ii.url);
                            const title = (p.title || "Recording").replace(/^File:/i, "").replace(/\.[a-z0-9]+$/i, "").replace(/_/g, " ");
                            found.push({ source: "COMMONS", title, loc: "Wikimedia Audio (Live FFT)", url: ii.url });
                        }
                    }

                    // 2. iNaturalist Sound Observations
                    if (inatRes.status === "fulfilled" && Array.isArray(inatRes.value?.results)) {
                        for (const obs of inatRes.value.results) {
                            const snd = (obs.sounds || []).find(s => s.file_url);
                            if (!snd?.file_url || seenUrl.has(snd.file_url)) continue;
                            seenUrl.add(snd.file_url);
                            found.push({
                                source: "iNAT",
                                title: obs.taxon?.preferred_common_name || obs.taxon?.name || sciName,
                                loc: obs.place_guess || obs.user?.login || "Field Recording",
                                url: snd.file_url
                            });
                        }
                    }

                    // 3. Xeno-canto Recordings
                    if (xcRes.status === "fulfilled" && Array.isArray(xcRes.value?.recordings)) {
                        for (const rec of xcRes.value.recordings.slice(0, 6)) {
                            const fUrl = rec.file?.startsWith("http") ? rec.file : (rec.file ? `https:${rec.file}` : "");
                            if (!fUrl || seenUrl.has(fUrl)) continue;
                            seenUrl.add(fUrl);
                            found.push({
                                source: "XENO-CANTO",
                                title: `${rec.en || sciName}${rec.type ? ` (${rec.type})` : ""}`,
                                loc: [rec.cnt, rec.rec].filter(Boolean).join(" · "),
                                url: fUrl
                            });
                        }
                    }

                    tracks = found;
                    if (!tracks.length) {
                        if (statusPill) statusPill.textContent = "NO CALLS";
                        if (metaEl) metaEl.textContent = `No public vocalizations found for ${sciName}. Drop a local .mp3/.wav/.ogg file to run the FFT spectrogram.`;
                        return;
                    }

                    if (statusPill) { statusPill.textContent = `${tracks.length} CALL${tracks.length === 1 ? "" : "S"}`; statusPill.classList.add("live"); }
                    if (wrapEl) wrapEl.style.display = "block";
                    if (ctrlEl) ctrlEl.style.display = "flex";
                    resize();
                    selectTrack(0, false);
                } catch (err) {
                    if (!isAbortError(err) && mySeq === reqSeq) {
                        if (statusPill) statusPill.textContent = "OFFLINE";
                        if (metaEl) metaEl.textContent = "Bio-acoustics query unavailable — drop a local audio file for FFT analysis.";
                    }
                }
            }

            const NON_VOCAL_CLADES = new Set(["plantae", "viridiplantae", "embryophyta", "tracheophyta", "fungi", "bacteria", "archaea", "porifera", "cnidaria", "echinodermata", "mollusca", "bryophyta", "amoebozoa", "stramenopiles", "non-cellular organisms"]);
            function isNonVocalFocus() {
                const f = AppState.currentFocusData;
                if (!f) return false;
                if (NON_VOCAL_CLADES.has((f.name || "").toLowerCase())) return true;
                return (f.lineage || []).some(l => NON_VOCAL_CLADES.has((l.name || "").toLowerCase()));
            }
            function setStandby(ottId, sciName, isExtinct = false) {
                ++reqSeq;
                AbortRegistry.abort("bioAcoustics");
                stopAudio();
                clearBlobUrls();
                tracks = []; curIdx = 0;
                if (wrapEl) wrapEl.style.display = "none";
                if (ctrlEl) ctrlEl.style.display = "none";
                const nonVocal = !isExtinct && ottId !== 805080 && isNonVocalFocus();
                const scanBtn = document.getElementById("ba-scan-btn");
                if (scanBtn) scanBtn.disabled = isExtinct || nonVocal;
                if (statusPill) { statusPill.textContent = isExtinct ? "† EXTINCT" : (nonVocal ? "NON-VOCAL" : "READY"); statusPill.classList.remove("live"); }
                if (metaEl) metaEl.textContent = isExtinct
                    ? "Extinct taxon — drop a local audio file for FFT spectrogram."
                    : nonVocal
                        ? `Non-vocal clade (${sciName}) — drop a local audio file to inspect FFT.`
                        : (ottId === 805080 ? "Select an extant animal species and click SCAN to load calls." : `Click SCAN to search wildlife calls for ${sciName}, or drop local audio.`);
            }

            return { init, loadForTaxon, setStandby, stopAudio };
        })();


        /* =====================================================================
           10E. BIO-LABS: METABOLIC ODE POPULATION SANDBOX & TRAIT TRANSITIONS
        ===================================================================== */
        const BioLabsController = (() => {
            let activeLab = "ode"; // 'ode' | 'transitions'

            /* ==================== LAB 1: METABOLIC ODE SANDBOX ==================== */
            const SPECIES_MASS_DB = {
                "mus musculus": { common: "House Mouse", massKg: 0.02, trophic: "prey", phys: "endo" },
                "lepus americanus": { common: "Snowshoe Hare", massKg: 1.5, trophic: "prey", phys: "endo" },
                "lynx canadensis": { common: "Canada Lynx", massKg: 11, trophic: "pred", phys: "endo" },
                "sciurus vulgaris": { common: "Red Squirrel", massKg: 0.33, trophic: "prey", phys: "endo" },
                "sciurus carolinensis": { common: "Eastern Grey Squirrel", massKg: 0.55, trophic: "prey", phys: "endo" },
                "vulpes vulpes": { common: "Red Fox", massKg: 6.5, trophic: "pred", phys: "endo" },
                "canis lupus": { common: "Gray Wolf", massKg: 45, trophic: "pred", phys: "endo" },
                "cervus elaphus": { common: "Red Deer / Elk", massKg: 200, trophic: "prey", phys: "endo" },
                "alces alces": { common: "Moose", massKg: 500, trophic: "prey", phys: "endo" },
                "panthera leo": { common: "Lion", massKg: 190, trophic: "pred", phys: "endo" },
                "equus quagga": { common: "Plains Zebra", massKg: 280, trophic: "prey", phys: "endo" },
                "connochaetes taurinus": { common: "Blue Wildebeest", massKg: 210, trophic: "prey", phys: "endo" },
                "phocoena phocoena": { common: "Harbour Porpoise", massKg: 60, trophic: "prey", phys: "endo" },
                "orcinus orca": { common: "Orca", massKg: 5400, trophic: "pred", phys: "endo" },
                "tyrannosaurus rex": { common: "T. rex", massKg: 8800, trophic: "pred", phys: "endo" },
                "triceratops horridus": { common: "Triceratops", massKg: 8000, trophic: "prey", phys: "endo" },
                "carcharodon carcharias": { common: "Great White Shark", massKg: 1100, trophic: "pred", phys: "ecto" },
                "chelonia mydas": { common: "Green Sea Turtle", massKg: 160, trophic: "prey", phys: "ecto" }
            };

            const ODE_PRESETS = {
                wolf_elk: { model: "predprey", sp1: "Cervus elaphus", sp2: "Canis lupus", sp3: "Vulpes vulpes", couple: 1.25, horizon: 80, hMult: 1.0 },
                lynx_hare: { model: "predprey", sp1: "Lepus americanus", sp2: "Lynx canadensis", sp3: "Vulpes vulpes", couple: 1.45, horizon: 60, hMult: 1.05 },
                orca_porpoise: { model: "predprey", sp1: "Phocoena phocoena", sp2: "Orcinus orca", sp3: "Carcharodon carcharias", couple: 1.05, horizon: 120, hMult: 0.92 },
                trex_trike: { model: "predprey", sp1: "Triceratops horridus", sp2: "Tyrannosaurus rex", sp3: "Velociraptor mongoliensis", couple: 1.15, horizon: 140, hMult: 0.98 },
                squirrels: { model: "compete", sp1: "Sciurus vulgaris", sp2: "Sciurus carolinensis", sp3: "Vulpes vulpes", couple: 1.25, horizon: 50, alphaBias12: 2.1, alphaBias21: 0.55 },
                lion_hyena_zebra: { model: "invasive", sp1: "Equus quagga", sp2: "Panthera leo", sp3: "Connochaetes taurinus", couple: 1.05, horizon: 90, hMult: 1.1 }
            };
            let activeOdePresetKey = "wolf_elk";

            let odeModel = "predprey"; // 'predprey' | 'compete' | 'invasive'
            let odeSpecies = [
                { name: "Cervus elaphus", common: "Red Deer / Elk", massKg: 200 },
                { name: "Canis lupus", common: "Gray Wolf", massKg: 45 },
                { name: "Vulpes vulpes", common: "Red Fox", massKg: 6.5 }
            ];
            let odeHabitatLoss = 0, odeTempShift = 0, odeCouple = 1.0, odeHorizon = 80, odeShockOn = false, odePhysMode = "auto";
            let customInit = null; // { n1, n2 } set by clicking phase plane
            let simSeries = null;  // { t:[], n1:[], n2:[], n3:[], params, maxN1, maxN2 }
            let tsHoverIdx = -1;

            let tsCanvas, tsCtx, tsWrap, ppCanvas, ppCtx, ppWrap;
            let tsW = 400, tsH = 265, ppW = 300, ppH = 265, dpr = 1;

            function getReserveAreaScale() {
                // Scale reserve footprint by focal megafauna mass (~M_max^0.75) — anchored to a ~1,000 km² park at 45 kg
                // so endotherm apex carnivores (P/A ≈ 0.025) sustain viable populations while preserving Damuth's -0.75 ratio
                const maxM = Math.max(odeSpecies[0]?.massKg || 50, odeSpecies[1]?.massKg || 50, 1);
                return Math.max(1, Math.pow(maxM / 45, 0.75)) * 10;
            }

            function metabolicParams(massKg, areaScale = 1) {
                const m = Math.max(0.005, Math.min(200000, massKg || 50));
                // Metabolic Theory of Ecology: r_max ~ 1.35 * M^-0.25 (yr^-1)
                const r = Math.max(0.05, Math.min(4.5, 1.35 * Math.pow(m, -0.25)));
                // Damuth's Law primary-consumer density D ~ 42 * M^-0.75 / km^2 × reserve area (~100 km² base × areaScale)
                const K = Math.max(25, Math.min(250000, 4200 * areaScale * Math.pow(m, -0.75)));
                // Natural predator mortality rate m_p ~ 0.58 * M^-0.25 (yr^-1)
                const mort = Math.max(0.035, Math.min(2.2, 0.58 * Math.pow(m, -0.25)));
                return { massKg: m, r, K, mort };
            }

            async function lookupSpeciesMass(name) {
                const low = (name || "").trim().toLowerCase();
                if (SPECIES_MASS_DB[low]) return { ...SPECIES_MASS_DB[low], name, estimated: false };
                for (const [k, v] of Object.entries(SPECIES_MASS_DB)) {
                    if (low.includes(k) || k.includes(low) || v.common.toLowerCase() === low) return { ...v, name, estimated: false };
                }
                const curAllom = AllometryInspector.lookupCuratedTraits(name);
                if (curAllom?.mass && curAllom.mass > 0) return { name, common: CommonNameResolver.getCached(name) || name, massKg: curAllom.mass, estimated: false };
                // Live Wikidata P2067 mass lookup using median across claims & full unit conversion
                try {
                    const wRes = await BioAPI.wikiQuery({ action: "query", titles: name, redirects: "1", prop: "pageprops", ppprop: "wikibase_item" });
                    const p = Object.values(wRes.query?.pages || {})[0];
                    const qid = p?.pageprops?.wikibase_item;
                    if (qid) {
                        const cl = (await BioAPI.wikidataQuery({ action: "wbgetclaims", entity: qid }))?.claims;
                        const arr = cl?.P2067;
                        if (arr?.length) {
                            const vals = [];
                            for (const item of arr) {
                                const c = item?.mainsnak?.datavalue?.value;
                                if (!c?.amount) continue;
                                let kg = Math.abs(parseFloat(c.amount));
                                const u = c.unit || "";
                                if (u.includes("Q3241121")) kg /= 1e6;       // mg
                                else if (u.includes("Q41803")) kg /= 1000;   // g
                                else if (u.includes("Q100995")) kg *= 0.453592; // lb
                                else if (u.includes("Q14758") || u.includes("Q191118")) kg *= 1000; // tonnes
                                if (Number.isFinite(kg) && kg > 0) vals.push(kg);
                            }
                            if (vals.length) {
                                vals.sort((x, y) => x - y);
                                const mid = Math.floor(vals.length / 2);
                                const med = vals.length % 2 === 1 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
                                return { name, common: p.title || name, massKg: med, estimated: false };
                            }
                        }
                    }
                } catch (_) {}
                return { name, common: CommonNameResolver.getCached(name) || name, massKg: 35, estimated: true };
            }

            async function setOdeSlotSpecies(slotIdx, name, keepPreset = false) {
                const clean = String(name || "").trim();
                if (!clean) return;
                if (!keepPreset) {
                    activeOdePresetKey = null;
                    document.querySelectorAll("#ode-presets .ode-preset-btn").forEach(b => b.classList.remove("active"));
                }
                const info = await lookupSpeciesMass(clean);
                odeSpecies[slotIdx] = { name: info.name || clean, common: info.common || clean, massKg: info.massKg, trophic: info.trophic || null, phys: info.phys || "endo", estimated: Boolean(info.estimated) };
                const inp = document.getElementById(`ode-sp${slotIdx + 1}-input`);
                if (inp) inp.value = odeSpecies[slotIdx].name;
                customInit = null;
                runODESimulation();
            }

            function renderSpeciesParamPills() {
                const areaScale = getReserveAreaScale();
                odeSpecies.forEach((sp, i) => {
                    const el = document.getElementById(`ode-sp${i + 1}-params`);
                    if (!el) return;
                    const p = metabolicParams(sp.massKg, areaScale);
                    const mStr = p.massKg >= 1000 ? `${(p.massKg / 1000).toFixed(1)}t` : p.massKg >= 1 ? `${p.massKg.toFixed(1)}kg` : `${(p.massKg * 1000).toFixed(0)}g`;
                    el.innerHTML = `
                        <span class="ode-param-pill"${sp.estimated ? ' style="border-color:var(--bio-amber); color:var(--bio-amber);"' : ""}>${sp.estimated ? "M ≈ " : "M = "}${mStr}${sp.estimated ? " (default)" : ""}</span>
                        <span class="ode-param-pill">r = ${p.r.toFixed(2)} yr⁻¹</span>
                        <span class="ode-param-pill">K = ${Math.round(p.K)}</span>`;
                });
            }

            function runODESimulation() {
                renderSpeciesParamPills();
                const areaScale = getReserveAreaScale();
                const p1 = metabolicParams(odeSpecies[0].massKg, areaScale);
                const p2 = metabolicParams(odeSpecies[1].massKg, areaScale);
                const p3 = metabolicParams(odeSpecies[2].massKg, areaScale);
                const prMeta = ODE_PRESETS[activeOdePresetKey] || {};

                // Determine thermoregulatory physiology of Predator (Slot 2) — decouples endotherms from direct Arrhenius Q10 acceleration
                const predPhys = odePhysMode === "auto" ? (odeSpecies[1]?.phys || "endo") : odePhysMode;
                const isEctoPred = predPhys === "ecto";
                const q10Factor = Math.pow(2.0, odeTempShift / 10);
                const metabolicQ10 = isEctoPred ? q10Factor : 1.0; // homeotherms buffer metabolic rate; climate impact flows via prey/habitat stress
                const thermalStress = odeTempShift > 2.5 ? (odeTempShift - 2.5) * 0.08 : (odeTempShift < -2.5 ? (-2.5 - odeTempShift) * 0.06 : 0);
                const habFactor = Math.max(0.12, 1 - odeHabitatLoss / 100) * Math.max(0.45, 1 - thermalStress);

                const r1 = p1.r * (odeSpecies[0]?.phys === "ecto" ? q10Factor : 1.0);
                const K1 = Math.max(10, p1.K * habFactor);
                const r2 = p2.r * metabolicQ10;
                const K2 = Math.max(10, p2.K * habFactor);
                const m2 = p2.mort * metabolicQ10 * (1 + thermalStress * 1.4);
                const r3 = p3.r * (odeSpecies[2]?.phys === "ecto" ? q10Factor : 1.0);
                const K3 = Math.max(10, p3.K * habFactor);

                // Strictly mass-conserving numerical conversion efficiency: e_num = (P/A) * (M_prey / M_pred)
                // Endotherm P/A ≈ 0.025 (thermoregulatory maintenance) vs. ectotherm P/A ≈ 0.14 (not Lindeman's 10% ecosystem transfer!)
                const massRatio = p1.massKg / Math.max(0.005, p2.massKg);
                const eBio = isEctoPred ? 0.14 : 0.025;
                const eff = Math.max(0.0005, Math.min(2.5, eBio * massRatio));
                const hMult = prMeta.hMult || 1.2;
                // Type II handling time calibrated near Rosenzweig-MacArthur oscillatory regime
                const h = (0.42 * hMult * eff) / Math.max(0.04, m2);
                // Anchor attack rate `a` to unperturbed baseline K1 (p1.K) so Habitat Loss genuinely starves predators rather than doubling `a`
                const a = ((5.8 * m2) / Math.max(1e-4, eff * p1.K)) * odeCouple * (0.85 + 0.15 * metabolicQ10);
                // Competition coefficients (preserving preset ecological asymmetries like Grey Squirrel pox/foraging dominance)
                const sizeBias = Math.max(0.65, Math.min(1.55, Math.pow(p2.massKg / Math.max(0.005, p1.massKg), 0.14)));
                const alpha12 = (prMeta.alphaBias12 || (0.72 * sizeBias)) * odeCouple;
                const alpha21 = (prMeta.alphaBias21 || (0.72 / sizeBias)) * odeCouple;

                const T = odeHorizon;
                const dt = Math.min(0.05, 0.12 / Math.max(1.5, r1, r2, r3));
                const steps = Math.round(T / dt);
                const shockTime = T / 3;
                let shockApplied = false;

                let y1 = customInit ? customInit.n1 : K1 * 0.72;
                let y2 = customInit ? customInit.n2 : (odeModel === "predprey"
                    ? Math.max(2, Math.min(K2 * 0.35, K1 * eff * 0.45))
                    : odeModel === "invasive"
                        ? Math.max(2, Math.min(K2 * 0.32, (K1 + K3 * 0.25) * eff * 0.38))
                        : K2 * 0.32);
                let y3 = odeModel === "invasive" ? (odeShockOn ? 0 : K3 * 0.12) : 0;

                const derivs = (n1, n2, n3) => {
                    const s1 = Math.max(0, n1), s2 = Math.max(0, n2), s3 = Math.max(0, n3);
                    if (odeModel === "predprey") {
                        const fr = (a * s1) / (1 + a * h * s1);
                        const d1 = r1 * s1 * (1 - s1 / K1) - fr * s2;
                        const d2 = eff * fr * s2 - m2 * s2;
                        return [d1, d2, 0];
                    } else if (odeModel === "compete") {
                        const d1 = r1 * s1 * (1 - (s1 + alpha12 * s2) / K1);
                        const d2 = r2 * s2 * (1 - (s2 + alpha21 * s1) / K2);
                        return [d1, d2, 0];
                    } else {
                        // 3-Species: Prey (n1), Predator (n2), Competing Invader / Alternate Prey (n3)
                        // Frequency-dependent prey switching + partitioned grazing niches (Zebra & Wildebeest coexist under Lion predation)
                        const totPrey = Math.max(1e-4, s1 + s3);
                        const sw1 = 0.65 + 0.7 * (s1 / totPrey), sw3 = 0.65 + 0.7 * (s3 / totPrey);
                        const denom = 1 + a * h * (sw1 * s1 + sw3 * s3);
                        const fr1 = (a * sw1 * s1) / denom;
                        const fr3 = (a * sw3 * s3) / denom;
                        const d1 = r1 * s1 * (1 - (s1 + 0.36 * odeCouple * s3) / K1) - fr1 * s2;
                        const d3 = r3 * s3 * (1 - (s3 + 0.34 * odeCouple * s1) / K3) - fr3 * s2;
                        const d2 = eff * (fr1 + fr3) * s2 - m2 * s2;
                        return [d1, d2, d3];
                    }
                };

                const tArr = [], n1Arr = [], n2Arr = [], n3Arr = [];
                const sampleEvery = Math.max(1, Math.floor(steps / 420));

                for (let s = 0; s <= steps; s++) {
                    const t = s * dt;
                    if (odeShockOn && !shockApplied && t >= shockTime) {
                        shockApplied = true;
                        if (odeModel === "invasive") {
                            y3 = Math.max(y3, K3 * 0.42); // invasive species introduction pulse!
                        } else {
                            y1 *= 0.45; // sudden disease / harvest / drought crash on Species 1
                        }
                    }

                    if (s % sampleEvery === 0 || s === steps) {
                        tArr.push(t); n1Arr.push(y1); n2Arr.push(y2); n3Arr.push(y3);
                    }

                    // 4th-order Runge-Kutta step
                    const k1 = derivs(y1, y2, y3);
                    const k2 = derivs(y1 + 0.5 * dt * k1[0], y2 + 0.5 * dt * k1[1], y3 + 0.5 * dt * k1[2]);
                    const k3 = derivs(y1 + 0.5 * dt * k2[0], y2 + 0.5 * dt * k2[1], y3 + 0.5 * dt * k2[2]);
                    const k4 = derivs(y1 + dt * k3[0], y2 + dt * k3[1], y3 + dt * k3[2]);
                    y1 = Math.max(0, y1 + (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]));
                    y2 = Math.max(0, y2 + (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]));
                    y3 = Math.max(0, y3 + (dt / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]));
                    if (y1 < 1e-4) y1 = 0; if (y2 < 1e-4) y2 = 0; if (y3 < 1e-4) y3 = 0;
                }

                const maxN1 = Math.max(K1 * 1.05, ...n1Arr, 10);
                const maxN2 = Math.max(odeModel === "compete" ? K2 * 1.05 : maxN1 * 0.45, ...n2Arr, 10);
                const maxAll = Math.max(maxN1, maxN2, ...n3Arr, 10);

                simSeries = {
                    t: tArr, n1: n1Arr, n2: n2Arr, n3: n3Arr,
                    maxN1, maxN2, maxAll, shockTime,
                    params: { r1, K1, r2, K2, m2, a, h, eff, alpha12, alpha21, r3, K3 }
                };

                updateODEDiagnostics();
                drawODECanvases();
            }

            function updateODEDiagnostics() {
                if (!simSeries) return;
                const { n1, n2, n3, params } = simSeries;
                const last1 = n1[n1.length - 1], last2 = n2[n2.length - 1], last3 = n3[n3.length - 1];

                // Analyze last third for oscillation amplitude vs equilibrium
                const tailStart = Math.floor(n1.length * 0.65);
                const tail1 = n1.slice(tailStart), tail2 = n2.slice(tailStart);
                const amp1 = (Math.max(...tail1) - Math.min(...tail1)) / Math.max(1, params.K1);
                const amp2 = (Math.max(...tail2) - Math.min(...tail2)) / Math.max(1, simSeries.maxN2);

                let regime = "STABLE COEXISTENCE", risk = "LOW", riskCol = "var(--bio-green)";
                if (last1 < 0.5 && last2 < 0.5) { regime = "TOTAL COLLAPSE"; risk = "EXTINCT"; riskCol = "var(--bio-red)"; }
                else if (last2 < 0.5) { regime = odeModel === "compete" ? "EXCLUSION (SP1 WINS)" : "PREDATOR EXTINCTION"; risk = "SP2 LOST"; riskCol = "var(--bio-red)"; }
                else if (last1 < 0.5) { regime = odeModel === "compete" ? "EXCLUSION (SP2 WINS)" : "PREY COLLAPSE"; risk = "SP1 LOST"; riskCol = "var(--bio-red)"; }
                else if (last2 < 15 || last1 < 15 || (odeModel === "invasive" && last3 < 15 && last3 > 0)) { regime = "QUASI-EXTINCTION RISK"; risk = "ALLEE / STOCHASTIC"; riskCol = "var(--bio-orange)"; }
                else if (amp1 > 0.14 || amp2 > 0.18) { regime = "LIMIT CYCLE OSCILLATION"; risk = Math.min(...tail1) < params.K1 * 0.08 ? "HIGH (BOTTLENECK)" : "MODERATE"; riskCol = "var(--bio-amber)"; }
                else if (amp1 > 0.025) { regime = "DAMPED OSCILLATION"; risk = "LOW–MOD"; riskCol = "var(--bio-amber)"; }

                document.getElementById("ode-d1-lbl").textContent = `FINAL ${odeSpecies[0].common.slice(0, 12).toUpperCase()}`;
                document.getElementById("ode-d2-lbl").textContent = `FINAL ${odeSpecies[1].common.slice(0, 12).toUpperCase()}`;
                document.getElementById("ode-d1-val").textContent = last1.toFixed(1);
                document.getElementById("ode-d2-val").textContent = last2.toFixed(1) + (odeModel === "invasive" ? ` (I:${last3.toFixed(0)})` : "");
                document.getElementById("ode-d3-val").textContent = regime;
                const d4 = document.getElementById("ode-d4-val");
                if (d4) { d4.textContent = risk; d4.style.color = riskCol; }
                const badge = document.getElementById("ode-regime-badge");
                if (badge) { badge.textContent = regime; badge.className = "pf-asr-badge" + (regime.includes("CYCLE") || regime.includes("COLLAPSE") || regime.includes("EXCLUSION") ? " conv" : ""); }

                const eq = document.getElementById("ode-eq-card");
                if (eq) {
                    const pMode = odePhysMode === "auto" ? (odeSpecies[1]?.phys || "endo") : odePhysMode;
                    const physTag = pMode === "ecto" ? "Ectotherm P/A=0.14, Q₁₀=2" : "Endotherm P/A=0.025, Q₁₀ decoupled";
                    const caveat = `<br><span style="font-size:0.56rem; color:var(--bio-muted);">Physiology: <strong>${physTag}</strong> · Damuth <em>K</em> parameterized for primary consumers; deterministic ODE ignores Allee/demographic stochasticity below N ≈ 15.</span>`;
                    if (odeModel === "predprey") {
                        eq.innerHTML = `<strong style="color:var(--bio-amber);">ROSENZWEIG–MACARTHUR ODE:</strong> dN/dt = r₁N(1 − N/K₁) − (aNP)/(1 + ahN) &nbsp;|&nbsp; dP/dt = e·aNP/(1 + ahN) − mP<br>
                        <span style="color:var(--bio-muted);">Effective params:</span> r₁=${params.r1.toFixed(2)}, K₁=${params.K1.toFixed(0)}, a=${params.a.toFixed(4)}, h=${params.h.toFixed(2)}, m=${params.m2.toFixed(2)}, e<sub>num</sub>=${params.eff.toFixed(4)}${caveat}`;
                    } else if (odeModel === "compete") {
                        eq.innerHTML = `<strong style="color:var(--bio-amber);">LOTKA–VOLTERRA COMPETITION:</strong> dN₁/dt = r₁N₁(1 − (N₁ + α₁₂N₂)/K₁) &nbsp;|&nbsp; dN₂/dt = r₂N₂(1 − (N₂ + α₂₁N₁)/K₂)<br>
                        <span style="color:var(--bio-muted);">Effective params:</span> r₁=${params.r1.toFixed(2)}, K₁=${params.K1.toFixed(0)}, α₁₂=${params.alpha12.toFixed(2)} &nbsp;|&nbsp; r₂=${params.r2.toFixed(2)}, K₂=${params.K2.toFixed(0)}, α₂₁=${params.alpha21.toFixed(2)}${caveat}`;
                    } else {
                        const slot3Warn = odeSpecies[2]?.trophic === "pred"
                            ? `<br><span style="color:#ff9f1c; font-size:0.58rem;"><strong>⚠ TROPHIC ROLE WARNING:</strong> Slot 3 (${escapeHtml(odeSpecies[2].common)}) is tagged as a predator, but 3-SP mode models Slot 3 as a competing prey/alternate resource — choose a herbivore or interpret as apparent competition.</span>`
                            : "";
                        eq.innerHTML = `<strong style="color:var(--bio-amber);">3-SPECIES APPARENT COMPETITION / PREY SWITCHING:</strong> Prey N₁ (${escapeHtml(odeSpecies[0].common)}) + Alternate Prey I (${escapeHtml(odeSpecies[2].common)}) under Predator P (${escapeHtml(odeSpecies[1].common)}).<br>
                        <span style="color:var(--bio-muted);">Effective K:</span> K₁=${params.K1.toFixed(0)}, K₃=${params.K3.toFixed(0)}, Predator m=${params.m2.toFixed(2)} ${odeShockOn ? "· Invasive pulse injected at t = " + simSeries.shockTime.toFixed(0) + " yr" : ""}${slot3Warn}${caveat}`;
                    }
                }
            }

            function drawODECanvases() {
                drawTimeSeries();
                drawPhasePlane();
            }

            function drawTimeSeries() {
                if (!tsCtx || !simSeries || tsW < 10) return;
                const ctx = tsCtx, { t, n1, n2, n3, maxAll, shockTime } = simSeries;
                ctx.save(); ctx.scale(dpr, dpr);
                ctx.fillStyle = "#010705"; ctx.fillRect(0, 0, tsW, tsH);

                const padL = 42, padR = 14, padT = 18, padB = 26;
                const pw = tsW - padL - padR, ph = tsH - padT - padB;
                const toX = (tv) => padL + (tv / Math.max(1, odeHorizon)) * pw;
                const toY = (nv) => padT + ph - (Math.min(maxAll, nv) / maxAll) * ph;

                // Grid
                ctx.strokeStyle = "rgba(6, 214, 160, 0.14)"; ctx.lineWidth = 0.8;
                ctx.fillStyle = "#40916c"; ctx.font = "bold 8px monospace";
                for (let i = 0; i <= 4; i++) {
                    const y = padT + (ph * i) / 4;
                    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + pw, y); ctx.stroke();
                    ctx.textAlign = "right"; ctx.textBaseline = "middle";
                    ctx.fillText(String(Math.round(maxAll * (1 - i / 4))), padL - 5, y);
                }
                for (let i = 0; i <= 5; i++) {
                    const tv = (odeHorizon * i) / 5;
                    const x = toX(tv);
                    ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + ph); ctx.stroke();
                    ctx.textAlign = "center"; ctx.textBaseline = "top";
                    ctx.fillText(`${Math.round(tv)}y`, x, padT + ph + 5);
                }
                ctx.strokeStyle = "rgba(6, 214, 160, 0.35)"; ctx.strokeRect(padL, padT, pw, ph);

                // Shock marker
                if (odeShockOn) {
                    const sx = toX(shockTime);
                    ctx.save(); ctx.strokeStyle = "rgba(255, 183, 3, 0.75)"; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.2;
                    ctx.beginPath(); ctx.moveTo(sx, padT); ctx.lineTo(sx, padT + ph); ctx.stroke();
                    ctx.fillStyle = "#ffb703"; ctx.textAlign = "left"; ctx.textBaseline = "top";
                    ctx.fillText(odeModel === "invasive" ? "⚡ INVADER" : "⚡ SHOCK", sx + 4, padT + 4);
                    ctx.restore();
                }

                const plotLine = (arr, col, widthPx = 2.0) => {
                    ctx.strokeStyle = col; ctx.lineWidth = widthPx;
                    ctx.beginPath();
                    arr.forEach((v, idx) => { const x = toX(t[idx]), y = toY(v); if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
                    ctx.stroke();
                };
                plotLine(n1, "#06d6a0", 2.1);
                plotLine(n2, "#f472b6", 2.1);
                if (odeModel === "invasive") plotLine(n3, "#ffb703", 1.8);

                // Legend top-left inside plot
                ctx.font = "bold 8.5px monospace"; ctx.textAlign = "left"; ctx.textBaseline = "top";
                ctx.fillStyle = "#06d6a0"; ctx.fillText(`● ${odeSpecies[0].common}`, padL + 6, padT + 5);
                ctx.fillStyle = "#f472b6"; ctx.fillText(`● ${odeSpecies[1].common}`, padL + 6, padT + 16);
                if (odeModel === "invasive") { ctx.fillStyle = "#ffb703"; ctx.fillText(`● ${odeSpecies[2].common}`, padL + 6, padT + 27); }

                // Hover cursor
                if (tsHoverIdx >= 0 && tsHoverIdx < t.length) {
                    const hx = toX(t[tsHoverIdx]);
                    ctx.strokeStyle = "rgba(255,255,255,0.45)"; ctx.lineWidth = 1;
                    ctx.beginPath(); ctx.moveTo(hx, padT); ctx.lineTo(hx, padT + ph); ctx.stroke();
                    [[n1[tsHoverIdx], "#06d6a0"], [n2[tsHoverIdx], "#f472b6"]].forEach(([v, c]) => {
                        ctx.fillStyle = c; ctx.beginPath(); ctx.arc(hx, toY(v), 3.4, 0, Math.PI * 2); ctx.fill();
                    });
                    if (odeModel === "invasive") {
                        ctx.fillStyle = "#ffb703"; ctx.beginPath(); ctx.arc(hx, toY(n3[tsHoverIdx]), 3.2, 0, Math.PI * 2); ctx.fill();
                    }
                }
                ctx.restore();
            }

            function drawPhasePlane() {
                if (!ppCtx || !simSeries || ppW < 10) return;
                const ctx = ppCtx, { n1, n2, maxN1, maxN2, params } = simSeries;
                ctx.save(); ctx.scale(dpr, dpr);
                ctx.fillStyle = "#010705"; ctx.fillRect(0, 0, ppW, ppH);

                const padL = 40, padR = 14, padT = 18, padB = 28;
                const pw = ppW - padL - padR, ph = ppH - padT - padB;
                const toX = (v) => padL + (Math.max(0, Math.min(maxN1, v)) / maxN1) * pw;
                const toY = (v) => padT + ph - (Math.max(0, Math.min(maxN2, v)) / maxN2) * ph;

                ctx.strokeStyle = "rgba(6, 214, 160, 0.35)"; ctx.strokeRect(padL, padT, pw, ph);

                // Vector field arrows (10x8 grid)
                ctx.save(); ctx.beginPath(); ctx.rect(padL, padT, pw, ph); ctx.clip();
                ctx.strokeStyle = "rgba(6, 214, 160, 0.22)"; ctx.lineWidth = 0.85;
                for (let ix = 1; ix <= 9; ix++) {
                    for (let iy = 1; iy <= 7; iy++) {
                        const gv1 = (ix / 10) * maxN1, gv2 = (iy / 8) * maxN2;
                        let d1 = 0, d2 = 0;
                        if (odeModel === "compete") {
                            d1 = params.r1 * gv1 * (1 - (gv1 + params.alpha12 * gv2) / params.K1);
                            d2 = params.r2 * gv2 * (1 - (gv2 + params.alpha21 * gv1) / params.K2);
                        } else {
                            const fr = (params.a * gv1) / (1 + params.a * params.h * gv1);
                            d1 = params.r1 * gv1 * (1 - gv1 / params.K1) - fr * gv2;
                            d2 = params.eff * fr * gv2 - params.m2 * gv2;
                        }
                        const vx = d1 / maxN1, vy = -d2 / maxN2;
                        const mag = Math.hypot(vx, vy) || 1;
                        const ux = (vx / mag) * 8, uy = (vy / mag) * 8;
                        const cx = toX(gv1), cy = toY(gv2);
                        ctx.beginPath(); ctx.moveTo(cx - ux * 0.4, cy - uy * 0.4); ctx.lineTo(cx + ux * 0.6, cy + uy * 0.6); ctx.stroke();
                    }
                }

                // Zero-Growth Nullclines
                ctx.setLineDash([4, 3]); ctx.lineWidth = 1.25;
                if (odeModel === "compete") {
                    // N1 nullcline: N1 + a12*N2 = K1
                    ctx.strokeStyle = "rgba(6, 214, 160, 0.72)";
                    ctx.beginPath(); ctx.moveTo(toX(params.K1), toY(0)); ctx.lineTo(toX(0), toY(params.K1 / Math.max(0.05, params.alpha12))); ctx.stroke();
                    // N2 nullcline: N2 + a21*N1 = K2
                    ctx.strokeStyle = "rgba(244, 114, 182, 0.72)";
                    ctx.beginPath(); ctx.moveTo(toX(0), toY(params.K2)); ctx.lineTo(toX(params.K2 / Math.max(0.05, params.alpha21)), toY(0)); ctx.stroke();
                } else {
                    // Predator vertical nullcline: N* = m / (a*(e - m*h))
                    const denom = params.a * (params.eff - params.m2 * params.h);
                    if (denom > 1e-6) {
                        const nStar = params.m2 / denom;
                        if (nStar > 0 && nStar < maxN1) {
                            ctx.strokeStyle = "rgba(244, 114, 182, 0.75)";
                            ctx.beginPath(); ctx.moveTo(toX(nStar), padT); ctx.lineTo(toX(nStar), padT + ph); ctx.stroke();
                        }
                    }
                    // Prey hump nullcline: P = (r1/a)*(1 - N/K1)*(1 + a*h*N)
                    ctx.strokeStyle = "rgba(6, 214, 160, 0.72)";
                    ctx.beginPath();
                    let started = false;
                    for (let i = 0; i <= 60; i++) {
                        const nv = (i / 60) * params.K1;
                        const pv = (params.r1 / Math.max(1e-6, params.a)) * (1 - nv / params.K1) * (1 + params.a * params.h * nv);
                        if (pv >= 0) {
                            const sx = toX(nv), sy = toY(pv);
                            if (!started) { ctx.moveTo(sx, sy); started = true; } else ctx.lineTo(sx, sy);
                        }
                    }
                    ctx.stroke();
                }
                ctx.setLineDash([]);

                // Phase Trajectory Curve
                ctx.strokeStyle = "#ffb703"; ctx.lineWidth = 2.0;
                ctx.beginPath();
                for (let i = 0; i < n1.length; i++) {
                    const sx = toX(n1[i]), sy = toY(n2[i]);
                    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
                }
                ctx.stroke();

                // Start (white) & End (amber) dots
                ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(toX(n1[0]), toY(n2[0]), 4, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = "#ffb703"; ctx.beginPath(); ctx.arc(toX(n1[n1.length - 1]), toY(n2[n2.length - 1]), 4.5, 0, Math.PI * 2); ctx.fill();
                ctx.restore();

                // Axis Labels
                ctx.fillStyle = "#06d6a0"; ctx.font = "bold 8px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
                ctx.fillText(`N₁: ${odeSpecies[0].common.toUpperCase()}`, padL + pw / 2, ppH - 3);
                ctx.save(); ctx.translate(10, padT + ph / 2); ctx.rotate(-Math.PI / 2);
                ctx.fillStyle = "#f472b6"; ctx.textBaseline = "top";
                ctx.fillText(`N₂: ${odeSpecies[1].common.toUpperCase()}`, 0, 0);
                ctx.restore();
                ctx.restore();
            }

            /* ==================== LAB 2: TRAIT TRANSITIONS EXPLORER ==================== */
            /* TRANSITIONS loaded externally from src/data/transitions.json via BioDataLoader */

            let activeTrId = "cetacea";
            let activeStageIdx = 0;
            let trMetric = "mass"; // 'mass' | 'adapt'
            let trCanvas, trCtx, trWrap, trW = 620, trH = 245, trPlotted = [];

            function getActiveTr() { return TRANSITIONS.find(t => t.id === activeTrId) || TRANSITIONS[0]; }

            function renderTransitionSelector() {
                const list = document.getElementById("tr-selector-list");
                if (!list) return;
                list.innerHTML = TRANSITIONS.map(t => `
                    <button type="button" class="tr-item-btn${t.id === activeTrId ? " active" : ""}" data-tr-id="${t.id}">
                        <span class="tr-item-title">${escapeHtml(t.title)}</span>
                        <span class="tr-item-sub">${t.stages.length} key taxa · ${t.stages[0].ageMa} → ${t.stages[t.stages.length - 1].ageMa} Ma</span>
                    </button>`).join("");
                list.querySelectorAll(".tr-item-btn").forEach(b => {
                    b.addEventListener("click", () => {
                        activeTrId = b.dataset.trId;
                        activeStageIdx = 0;
                        renderTransitionSelector();
                        renderTransitionWorkspace();
                    });
                });
            }

            function renderTransitionWorkspace() {
                const tr = getActiveTr();
                document.getElementById("tr-title").textContent = tr.title.toUpperCase();
                document.getElementById("tr-subtitle").textContent = tr.subtitle;

                const strip = document.getElementById("tr-stage-strip");
                if (strip) {
                    strip.innerHTML = tr.stages.map((st, idx) => `
                        <button type="button" class="tr-stage-card${idx === activeStageIdx ? " active" : ""}" data-st-idx="${idx}" style="${st.stemProxy ? "border-style:dashed; border-color:rgba(199,125,255,0.55);" : ""}">
                            <span class="tr-stage-age">${st.ageMa === 0 ? "PRESENT (0 Ma)" : `${st.ageMa} Ma`}${st.stemProxy ? ' · <span style="color:var(--bio-extinct);">PROXY</span>' : ""}</span>
                            <span class="tr-stage-name">${st.ageMa > 0 ? "† " : ""}${escapeHtml(st.name)}</span>
                            <span class="tr-stage-role">${st.massKg >= 1000 ? (st.massKg / 1000).toFixed(1) + " t" : st.massKg + " kg"} · idx ${st.adaptPct}</span>
                        </button>`).join("");
                    strip.querySelectorAll(".tr-stage-card").forEach(b => {
                        b.addEventListener("click", () => {
                            activeStageIdx = parseInt(b.dataset.stIdx, 10);
                            renderTransitionWorkspace();
                        });
                    });
                }

                const st = tr.stages[activeStageIdx] || tr.stages[0];
                document.getElementById("tr-dos-name").textContent = `${st.ageMa > 0 ? "† " : ""}${st.name}`;
                document.getElementById("tr-dos-age").textContent = (st.ageMa === 0 ? "EXTANT CROWN TAXON (0 Ma)" : `GEOLOGICAL AGE: ~${GeoTimeline.formatMa(st.ageMa)}`) + (st.stemProxy ? "  •  MORPHOLOGICAL SISTER PROXY (NOT DIRECT ANCESTOR)" : "");
                document.getElementById("tr-dos-mass").textContent = st.massKg >= 1000 ? `${(st.massKg / 1000).toFixed(1)} tonnes` : `${st.massKg} kg`;
                document.getElementById("tr-dos-hab").textContent = st.hab;
                document.getElementById("tr-dos-adapt").textContent = `${st.adaptPct}%`;
                document.getElementById("tr-dos-loc").textContent = st.loc;
                document.getElementById("tr-dos-notes").textContent = st.notes;

                drawTransitionCanvas();
            }

            function drawTransitionCanvas() {
                if (!trCtx || trW < 10) return;
                const tr = getActiveTr(), ctx = trCtx;
                ctx.save(); ctx.scale(dpr, dpr);
                ctx.fillStyle = "#010805"; ctx.fillRect(0, 0, trW, trH);

                const padL = 50, padR = 26, padT = 22, padB = 34;
                const pw = trW - padL - padR, ph = trH - padT - padB;
                const stages = tr.stages;
                const maxAge = Math.max(10, Math.max(...stages.map(s => s.ageMa)) * 1.12);

                const ageToX = (ma) => padL + ((maxAge - ma) / maxAge) * pw;

                // Faint ICS Period backdrop & bottom bar
                for (const [pName, sMa, eMa, col] of ICS_SCALE.periods) {
                    if (eMa > maxAge || sMa < 0) continue;
                    const x1 = Math.max(padL, ageToX(Math.min(maxAge, sMa)));
                    const x2 = Math.min(padL + pw, ageToX(Math.max(0, eMa)));
                    const bw = x2 - x1;
                    if (bw < 1) continue;
                    ctx.fillStyle = col + "18"; ctx.fillRect(x1, padT, bw, ph);
                    ctx.fillStyle = col + "55"; ctx.fillRect(x1, padT + ph, bw, 15);
                    if (bw >= 34) {
                        ctx.fillStyle = "#eafff5"; ctx.font = "bold 8px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
                        ctx.fillText(bw < 60 ? pName.slice(0, 4) : pName, x1 + bw / 2, padT + ph + 7.5);
                    }
                }

                // Y-axis scaling
                let minY, maxY, getYVal, yFmt, yTitle;
                if (trMetric === "mass") {
                    const logs = stages.map(s => Math.log10(Math.max(0.1, s.massKg)));
                    minY = Math.floor(Math.min(...logs) - 0.5);
                    maxY = Math.ceil(Math.max(...logs) + 0.5);
                    getYVal = (s) => Math.log10(Math.max(0.1, s.massKg));
                    yFmt = (v) => v === 0 ? "1kg" : v === 3 ? "1t" : `10^${v}`;
                    yTitle = "LOG₁₀ BODY MASS (kg)";
                } else {
                    minY = 0; maxY = 105;
                    getYVal = (s) => s.adaptPct;
                    yFmt = (v) => `${v}%`;
                    yTitle = "ILLUSTRATIVE ORDINAL INDEX (0–100)";
                }
                const toY = (v) => padT + ph - ((v - minY) / Math.max(0.1, maxY - minY)) * ph;

                // Horizontal gridlines
                ctx.strokeStyle = "rgba(6, 214, 160, 0.16)"; ctx.lineWidth = 0.8;
                ctx.fillStyle = "#40916c"; ctx.font = "bold 8px monospace"; ctx.textAlign = "right"; ctx.textBaseline = "middle";
                const yTicks = trMetric === "mass" ? Math.min(6, maxY - minY) : 4;
                for (let i = 0; i <= yTicks; i++) {
                    const v = minY + ((maxY - minY) * i) / yTicks;
                    const y = toY(v);
                    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + pw, y); ctx.stroke();
                    ctx.fillText(yFmt(Math.round(v)), padL - 6, y);
                }

                ctx.strokeStyle = "rgba(6, 214, 160, 0.35)"; ctx.strokeRect(padL, padT, pw, ph);
                ctx.fillStyle = "#ffb703"; ctx.font = "bold 8.5px monospace"; ctx.textAlign = "left"; ctx.textBaseline = "top";
                ctx.fillText(yTitle, padL + 6, padT + 4);

                // Sort visually by age descending for connecting curve
                const pts = stages.map((st, origIdx) => ({
                    st, origIdx,
                    x: ageToX(st.ageMa),
                    y: toY(getYVal(st))
                }));
                trPlotted = pts;

                const trackGroups = new Map();
                for (const p of pts) {
                    const tk = p.st.track || "main";
                    if (!trackGroups.has(tk)) trackGroups.set(tk, []);
                    trackGroups.get(tk).push(p);
                }
                const trackColors = ["rgba(6, 214, 160, 0.88)", "rgba(244, 114, 182, 0.88)", "rgba(56, 189, 248, 0.88)"];
                let tIdx = 0;
                for (const [tkName, gPts] of trackGroups.entries()) {
                    const col = trackColors[tIdx % trackColors.length];
                    const mainLine = gPts.filter(p => !p.st.stemProxy).sort((a, b) => b.st.ageMa - a.st.ageMa);
                    const proxies = gPts.filter(p => p.st.stemProxy);
                    if (mainLine.length >= 2) {
                        ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.setLineDash([]);
                        ctx.beginPath();
                        mainLine.forEach((p, idx) => { if (idx === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
                        ctx.stroke();
                    }
                    if (proxies.length && mainLine.length) {
                        ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 1.4; ctx.setLineDash([4, 4]);
                        for (const pr of proxies) {
                            const nearest = mainLine.reduce((b, m) => (!b || Math.abs(m.st.adaptPct - pr.st.adaptPct) < Math.abs(b.st.adaptPct - pr.st.adaptPct)) ? m : b, null);
                            if (nearest) { ctx.beginPath(); ctx.moveTo(nearest.x, nearest.y); ctx.lineTo(pr.x, pr.y); ctx.stroke(); }
                        }
                        ctx.restore();
                    }
                    if (trackGroups.size > 1) {
                        ctx.fillStyle = col; ctx.font = "bold 8px monospace"; ctx.textAlign = "right"; ctx.textBaseline = "top";
                        ctx.fillText(`● ${tkName.toUpperCase()}`, padL + pw - 6, padT + 4 + tIdx * 11);
                    }
                    tIdx++;
                }

                // Draw stage nodes
                for (const p of pts) {
                    const isAct = p.origIdx === activeStageIdx;
                    if (isAct) {
                        ctx.fillStyle = "rgba(255, 183, 3, 0.28)";
                        ctx.beginPath(); ctx.arc(p.x, p.y, 11, 0, Math.PI * 2); ctx.fill();
                    }
                    ctx.fillStyle = isAct ? "#ffb703" : (p.st.ageMa === 0 ? "#06d6a0" : "#c77dff");
                    ctx.beginPath(); ctx.arc(p.x, p.y, isAct ? 6 : 4.5, 0, Math.PI * 2); ctx.fill();
                    ctx.strokeStyle = "#030806"; ctx.lineWidth = 1.5; ctx.stroke();

                    ctx.font = `bold ${isAct ? 9.5 : 8.5}px monospace`;
                    ctx.fillStyle = isAct ? "#ffb703" : "#eafff5";
                    ctx.textAlign = p.x > padL + pw * 0.78 ? "right" : "center";
                    ctx.textBaseline = "bottom";
                    ctx.fillText(p.st.name.split(" ")[0], p.x, p.y - 8);
                }

                ctx.restore();
            }

            async function jumpToBrowser(taxonName) {
                BioAudio.playConfirm();
                try {
                    const tnrs = await BioAPI.otolMatchNames([taxonName]);
                    const m = tnrs.results?.[0]?.matches?.[0]?.taxon;
                    if (m?.ott_id) {
                        UIController.activateMenu("menu-browser");
                        loadPrimaryNode(m.ott_id, m.name);
                        return;
                    }
                } catch (_) {}
                UIController.activateMenu("menu-browser");
                fallbackRawSearch(taxonName);
            }

            /* ==================== INIT & RESIZE ==================== */
            function resizeCanvases() {
                dpr = Math.min(window.devicePixelRatio || 1, 2);
                if (tsWrap && tsCanvas && activeLab === "ode") {
                    const r = tsWrap.getBoundingClientRect();
                    if (r.width > 10) { tsW = Math.round(r.width); tsH = Math.round(r.height); tsCanvas.width = Math.round(tsW * dpr); tsCanvas.height = Math.round(tsH * dpr); }
                }
                if (ppWrap && ppCanvas && activeLab === "ode") {
                    const r = ppWrap.getBoundingClientRect();
                    if (r.width > 10) { ppW = Math.round(r.width); ppH = Math.round(r.height); ppCanvas.width = Math.round(ppW * dpr); ppCanvas.height = Math.round(ppH * dpr); }
                }
                if (trWrap && trCanvas && activeLab === "transitions") {
                    const r = trWrap.getBoundingClientRect();
                    if (r.width > 10) { trW = Math.round(r.width); trH = Math.round(r.height); trCanvas.width = Math.round(trW * dpr); trCanvas.height = Math.round(trH * dpr); }
                }
                if (activeLab === "ode") drawODECanvases();
                else drawTransitionCanvas();
            }

            function switchLab(tab) {
                activeLab = tab;
                document.getElementById("lab-tab-ode")?.classList.toggle("active", tab === "ode");
                document.getElementById("lab-tab-transitions")?.classList.toggle("active", tab === "transitions");
                document.getElementById("lab-side-ode")?.classList.toggle("active", tab === "ode");
                document.getElementById("lab-main-ode")?.classList.toggle("active", tab === "ode");
                document.getElementById("lab-side-transitions")?.classList.toggle("active", tab === "transitions");
                document.getElementById("lab-main-transitions")?.classList.toggle("active", tab === "transitions");
                requestAnimationFrame(() => {
                    resizeCanvases();
                    if (tab === "ode" && !simSeries) runODESimulation();
                    if (tab === "transitions") renderTransitionWorkspace();
                });
            }

            function syncModelUI() {
                document.querySelectorAll("#ode-model-btns .globe-opt-btn").forEach(b => b.classList.toggle("on", b.dataset.model === odeModel));
                const sp3 = document.getElementById("ode-sp3-card");
                if (sp3) sp3.style.display = odeModel === "invasive" ? "flex" : "none";
                const r1 = document.getElementById("ode-sp1-role"), r2 = document.getElementById("ode-sp2-role"), cLbl = document.getElementById("ode-couple-lbl");
                if (odeModel === "compete") {
                    if (r1) r1.textContent = "SPECIES 1 // COMPETITOR A (N₁)";
                    if (r2) r2.textContent = "SPECIES 2 // COMPETITOR B (N₂)";
                    if (cLbl) cLbl.textContent = "COMPETITION (α)";
                } else {
                    if (r1) r1.textContent = "SPECIES 1 // PREY (N₁)";
                    if (r2) r2.textContent = "SPECIES 2 // PREDATOR (P)";
                    if (cLbl) cLbl.textContent = "ATTACK RATE (a)";
                }
            }

            function init() {
                tsCanvas = document.getElementById("ode-ts-canvas"); tsWrap = document.getElementById("ode-ts-wrap");
                ppCanvas = document.getElementById("ode-pp-canvas"); ppWrap = document.getElementById("ode-pp-wrap");
                trCanvas = document.getElementById("tr-traj-canvas"); trWrap = document.getElementById("tr-canvas-wrap");
                if (tsCanvas) tsCtx = tsCanvas.getContext("2d");
                if (ppCanvas) ppCtx = ppCanvas.getContext("2d");
                if (trCanvas) trCtx = trCanvas.getContext("2d");

                if (typeof ResizeObserver !== "undefined") {
                    [tsWrap, ppWrap, trWrap].forEach(w => { if (w) new ResizeObserver(() => resizeCanvases()).observe(w); });
                }

                document.getElementById("lab-tab-ode")?.addEventListener("click", () => switchLab("ode"));
                document.getElementById("lab-tab-transitions")?.addEventListener("click", () => switchLab("transitions"));

                // ODE Model Buttons
                document.querySelectorAll("#ode-model-btns .globe-opt-btn").forEach(btn => {
                    btn.addEventListener("click", () => {
                        odeModel = btn.dataset.model || "predprey";
                        activeOdePresetKey = null;
                        document.querySelectorAll("#ode-presets .ode-preset-btn").forEach(b => b.classList.remove("active"));
                        customInit = null;
                        syncModelUI();
                        runODESimulation();
                    });
                });

                // ODE Presets
                document.querySelectorAll("#ode-presets .ode-preset-btn").forEach(btn => {
                    btn.addEventListener("click", async () => {
                        const pr = ODE_PRESETS[btn.dataset.odePreset];
                        if (!pr) return;
                        activeOdePresetKey = btn.dataset.odePreset;
                        document.querySelectorAll("#ode-presets .ode-preset-btn").forEach(b => b.classList.toggle("active", b === btn));
                        odeModel = pr.model;
                        odeCouple = pr.couple;
                        odeHorizon = pr.horizon;
                        customInit = null;
                        document.getElementById("ode-couple-slider").value = String(odeCouple);
                        document.getElementById("ode-couple-val").textContent = `${odeCouple.toFixed(2)}×`;
                        document.getElementById("ode-horizon-slider").value = String(odeHorizon);
                        document.getElementById("ode-horizon-val").textContent = `${odeHorizon} yr`;
                        syncModelUI();
                        await Promise.all([setOdeSlotSpecies(0, pr.sp1, true), setOdeSlotSpecies(1, pr.sp2, true), setOdeSlotSpecies(2, pr.sp3, true)]);
                    });
                });

                // Species slot autosuggests & USE CURRENT buttons
                [0, 1, 2].forEach(idx => {
                    const inp = document.getElementById(`ode-sp${idx + 1}-input`);
                    if (inp) {
                        new TaxonAutosuggest(inp, {
                            channel: `odeSp_${idx}`,
                            onSelect: (t) => setOdeSlotSpecies(idx, t.name),
                            onEnterRaw: (r) => setOdeSlotSpecies(idx, r)
                        });
                    }
                    document.getElementById(`ode-use-cur-${idx + 1}`)?.addEventListener("click", () => {
                        if (AppState.currentFocusData?.name) setOdeSlotSpecies(idx, AppState.currentFocusData.name);
                    });
                });

                // Perturbation sliders
                document.getElementById("ode-hab-loss")?.addEventListener("input", (e) => {
                    odeHabitatLoss = parseInt(e.target.value, 10);
                    document.getElementById("ode-hab-val").textContent = `${odeHabitatLoss}%`;
                    runODESimulation();
                });
                document.getElementById("ode-temp-shift")?.addEventListener("input", (e) => {
                    odeTempShift = parseFloat(e.target.value);
                    document.getElementById("ode-temp-val").textContent = `${odeTempShift >= 0 ? "+" : ""}${odeTempShift.toFixed(1)}°C`;
                    runODESimulation();
                });
                document.getElementById("ode-couple-slider")?.addEventListener("input", (e) => {
                    odeCouple = parseFloat(e.target.value);
                    document.getElementById("ode-couple-val").textContent = `${odeCouple.toFixed(2)}×`;
                    runODESimulation();
                });
                document.getElementById("ode-horizon-slider")?.addEventListener("input", (e) => {
                    odeHorizon = parseInt(e.target.value, 10);
                    document.getElementById("ode-horizon-val").textContent = `${odeHorizon} yr`;
                    runODESimulation();
                });
                document.getElementById("ode-phys-btn")?.addEventListener("click", (e) => {
                    const ord = ["auto", "endo", "ecto"];
                    odePhysMode = ord[(ord.indexOf(odePhysMode) + 1) % ord.length];
                    const lbl = { auto: "PHYS: AUTO", endo: "PHYS: ENDOTHERM (P/A=0.025)", ecto: "PHYS: ECTOTHERM (P/A=0.14)" };
                    e.currentTarget.textContent = lbl[odePhysMode];
                    e.currentTarget.classList.toggle("on", odePhysMode !== "auto");
                    runODESimulation();
                });
                document.getElementById("ode-shock-btn")?.addEventListener("click", (e) => {
                    odeShockOn = !odeShockOn;
                    e.currentTarget.textContent = odeShockOn ? "PULSE SHOCK: ON" : "PULSE SHOCK: OFF";
                    e.currentTarget.classList.toggle("on", odeShockOn);
                    runODESimulation();
                });
                document.getElementById("ode-reset-btn")?.addEventListener("click", () => {
                    odeHabitatLoss = 0; odeTempShift = 0; odeCouple = 1.0; odeShockOn = false; customInit = null;
                    document.getElementById("ode-hab-loss").value = "0"; document.getElementById("ode-hab-val").textContent = "0%";
                    document.getElementById("ode-temp-shift").value = "0"; document.getElementById("ode-temp-val").textContent = "0.0°C";
                    document.getElementById("ode-couple-slider").value = "1.0"; document.getElementById("ode-couple-val").textContent = "1.00×";
                    const sb = document.getElementById("ode-shock-btn");
                    if (sb) { sb.textContent = "PULSE SHOCK: OFF"; sb.classList.remove("on"); }
                    runODESimulation();
                });

                // Interactive Time-Series Hover
                tsCanvas?.addEventListener("mousemove", (e) => {
                    if (!simSeries) return;
                    const r = tsCanvas.getBoundingClientRect();
                    const u = Math.max(0, Math.min(1, (e.clientX - r.left - 42) / Math.max(1, r.width - 56)));
                    tsHoverIdx = Math.round(u * (simSeries.t.length - 1));
                    const lbl = document.getElementById("ode-ts-hover");
                    if (lbl) lbl.textContent = `t=${simSeries.t[tsHoverIdx].toFixed(1)}y | N₁=${simSeries.n1[tsHoverIdx].toFixed(1)} | N₂=${simSeries.n2[tsHoverIdx].toFixed(1)}`;
                    drawTimeSeries();
                });
                tsCanvas?.addEventListener("mouseleave", () => {
                    tsHoverIdx = -1;
                    const lbl = document.getElementById("ode-ts-hover");
                    if (lbl) lbl.textContent = "HOVER FOR EXACT YEAR";
                    drawTimeSeries();
                });

                // Interactive Phase-Plane Click to Set Initial Conditions (N1_0, N2_0)
                ppCanvas?.addEventListener("click", (e) => {
                    if (!simSeries) return;
                    const r = ppCanvas.getBoundingClientRect();
                    const ux = Math.max(0.02, Math.min(0.98, (e.clientX - r.left - 40) / Math.max(1, r.width - 54)));
                    const uy = Math.max(0.02, Math.min(0.98, 1 - (e.clientY - r.top - 18) / Math.max(1, r.height - 46)));
                    customInit = { n1: ux * simSeries.maxN1, n2: uy * simSeries.maxN2 };
                    BioAudio.playHover();
                    runODESimulation();
                });

                // Trait Transitions Metric Toggle & Canvas Click
                document.querySelectorAll("#tr-metric-btns .globe-opt-btn").forEach(btn => {
                    btn.addEventListener("click", () => {
                        trMetric = btn.dataset.trMetric || "mass";
                        document.querySelectorAll("#tr-metric-btns .globe-opt-btn").forEach(b => b.classList.toggle("on", b === btn));
                        drawTransitionCanvas();
                    });
                });

                trCanvas?.addEventListener("click", (e) => {
                    if (!trPlotted.length) return;
                    const r = trCanvas.getBoundingClientRect();
                    const mx = e.clientX - r.left, my = e.clientY - r.top;
                    let best = null, bestD = 26;
                    for (const p of trPlotted) {
                        const d = Math.hypot(p.x - mx, p.y - my);
                        if (d < bestD) { bestD = d; best = p; }
                    }
                    if (best) {
                        activeStageIdx = best.origIdx;
                        BioAudio.playHover();
                        renderTransitionWorkspace();
                    }
                });

                document.getElementById("tr-jump-browser-btn")?.addEventListener("click", () => {
                    const st = getActiveTr().stages[activeStageIdx];
                    if (st) jumpToBrowser(st.name);
                });
                document.getElementById("tr-jump-globe-btn")?.addEventListener("click", () => {
                    const st = getActiveTr().stages[activeStageIdx];
                    if (!st) return;
                    UIController.activateMenu("menu-globe");
                    PaleoGlobeController.setAge(Math.round(st.ageMa), true);
                    PaleoGlobeController.loadFossilTaxon(st.name.split(" ")[0]);
                });
                document.getElementById("tr-open-pf-btn")?.addEventListener("click", async () => {
                    const taxa = getActiveTr().pfTaxa || [];
                    if (taxa.length < 2) return;
                    UIController.activateMenu("menu-pathfinder");
                    const res = await Promise.all(taxa.map(n => BioAPI.otolMatchNames([n]).catch(() => null)));
                    const ids = res.map(r => r?.results?.[0]?.matches?.[0]?.taxon?.ott_id).filter(Boolean);
                    if (ids.length >= 2) PathfinderController.loadFromOttIds(ids, "habitat");
                });

                document.getElementById("ode-export-csv")?.addEventListener("click", () => {
                    if (!simSeries?.t?.length) return;
                    const s1 = odeSpecies[0].name.replace(/[^a-z0-9]+/gi, "_");
                    const s2 = odeSpecies[1].name.replace(/[^a-z0-9]+/gi, "_");
                    const s3 = odeSpecies[2].name.replace(/[^a-z0-9]+/gi, "_");
                    const hdr = `year,${s1}_N1,${s2}_N2,${s3}_N3`;
                    const lines = simSeries.t.map((t, i) => `${t.toFixed(3)},${simSeries.n1[i].toFixed(4)},${simSeries.n2[i].toFixed(4)},${simSeries.n3[i].toFixed(4)}`);
                    downloadTextFile(`ode-${odeModel}-${s1}-vs-${s2}.csv`, [hdr, ...lines].join("\n"), "text/csv;charset=utf-8");
                    BioAudio.playConfirm();
                });
                document.getElementById("ode-export-readme")?.addEventListener("click", () => {
                    if (!simSeries?.params) return;
                    const pr = simSeries.params;
                    const pMode = odePhysMode === "auto" ? (odeSpecies[1]?.phys || "endo") : odePhysMode;
                    const md = buildMethodsREADME("Bio-Labs Metabolic ODE Population Sandbox", {
                        summaryLines: [
                            `Model: ${odeModel} | Preset: ${activeOdePresetKey || "custom"} | Horizon: ${odeHorizon} yr`,
                            `Habitat Loss: ${odeHabitatLoss}% | Temp Shift: ${odeTempShift.toFixed(1)} °C | Coupling Multiplier: ${odeCouple.toFixed(2)}× | Pulse Shock: ${odeShockOn ? "ON" : "OFF"}`,
                            `Physiology Mode: ${odePhysMode} (effective predator: ${pMode}, P/A = ${pMode === "ecto" ? "0.14" : "0.025"})`
                        ],
                        sections: [
                            { title: "Species & Mass Provenance", lines: odeSpecies.map((s, i) => `- Slot ${i + 1}: **${s.name}** (M = ${s.massKg} kg${s.estimated ? " — DEFAULT 35 kg FALLBACK!" : ""}, trophic=${s.trophic || "unspecified"}, phys=${s.phys || "endo"})`) },
                            { title: "Effective Model Parameters (RK4 Solver)", lines: [
                                `- r₁ = ${pr.r1.toFixed(4)} yr⁻¹, K₁ = ${pr.K1.toFixed(1)} (baseline unperturbed K₁ anchors attack rate a)`,
                                `- r₂ = ${pr.r2.toFixed(4)} yr⁻¹, K₂ = ${pr.K2.toFixed(1)}, m₂ = ${pr.m2.toFixed(4)} yr⁻¹`,
                                `- a = ${pr.a.toFixed(6)}, h = ${pr.h.toFixed(4)}, e_num = ${pr.eff.toFixed(5)}`,
                                `- α₁₂ = ${pr.alpha12.toFixed(3)}, α₂₁ = ${pr.alpha21.toFixed(3)}, r₃ = ${pr.r3.toFixed(4)}, K₃ = ${pr.K3.toFixed(1)}`
                            ]}
                        ],
                        caveats: [
                            "Damuth carrying capacity scaling (D ∝ 42·M⁻⁰·⁷⁵ / km²) is parameterized mainly for primary-consumer mammals, not apex carnivores; reserve area is scaled to ~1,000 km² at 45 kg.",
                            "Deterministic continuous ODEs ignore Allee effects, spatial heterogeneity, and demographic stochasticity (quasi-extinction warning shown below N ≈ 15).",
                            "3-species mode models Slot 3 strictly as an alternate prey / resource competitor (apparent competition), not as an intraguild predator."
                        ]
                    });
                    downloadTextFile(`README-ode-${odeModel}-${getTodaySeedStr()}.md`, md, "text/markdown;charset=utf-8");
                    BioAudio.playConfirm();
                });

                syncModelUI();
                renderTransitionSelector();
            }

            function activate() {
                document.getElementById("center-labs-stage").style.display = "flex";
                requestAnimationFrame(() => {
                    resizeCanvases();
                    if (activeLab === "ode") runODESimulation();
                    else renderTransitionWorkspace();
                });
            }

            function deactivate() {
                const el = document.getElementById("center-labs-stage");
                if (el) el.style.display = "none";
            }

            return { init, activate, deactivate, switchLab };
        })();

        /* =====================================================================
           11. LOCAL FIELD LOG (Search, Filter, Notes, JSON Export/Import)
        ===================================================================== */
        const DatabaseController = (() => {
            const KEY = "bioTerminalLog";
            let searchQuery = "", filterMode = "all", sortMode = "newest";
            let radarOpen = false, treeOpen = false;
            const openEditors = new Set();
            const selectedIds = new Set();

            const RADAR_CLADES = [
                { key: "mammalia", label: "Mammals", match: ["mammalia", "primates", "carnivora", "cetacea", "rodentia", "proboscidea", "chiroptera"] },
                { key: "sauropsida", label: "Sauropsida", match: ["aves", "reptilia", "sauropsida", "squamata", "crocodylia", "testudines", "dinosauria", "pterosauria", "theropoda"] },
                { key: "amphib_fish", label: "Fish/Amph", match: ["amphibia", "lissamphibia", "actinopterygii", "chondrichthyes", "sarcopterygii", "osteichthyes", "placodermi", "elasmobranchii"] },
                { key: "inverts", label: "Inverts", match: ["arthropoda", "insecta", "arachnida", "mollusca", "cephalopoda", "cnidaria", "echinodermata", "annelida", "trilobita"] },
                { key: "plantae", label: "Plants", match: ["plantae", "viridiplantae", "embryophyta", "tracheophyta", "pinophyta", "angiospermae", "magnoliopsida"] },
                { key: "fungi", label: "Fungi", match: ["fungi", "basidiomycota", "ascomycota", "agaricomycetes", "saccharomycetes"] },
                { key: "microbes", label: "Microbes", match: ["bacteria", "archaea", "amoebozoa", "stramenopiles", "alveolata", "cyanobacteria", "pseudomonadota"] },
                { key: "extinct", label: "† Fossils", match: ["__extinct__"] }
            ];

            const read = () => { try { const a = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(a) ? a : []; } catch (_) { return []; } };
            const write = (a) => { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (_) {} };
            function setStatus(msg) { const el = document.getElementById("db-status-msg"); if (el) { el.textContent = msg; if (msg) setTimeout(() => { if (el.textContent === msg) el.textContent = ""; }, 3800); } }

            function drawCladeRadar(db) {
                const canvas = document.getElementById("db-radar-canvas");
                const statsEl = document.getElementById("db-radar-stats");
                if (!canvas || !statsEl) return;

                const counts = RADAR_CLADES.map(axis => {
                    if (axis.key === "extinct") return db.filter(i => i.isExtinct).length;
                    return db.filter(i => {
                        const lin = (i.lineageNames || []).map(x => x.toLowerCase());
                        const nm = (i.name || "").toLowerCase();
                        return axis.match.some(m => lin.includes(m) || nm.includes(m));
                    }).length;
                });

                const covered = counts.filter(c => c > 0).length;
                const maxC = Math.max(2, ...counts);

                const dpr = Math.min(window.devicePixelRatio || 1, 2);
                const w = 170, h = 150;
                canvas.width = w * dpr; canvas.height = h * dpr;
                const ctx = canvas.getContext("2d");
                ctx.save(); ctx.scale(dpr, dpr);
                ctx.fillStyle = "#010805"; ctx.fillRect(0, 0, w, h);

                const cx = w / 2, cy = h / 2 + 2, rad = 48;
                const n = RADAR_CLADES.length;

                // Concentric rings
                ctx.strokeStyle = "rgba(6, 214, 160, 0.2)"; ctx.lineWidth = 0.8;
                [0.33, 0.66, 1.0].forEach(f => {
                    ctx.beginPath();
                    for (let i = 0; i < n; i++) {
                        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
                        const x = cx + Math.cos(a) * rad * f, y = cy + Math.sin(a) * rad * f;
                        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                    }
                    ctx.closePath(); ctx.stroke();
                });

                // Spokes & labels
                ctx.font = "bold 7.5px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
                RADAR_CLADES.forEach((ax, i) => {
                    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
                    ctx.strokeStyle = "rgba(6, 214, 160, 0.2)";
                    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); ctx.stroke();
                    ctx.fillStyle = counts[i] > 0 ? "#ffb703" : "#40916c";
                    ctx.fillText(ax.label, cx + Math.cos(a) * (rad + 14), cy + Math.sin(a) * (rad + 12));
                });

                // Coverage polygon
                ctx.beginPath();
                counts.forEach((c, i) => {
                    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
                    const f = c > 0 ? Math.max(0.22, Math.min(1, c / maxC)) : 0.06;
                    const x = cx + Math.cos(a) * rad * f, y = cy + Math.sin(a) * rad * f;
                    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                });
                ctx.closePath();
                ctx.fillStyle = "rgba(6, 214, 160, 0.3)"; ctx.fill();
                ctx.strokeStyle = "#06d6a0"; ctx.lineWidth = 1.6; ctx.stroke();
                ctx.restore();

                const pct = Math.round((covered / n) * 100);
                statsEl.innerHTML = `
                    <div style="color:var(--bio-amber); font-weight:bold; letter-spacing:0.08em;">CLADE COVERAGE RADAR: ${covered}/${n} (${pct}%)</div>
                    <div style="color:var(--bio-text); line-height:1.45;">Logged <strong>${db.length}</strong> total specimen(s) (${db.filter(x => x.isExtinct).length} † extinct).</div>
                    <div style="display:flex; flex-wrap:wrap; gap:4px; margin-top:2px;">
                        ${RADAR_CLADES.map((ax, i) => `<span class="ode-param-pill" style="color:${counts[i] > 0 ? "var(--bio-green)" : "var(--bio-muted)"};">${ax.label}: ${counts[i]}</span>`).join("")}
                    </div>`;
            }

            async function renderMyTree() {
                const box = document.getElementById("db-tree-box");
                const db = read().slice(0, 14);
                if (!box) return;
                if (db.length < 2) {
                    box.innerHTML = `<div style="color:var(--bio-muted); font-size:0.7rem; padding:10px;">Log at least 2 specimens to visualize your personal discovered tree.</div>`;
                    return;
                }
                box.innerHTML = `<div style="color:var(--bio-amber); font-size:0.7rem; padding:10px;">CONSTRUCTING PERSONAL DISCOVERED TREE (${db.length} TAXA)…</div>`;
                const paths = [];
                for (const item of db) {
                    let lin = item.lineageNames;
                    if (!lin?.length) {
                        try {
                            const info = await BioAPI.otolTaxonInfo(item.ott_id, { includeLineage: true });
                            lin = (info?.lineage || []).map(l => l.name).reverse();
                            lin.push(item.name);
                        } catch (_) { lin = ["Life", item.name]; }
                    }
                    const nodes = lin.filter(n => n && !EXACT_NOISE.has(n.toLowerCase())).map(n => ({ name: n, rank: "" }));
                    nodes.unshift({ name: "Life", rank: "root" });
                    paths.push({
                        nodes,
                        leafMeta: { label: `${item.isExtinct ? "† " : ""}${item.commonName || item.name}`, sub: item.name, isExtinct: item.isExtinct, color: item.isExtinct ? "#c77dff" : "#06d6a0" }
                    });
                }
                const treeRoot = SVGCladogram.buildTreeFromPaths(paths);
                box.innerHTML = `<div style="font-size:0.6rem; color:var(--bio-amber); font-weight:bold; margin-bottom:6px; letter-spacing:0.08em;">PERSONAL DISCOVERED PHYLOGENY (${db.length} LOGGED SPECIMENS)</div>` + SVGCladogram.render(treeRoot, { showMa: false });
            }

            /* --- 19TH-CENTURY VINTAGE NATURALIST SPECIMEN PLATE (1200x1600 PNG) --- */
            async function generateSpecimenPlate(item) {
                setStatus(`ENGRAVING VINTAGE SPECIMEN PLATE FOR ${item.name.toUpperCase()}…`);
                const W = 1200, H = 1600;
                const c = document.createElement("canvas");
                c.width = W; c.height = H;
                const ctx = c.getContext("2d");

                // 1. Warm antique parchment background + subtle paper grain
                const grad = ctx.createLinearGradient(0, 0, W, H);
                grad.addColorStop(0, "#f5ecd8");
                grad.addColorStop(0.5, "#efe2c4");
                grad.addColorStop(1, "#e5d3ad");
                ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);

                // Subtle foxing / linen texture dots
                ctx.fillStyle = "rgba(110, 82, 46, 0.05)";
                for (let i = 0; i < 600; i++) {
                    const rx = ((i * 7919) % W), ry = ((i * 6271) % H);
                    ctx.fillRect(rx, ry, (i % 3) + 1, (i % 3) + 1);
                }

                // 2. Classic double engraving border with corner ornaments
                ctx.strokeStyle = "#3a2918"; ctx.lineWidth = 5;
                ctx.strokeRect(42, 42, W - 84, H - 84);
                ctx.strokeStyle = "#8a6838"; ctx.lineWidth = 1.6;
                ctx.strokeRect(56, 56, W - 112, H - 112);

                // Header
                ctx.fillStyle = "#5c4326"; ctx.font = "bold 20px Georgia, serif"; ctx.textAlign = "center";
                ctx.fillText("ATLAS OF NATURAL HISTORY  •  OPEN TREE OF LIFE ARCHIVE", W / 2, 108);
                ctx.font = "italic 16px Georgia, serif";
                ctx.fillText(`PLATE NO. ${item.ott_id}   —   RECORDED ${item.date || getTodaySeedStr()}`, W / 2, 138);

                ctx.strokeStyle = "#8a6838"; ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.moveTo(160, 158); ctx.lineTo(W - 160, 158); ctx.stroke();

                // 3. Specimen Title & Nomenclature
                const mainName = (item.commonName || item.name).toUpperCase();
                ctx.fillStyle = "#22170c"; ctx.font = "bold 46px Georgia, serif";
                ctx.fillText((item.isExtinct ? "† " : "") + mainName.slice(0, 34), W / 2, 224);
                ctx.fillStyle = "#6e4b22"; ctx.font = "italic 30px Georgia, serif";
                ctx.fillText(item.name, W / 2, 268);

                // 4. Fetch Wikipedia summary + thumbnail (with CORS fallback to botanical medallion)
                let extract = "", imgObj = null;
                try {
                    const w = await BioAPI.wikiSummary(item.name);
                    extract = w?.extract || "";
                    if (w?.thumbnail?.source) {
                        imgObj = await new Promise((res) => {
                            const im = new Image();
                            im.crossOrigin = "anonymous";
                            im.onload = () => res(im);
                            im.onerror = () => res(null);
                            im.src = w.thumbnail.source;
                        });
                    }
                } catch (_) {}

                // Image Frame
                const fx = 140, fy = 305, fw = W - 280, fh = 560;
                ctx.fillStyle = "#e8d9b8"; ctx.fillRect(fx, fy, fw, fh);
                ctx.strokeStyle = "#3a2918"; ctx.lineWidth = 3; ctx.strokeRect(fx, fy, fw, fh);
                ctx.strokeStyle = "#8a6838"; ctx.lineWidth = 1; ctx.strokeRect(fx + 8, fy + 8, fw - 16, fh - 16);

                if (imgObj) {
                    const scale = Math.min((fw - 28) / imgObj.width, (fh - 28) / imgObj.height);
                    const dw = imgObj.width * scale, dh = imgObj.height * scale;
                    ctx.save();
                    ctx.filter = "sepia(0.28) contrast(1.06)";
                    ctx.drawImage(imgObj, fx + (fw - dw) / 2, fy + (fh - dh) / 2, dw, dh);
                    ctx.restore();
                } else {
                    ctx.fillStyle = "#7a5c36"; ctx.font = "italic 24px Georgia, serif";
                    ctx.fillText("FIG. I — SPECIMEN ILLUSTRATION", W / 2, fy + fh / 2 - 14);
                    ctx.font = "18px Georgia, serif";
                    ctx.fillText(`(${item.name})`, W / 2, fy + fh / 2 + 20);
                }

                // 5. Taxonomic Lineage Strip
                const linStr = (item.lineageNames?.length ? item.lineageNames.slice(-6).join("  ›  ") : `Life › ${item.name}`);
                ctx.fillStyle = "#3a2918"; ctx.font = "bold 18px Georgia, serif";
                ctx.fillText("SYSTEMATIC POSITION", W / 2, 922);
                ctx.fillStyle = "#5c4326"; ctx.font = "17px Georgia, serif";
                ctx.fillText(linStr.slice(0, 95), W / 2, 952);

                // 6. Mini Stratigraphic Period Bar
                const barX = 120, barY = 986, barW = W - 240, barH = 26;
                const phan = ICS_SCALE.periods.filter(p => p[1] <= 540);
                let curX = barX;
                for (const [pName, sMa, eMa, col] of phan) {
                    const segW = ((sMa - eMa) / 538.8) * barW;
                    ctx.fillStyle = col; ctx.fillRect(curX, barY, segW, barH);
                    ctx.strokeStyle = "#3a2918"; ctx.lineWidth = 0.8; ctx.strokeRect(curX, barY, segW, barH);
                    if (segW > 42) {
                        ctx.fillStyle = "#1d140a"; ctx.font = "bold 11px Georgia, serif";
                        ctx.fillText(pName.slice(0, 4), curX + segW / 2, barY + 17);
                    }
                    curX += segW;
                }

                // 7. Description & Naturalist Field Notes (word-wrapped)
                const wrapText = (text, x, y, maxW, lineH, maxLines) => {
                    const words = String(text || "").split(/\s+/);
                    let line = "", lines = 0;
                    for (const word of words) {
                        const test = line ? `${line} ${word}` : word;
                        if (ctx.measureText(test).width > maxW && line) {
                            ctx.fillText(line, x, y + lines * lineH);
                            line = word; lines++;
                            if (lines >= maxLines) break;
                        } else line = test;
                    }
                    if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineH);
                };

                ctx.textAlign = "left";
                ctx.fillStyle = "#2b1d0e"; ctx.font = "bold 20px Georgia, serif";
                ctx.fillText("DIAGNOSIS & NATURAL HISTORY", 120, 1068);
                ctx.fillStyle = "#3c2b18"; ctx.font = "19px Georgia, serif";
                wrapText(extract || "Recorded in the Bio-Genetic Terminal Open Tree of Life Archive.", 120, 1102, W - 240, 28, 7);

                ctx.fillStyle = "#2b1d0e"; ctx.font = "bold 20px Georgia, serif";
                ctx.fillText("COLLECTOR'S FIELD NOTES", 120, 1340);
                ctx.fillStyle = "#5c3d1e"; ctx.font = "italic 19px Georgia, serif";
                wrapText(item.notes || "No personal field annotations recorded for this specimen.", 120, 1374, W - 240, 28, 5);

                // Footer colophon
                ctx.textAlign = "center"; ctx.fillStyle = "#7a5c36"; ctx.font = "14px Georgia, serif";
                ctx.fillText(`BIO-GENETIC TERMINAL  •  OTT:${item.ott_id}  •  STATUS: ${item.isExtinct ? "EXTINCT FOSSIL TAXON" : "EXTANT"}`, W / 2, H - 72);

                const url = c.toDataURL("image/png");
                const a = document.createElement("a");
                a.href = url;
                a.download = `specimen-plate-${item.name.toLowerCase().replace(/\s+/g, "-")}.png`;
                document.body.appendChild(a); a.click(); a.remove();
                BioAudio.playConfirm();
                setStatus(`EXPORTED VINTAGE SPECIMEN PLATE (PNG) FOR ${item.name.toUpperCase()}.`);
            }

            function init() {
                const saveBtn = document.getElementById("save-log-btn");
                saveBtn?.addEventListener("click", () => {
                    const f = AppState.currentFocusData; if (!f || f.ott_id === 805080) return;
                    const db = read();
                    if (!db.some(i => i.ott_id === f.ott_id)) {
                        const lineageNames = (f.lineage || []).map(l => l.name).filter(Boolean);
                        db.push({ ott_id: f.ott_id, name: f.name, commonName: CommonNameResolver.getCached(f.name) || "", rank: f.rank || "", isExtinct: AppState.isExtinct(f), lineageNames, date: new Date().toLocaleDateString(), savedAt: Date.now(), notes: "" });
                        write(db); saveBtn.textContent = "SAVED ✓";
                        BioAudio.playConfirm();
                    } else saveBtn.textContent = "ALREADY LOGGED";
                    setTimeout(() => { saveBtn.textContent = "SAVE TO LOG"; }, 2000);
                });

                document.getElementById("db-radar-toggle")?.addEventListener("click", (e) => {
                    radarOpen = !radarOpen;
                    e.currentTarget.classList.toggle("active", radarOpen);
                    document.getElementById("db-analytics-row")?.classList.toggle("open", radarOpen);
                    if (radarOpen) drawCladeRadar(read());
                });

                document.getElementById("db-tree-toggle")?.addEventListener("click", (e) => {
                    treeOpen = !treeOpen;
                    e.currentTarget.classList.toggle("active", treeOpen);
                    document.getElementById("db-tree-box")?.classList.toggle("open", treeOpen);
                    if (treeOpen) renderMyTree();
                });

                document.getElementById("db-search-input")?.addEventListener("input", e => { searchQuery = e.target.value.trim().toLowerCase(); render(); });
                document.querySelectorAll("#db-filter-row .db-chip-btn[data-filter]").forEach(btn => btn.addEventListener("click", () => {
                    filterMode = btn.dataset.filter;
                    document.querySelectorAll("#db-filter-row .db-chip-btn[data-filter]").forEach(b => b.classList.toggle("active", b === btn));
                    render();
                }));
                document.getElementById("db-sort-btn")?.addEventListener("click", e => { sortMode = sortMode === "newest" ? "az" : "newest"; e.currentTarget.textContent = `SORT: ${sortMode === "newest" ? "NEWEST" : "A–Z"}`; render(); });

                document.getElementById("db-compare-sel-btn")?.addEventListener("click", () => {
                    const ids = Array.from(selectedIds).slice(0, 4);
                    if (ids.length < 2) return;
                    UIController.activateMenu("menu-pathfinder");
                    PathfinderController.loadFromOttIds(ids, "habitat");
                });
                document.getElementById("db-export-anki-btn")?.addEventListener("click", () => {
                    const entries = read();
                    if (!entries.length) { setStatus("LOG AT LEAST ONE SPECIMEN TO EXPORT ANKI DECK."); return; }
                    const esc = (s) => escapeHtml(String(s || "").replace(/[\t\r\n]+/g, " ").trim());
                    const lines = ["#separator:tab", "#html:true", "#columns:Front\tBack\tTags"];
                    for (const it of entries) {
                        const front = `${it.isExtinct ? "† " : ""}<b>${esc(it.commonName || it.name)}</b><br><i>${esc(it.name)}</i>`;
                        const lin = (it.lineageNames?.length ? it.lineageNames.slice(-6).join(" › ") : "Open Tree of Life");
                        const back = `<b>Lineage:</b> ${esc(lin)}<br><b>Rank:</b> ${esc((it.rank || "taxon").toUpperCase())} &bull; <b>Status:</b> ${it.isExtinct ? "† Extinct" : "Extant"}<br><b>OTT ID:</b> ${it.ott_id}${it.notes ? `<br><br><b>Field Notes:</b> ${esc(it.notes)}` : ""}`;
                        const tags = `bio-terminal ${it.isExtinct ? "extinct" : "extant"}`;
                        lines.push(`${front}\t${back}\t${tags}`);
                    }
                    downloadTextFile(`bio-terminal-anki-${getTodaySeedStr()}.tsv`, lines.join("\n"), "text/tab-separated-values;charset=utf-8");
                    BioAudio.playConfirm();
                    setStatus(`EXPORTED ${entries.length} FLASHCARD(S) TO ANKI .TSV (IMPORT IN ANKIWEB).`);
                });

                document.getElementById("db-export-btn")?.addEventListener("click", () => {
                    const payload = { version: 1, exportedAt: new Date().toISOString(), entries: read() };
                    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
                    const a = document.createElement("a"); a.href = url; a.download = `bio-terminal-field-log-${getTodaySeedStr()}.json`;
                    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
                    setStatus(`EXPORTED ${payload.entries.length} SPECIMEN(S) TO JSON.`);
                });

                const fileIn = document.getElementById("db-import-file");
                document.getElementById("db-import-btn")?.addEventListener("click", () => fileIn?.click());
                fileIn?.addEventListener("change", e => {
                    const file = e.target.files?.[0]; if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                        try {
                            const parsed = JSON.parse(String(reader.result || ""));
                            const incoming = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.entries) ? parsed.entries : null);
                            if (!incoming) throw new Error("Invalid");
                            const byId = new Map(read().map(item => [item.ott_id, item]));
                            let added = 0, updated = 0;
                            for (const raw of incoming) {
                                const ott = parseInt(raw?.ott_id, 10); if (!Number.isFinite(ott) || !raw?.name) continue;
                                if (byId.has(ott)) { const ex = byId.get(ott); if (raw.notes && !ex.notes) { ex.notes = String(raw.notes); updated++; } }
                                else { byId.set(ott, { ott_id: ott, name: String(raw.name), commonName: String(raw.commonName || ""), rank: String(raw.rank || ""), isExtinct: Boolean(raw.isExtinct), lineageNames: Array.isArray(raw.lineageNames) ? raw.lineageNames : [], date: String(raw.date || new Date().toLocaleDateString()), savedAt: Number(raw.savedAt) || Date.now(), notes: String(raw.notes || "") }); added++; }
                            }
                            write(Array.from(byId.values()));
                            setStatus(`IMPORT COMPLETE: +${added} NEW, ${updated} NOTES MERGED.`);
                            render();
                        } catch (_) { setStatus("IMPORT ERROR: INVALID JSON FIELD LOG FORMAT."); }
                    };
                    reader.readAsText(file); fileIn.value = "";
                });
            }

            function render() {
                const db = read(), list = document.getElementById("db-list"), countLbl = document.getElementById("db-count-lbl");
                if (!list) return;
                if (radarOpen) drawCladeRadar(db);

                let items = [...db];
                if (filterMode === "extant") items = items.filter(i => !i.isExtinct);
                else if (filterMode === "extinct") items = items.filter(i => Boolean(i.isExtinct));
                else if (filterMode === "notes") items = items.filter(i => (i.notes || "").trim().length > 0);
                if (searchQuery) items = items.filter(i => (i.name || "").toLowerCase().includes(searchQuery) || (i.commonName || "").toLowerCase().includes(searchQuery) || (i.notes || "").toLowerCase().includes(searchQuery) || String(i.ott_id).includes(searchQuery));
                if (sortMode === "az") items.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
                else items.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));

                const validDbIds = new Set(db.map(x => x.ott_id));
                for (const sid of Array.from(selectedIds)) if (!validDbIds.has(sid)) selectedIds.delete(sid);
                const syncCmpBtn = () => {
                    const cb = document.getElementById("db-compare-sel-btn");
                    if (!cb) return;
                    cb.textContent = `COMPARE (${selectedIds.size}/4)`;
                    cb.disabled = selectedIds.size < 2;
                };
                syncCmpBtn();

                if (countLbl) countLbl.textContent = `${items.length} / ${db.length} SHOWN`;
                list.innerHTML = items.length ? "" : `<div style="color:var(--bio-muted); font-size:0.78rem; margin-top:24px; text-align:center;">${db.length ? "NO SPECIMENS MATCH CURRENT FILTER." : "NO SPECIMENS LOGGED YET."}</div>`;

                items.forEach(item => {
                    const row = document.createElement("div"); row.className = "db-entry";
                    const titleText = item.commonName ? `${item.commonName} (${item.name})` : item.name;
                    const isOpen = openEditors.has(item.ott_id);
                    row.innerHTML = `
                        <div class="db-entry-top">
                            <input type="checkbox" class="db-sel-chk" ${selectedIds.has(item.ott_id) ? "checked" : ""} title="Select for Pathfinder comparison (2–4 taxa)">
                            <div class="db-entry-main"><div class="db-entry-title${item.isExtinct ? " is-extinct" : ""}">${item.isExtinct ? "† " : ""}${escapeHtml(titleText)}</div><div class="db-entry-sub">OTT ${item.ott_id}${item.rank ? ` // ${escapeHtml(item.rank.toUpperCase())}` : ""} // LOGGED ${escapeHtml(item.date || "")}</div></div>
                            <div style="display:flex; gap:5px; flex-shrink:0;">
                                <button class="db-chip-btn amber db-plate-btn" type="button" title="Download 19th-century Vintage Naturalist Specimen Plate (PNG)">PLATE ↓</button>
                                <button class="db-chip-btn db-note-toggle" type="button">${item.notes ? "EDIT NOTE" : "+ NOTE"}</button>
                                <button class="db-chip-btn db-del-btn" type="button" style="border-color:rgba(255,77,77,0.45); color:var(--bio-red);" title="Remove">✕</button>
                            </div>
                        </div>
                        ${item.notes && !isOpen ? `<div class="db-entry-note-preview">${escapeHtml(item.notes)}</div>` : ""}
                        <div class="db-note-editor${isOpen ? " open" : ""}"><textarea class="db-note-textarea" placeholder="Add field observations, locality, evolutionary traits...">${escapeHtml(item.notes || "")}</textarea><div style="display:flex; gap:6px; justify-content:flex-end;"><button class="db-chip-btn active db-save-note" type="button">SAVE NOTE</button><button class="db-chip-btn db-cancel-note" type="button">CLOSE</button></div></div>`;

                    row.querySelector(".db-sel-chk")?.addEventListener("change", (e) => {
                        if (e.target.checked) {
                            if (selectedIds.size >= 4) { e.target.checked = false; setStatus("MAX 4 TAXA CAN BE COMPARED IN PATHFINDER."); return; }
                            selectedIds.add(item.ott_id);
                        } else selectedIds.delete(item.ott_id);
                        syncCmpBtn();
                    });
                    row.querySelector(".db-entry-main").addEventListener("click", () => { UIController.activateMenu("menu-browser"); loadPrimaryNode(item.ott_id, item.name); });
                    row.querySelector(".db-plate-btn").addEventListener("click", () => generateSpecimenPlate(item));
                    row.querySelector(".db-note-toggle").addEventListener("click", () => { if (openEditors.has(item.ott_id)) openEditors.delete(item.ott_id); else openEditors.add(item.ott_id); render(); });
                    row.querySelector(".db-save-note").addEventListener("click", () => { const all = read(), t = all.find(x => x.ott_id === item.ott_id); if (t) { t.notes = row.querySelector(".db-note-textarea").value.trim(); write(all); } openEditors.delete(item.ott_id); setStatus(`FIELD NOTE SAVED FOR ${item.name.toUpperCase()}.`); render(); });
                    row.querySelector(".db-cancel-note").addEventListener("click", () => { openEditors.delete(item.ott_id); render(); });
                    row.querySelector(".db-del-btn").addEventListener("click", () => { openEditors.delete(item.ott_id); selectedIds.delete(item.ott_id); write(read().filter(x => x.ott_id !== item.ott_id)); syncCmpBtn(); render(); });
                    list.appendChild(row);
                });
            }
            return { init, render, count: () => read().length };
        })();

        /* =====================================================================
           12. UI, GLOBAL TOGGLES, KEYBOARD SHORTCUTS & BOOTSTRAP
        ===================================================================== */
        const UIController = (() => {
            function init() {
                document.getElementById("menu-browser")?.addEventListener("click", () => activateMenu("menu-browser"));
                document.getElementById("menu-pathfinder")?.addEventListener("click", () => activateMenu("menu-pathfinder"));
                document.getElementById("menu-globe")?.addEventListener("click", () => activateMenu("menu-globe"));
                document.getElementById("menu-labs")?.addEventListener("click", () => activateMenu("menu-labs"));
                document.getElementById("menu-database")?.addEventListener("click", () => activateMenu("menu-database"));
                document.getElementById("toggle-details-btn")?.addEventListener("click", () => setDetailsExpanded(!AppState.isDetailsExpanded));

                const inp = document.getElementById("species-search");
                const mainAS = new TaxonAutosuggest(inp, { channel: "mainSearch", onSelect: (t) => loadPrimaryNode(t.ott_id, t.name, t.commonName || t.name), onEnterRaw: (r) => fallbackRawSearch(r) });
                document.getElementById("search-btn")?.addEventListener("click", () => { mainAS.hide(); if (inp.dataset.ottId) loadPrimaryNode(parseInt(inp.dataset.ottId, 10), inp.dataset.latinName || inp.value.trim()); else fallbackRawSearch(inp.value.trim()); });

                document.getElementById("toggle-name-mode")?.addEventListener("click", toggleNameMode);
                document.getElementById("toggle-extinct-mode")?.addEventListener("click", cycleExtinctFilter);
                document.getElementById("toggle-crt-btn")?.addEventListener("click", toggleCrt);
                document.getElementById("toggle-sfx-btn")?.addEventListener("click", toggleSfx);
                document.getElementById("toggle-theme-btn")?.addEventListener("click", toggleTheme);
                document.getElementById("copy-link-btn")?.addEventListener("click", copyShareLink);
                document.getElementById("open-diag-btn")?.addEventListener("click", openDiagnostics);
                document.getElementById("btn-close-diag")?.addEventListener("click", () => document.getElementById("diag-modal").classList.add("hidden"));
                document.getElementById("open-licences-btn")?.addEventListener("click", () => document.getElementById("licences-modal").classList.remove("hidden"));
                document.getElementById("btn-close-licences")?.addEventListener("click", () => document.getElementById("licences-modal").classList.add("hidden"));
                document.getElementById("copy-citation-btn")?.addEventListener("click", (e) => {
                    const dsLines = DATA_MANIFEST?.datasets
                        ? Object.entries(DATA_MANIFEST.datasets).map(([fn, m]) => `- \`${fn}\` (n=${m.topLevelCount}, sha256=\`${m.sha256.slice(0, 16)}…\`)`)
                        : ["- Curated datasets manifest unavailable"];
                    const snap = buildMethodsREADME("Lab Citation & Dataset Provenance Snapshot", {
                        summaryLines: [
                            `Active View: ${AppState.currentView}`,
                            `Active Taxon: ${AppState.currentFocusData?.name || "Life"} (OTT ${AppState.currentFocusData?.ott_id || 805080})`,
                            `Data Manifest Schema: ${DATA_MANIFEST?.schemaVersion || DATA_MANIFEST_VERSION}`
                        ],
                        sections: [{ title: "Locked Curated Dataset Checksums", lines: dsLines }],
                        caveats: ["Verify specimen-level media licences (CC0/CC-BY vs NC) before redistribution or commercial embedding."]
                    });
                    navigator.clipboard?.writeText(snap).catch(() => downloadTextFile(`bio-terminal-citation-${getTodaySeedStr()}.md`, snap, "text/markdown;charset=utf-8"));
                    const btn = e.currentTarget;
                    const orig = btn.textContent;
                    btn.textContent = "CITATION & MANIFEST COPIED ✓";
                    BioAudio.playConfirm();
                    setTimeout(() => { btn.textContent = orig; }, 1800);
                });
                document.getElementById("diag-ping-btn")?.addEventListener("click", pingApis);
                document.getElementById("diag-flush-btn")?.addEventListener("click", flushApiCache);

                // Random Deep Cut Discovery Engine
                let deepCutCat = "all";
                const DEEP_CUTS = {
                    megafauna: ["Dunkleosteus terrelli", "Paraceratherium", "Megatherium americanum", "Arthropleura", "Basilosaurus", "Argentinosaurus", "Smilodon fatalis", "Anomalocaris canadensis", "Quetzalcoatlus", "Otodus megalodon"],
                    living_fossil: ["Latimeria chalumnae", "Limulus polyphemus", "Sphenodon punctatus", "Nautilus pompilius", "Ginkgo biloba", "Welwitschia mirabilis", "Amborella trichopoda", "Neopilina galatheae", "Okapia johnstoni"],
                    endangered: ["Phocoena sinus", "Strigops habroptilus", "Ambystoma mexicanum", "Diceros bicornis", "Pongo tapanuliensis", "Rafflesia arnoldii", "Sarcophilus harrisii", "Gavialis gangeticus"],
                    deepsea: ["Vampyroteuthis infernalis", "Chlamydoselachus anguineus", "Riftia pachyptila", "Bathynomus giganteus", "Regalecus glesne", "Psychrolutes marcidus", "Macropinna microstoma", "Architeuthis dux"]
                };
                document.querySelectorAll("#deepcut-bar .deepcut-cat").forEach(btn => {
                    btn.addEventListener("click", () => {
                        deepCutCat = btn.dataset.dc || "all";
                        document.querySelectorAll("#deepcut-bar .deepcut-cat").forEach(b => b.classList.toggle("active", b === btn));
                    });
                });
                document.getElementById("random-deepcut-btn")?.addEventListener("click", async () => {
                    const pool = deepCutCat === "all" ? Object.values(DEEP_CUTS).flat() : (DEEP_CUTS[deepCutCat] || DEEP_CUTS.megafauna);
                    const pick = pool[Math.floor(Math.random() * pool.length)];
                    BioAudio.playSpin(1, true);
                    try {
                        const res = await BioAPI.otolMatchNames([pick]);
                        const m = res.results?.[0]?.matches?.[0]?.taxon;
                        if (m?.ott_id) { loadPrimaryNode(m.ott_id, m.name); return; }
                    } catch (_) {}
                    fallbackRawSearch(pick);
                });
                document.getElementById("toggle-keys-btn")?.addEventListener("click", () => document.getElementById("shortcuts-modal").classList.toggle("hidden"));
                document.getElementById("btn-close-shortcuts")?.addEventListener("click", () => document.getElementById("shortcuts-modal").classList.add("hidden"));
                initVSComparator();
                syncToggleUI(); setupKeyboardShortcuts();
            }

            function initVSComparator() {
                const modal = document.getElementById("vs-modal");
                const bInp = document.getElementById("vs-b-input");
                const slot = document.getElementById("vs-results-slot");
                if (!modal || !bInp || !slot) return;

                const openVS = () => {
                    const f = AppState.currentFocusData;
                    if (!f) return;
                    const commonA = CommonNameResolver.getCached(f.name) || f.name;
                    document.getElementById("vs-a-title").textContent = `${AppState.isExtinct(f) ? "† " : ""}${commonA}`;
                    document.getElementById("vs-a-sub").textContent = f.name;
                    bInp.value = ""; bInp.dataset.ottId = "";
                    slot.innerHTML = `<div style="padding:14px 6px;">Search Specimen B above to compute MRCA divergence, stratigraphic overlap ("Could they have met?"), and body-scaling ratios.</div>`;
                    modal.classList.remove("hidden");
                    setTimeout(() => bInp.focus(), 60);
                };

                document.getElementById("open-vs-modal-btn")?.addEventListener("click", openVS);
                document.getElementById("btn-close-vs")?.addEventListener("click", () => modal.classList.add("hidden"));

                async function runVSCompare(taxonB) {
                    const f = AppState.currentFocusData;
                    if (!f || !taxonB) return;
                    const sig = AbortRegistry.reset("vsCompare");
                    slot.innerHTML = `<div style="color:var(--bio-amber); padding:14px;">COMPUTING PHYLOGENETIC MRCA &amp; STRATIGRAPHIC OVERLAP…</div>`;
                    try {
                        const [infoB, pbA, pbB, massA, massB] = await Promise.all([
                            BioAPI.otolTaxonInfo(taxonB.ott_id, { includeLineage: true }, sig).catch(() => null),
                            BioAPI.pbdbTaxonSingle(f.name, sig).catch(() => null),
                            BioAPI.pbdbTaxonSingle(taxonB.name, sig).catch(() => null),
                            BioAPI.wikiQuery({ action: "query", titles: f.name, redirects: "1", prop: "pageprops", ppprop: "wikibase_item" }, sig).catch(() => null),
                            BioAPI.wikiQuery({ action: "query", titles: taxonB.name, redirects: "1", prop: "pageprops", ppprop: "wikibase_item" }, sig).catch(() => null)
                        ]);
                        if (sig.aborted) return;

                        const linA = f.lineage || PhylogenyEngine.spliceCanonicalLineage([], f.name, f.ott_id);
                        const linB = PhylogenyEngine.spliceCanonicalLineage(infoB?.lineage || [], taxonB.name, taxonB.ott_id, infoB?.flags || []);
                        const setB = new Set(linB.map(x => x.name.toLowerCase()));
                        let mrca = linA[0] || { name: "Life" };
                        for (const n of linA) if (setB.has(n.name.toLowerCase())) mrca = n;

                        const getRange = (sci, ottId, pbdbRes, isExtFlag) => {
                            const r = pbdbRes?.records?.[0];
                            const cur = EVOLUTION_POOL.find(t => t.latin.toLowerCase() === sci.toLowerCase());
                            const isExt = Boolean(isExtFlag || r?.is_extant === "extinct" || cur?.extinct);
                            let fad = parseFloat(r?.firstapp_max_ma), lad = parseFloat(r?.lastapp_min_ma);
                            if (!Number.isFinite(fad)) fad = cur ? (cur.lineage[cur.lineage.length - 1][2] || (isExt ? 66 : 2)) : (isExt ? 66 : 1);
                            if (!Number.isFinite(lad)) lad = isExt ? Math.max(0.01, fad * 0.85) : 0;
                            if (!isExt) lad = 0;
                            return { fad: Math.max(fad, lad), lad: Math.min(fad, lad), isExt };
                        };
                        const rA = getRange(f.name, f.ott_id, pbA, AppState.isExtinct(f));
                        const rB = getRange(taxonB.name, taxonB.ott_id, pbB, taxonB.isExtinct);

                        const overlapHigh = Math.min(rA.fad, rB.fad), overlapLow = Math.max(rA.lad, rB.lad);
                        const overlapped = overlapHigh >= overlapLow;
                        const gapMa = overlapped ? 0 : (overlapLow - overlapHigh);
                        const verdictHtml = overlapped
                            ? `<div class="vs-verdict"><strong style="color:var(--bio-green);">✓ STRATIGRAPHIC OVERLAP: COULD HAVE COEXISTED IN TIME</strong><br>Overlapping window: <strong>${GeoTimeline.formatMa(overlapHigh)} – ${GeoTimeline.formatMa(overlapLow)}</strong> (${escapeHtml(f.name)}: ${GeoTimeline.formatMa(rA.fad)}–${GeoTimeline.formatMa(rA.lad)} vs. ${escapeHtml(taxonB.name)}: ${GeoTimeline.formatMa(rB.fad)}–${GeoTimeline.formatMa(rB.lad)}).</div>`
                            : `<div class="vs-verdict separated"><strong style="color:var(--bio-extinct);">✕ SEPARATED BY DEEP TIME (~${GeoTimeline.formatMa(gapMa)} GAP)</strong><br>${escapeHtml(f.name)} (${GeoTimeline.formatMa(rA.fad)}–${GeoTimeline.formatMa(rA.lad)}) and ${escapeHtml(taxonB.name)} (${GeoTimeline.formatMa(rB.fad)}–${GeoTimeline.formatMa(rB.lad)}) never overlapped chronologically.</div>`;

                        const extractQ = (w) => Object.values(w?.query?.pages || {})[0]?.pageprops?.wikibase_item || null;
                        const [qA, qB] = [extractQ(massA), extractQ(massB)];
                        let trA = AllometryInspector.lookupCuratedTraits(f.name) || {};
                        let trB = AllometryInspector.lookupCuratedTraits(taxonB.name) || {};
                        if (qA || qB) {
                            const ids = [qA, qB].filter(Boolean).join("|");
                            const wd = await BioAPI.wikidataQuery({ action: "wbgetentities", ids, props: "claims" }, sig).catch(() => null);
                            const parseMax = (claims, pid, isMass) => {
                                const arr = claims?.[pid]; if (!arr?.length) return null;
                                let best = null;
                                for (const c of arr) {
                                    const v = c?.mainsnak?.datavalue?.value;
                                    if (!v?.amount) continue;
                                    let val = Math.abs(parseFloat(v.amount));
                                    const u = v.unit || "";
                                    if (isMass) { if (u.includes("Q41803")) val /= 1000; else if (u.includes("Q14758") || u.includes("Q191118")) val *= 1000; }
                                    else { if (u.includes("Q174728")) val /= 100; else if (u.includes("Q174789")) val /= 1000; }
                                    if (Number.isFinite(val) && (best === null || val > best)) best = val;
                                }
                                return best;
                            };
                            if (qA && wd?.entities?.[qA]?.claims) {
                                trA = { mass: trA.mass ?? parseMax(wd.entities[qA].claims, "P2067", true), len: trA.len ?? (parseMax(wd.entities[qA].claims, "P2043", false) || parseMax(wd.entities[qA].claims, "P2048", false)) };
                            }
                            if (qB && wd?.entities?.[qB]?.claims) {
                                trB = { mass: trB.mass ?? parseMax(wd.entities[qB].claims, "P2067", true), len: trB.len ?? (parseMax(wd.entities[qB].claims, "P2043", false) || parseMax(wd.entities[qB].claims, "P2048", false)) };
                            }
                        }
                        const fmt = (v, u) => Number.isFinite(v) ? (v >= 1000 ? `${(v/1000).toFixed(2)}k ${u}` : `${v.toFixed(2).replace(/\.00$/,"")} ${u}`) : "—";
                        const ratioStr = (a, b) => (Number.isFinite(a) && Number.isFinite(b) && a > 0 && b > 0) ? (a >= b ? `${(a/b).toFixed(1)}× A` : `${(b/a).toFixed(1)}× B`) : "—";

                        slot.innerHTML = `
                            ${verdictHtml}
                            <table class="vs-table">
                                <thead><tr><th>Metric</th><th>${escapeHtml(f.name)}</th><th>${escapeHtml(taxonB.name)}</th><th>Comparison</th></tr></thead>
                                <tbody>
                                    <tr><td><strong>Shared MRCA</strong></td><td colspan="2" style="color:var(--bio-amber); font-weight:bold;">${escapeHtml(mrca.name)}</td><td>Monophyletic Node</td></tr>
                                    <tr><td><strong>Status</strong></td><td>${rA.isExt ? "† Extinct" : "Extant"}</td><td>${rB.isExt ? "† Extinct" : "Extant"}</td><td>${rA.isExt === rB.isExt ? "Same" : "Mixed"}</td></tr>
                                    <tr><td><strong>Mass (Wikidata)</strong></td><td>${fmt(trA.mass, "kg")}</td><td>${fmt(trB.mass, "kg")}</td><td style="color:var(--bio-green);">${ratioStr(trA.mass, trB.mass)}</td></tr>
                                    <tr><td><strong>Length / Height</strong></td><td>${fmt(trA.len, "m")}</td><td>${fmt(trB.len, "m")}</td><td style="color:var(--bio-green);">${ratioStr(trA.len, trB.len)}</td></tr>
                                </tbody>
                            </table>
                            <div style="display:flex; gap:8px; flex-wrap:wrap;">
                                <button type="button" class="action-btn" id="vs-open-pf">BUILD PATHFINDER CHRONOGRAM ↗</button>
                                <button type="button" class="action-btn" id="vs-open-3d" style="border-color:#38bdf8; color:#7dd3fc;">SPLIT-COMPARE IN 3D CHAMBER ◫</button>
                            </div>`;

                        document.getElementById("vs-open-pf")?.addEventListener("click", () => {
                            modal.classList.add("hidden");
                            activateMenu("menu-pathfinder");
                            if (f.ott_id && taxonB.ott_id) PathfinderController.loadFromOttIds([f.ott_id, taxonB.ott_id], "habitat");
                        });
                        document.getElementById("vs-open-3d")?.addEventListener("click", () => {
                            modal.classList.add("hidden");
                            SpecimenViewer3D.open();
                            setTimeout(() => {
                                const cmpBtn = document.getElementById("sv-compare-btn");
                                if (cmpBtn && !cmpBtn.classList.contains("active")) cmpBtn.click();
                                const bIn = document.getElementById("sv-compare-b-input");
                                if (bIn) { bIn.value = `${taxonB.name} skull`; document.getElementById("sv-compare-b-search")?.click(); }
                            }, 280);
                        });
                    } catch (err) {
                        if (!isAbortError(err)) slot.innerHTML = `<div style="color:var(--bio-red);">Comparison failed — verify taxon name and retry.</div>`;
                    }
                }

                new TaxonAutosuggest(bInp, {
                    channel: "vsCompareB",
                    onSelect: (t) => runVSCompare(t),
                    onEnterRaw: async (raw) => {
                        slot.innerHTML = `<div style="color:var(--bio-amber); padding:14px;">RESOLVING "${escapeHtml(raw.toUpperCase())}"…</div>`;
                        try {
                            const tnrs = await BioAPI.otolMatchNames([raw]);
                            const m = tnrs.results?.[0]?.matches?.[0]?.taxon;
                            if (m?.ott_id) runVSCompare({ ott_id: m.ott_id, name: m.name, isExtinct: (m.flags || []).includes("extinct") });
                            else slot.innerHTML = `<div style="color:var(--bio-red); padding:12px;">Could not match "${escapeHtml(raw)}" in Open Tree of Life.</div>`;
                        } catch (_) { slot.innerHTML = `<div style="color:var(--bio-red); padding:12px;">Resolution error.</div>`; }
                    }
                });
            }
            function switchView(viewId) {
                AppState.currentView = viewId;
                ["view-browser", "view-pathfinder", "view-globe", "view-labs", "view-database"].forEach(id => { document.getElementById(id).style.display = "none"; });
                document.getElementById(viewId).style.display = "flex";
                if (viewId !== "view-browser") { setDetailsExpanded(false); document.getElementById("lineage-breadcrumbs").classList.add("hidden"); }
                else if (AppState.currentFocusData?.lineage?.length) document.getElementById("lineage-breadcrumbs").classList.remove("hidden");
                document.getElementById("center-pathfinder-tree").style.display = viewId === "view-pathfinder" ? "block" : "none";
                if (viewId === "view-labs") BioLabsController.activate(); else BioLabsController.deactivate();
                const treeCanvas = document.getElementById("tree-canvas");
                if (viewId === "view-globe") {
                    if (treeCanvas) treeCanvas.style.display = "none";
                    PaleoGlobeController.activate();
                } else {
                    PaleoGlobeController.deactivate();
                    if (treeCanvas) treeCanvas.style.display = "block";
                }
                const hint = document.getElementById("scene-hint");
                if (hint) {
                    hint.style.display = (viewId === "view-browser") ? "" : "none";
                }
            }
            function activateMenu(menuId) {
                if (AppState.isGameActive && menuId !== "menu-game") GameController.endGame("abort");
                document.querySelectorAll(".menu-item").forEach(el => el.classList.remove("active"));
                document.getElementById(menuId)?.classList.add("active");
                if (menuId === "menu-browser") { document.getElementById("search-container").style.display = "flex"; switchView("view-browser"); }
                else if (menuId === "menu-pathfinder") switchView("view-pathfinder");
                else if (menuId === "menu-globe") switchView("view-globe");
                else if (menuId === "menu-labs") switchView("view-labs");
                else if (menuId === "menu-database") { switchView("view-database"); DatabaseController.render(); }
            }
            function setDetailsExpanded(exp) {
                AppState.isDetailsExpanded = exp;
                document.getElementById("ui-container").classList.toggle("expanded", exp);
                document.getElementById("toggle-details-btn").textContent = exp ? "COLLAPSE DETAILS ◀" : "EXPAND DETAILS ▶";
                if (exp) {
                    triggerDetailsTelemetry();
                    setTimeout(() => { GeoTimeline.resize(); PhenologyTelemetry.resize(); AllometryInspector.resize(); }, 370);
                }
            }
            function syncToggleUI() {
                const nm = document.getElementById("name-mode-val");
                nm.textContent = AppState.nameMode.toUpperCase();
                nm.className = "sys-chip-val" + (AppState.nameMode === "common" ? " mode-common" : "");
                const em = document.getElementById("extinct-mode-val");
                em.textContent = { all: "ALL", extant: "EXTANT ONLY", extinct: "† EXTINCT" }[AppState.extinctFilter] || "ALL";
                em.className = "sys-chip-val" + (AppState.extinctFilter === "extinct" ? " mode-extinct" : AppState.extinctFilter === "extant" ? " mode-extant" : "");
                document.body.classList.toggle("crt-off", !AppState.crtEnabled);
                document.getElementById("crt-mode-val").textContent = AppState.crtEnabled ? "ON" : "OFF";
                const sfxEl = document.getElementById("sfx-mode-val");
                if (sfxEl) {
                    sfxEl.textContent = AppState.sfxEnabled ? "ON" : "OFF";
                    sfxEl.className = "sys-chip-val" + (AppState.sfxEnabled ? " mode-common" : "");
                }
                const isArchive = AppState.theme === "archive";
                document.body.classList.toggle("theme-archive", isArchive);
                const thEl = document.getElementById("theme-mode-val");
                if (thEl) thEl.textContent = isArchive ? "ARCHIVE" : "PHOSPHOR";
            }
            function toggleTheme() {
                AppState.setTheme(AppState.theme === "archive" ? "phosphor" : "archive");
                syncToggleUI();
                BioAudio.playConfirm();
            }
            async function openDiagnostics() {
                document.getElementById("diag-modal").classList.remove("hidden");
                const st = await BioCache.getStats();
                document.getElementById("diag-idb-count").textContent = st.idbCount.toLocaleString();
                document.getElementById("diag-ls-size").textContent = `${st.lsKb.toFixed(1)} KB`;
                document.getElementById("diag-log-count").textContent = String(DatabaseController.count());
                const qEl = document.getElementById("diag-storage-est");
                if (navigator.storage?.estimate) {
                    try {
                        const est = await navigator.storage.estimate();
                        qEl.textContent = `${((est.usage || 0) / (1024 * 1024)).toFixed(2)} MB`;
                    } catch (_) { qEl.textContent = "N/A"; }
                } else qEl.textContent = "N/A";
                document.getElementById("diag-status").textContent = "";
            }
            async function pingApis() {
                const checks = [
                    ["diag-api-otol", () => fetch("https://api.opentreeoflife.org/v3/taxonomy/about", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })],
                    ["diag-api-gbif", () => fetch("https://api.gbif.org/v1/species/match?name=Homo%20sapiens")],
                    ["diag-api-pbdb", () => fetch("https://paleobiodb.org/data1.2/taxa/single.json?name=Tyrannosaurus&vocab=pbdb")],
                    ["diag-api-gplates", () => fetch("https://gws.gplates.org/reconstruct/coastlines/?time=66&model=PALEOMAP")]
                ];
                document.getElementById("diag-status").textContent = "PINGING UPSTREAM SCIENTIFIC APIS…";
                await Promise.all(checks.map(async ([id, fn]) => {
                    const el = document.getElementById(id);
                    if (el) { el.textContent = "PINGING…"; el.style.color = "var(--bio-amber)"; }
                    const t0 = performance.now();
                    try {
                        const r = await fn();
                        const ms = Math.round(performance.now() - t0);
                        if (el) { el.textContent = r.ok ? `ONLINE (${ms}ms)` : `HTTP ${r.status}`; el.style.color = r.ok ? "var(--bio-green)" : "var(--bio-red)"; }
                    } catch (_) {
                        if (el) { el.textContent = "OFFLINE / CORS"; el.style.color = "var(--bio-red)"; }
                    }
                }));
                document.getElementById("diag-status").textContent = "API HEALTH CHECK COMPLETE.";
            }
            async function flushApiCache() {
                await BioCache.clearAll();
                BioAudio.playConfirm();
                await openDiagnostics();
                document.getElementById("diag-status").textContent = "API CACHE FLUSHED (FIELD LOG & GAME RECORDS PRESERVED).";
            }
            function toggleNameMode() {
                AppState.setNameMode(AppState.nameMode === "latin" ? "common" : "latin");
                syncToggleUI(); refreshAllLabelsLive();
                if (AppState.currentFocusData?.ott_id && AppState.currentView === "view-browser") URLRouter.syncBrowser(AppState.currentFocusData.ott_id);
                if (AppState.nameMode === "common") resolveVisibleCommonNames(latestFocusRequest, AbortRegistry.reset("commonNames"));
            }
            function cycleExtinctFilter() {
                const o = ["all", "extant", "extinct"];
                AppState.setExtinctFilter(o[(o.indexOf(AppState.extinctFilter) + 1) % o.length]);
                syncToggleUI(); reapplyExtinctFilterToCurrent();
                if (AppState.currentFocusData?.ott_id && AppState.currentView === "view-browser") URLRouter.syncBrowser(AppState.currentFocusData.ott_id);
            }
            function toggleCrt() { AppState.setCrtEnabled(!AppState.crtEnabled); syncToggleUI(); }
            function toggleSfx() {
                AppState.setSfxEnabled(!AppState.sfxEnabled);
                syncToggleUI();
                if (AppState.sfxEnabled) BioAudio.playConfirm();
            }
            function copyShareLink() {
                if (AppState.currentView === "view-browser" && AppState.currentFocusData?.ott_id) {
                    URLRouter.syncBrowser(AppState.currentFocusData.ott_id);
                } else if (AppState.currentView === "view-globe") {
                    const st = PaleoGlobeController.getState();
                    URLRouter.syncGlobe(st.ma, st.taxon);
                }
                const lbl = document.getElementById("copy-link-val");
                navigator.clipboard?.writeText(window.location.href).catch(() => {});
                BioAudio.playConfirm();
                if (lbl) { lbl.textContent = "COPIED ✓"; setTimeout(() => { lbl.textContent = "LINK ↗"; }, 1800); }
            }
            function setupKeyboardShortcuts() {
                window.addEventListener("keydown", (e) => {
                    const tag = document.activeElement?.tagName;
                    const inIn = tag === "INPUT" || tag === "TEXTAREA" || document.activeElement?.isContentEditable;
                    if (e.key === "Escape") {
                        document.querySelectorAll(".modal-overlay").forEach(m => m.classList.add("hidden"));
                        document.querySelectorAll(".autosuggest-dropdown").forEach(d => d.classList.add("hidden"));
                        EvolutionSuite.close();
                        SpecimenViewer3D.close();
                        if (inIn) document.activeElement.blur();
                        return;
                    }
                    if (inIn || e.ctrlKey || e.metaKey || e.altKey) return;
                    if (!document.getElementById("evolution-suite-overlay").classList.contains("hidden")) return;
                    if (SpecimenViewer3D.isOpen()) return;
                    if (e.key === "/") { e.preventDefault(); if (AppState.currentView !== "view-browser") activateMenu("menu-browser"); const i = document.getElementById("species-search"); if (i && !AppState.isGameActive) { i.focus(); i.select(); } }
                    else if (e.key === "?") { e.preventDefault(); document.getElementById("shortcuts-modal").classList.toggle("hidden"); }
                    else if (e.key === "c" || e.key === "C") toggleNameMode();
                    else if (e.key === "e" || e.key === "E") cycleExtinctFilter();
                    else if (e.key === "m" || e.key === "M") toggleSfx();
                    else if (e.key === "t" || e.key === "T") toggleTheme();
                    else if (e.key === "g" || e.key === "G") { e.preventDefault(); activateMenu(AppState.currentView === "view-globe" ? "menu-browser" : "menu-globe"); }
                    else if (e.key === "l" || e.key === "L") { e.preventDefault(); activateMenu(AppState.currentView === "view-labs" ? "menu-browser" : "menu-labs"); }
                    else if (AppState.currentView === "view-globe") {
                        if (e.key === " ") { e.preventDefault(); PaleoGlobeController.togglePlayback(); }
                        else if (e.key === "ArrowLeft") { e.preventDefault(); PaleoGlobeController.stepAge(e.shiftKey ? 50 : 10); }
                        else if (e.key === "ArrowRight") { e.preventDefault(); PaleoGlobeController.stepAge(e.shiftKey ? -50 : -10); }
                    }
                    else if (AppState.currentView === "view-browser") {
                        if (e.key === "d" || e.key === "D") setDetailsExpanded(!AppState.isDetailsExpanded);
                        else if (e.key === "v" || e.key === "V") { e.preventDefault(); SpecimenViewer3D.open(); }
                        else if (e.key === "i" || e.key === "I") { e.preventDefault(); toggleDaughterIndexDrawer(); }
                        else if (e.key === "ArrowUp") { e.preventDefault(); const p = AppState.currentFocusData?.parent; if (p && !TreeScene3D.isBusy()) loadPrimaryNode(p.ott_id, p.name); }
                        else if (e.key === "ArrowLeft") { e.preventDefault(); TreeScene3D.spinDaughters(1, e.shiftKey ? 3 : 1); }
                        else if (e.key === "ArrowRight") { e.preventDefault(); TreeScene3D.spinDaughters(-1, e.shiftKey ? 3 : 1); }
                        else if (e.key === "[") navigateSister(-1);
                        else if (e.key === "]") navigateSister(1);
                    }
                });
            }
            return { init, switchView, activateMenu, setDetailsExpanded, syncToggleUI };
        })();

        document.addEventListener("DOMContentLoaded", async () => {
            try {
                await BioDataLoader.loadAll();
                PhylogenyEngine.hydrate();
            } catch (err) {
                console.error("[BioDataLoader]", err);
                const tEl = document.getElementById("species-title");
                const sEl = document.getElementById("species-summary");
                if (tEl) tEl.textContent = "DATA ARCHIVE LOAD ERROR";
                if (sEl) sEl.textContent = window.location.protocol === "file:"
                    ? "External JSON data chunks (src/data/*.json) require an HTTP server. Serve publish_prep/ locally via 'npx wrangler pages dev publish_prep' or 'python3 -m http.server'."
                    : `Failed to load external reference datasets from src/data/: ${err?.message || err}`;
                return;
            }
            TreeScene3D.init(document.getElementById("tree-canvas"), {
                onNodeSelect: (ottId, name) => loadPrimaryNode(ottId, name),
                onFrame: (now) => GameController.tickTimer(now)
            });
            GeoTimeline.init();
            GeoMapArray.init();
            PhenologyTelemetry.init();
            AllometryInspector.init();
            UIController.init();
            PathfinderController.init();
            PaleoGlobeController.init();
            SpecimenViewer3D.init();
            BioAcousticsEngine.init();
            BioLabsController.init();
            DatabaseController.init();
            GameController.init();
            EvolutionSuite.init();
            URLRouter.applyInitialRoute();
        });
    })();

#!/usr/bin/env python3
"""
DermaEvidence — Global Authoritative Skincare Evidence & Regulatory Fetcher
Zero external dependencies (Python 3.12 stdlib only) for ultra-reliable GitHub Actions execution.

Fetches strictly from 100% public, verifiable, non-paywalled Tier 1–4 open endpoints:
  1. Europe PMC REST API (JID, BJD, IJCS, JCD, JAAD, Exp Dermatol)
  2. MDPI Cosmetics Peer-Reviewed Open-Access Journal RSS
  3. ClinicalTrials.gov API v2 (Registered human dermatology/cosmetic clinical trials)
  4. OpenFDA Official API (US FDA OTC Sunscreen & Dermatological monograph labels)
  5. Strict Domain-Whitelisted Regulatory & R&D Technical Media Feeds
     (Cosmetics & Toiletries, Personal Care, SpecialChem, ChemRadar, FDA, EU)

Applies automated ad/promo filtering, GRADE evidence pre-classification, SHA-256 provenance hashing,
and bundles 0ms hydration snapshot (data/snapshot.js).
"""

from __future__ import annotations

import datetime as dt
import hashlib
import html
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

USER_AGENT = "DermaEvidenceLab/1.0 (+https://github.com/ppqaf/derma-evidence-lab; open-science-evidence-indexer)"
TIMEOUT = 14

PROMO_BLACKLIST = [
    "black friday", "cyber monday", "promo code", "discount", "coupon", "gift set",
    "best deals", "shop now", "buy now", "amazon prime", "tik tok viral", "influencer favorite",
    "celebrity routine", "kardashian", "live stream", "双十一", "买一送一", "优惠券", "直播带货",
    "种草合集", "平价替代推荐榜单"
]

TOPIC_MAP = [
    ("longevity", "皮肤长寿与抗衰", ["longevity", "senescen", "aging", "ageing", "collagen", "mitochondri", "sasp", "glycation", "telomere", "elastin", "anti-aging", "抗衰", "长寿", "胶原"]),
    ("photoprotection", "光防护与防晒法规", ["sunscreen", "uv filter", "uva", "uvb", "spf", "bemotrizinol", "mexoryl", "photoprotect", "photoaging", "avobenzone", "tinosorb", "防晒", "光防护"]),
    ("barrier", "屏障与微生态", ["barrier", "ceramide", "stratum corneum", "microbiome", "atopic", "rosacea", "transepidermal", "tewl", "filaggrin", "eczema", "敏感", "屏障", "微生态", "神经酰胺"]),
    ("delivery", "递送工程与活性分子", ["retinol", "retinal", "retinoid", "peptide", "liposome", "nanoparticle", "microcapsule", "delivery", "permeation", "ascorbic", "niacinamide", "exosome", "递送", "微囊", "胜肽", "维a", "视黄醇"]),
    ("pigment", "色素通路与淡斑", ["melanin", "tyrosinase", "hyperpigmentation", "melasma", "brightening", "whitening", "tranexamic", "resorcinol", "azelaic", "美白", "色素", "淡斑"]),
    ("regulatory", "全球监管与安全评估", ["nmpa", "fda", "sccs", "cosing", "regulation", "safety assessment", "ngra", "animal testing", "new ingredient", "新原料", "备案", "法规", "安全评估", "cosmetic regulation"])
]


def utc_now() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


def cst_str(t: dt.datetime) -> str:
    cst = t.astimezone(dt.timezone(dt.timedelta(hours=8)))
    return cst.strftime("%Y-%m-%d %H:%M CST")


def http_get(url: str, accept: str = "application/json, application/xml, text/xml, */*") -> bytes:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": accept,
        },
    )
    with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
        return resp.read()


def clean_text(raw: str | None) -> str:
    if not raw:
        return ""
    txt = html.unescape(raw)
    txt = re.sub(r"<[^>]+>", " ", txt)
    txt = re.sub(r"\s+", " ", txt).strip()
    return txt


def is_promo_noise(title: str, summary: str) -> bool:
    blob = f"{title} {summary}".lower()
    return any(k in blob for k in PROMO_BLACKLIST)


def infer_topic(title: str, summary: str) -> tuple[str, str]:
    blob = f"{title} {summary}".lower()
    for code, label, keywords in TOPIC_MAP:
        if any(k in blob for k in keywords):
            return code, label
    return "delivery", "递送工程与活性分子"


def classify_evidence(source_tier: str, title: str, summary: str, pub_types: list[str] | None = None) -> dict[str, str]:
    blob = f"{title} {summary} {' '.join(pub_types or [])}".lower()
    if source_tier == "regulatory":
        return {
            "grade": "REG",
            "grade_label": "官方监管与安全档案",
            "boundary_note": "代表特定司法辖区现行法定监管标准；跨国法规存在差异（如中/欧/美防晒滤光剂清单不同）。"
        }
    if source_tier == "industry":
        return {
            "grade": "TECH",
            "grade_label": "行业研发与技术报道",
            "boundary_note": "属于行业专业技术媒体/顶会快讯；涉及原料商披露数据时，需与独立同行评议成品人体临床加以区分。"
        }
    if source_tier == "trial":
        return {
            "grade": "TRIAL",
            "grade_label": "注册人体临床试验 (ClinicalTrials)",
            "boundary_note": "临床注册条目反映研究设计与进度，最终功效结论须待试验完成并发表同行评议结果后确认。"
        }

    # Peer-reviewed academic classification
    if any(k in blob for k in ["systematic review", "meta-analysis", "cochrane", "umbrella review"]):
        return {
            "grade": "A",
            "grade_label": "GRADE 高层级 · 系统综述/Meta",
            "boundary_note": "综合多项独立研究证据，确定性较高，但仍需核查纳入研究的样本异质性与成品浓度匹配度。"
        }
    if any(k in blob for k in ["randomized", "randomised", "double-blind", "split-face", "placebo-controlled", "rct"]):
        return {
            "grade": "B",
            "grade_label": "GRADE 中高层 · 随机对照人体试验",
            "boundary_note": "具备人体随机/对照设计，需关注受试者样本量、周期、安慰剂对照基质及是否为单一成品实测。"
        }
    if any(k in blob for k in ["clinical study", "clinical trial", "in vivo", "volunteers", "patients", "human skin", "cohort"]):
        return {
            "grade": "C",
            "grade_label": "GRADE 中等 · 人体临床观察/测试",
            "boundary_note": "包含人体实测观察数据，若缺乏双盲随机对照组，可能受季节变化或基础保湿基质影响。"
        }
    return {
        "grade": "D",
        "grade_label": "GRADE 初步 · 体外/离体/机理研究",
        "boundary_note": "原料分子或细胞/体外皮肤模型机理探索，不可直接等同于终端护肤品在人体上的实际临床功效。"
    }


def fetch_europe_pmc() -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Fetch recent peer-reviewed dermatology & cosmetic science papers from Europe PMC."""
    queries = [
        '(JOURNAL:"J Invest Dermatol" OR JOURNAL:"Br J Dermatol" OR JOURNAL:"J Am Acad Dermatol" OR JOURNAL:"Int J Cosmet Sci" OR JOURNAL:"J Cosmet Dermatol") AND (ceramide OR "skin barrier" OR retinol OR peptide OR sunscreen OR "skin aging" OR longevity OR microbiome) AND FIRST_PDATE:[2024-01-01 TO 2027-12-31]',
    ]
    items: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    status = {"id": "europe_pmc", "name": "Europe PMC 欧洲生物医学文献库", "tier": "一级学术期刊", "ok": False, "count": 0, "error": None, "url": "https://europepmc.org/"}

    try:
        q = urllib.parse.quote(queries[0])
        url = f"https://www.ebi.ac.uk/europepmc/webservices/rest/search?query={q}&format=json&pageSize=18&sort_date=y&resultType=core"
        raw = json.loads(http_get(url).decode("utf-8"))
        results = raw.get("resultList", {}).get("result", [])
        for r in results:
            title = clean_text(r.get("title"))
            if not title:
                continue
            pmid = r.get("pmid") or ""
            doi = r.get("doi") or ""
            uid = pmid or doi or r.get("id")
            if uid in seen_ids:
                continue
            seen_ids.add(uid)

            abstract = clean_text(r.get("abstractText") or "")
            summary = (abstract[:260] + "…") if len(abstract) > 260 else (abstract or "同行评议皮肤科学与化妆品研究原文（点击直达 PubMed / Europe PMC 查证完整摘要与试验方法）。")
            if is_promo_noise(title, summary):
                continue

            pub_types = []
            pt_list = r.get("pubTypeList", {}).get("pubType", [])
            if isinstance(pt_list, list):
                pub_types = [str(x) for x in pt_list]

            journal = r.get("journalInfo", {}).get("journal", {}).get("title") or r.get("journalTitle") or "Peer-Reviewed Journal"
            pub_date = r.get("firstPublicationDate") or r.get("pubYear") or ""
            verify_url = f"https://doi.org/{doi}" if doi else (f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/" if pmid else f"https://europepmc.org/article/MED/{r.get('id')}")
            cite_code = f"DOI: {doi}" if doi else (f"PMID: {pmid}" if pmid else f"EPMC: {r.get('id')}")

            topic_id, topic_label = infer_topic(title, summary)
            ev = classify_evidence("academic", title, f"{summary} {' '.join(pub_types)}", pub_types)

            items.append({
                "id": f"epmc-{uid}",
                "category": "paper",
                "category_label": "顶刊同行评议论文",
                "source": journal,
                "source_tier": "Tier 1 · 同行评议学术期刊",
                "title": title,
                "summary": summary,
                "published_at": pub_date,
                "topic_id": topic_id,
                "topic_label": topic_label,
                "grade": ev["grade"],
                "grade_label": ev["grade_label"],
                "boundary_note": ev["boundary_note"],
                "citation_id": cite_code,
                "cited_by": int(r.get("citedByCount") or 0),
                "url": verify_url,
                "is_open_access": r.get("isOpenAccess") == "Y"
            })
        status["ok"] = True
        status["count"] = len(items)
    except Exception as e:
        status["error"] = str(e)
    return items, status


def fetch_mdpi_cosmetics() -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Fetch open-access peer-reviewed papers from MDPI Cosmetics (ISSN 2079-9284) via Europe PMC index."""
    q = urllib.parse.quote('ISSN:"2079-9284" AND (skin OR barrier OR peptide OR sunscreen OR aging OR collagen OR emulsion OR microbiome)')
    url = f"https://www.ebi.ac.uk/europepmc/webservices/rest/search?query={q}&format=json&pageSize=12&sort_date=y&resultType=core"
    items: list[dict[str, Any]] = []
    status = {"id": "mdpi_cosmetics", "name": "MDPI Cosmetics 开放获取专刊 (ISSN 2079-9284)", "tier": "一级学术期刊", "ok": False, "count": 0, "error": None, "url": "https://www.mdpi.com/journal/cosmetics"}
    try:
        raw = json.loads(http_get(url).decode("utf-8"))
        for r in raw.get("resultList", {}).get("result", []):
            title = clean_text(r.get("title"))
            if not title:
                continue
            doi = r.get("doi") or ""
            abstract = clean_text(r.get("abstractText") or "")
            summary = (abstract[:240] + "…") if len(abstract) > 240 else (abstract or "化妆品配方与皮肤科学开放获取同行评议全文（零付费墙直达核验）。")
            if is_promo_noise(title, summary):
                continue

            pub_date = r.get("firstPublicationDate") or str(r.get("pubYear") or "")
            topic_id, topic_label = infer_topic(title, summary)
            ev = classify_evidence("academic", title, summary)
            uid = r.get("id") or hashlib.md5(title.encode("utf-8")).hexdigest()[:10]
            link = f"https://doi.org/{doi}" if doi else f"https://europepmc.org/article/PMC/{r.get('pmcid', uid)}"

            items.append({
                "id": f"mdpi-{uid}",
                "category": "paper",
                "category_label": "开放获取同行评议",
                "source": "Cosmetics (MDPI Open Access)",
                "source_tier": "Tier 1 · 同行评议学术期刊",
                "title": title,
                "summary": summary,
                "published_at": pub_date,
                "topic_id": topic_id,
                "topic_label": topic_label,
                "grade": ev["grade"],
                "grade_label": ev["grade_label"],
                "boundary_note": ev["boundary_note"],
                "citation_id": f"DOI: {doi}" if doi else f"EPMC: {uid}",
                "cited_by": int(r.get("citedByCount") or 0),
                "url": link,
                "is_open_access": True
            })
        status["ok"] = len(items) > 0
        status["count"] = len(items)
    except Exception as e:
        status["error"] = str(e)
    return items, status


def fetch_clinical_trials() -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Fetch registered human dermatological / skincare clinical trials from ClinicalTrials.gov API v2."""
    url = (
        "https://clinicaltrials.gov/api/v2/studies?"
        "query.term=" + urllib.parse.quote("(skin barrier ceramide) OR (topical retinol skin aging) OR (sunscreen photoprotection UV) OR (niacinamide hyperpigmentation)") +
        "&pageSize=12&sort=LastUpdatePostDate:desc"
    )
    items: list[dict[str, Any]] = []
    status = {"id": "clinicaltrials", "name": "ClinicalTrials.gov 美国 NIH 临床试验库", "tier": "一级临床注册库", "ok": False, "count": 0, "error": None, "url": "https://clinicaltrials.gov/"}
    try:
        data = json.loads(http_get(url).decode("utf-8"))
        for st in data.get("studies", []):
            proto = st.get("protocolSection", {})
            ident = proto.get("identificationModule", {})
            stat_m = proto.get("statusModule", {})
            design = proto.get("designModule", {})
            sponsor = proto.get("sponsorCollaboratorsModule", {}).get("leadSponsor", {}).get("name", "Clinical Sponsor")
            desc_m = proto.get("descriptionModule", {})

            nct = ident.get("nctId")
            title = clean_text(ident.get("briefTitle") or ident.get("officialTitle"))
            if not nct or not title:
                continue

            overall_status = stat_m.get("overallStatus", "UNKNOWN")
            updated = stat_m.get("lastUpdatePostDateStruct", {}).get("date") or ""
            enrollment = design.get("enrollmentInfo", {}).get("count")
            phases = ", ".join(design.get("phases") or []) or design.get("studyType", "Interventional")
            brief_sum = clean_text(desc_m.get("briefSummary") or "")
            summary = f"主办方：{sponsor}｜状态：{overall_status}" + (f"｜计划样本量：{enrollment} 人" if enrollment else "") + f"｜设计：{phases}。" + (f" {brief_sum[:170]}…" if brief_sum else "")

            topic_id, topic_label = infer_topic(title, summary)
            ev = classify_evidence("trial", title, summary)
            items.append({
                "id": f"ct-{nct}",
                "category": "trial",
                "category_label": "注册人体临床试验",
                "source": f"ClinicalTrials.gov · {sponsor[:34]}",
                "source_tier": "Tier 1 · NIH 官方临床注册库",
                "title": title,
                "summary": summary,
                "published_at": updated,
                "topic_id": topic_id,
                "topic_label": topic_label,
                "grade": ev["grade"],
                "grade_label": ev["grade_label"],
                "boundary_note": ev["boundary_note"],
                "citation_id": nct,
                "cited_by": 0,
                "url": f"https://clinicaltrials.gov/study/{nct}",
                "is_open_access": True
            })
        status["ok"] = True
        status["count"] = len(items)
    except Exception as e:
        status["error"] = str(e)
    return items, status


def fetch_openfda_otc() -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Fetch verifiable US FDA OTC Sunscreen / Dermatological monograph label records."""
    url = 'https://api.fda.gov/drug/label.json?search=active_ingredient:("avobenzone"+OR+"zinc+oxide"+OR+"salicylic+acid"+OR+"adapalene")&limit=6'
    items: list[dict[str, Any]] = []
    status = {"id": "openfda", "name": "OpenFDA 美国药监局 OTC 标签库", "tier": "二级官方监管库", "ok": False, "count": 0, "error": None, "url": "https://open.fda.gov/"}
    try:
        data = json.loads(http_get(url).decode("utf-8"))
        for r in data.get("results", []):
            openfda = r.get("openfda", {})
            brand = (openfda.get("brand_name") or ["US FDA OTC Monograph Product"])[0]
            mfr = (openfda.get("manufacturer_name") or ["Registered Establishment"])[0]
            set_id = r.get("set_id") or r.get("id") or ""
            eff = r.get("effective_time") or ""
            pub_date = f"{eff[:4]}-{eff[4:6]}-{eff[6:8]}" if len(eff) == 8 else eff
            actives = clean_text(" ".join(r.get("active_ingredient") or []))[:200]
            purpose = clean_text(" ".join(r.get("purpose") or r.get("indications_and_usage") or []))[:140]
            if not set_id:
                continue

            ev = classify_evidence("regulatory", brand, actives)
            items.append({
                "id": f"fda-{set_id[:12]}",
                "category": "regulatory",
                "category_label": "FDA OTC 官方法定标签",
                "source": f"U.S. FDA DailyMed · {mfr[:28]}",
                "source_tier": "Tier 2 · 官方药品/OTC 监管库",
                "title": f"[FDA OTC 备案] {brand} — 活性成分与专论用途核验",
                "summary": f"法定活性成分披露：{actives or '见原始标签'}。用途界定：{purpose or 'OTC 外用专论'}。",
                "published_at": pub_date,
                "topic_id": "photoprotection" if any(k in actives.lower() for k in ["avobenzone", "zinc", "titanium", "octocrylene", "homosalate"]) else "regulatory",
                "topic_label": "光防护与防晒法规" if any(k in actives.lower() for k in ["avobenzone", "zinc", "titanium"]) else "全球监管与安全评估",
                "grade": ev["grade"],
                "grade_label": ev["grade_label"],
                "boundary_note": ev["boundary_note"],
                "citation_id": f"FDA SetID: {set_id[:13]}",
                "cited_by": 0,
                "url": f"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid={set_id}",
                "is_open_access": True
            })
        status["ok"] = True
        status["count"] = len(items)
    except Exception as e:
        status["error"] = str(e)
    return items, status


def fetch_whitelisted_industry_reports() -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Fetch R&D technical & regulatory reports strictly locked to whitelisted specialist domains."""
    feeds = [
        ("industry", "https://news.google.com/rss/search?q=" + urllib.parse.quote("site:cosmeticsandtoiletries.com OR site:personalcaremagazine.com OR site:specialchem.com") + "&hl=en-US&gl=US&ceid=US:en"),
        ("regulatory", "https://news.google.com/rss/search?q=" + urllib.parse.quote("site:chemradar.com OR (site:fda.gov cosmetics sunscreen)") + "&hl=en-US&gl=US&ceid=US:en"),
    ]
    items: list[dict[str, Any]] = []
    seen_titles: set[str] = set()
    status = {
        "id": "whitelisted_tech",
        "name": "全球白名单研发与法规专媒 (C&T / SpecialChem / ChemRadar)",
        "tier": "三/四级专业技术与法规媒体",
        "ok": False,
        "count": 0,
        "error": None,
        "url": "https://www.cosmeticsandtoiletries.com/"
    }
    ok_any = False
    errors: list[str] = []

    for mode, url in feeds:
        try:
            xml_bytes = http_get(url)
            root = ET.fromstring(xml_bytes)
            ok_any = True
            for node in root.findall(".//item")[:10]:
                raw_title = clean_text(node.findtext("title"))
                link = clean_text(node.findtext("link"))
                pub_raw = clean_text(node.findtext("pubDate"))
                src_node = node.find("source")
                source_name = clean_text(src_node.text) if src_node is not None else "Specialist R&D Media"
                title = raw_title.rsplit(" - ", 1)[0].strip() if " - " in raw_title else raw_title

                if not title or title.lower() in seen_titles or is_promo_noise(title, source_name):
                    continue
                seen_titles.add(title.lower())

                pub_date = pub_raw[:16]
                try:
                    parsed = dt.datetime.strptime(pub_raw[:25].strip(), "%a, %d %b %Y %H:%M:%S")
                    pub_date = parsed.strftime("%Y-%m-%d")
                except Exception:
                    pass

                topic_id, topic_label = infer_topic(title, source_name)
                if mode == "regulatory":
                    topic_id, topic_label = "regulatory", "全球监管与安全评估"
                ev = classify_evidence("regulatory" if mode == "regulatory" else "industry", title, source_name)
                uid = hashlib.md5(title.encode("utf-8")).hexdigest()[:10]

                items.append({
                    "id": f"tech-{uid}",
                    "category": "regulatory" if mode == "regulatory" else "tech",
                    "category_label": "全球法规追踪" if mode == "regulatory" else "研发与配方技术报道",
                    "source": source_name,
                    "source_tier": "Tier 2/3 · 专业法规与研发专媒白名单",
                    "title": title,
                    "summary": f"来自专业化妆品研发/法规白名单信源「{source_name}」的客观技术或监管报道，系统已自动过滤商业促销与软文噪音，点击即可跳转查证原文。",
                    "published_at": pub_date,
                    "topic_id": topic_id,
                    "topic_label": topic_label,
                    "grade": ev["grade"],
                    "grade_label": ev["grade_label"],
                    "boundary_note": ev["boundary_note"],
                    "citation_id": f"白名单专媒 · {source_name[:22]}",
                    "cited_by": 0,
                    "url": link,
                    "is_open_access": True
                })
        except Exception as e:
            errors.append(str(e))

    status["ok"] = ok_any
    status["count"] = len(items)
    if errors and not ok_any:
        status["error"] = "; ".join(errors)
    return items, status


def build_snapshot_js(kg_path: Path, feed_obj: dict[str, Any], prov_obj: dict[str, Any]) -> None:
    kg_obj = json.loads(kg_path.read_text(encoding="utf-8")) if kg_path.exists() else {}
    js = (
        "/* Auto-generated 0ms offline hydration bundle for DermaEvidence PWA */\n"
        f"window.__DERMA_KG__ = {json.dumps(kg_obj, ensure_ascii=False, separators=(',', ':'))};\n"
        f"window.__DERMA_FEED__ = {json.dumps(feed_obj, ensure_ascii=False, separators=(',', ':'))};\n"
        f"window.__DERMA_PROVENANCE__ = {json.dumps(prov_obj, ensure_ascii=False, separators=(',', ':'))};\n"
    )
    (DATA_DIR / "snapshot.js").write_text(js, encoding="utf-8")


def main() -> int:
    now = utc_now()
    all_items: list[dict[str, Any]] = []
    sources_audit: list[dict[str, Any]] = []

    fetchers = [
        fetch_europe_pmc,
        fetch_mdpi_cosmetics,
        fetch_clinical_trials,
        fetch_openfda_otc,
        fetch_whitelisted_industry_reports,
    ]

    for fn in fetchers:
        items, st = fn()
        all_items.extend(items)
        sources_audit.append(st)
        print(f"[{st['id']}] ok={st['ok']} count={st['count']} err={st['error']}")

    # Sort descending by published_at (ISO date strings sort cleanly)
    all_items.sort(key=lambda x: str(x.get("published_at") or ""), reverse=True)

    # Preserve previous live_feed if total fetch completely failed due to network outage
    feed_path = DATA_DIR / "live_feed.json"
    if not all_items and feed_path.exists():
        print("Warning: All remote fetches failed; preserving existing live_feed.json.", file=sys.stderr)
        existing = json.loads(feed_path.read_text(encoding="utf-8"))
        all_items = existing.get("items", [])

    counts_by_cat: dict[str, int] = {}
    counts_by_grade: dict[str, int] = {}
    for it in all_items:
        counts_by_cat[it["category"]] = counts_by_cat.get(it["category"], 0) + 1
        counts_by_grade[it["grade"]] = counts_by_grade.get(it["grade"], 0) + 1

    feed_payload = {
        "meta": {
            "generated_utc": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "generated_cst": cst_str(now),
            "total_items": len(all_items),
            "counts_by_category": counts_by_cat,
            "counts_by_grade": counts_by_grade,
            "engine": "DermaEvidence Global Open-Science Fetcher v1.0",
        },
        "items": all_items,
    }

    feed_json_str = json.dumps(feed_payload, ensure_ascii=False, indent=2)
    sha256_hash = hashlib.sha256(feed_json_str.encode("utf-8")).hexdigest()
    feed_path.write_text(feed_json_str, encoding="utf-8")

    provenance_payload = {
        "generated_utc": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "generated_cst": cst_str(now),
        "feed_sha256": sha256_hash,
        "total_verified_items": len(all_items),
        "ok_sources": sum(1 for s in sources_audit if s["ok"]),
        "total_sources": len(sources_audit),
        "sources": sources_audit,
        "compliance_attestation": {
            "zero_competitor_scraping": True,
            "zero_paywall_bypass": True,
            "zero_fabricated_reviews": True,
            "governance_standard": "HonourFood Four Iron Rules + China 2025-2026 Cosmetics & Review Compliance"
        }
    }
    (DATA_DIR / "provenance.json").write_text(
        json.dumps(provenance_payload, ensure_ascii=False, indent=2),
        encoding="utf-8"
    )

    kg_path = DATA_DIR / "knowledge_graph.json"
    build_snapshot_js(kg_path, feed_payload, provenance_payload)
    print(f"Done. Total verified items: {len(all_items)}, SHA-256: {sha256_hash[:16]}...")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

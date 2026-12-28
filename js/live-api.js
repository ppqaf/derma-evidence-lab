/* ==========================================================================
   DermaEvidence — Browser CORS Real-Time Global Science & Open-DB Engine
   Directly queries verified open scientific & cosmetic APIs from iPhone Safari:
     1. Europe PMC REST API (Peer-reviewed dermatology journals, ACAO=*)
     2. ClinicalTrials.gov API v2 (NIH registered human trials, ACAO=*)
     3. OpenFDA Official API (US OTC sunscreen/topical labels, ACAO=*)
     4. Open Beauty Facts API (Public cosmetic product INCI search, ACAO=*)
     5. Optional GitHub Actions workflow_dispatch remote trigger
   ========================================================================== */

(function (global) {
  'use strict';

  // Comprehensive CN -> Canonical Chemical/INCI Dictionary (110+ high-frequency & rare cosmetic molecules)
  const CN_TO_CHEM_MAP = [
    ['脱氧熊果苷', 'deoxyarbutin'],
    ['α-熊果苷', 'alpha-arbutin'],
    ['a-熊果苷', 'alpha-arbutin'],
    ['阿尔法熊果苷', 'alpha-arbutin'],
    ['β-熊果苷', 'arbutin'],
    ['熊果苷', 'arbutin'],
    ['熊果素', 'arbutin'],
    ['曲酸', 'kojic acid'],
    ['光甘草定', 'glabridin'],
    ['甘草查尔酮', 'licochalcone A'],
    ['甘草酸二钾', 'dipotassium glycyrrhizate'],
    ['4-丁基间苯二酚', '4-butylresorcinol'],
    ['577', '4-butylresorcinol'],
    ['苯乙基间苯二酚', 'phenylethyl resorcinol'],
    ['377', 'phenylethyl resorcinol'],
    ['异丁酰胺基噻唑基间苯二酚', 'thiamidol'],
    ['肽安密多', 'thiamidol'],
    ['630', 'thiamidol'],
    ['甲氧基水杨酸钾', 'potassium methoxysalicylate'],
    ['4msk', 'potassium methoxysalicylate'],
    ['壬二酰二甘氨酸钾', 'potassium azeloyl diglycinate'],
    ['十一碳烯酰基苯丙氨酸', 'undecylenoyl phenylalanine'],
    ['氢醌', 'hydroquinone'],
    ['对苯二酚', 'hydroquinone'],
    ['3-o-乙基抗坏血酸', '3-O-ethyl ascorbic acid'],
    ['乙基vc', '3-O-ethyl ascorbic acid'],
    ['抗坏血酸葡糖苷', 'ascorbyl glucoside'],
    ['aa2g', 'ascorbyl glucoside'],
    ['抗坏血酸四异棕榈酸酯', 'ascorbyl tetraisopalmitate'],
    ['vc-ip', 'ascorbyl tetraisopalmitate'],
    ['左旋维c', 'ascorbic acid'],
    ['抗坏血酸', 'ascorbic acid'],
    ['维c', 'ascorbic acid'],
    ['玻色因', 'hydroxypropyl tetrahydropyrantriol'],
    ['视黄醇', 'retinol'],
    ['维a醇', 'retinol'],
    ['a醇', 'retinol'],
    ['视黄醛', 'retinaldehyde'],
    ['a醛', 'retinaldehyde'],
    ['维a酸', 'tretinoin'],
    ['全反式维a酸', 'tretinoin'],
    ['阿达帕林', 'adapalene'],
    ['他扎罗汀', 'tazarotene'],
    ['补骨脂酚', 'bakuchiol'],
    ['烟酰胺', 'niacinamide'],
    ['烟酸', 'niacin'],
    ['神经酰胺', 'ceramide'],
    ['蓝铜胜肽', 'copper tripeptide-1'],
    ['三肽-1铜', 'copper tripeptide-1'],
    ['乙酰基六肽-8', 'acetyl hexapeptide-8'],
    ['六胜肽', 'acetyl hexapeptide-8'],
    ['棕榈酰五肽-4', 'palmitoyl pentapeptide-4'],
    ['麦角硫因', 'ergothioneine'],
    ['虾青素', 'astaxanthin'],
    ['艾地苯', 'idebenone'],
    ['白藜芦醇', 'resveratrol'],
    ['肌肽', 'carnosine'],
    ['谷胱甘肽', 'glutathione'],
    ['辅酶q10', 'coenzyme Q10'],
    ['泛醌', 'ubiquinone'],
    ['富勒烯', 'fullerene C60'],
    ['阿魏酸', 'ferulic acid'],
    ['生育酚', 'alpha-tocopherol'],
    ['维生素e', 'alpha-tocopherol'],
    ['维e', 'alpha-tocopherol'],
    ['水飞蓟素', 'silibinin'],
    ['水飞蓟宾', 'silibinin'],
    ['姜黄素', 'curcumin'],
    ['绿茶多酚', 'epigallocatechin gallate'],
    ['儿茶素', 'epigallocatechin gallate'],
    ['egcg', 'epigallocatechin gallate'],
    ['硫辛酸', 'alpha-lipoic acid'],
    ['泛醇', 'panthenol'],
    ['维生素原b5', 'panthenol'],
    ['b5', 'panthenol'],
    ['羟基积雪草苷', 'madecassoside'],
    ['积雪草苷', 'asiaticoside'],
    ['积雪草酸', 'asiatic acid'],
    ['积雪草', 'madecassoside'],
    ['红没药醇', 'bisabolol'],
    ['尿囊素', 'allantoin'],
    ['角鲨烷', 'squalane'],
    ['角鲨烯', 'squalene'],
    ['依克多因', 'ectoine'],
    ['透明质酸', 'hyaluronic acid'],
    ['玻尿酸', 'hyaluronic acid'],
    ['尿素', 'urea'],
    ['羟乙基脲', 'hydroxyethyl urea'],
    ['葡聚糖', 'beta-glucan'],
    ['甘油葡糖苷', 'glyceryl glucoside'],
    ['海藻糖', 'trehalose'],
    ['甜菜碱', 'betaine'],
    ['油橄榄', 'oleuropein'],
    ['橄榄苦苷', 'oleuropein'],
    ['羟基酪醇', 'hydroxytyrosol'],
    ['七叶树皂苷', 'aescin'],
    ['马齿苋', 'portulaca oleracea'],
    ['咖啡因', 'caffeine'],
    ['辛酰水杨酸', 'capryloyl salicylic acid'],
    ['水杨酸', 'salicylic acid'],
    ['乙醇酸', 'glycolic acid'],
    ['果酸', 'glycolic acid'],
    ['乳酸', 'lactic acid'],
    ['杏仁酸', 'mandelic acid'],
    ['扁桃酸', 'mandelic acid'],
    ['乳糖酸', 'lactobionic acid'],
    ['葡糖酸内酯', 'gluconolactone'],
    ['壬二酸', 'azelaic acid'],
    ['杜鹃花酸', 'azelaic acid'],
    ['传明酸', 'tranexamic acid'],
    ['氨甲环酸', 'tranexamic acid'],
    ['凝血酸', 'tranexamic acid'],
    ['过氧化苯甲酰', 'benzoyl peroxide'],
    ['过氧苯甲酰', 'benzoyl peroxide'],
    ['班赛', 'benzoyl peroxide'],
    ['pca锌', 'zinc PCA'],
    ['吡罗克酮乙醇胺盐', 'piroctone olamine'],
    ['酮康唑', 'ketoconazole'],
    ['二硫化硒', 'selenium sulfide'],
    ['氯咪巴唑', 'climbazole'],
    ['辛酰甘氨酸', 'capryloyl glycine'],
    ['氧化锌', 'zinc oxide'],
    ['二氧化钛', 'titanium dioxide'],
    ['麦色滤', 'mexoryl 400'],
    ['阿伏苯宗', 'avobenzone'],
    ['奥克立林', 'octocrylene'],
    ['苯氧乙醇', 'phenoxyethanol'],
    ['羟苯甲酯', 'methylparaben'],
    ['对羟基苯乙酮', 'hydroxyacetophenone'],
    ['1,2-己二醇', '1,2-hexanediol'],
    ['甘油', 'glycerin'],
    ['丁二醇', 'butylene glycol'],
    ['丙二醇', 'propanediol'],
    ['凡士林', 'petrolatum'],
    ['矿脂', 'petrolatum'],
    ['pdrn', 'polydeoxyribonucleotide'],
    ['外泌体', 'exosome'],
    ['重组胶原', 'recombinant collagen'],
    ['胶原蛋白', 'collagen'],
    ['胜肽', 'peptide'],
    ['环肽', 'cyclic peptide'],
    ['二裂酵母', 'Bifida ferment lysate'],
    ['玫瑰痤疮', 'rosacea'],
    ['微生态', 'skin microbiome'],
    ['皮肤长寿', 'skin longevity cellular senescence'],
    ['神经美容', 'neurocosmetics'],
    ['防晒', 'sunscreen UV filter'],
  ];

  function resolveChemicalName(raw) {
    const q = String(raw || '').trim();
    if (!q) return '';
    const low = q.toLowerCase().replace(/α/g, 'α').replace(/\s+/g, '');
    for (const [cn, en] of CN_TO_CHEM_MAP) {
      if (low.includes(cn.replace(/\s+/g, ''))) return en;
    }
    return q;
  }

  function mapQueryToScientificEnglish(raw) {
    const q = String(raw || '').trim();
    if (!q) return 'skin barrier ceramide retinol';
    const chem = resolveChemicalName(q);
    if (/skin|rosacea|sunscreen|neurocosmetic|microbiome/i.test(chem)) return chem;
    return `${chem} skin`;
  }

  async function fetchJsonWithTimeout(url, ms = 7000, extSignal = null) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    const onExtAbort = () => ctrl.abort();
    if (extSignal) {
      if (extSignal.aborted) { clearTimeout(timer); throw new Error('Aborted'); }
      extSignal.addEventListener('abort', onExtAbort, { once: true });
    }
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
      if (extSignal) extSignal.removeEventListener('abort', onExtAbort);
    }
  }

  function classifyPaperGrade(title, pubTypes) {
    const blob = `${title} ${(pubTypes || []).join(' ')}`.toLowerCase();
    if (/systematic review|meta-analysis|cochrane/.test(blob)) {
      return { grade: 'A', grade_label: 'GRADE 高层级 · 系统综述/Meta' };
    }
    if (/randomized|randomised|double-blind|split-face|placebo-controlled/.test(blob)) {
      return { grade: 'B', grade_label: 'GRADE 中高层 · 随机对照人体试验' };
    }
    if (/clinical|in vivo|human|patients|volunteers/.test(blob)) {
      return { grade: 'C', grade_label: 'GRADE 中等 · 人体临床观察' };
    }
    return { grade: 'D', grade_label: 'GRADE 初步 · 体外/机理文献' };
  }

  /**
   * One-tap live browser CORS fetch from Europe PMC + ClinicalTrials.gov
   */
  async function fetchLiveGlobalScience(customQuery = '') {
    const isSearch = Boolean(customQuery && customQuery.trim());
    const sciQuery = isSearch
      ? mapQueryToScientificEnglish(customQuery)
      : '(JOURNAL:"J Invest Dermatol" OR JOURNAL:"Br J Dermatol" OR JOURNAL:"Int J Cosmet Sci" OR JOURNAL:"J Cosmet Dermatol") AND (ceramide OR retinol OR sunscreen OR "skin longevity" OR peptide OR microbiome)';

    const epmcUrl = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(sciQuery)}&format=json&pageSize=${isSearch ? 8 : 10}&sort_date=y`;
    const ctQuery = isSearch ? mapQueryToScientificEnglish(customQuery) : 'skin barrier OR sunscreen OR topical retinol';
    const ctUrl = `https://clinicaltrials.gov/api/v2/studies?query.term=${encodeURIComponent(ctQuery)}&pageSize=${isSearch ? 5 : 6}&sort=LastUpdatePostDate:desc`;

    const [epmcRes, ctRes] = await Promise.allSettled([
      fetchJsonWithTimeout(epmcUrl, 7500),
      fetchJsonWithTimeout(ctUrl, 7500),
    ]);

    const items = [];
    const liveSourcesOk = [];

    if (epmcRes.status === 'fulfilled') {
      const list = epmcRes.value?.resultList?.result || [];
      if (list.length) liveSourcesOk.push('Europe PMC');
      list.forEach((r) => {
        const title = (r.title || '').replace(/<[^>]+>/g, '').trim();
        if (!title) return;
        const doi = r.doi || '';
        const pmid = r.pmid || '';
        const pubTypes = r.pubTypeList?.pubType || [];
        const ev = classifyPaperGrade(title, pubTypes);
        items.push({
          id: `live-epmc-${pmid || doi || r.id}`,
          category: 'paper',
          category_label: '浏览器实时直连 · 顶刊论文',
          source: r.journalTitle || 'Europe PMC Indexed Journal',
          source_tier: 'Tier 1 · 实时 CORS 直连',
          title,
          summary: `${r.authorString ? `作者：${r.authorString.slice(0, 70)}… · ` : ''}发表于 ${r.journalTitle || '国际医学期刊'} (${r.pubYear || ''})，已被引用 ${r.citedByCount || 0} 次。点击直达 DOI/PubMed 原文核验完整方法学与样本量。`,
          published_at: r.firstPublicationDate || String(r.pubYear || ''),
          topic_id: 'delivery',
          topic_label: isSearch ? `实时检索 · ${customQuery.trim()}` : '全球顶刊实时流',
          grade: ev.grade,
          grade_label: ev.grade_label,
          boundary_note: '实时检索自欧洲生物医学库 Europe PMC；引用前请核对属于体外机制研究还是成品人体临床试验。',
          citation_id: doi ? `DOI: ${doi}` : (pmid ? `PMID: ${pmid}` : `EPMC: ${r.id}`),
          cited_by: Number(r.citedByCount || 0),
          url: doi ? `https://doi.org/${doi}` : (pmid ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` : `https://europepmc.org/article/MED/${r.id}`),
          is_live_browser: true,
        });
      });
    }

    if (ctRes.status === 'fulfilled') {
      const studies = ctRes.value?.studies || [];
      if (studies.length) liveSourcesOk.push('ClinicalTrials.gov');
      studies.forEach((st) => {
        const proto = st.protocolSection || {};
        const ident = proto.identificationModule || {};
        const stat = proto.statusModule || {};
        const design = proto.designModule || {};
        const sponsor = proto.sponsorCollaboratorsModule?.leadSponsor?.name || 'Clinical Sponsor';
        const nct = ident.nctId;
        const title = ident.briefTitle || ident.officialTitle;
        if (!nct || !title) return;
        const enrollment = design.enrollmentInfo?.count;
        items.push({
          id: `live-ct-${nct}`,
          category: 'trial',
          category_label: '浏览器实时直连 · NIH 临床试验',
          source: `ClinicalTrials.gov · ${sponsor.slice(0, 32)}`,
          source_tier: 'Tier 1 · 实时 CORS 直连',
          title,
          summary: `主办方：${sponsor}｜状态：${stat.overallStatus || 'ACTIVE'}${enrollment ? `｜样本量：${enrollment} 人` : ''}。点击直接进入美国 NIH 官方临床注册档案查证试验方案。`,
          published_at: stat.lastUpdatePostDateStruct?.date || '',
          topic_id: 'barrier',
          topic_label: isSearch ? `临床检索 · ${customQuery.trim()}` : '全球注册临床试验',
          grade: 'TRIAL',
          grade_label: '注册人体临床试验 (ClinicalTrials)',
          boundary_note: '临床注册反映真实研究开展状态，最终结论须待同行评议结果发表。',
          citation_id: nct,
          cited_by: 0,
          url: `https://clinicaltrials.gov/study/${nct}`,
          is_live_browser: true,
        });
      });
    }

    return {
      ok: liveSourcesOk.length > 0,
      sources: liveSourcesOk,
      mappedQuery: sciQuery,
      fetchedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      items,
    };
  }

  /**
   * Real-time Open Beauty Facts public product search (by product name or GTIN barcode)
   */
  async function searchOpenBeautyFacts(query) {
    const clean = String(query || '').trim();
    if (!clean) return { ok: false, products: [] };

    const isBarcode = /^\d{8,14}$/.test(clean);
    try {
      if (isBarcode) {
        const data = await fetchJsonWithTimeout(
          `https://world.openbeautyfacts.org/api/v2/product/${encodeURIComponent(clean)}.json`,
          8000
        );
        if (data.status === 1 && data.product) {
          const p = data.product;
          return {
            ok: true,
            products: [{
              code: p.code || clean,
              name: p.product_name || p.product_name_en || '未命名公开产品',
              brand: p.brands || '公开条码档案',
              ingredients: p.ingredients_text_en || p.ingredients_text || '',
              url: `https://world.openbeautyfacts.org/product/${p.code || clean}`,
            }],
          };
        }
        return { ok: true, products: [] };
      }

      const url = `https://world.openbeautyfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(clean)}&search_simple=1&action=process&json=1&page_size=6`;
      const data = await fetchJsonWithTimeout(url, 8000);
      const products = (data.products || [])
        .filter((p) => p.product_name || p.ingredients_text)
        .map((p) => ({
          code: p.code || '',
          name: p.product_name || p.product_name_en || '未命名产品',
          brand: p.brands || 'Open Beauty Facts',
          ingredients: p.ingredients_text_en || p.ingredients_text || '',
          url: p.code ? `https://world.openbeautyfacts.org/product/${p.code}` : 'https://world.openbeautyfacts.org/',
        }));
      return { ok: true, products };
    } catch (err) {
      return { ok: false, error: err.message, products: [] };
    }
  }

  /**
   * Optional Engine 3: Remote GitHub Actions workflow_dispatch using user's local fine-grained PAT
   */
  async function triggerCloudWorkflow(pat, owner = 'ppqaf', repo = 'derma-evidence-lab', workflow = 'update-evidence.yml') {
    if (!pat) return { ok: false, message: '未配置个人 GitHub Token' };
    try {
      const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/actions/workflows/${workflow}/dispatches`, {
        method: 'POST',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${pat}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ref: 'main' }),
      });
      if (res.status === 204) {
        return { ok: true, message: '已唤醒云端 GitHub Actions，约 45 秒后自动同步最新全球全量快照。' };
      }
      return { ok: false, message: `GitHub API 返回 HTTP ${res.status}，请确认 Token 具 actions:write 权限。` };
    } catch (err) {
      return { ok: false, message: `网络请求失败：${err.message}` };
    }
  }

  const MOLECULE_INTEL_CACHE = new Map();

  /**
   * Tier-3 Live Molecular Intelligence Resolver (NIH PubChem + Europe PMC + ClinicalTrials.gov)
   * Automatically resolves ANY uncurated substance (e.g. 水飞蓟素, 脱氧熊果苷, 阿达帕林, PDRN, 硫辛酸)
   */
  async function fetchLiveMoleculeIntel(rawQuery, extSignal = null) {
    const clean = String(rawQuery || '').trim();
    if (!clean) return { ok: false };

    const chemName = resolveChemicalName(clean);
    const cacheKey = chemName.toLowerCase();
    if (MOLECULE_INTEL_CACHE.has(cacheKey)) {
      return { ...MOLECULE_INTEL_CACHE.get(cacheKey), query: clean };
    }

    const sciQuery = mapQueryToScientificEnglish(clean);
    const pubchemUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(chemName)}/property/MolecularFormula,MolecularWeight,IUPACName,XLogP/JSON`;
    const epmcUrl = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(sciQuery)}&format=json&pageSize=4&sort_date=y`;
    const ctUrl = `https://clinicaltrials.gov/api/v2/studies?query.term=${encodeURIComponent(sciQuery)}&pageSize=3&sort=LastUpdatePostDate:desc`;

    const [pcRes, epmcRes, ctRes] = await Promise.allSettled([
      fetchJsonWithTimeout(pubchemUrl, 6000, extSignal),
      fetchJsonWithTimeout(epmcUrl, 6500, extSignal),
      fetchJsonWithTimeout(ctUrl, 6500, extSignal),
    ]);

    let pubchem = null;
    if (pcRes.status === 'fulfilled') {
      const prop = pcRes.value?.PropertyTable?.Properties?.[0];
      if (prop && prop.CID) {
        const mw = parseFloat(prop.MolecularWeight);
        const xlogp = prop.XLogP !== undefined ? Number(prop.XLogP) : null;
        let daltonNote = '';
        if (Number.isFinite(mw)) {
          daltonNote = mw <= 500
            ? `分子量 ${mw} Da ≤ 500 Da，符合 Bos 经皮渗透规律，具备良好被动透皮吸收基础。`
            : `分子量 ${mw} Da > 500 Da，完整屏障下主要作用于角质层/表皮表层，若宣称深层起效须核查微囊或促渗载体实证。`;
        }
        let logpNote = '';
        if (xlogp !== null && Number.isFinite(xlogp)) {
          if (xlogp < 0) logpNote = `XLogP ${xlogp}（偏水溶性，亲和表皮水相环境，透皮需考量角质层脂质阻隔）`;
          else if (xlogp <= 3) logpNote = `XLogP ${xlogp}（水油分配处于理想 0–3 窗口，透皮相容性良好）`;
          else logpNote = `XLogP ${xlogp}（高亲脂性，易溶于皮脂与角质层脂质间质，配方常需油脂/微乳分散）`;
        }
        pubchem = {
          cid: prop.CID,
          formula: prop.MolecularFormula || '',
          mw: Number.isFinite(mw) ? mw : null,
          iupac: prop.IUPACName || '',
          xlogp,
          daltonNote,
          logpNote,
          url: `https://pubchem.ncbi.nlm.nih.gov/compound/${prop.CID}`,
        };
      }
    }

    const papers = [];
    if (epmcRes.status === 'fulfilled') {
      (epmcRes.value?.resultList?.result || []).slice(0, 4).forEach((r) => {
        const title = (r.title || '').replace(/<[^>]+>/g, '').trim();
        if (!title) return;
        const doi = r.doi || '';
        const pmid = r.pmid || '';
        const ev = classifyPaperGrade(title, r.pubTypeList?.pubType || []);
        papers.push({
          title,
          journal: r.journalTitle || 'Europe PMC',
          year: r.pubYear || '',
          citedBy: Number(r.citedByCount || 0),
          grade: ev.grade,
          gradeLabel: ev.grade_label,
          citationId: doi ? `DOI: ${doi}` : (pmid ? `PMID: ${pmid}` : `EPMC: ${r.id}`),
          url: doi ? `https://doi.org/${doi}` : (pmid ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` : `https://europepmc.org/article/MED/${r.id}`),
        });
      });
    }

    const trials = [];
    if (ctRes.status === 'fulfilled') {
      (ctRes.value?.studies || []).slice(0, 3).forEach((st) => {
        const proto = st.protocolSection || {};
        const ident = proto.identificationModule || {};
        const stat = proto.statusModule || {};
        if (!ident.nctId) return;
        trials.push({
          nct: ident.nctId,
          title: ident.briefTitle || ident.officialTitle || ident.nctId,
          status: stat.overallStatus || '',
          url: `https://clinicaltrials.gov/study/${ident.nctId}`,
        });
      });
    }

    const result = {
      ok: Boolean(pubchem || papers.length || trials.length),
      query: clean,
      chemName,
      sciQuery,
      pubchem,
      papers,
      trials,
      cosingUrl: `https://ec.europa.eu/growth/tools-databases/cosing/?fuseaction=search.results&search_simple=${encodeURIComponent(chemName)}`,
    };
    if (result.ok) MOLECULE_INTEL_CACHE.set(cacheKey, result);
    return result;
  }

  global.DermaLiveAPI = {
    fetchLiveGlobalScience,
    fetchLiveMoleculeIntel,
    searchOpenBeautyFacts,
    triggerCloudWorkflow,
    mapQueryToScientificEnglish,
    resolveChemicalName,
  };
})(window);

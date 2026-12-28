/* ==========================================================================
   DermaEvidence — Calm, Human-First iPhone PWA Controller (v1.3)
   Core UX Laws:
     1. System judges first          5. Tap responds, tap again retracts
     2. Hide what isn't needed now   6. Never interrupt what user is doing
     3. Automate what can be done    7. Common tasks easy, data loss guarded + Undo
     4. Same thing works identically 8. Self-explanatory interface
   Cross-Domain Upgrades (v1.3):
     - Apple Health / UpToDate Lexidrug: Personal "My Skin Context" across all 5 tabs
     - Epocrates / Apple Wallet: 1-tap reversible "Add to My Routine" from Dossiers & INCI
     - Apple Weather / Linear: Scannable card clamps + calm 1-line feed boundary notes
     - Duolingo / Safari Reader: In-place GRADE & toxicology self-explainer + inline Diff
     - iOS Native + Raycast: Scroll-aware frosted bar, live INCI jump bar, / & ⌘K search
   ========================================================================== */

(function () {
  'use strict';

  const TAB_ORDER = ['radar', 'science', 'dossiers', 'tools', 'feed'];
  const STORAGE_KEYS = {
    theme: 'derma_theme_v1',
    level: 'derma_level_v1',
    routine: 'derma_routine_v1',
    customBottles: 'derma_custom_bottles_v1',
    skinContext: 'derma_skin_context_v1',
    journal: 'derma_sensory_journal_v1',
    pat: 'derma_gh_pat_v1',
  };

  const ROUTINE_PRESETS = [
    { id: 'preset-ca', label: '早C晚A经典流', items: ['rt-laa', 'rt-retinol', 'rt-ceramide', 'rt-uv'] },
    { id: 'preset-calm', label: '敏肌修护维稳流', items: ['rt-rcollagen', 'rt-ceramide', 'rt-uv'] },
    { id: 'preset-acne', label: '油痘疏通控油流', items: ['rt-nia', 'rt-bha', 'rt-azelaic', 'rt-uv'] },
    { id: 'preset-conflict', label: '蓝铜×VC×A醇分流演示', items: ['rt-ghkcu', 'rt-laa', 'rt-retinol', 'rt-aha', 'rt-ceramide', 'rt-uv'] },
  ];

  const ACTIVE_CAT_FILTERS = [
    { id: 'all', label: '全部' },
    { id: '抗', label: '抗老抗氧', match: /抗皱|抗老|紧致|信号肽|动态纹|抗氧|抗糖|线粒体|辅酶|自由基|眼周|生物碱/ },
    { id: '白', label: '美白淡斑', match: /美白|抑黑|酪氨酸酶|褪红|淡|熊果苷|间苯二酚|褐黑素/ },
    { id: '屏', label: '屏障舒缓', match: /屏障|保湿|修护|舒缓|脂质|湿疹|皮脂|多糖|水通道|抗炎|去屑|发|NMF|保护/ },
    { id: '防', label: '光防护', match: /防晒|滤光/ },
    { id: '酸', label: '焕肤祛痘', match: /控油|疏通|焕肤|果酸|剥脱|祛痘|羟基酸|水杨酸|软化/ },
  ];

  const CHECK_SVG = `<svg class="check-svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.2 8.4 6.5 11.6 12.8 4.6"/></svg>`;

  const STATE = {
    kg: null,
    feed: null,
    provenance: null,
    dataFingerprint: '',
    liveBrowserItems: [],
    liveSearchResults: null,
    activeTab: 'radar',
    tabScroll: { radar: 0, science: 0, dossiers: 0, tools: 0, feed: 0 },
    level: localStorage.getItem(STORAGE_KEYS.level) === 'advanced' ? 'advanced' : 'basic',
    scienceSub: 'foundations',
    dossiersSub: 'products',
    toolsSub: 'inci',
    feedCat: 'all',
    activeFilter: '',
    activeCatChip: 'all',
    activeQuickTag: '',
    activeSampleId: '',
    inciInput: '',
    inciResult: null,
    inspectedTokenKey: null,
    obfResults: null,
    selectedRoutine: loadJson(STORAGE_KEYS.routine, ['rt-laa', 'rt-retinol', 'rt-ceramide', 'rt-uv']),
    customBottles: loadJson(STORAGE_KEYS.customBottles, []),
    skinContexts: loadJson(STORAGE_KEYS.skinContext, []),
    expandedFeedIds: new Set(),
    selectedDiffId: 'dos-lrp-uvmune',
    q4Checks: { q1: false, q2: false, q3: false, q4: false },
    sensoryJournal: loadJson(STORAGE_KEYS.journal, {}),
    openAccordions: new Set(),
    obfBoxOpen: false,
    openSheetContext: null,
    sheetHistory: [],
    kpiValues: { actives: 0, dossiers: 0, feed: 0 },
    kpiMounted: false,
    lastLiveSyncMs: 0,
    clearJournalArmed: false,
    clearPatArmed: false,
  };

  const TERM_GLOSSARY = {
    IFSCC: { title: 'IFSCC 国际化妆品化学家学会', tag: '学术顶会', desc: '全球化妆品研发界最高规格学术组织，代表原料机理与递送技术最前沿同行评议动态。' },
    NMPA: { title: 'NMPA 中国国家药监局', tag: '法定监管', desc: '负责中国化妆品注册备案与 26 类功效宣称分级管理；祛斑美白、防晒等须持「国妆特字」。' },
    GRADE: { title: 'GRADE 循证证据确定性分级', tag: '方法论', desc: '国际医学循证标尺：A 级代表多项双盲 RCT 或系统综述验证，D 级仅停留在体外细胞探索。' },
    TEWL: { title: 'TEWL 经皮失水率', tag: '屏障指标', desc: '衡量皮肤角质层锁水完整性的客观仪器参数；数值越低代表屏障越稳固，受损时显著飙升。' },
    '500 Da': { title: '500 道尔顿渗透定律', tag: '透皮规律', desc: 'Bos & Meinardi 经典规律：健康屏障下分子量 >500 Da 难以被动穿透，多作用于表层或须载体促渗。' },
    INCI: { title: 'INCI 国际化妆品原料命名', tag: '成分标准', desc: '全球统一的化妆品成分标准命名体系，配料表按含量降序排列（中国 ≤0.1%、欧美 ≤1% 可无序）。' },
    '0.1%分界线': { title: '中国法规 0.1% 微量分界线', tag: '合规锚点', desc: '中国化妆品标签强制将 ≤0.1% 成分归入“其他微量成分”，分界线之后的排位不再代表含量高低。' },
    'Fail-Closed': { title: 'Fail-Closed 安全熔断机制', tag: '防呆治理', desc: '遇到残缺 OCR、省略号或营销截断配料时，系统强制拒绝出具“安全/无致敏”放行结论。' },
    SCCS: { title: 'SCCS 欧盟消费者安全科学委员会', tag: '毒理权威', desc: '欧盟委员会官方独立毒理评估机构，制定视黄醇、熊果苷、曲酸、纳米防晒等法定安全限值。' },
    RCT: { title: 'RCT 随机双盲对照临床试验', tag: '金标准', desc: '将受试者随机分组且受试者与评估者均不知情的人体临床试验，排除安慰剂效应的最高级别证据。' },
    AGEs: { title: 'AGEs 晚期糖基化终产物', tag: '抗糖靶点', desc: '体内多余糖分与真皮胶原蛋白发生非酶糖化交联产生的暗黄脆化产物，紫外线会加速其生成。' },
    DEJ: { title: 'DEJ 真表皮连接层', tag: '抗老结构', desc: '连接表皮与真皮的波浪状基底膜结构，随老化扁平化导致松弛，是玻色因与多肽的核心靶区。' },
    PIH: { title: 'PIH 炎症后色素沉着', tag: '色沉机制', desc: '挤痘、过敏或光电发炎后留下的黑褐色痘印/色斑，控炎（抗炎）与抑黑同等重要。' },
    NMF: { title: 'NMF 天然保湿因子', tag: '生理保湿', desc: '角质层天然自带的抓水小分子集合（氨基酸、尿素、乳酸盐、PCA 等），维持表皮柔软水合。' },
    UVA1: { title: '超长波 UVA1（380–400nm）', tag: '光老化波段', desc: '穿透真皮最深、易致晒黑晒老与黄褐斑复发的波段，麦色滤 400 等新一代滤光剂专攻此缺口。' },
    PDI: { title: 'PDI 粒径多分散系数', tag: '载体指标', desc: '动态光散射（DLS）评估微囊/脂质体均一度的指标；通常 PDI < 0.3 才说明载体分布均一稳定。' },
    SLP: { title: 'SLP 固体脂质颗粒缓释载体', tag: '递送工程', desc: '用生理脂质包裹视黄醇等易氧化/刺激活性物，延缓释放峰值、兼顾透皮渗透与敏感肌耐受。' },
    BPO: { title: 'BPO 过氧化苯甲酰', tag: '妆药边界', desc: '氧化杀灭痤疮丙酸杆菌且无耐药性的痤疮一线 OTC 外用药，中国与欧盟严禁用于普通护肤品。' },
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function prefersReducedMotion() {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function tldrSentence(text, maxLen = 58) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    const first = clean.split(/[。！？；!?;]/)[0].trim();
    if (first && first.length <= maxLen) return first + (clean.length > first.length ? '。' : '');
    return clean.length > maxLen ? `${clean.slice(0, maxLen).trim()}…` : clean;
  }

  function termTipHtml(termKey, label) {
    const k = String(termKey || '');
    return `<button type="button" class="term-tip" data-term="${esc(k)}">${esc(label || k)}</button>`;
  }

  let activeTipTarget = null;
  let activeTipPinned = false;
  function showTermTooltip(targetEl, pinned = false) {
    const tipEl = $('#floating-tooltip');
    if (!tipEl || !targetEl) return;
    const key = targetEl.dataset.term;
    const info = TERM_GLOSSARY[key];
    if (!info) return;

    activeTipTarget = targetEl;
    activeTipPinned = Boolean(pinned);
    tipEl.innerHTML = `
      <div class="floating-tooltip-head">
        <span class="floating-tooltip-title">${esc(info.title)}</span>
        <span class="floating-tooltip-tag">${esc(info.tag)}</span>
      </div>
      <div>${esc(info.desc)}</div>
    `;
    tipEl.hidden = false;
    tipEl.classList.remove('visible');

    // Measure & clamp safely inside viewport without layout shift
    const tr = targetEl.getBoundingClientRect();
    const tw = tipEl.offsetWidth || 260;
    const th = tipEl.offsetHeight || 74;
    const vw = window.innerWidth;
    const pad = 12;

    let x = tr.left + tr.width / 2 - tw / 2;
    x = Math.max(pad, Math.min(vw - tw - pad, x));

    let y = tr.top - th - 8;
    if (y < 60) y = tr.bottom + 8;

    tipEl.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
    requestAnimationFrame(() => tipEl.classList.add('visible'));
  }

  function hideTermTooltip() {
    const tipEl = $('#floating-tooltip');
    activeTipTarget = null;
    activeTipPinned = false;
    if (!tipEl) return;
    tipEl.classList.remove('visible');
    setTimeout(() => {
      if (!activeTipTarget && !tipEl.classList.contains('visible')) {
        tipEl.hidden = true;
      }
    }, 150);
  }

  function formatMw(mw) {
    if (typeof mw === 'number' && Number.isFinite(mw)) return `${mw} Da`;
    return String(mw || '复合物');
  }

  function normalizeSearchText(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/α/g, 'alpha')
      .replace(/β/g, 'beta')
      .replace(/γ/g, 'gamma')
      .replace(/[（()）\[\]·、，,\-_\s]/g, '');
  }

  function matchesSearch(haystack, rawQuery) {
    const q = String(rawQuery || '').trim();
    if (!q) return true;
    const rawHay = String(haystack || '').toLowerCase();
    if (rawHay.includes(q.toLowerCase())) return true;
    const normQ = normalizeSearchText(q);
    if (!normQ) return true;
    const normHay = normalizeSearchText(haystack);
    if (normHay.includes(normQ)) return true;
    // Also tolerate Latin a/b typed for α/β (e.g. "a熊果苷" -> "alpha熊果苷")
    if (/^[ab][\u4e00-\u9fa5]/.test(normQ)) {
      const expanded = normQ.replace(/^a/, 'alpha').replace(/^b/, 'beta');
      if (normHay.includes(expanded)) return true;
    }
    return false;
  }

  function highlightMatch(text, query) {
    const safe = esc(text);
    const q = String(query || '').trim();
    if (!q || q.length < 2 || q.length > 24) return safe;
    const escapedQ = esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    try {
      return safe.replace(new RegExp(`(${escapedQ})`, 'ig'), '<mark class="hl">$1</mark>');
    } catch (_) {
      return safe;
    }
  }

  function shortBrandLabel(brandStr) {
    const firstPart = String(brandStr || '').split('/')[0].trim();
    const cnOnly = firstPart.match(/[\u4e00-\u9fa5]{2,}/);
    return cnOnly ? cnOnly[0] : firstPart.split('（')[0].trim();
  }

  function gradeBadgeClass(grade) {
    const g = String(grade || '').toUpperCase();
    if (g === 'A') return 'badge-a';
    if (g === 'B') return 'badge-b';
    if (g === 'C') return 'badge-c';
    if (g === 'REG') return 'badge-reg';
    if (g === 'TRIAL') return 'badge-b';
    if (g === 'TECH') return 'badge-c';
    return 'badge-d';
  }

  function gradeShortText(grade, fallbackLabel) {
    const map = {
      A: 'GRADE A · 高确定性',
      B: 'GRADE B · 中高层临床',
      C: 'GRADE C · 人体观察',
      D: 'GRADE D · 体外/机理',
      REG: '官方监管标准',
      TRIAL: 'NIH 注册临床',
      TECH: '研发技术报道',
    };
    return map[String(grade || '').toUpperCase()] || fallbackLabel || '循证参考';
  }

  // =========================================================================
  // 1. UNIFIED INTERRUPTIBLE MOTION ENGINE (Web Animations API + Reduced-Motion)
  // =========================================================================
  const activeAnims = new WeakMap();

  function runMotion(el, keyframes, duration = 220) {
    if (!el || prefersReducedMotion() || typeof el.animate !== 'function') return;
    const prev = activeAnims.get(el);
    if (prev) {
      try { prev.cancel(); } catch (_) {}
    }
    const anim = el.animate(keyframes, {
      duration,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'none',
    });
    activeAnims.set(el, anim);
    anim.onfinish = () => {
      if (activeAnims.get(el) === anim) activeAnims.delete(el);
    };
  }

  function setCollapsible(panelOrSel, isOpen) {
    const el = typeof panelOrSel === 'string' ? $(panelOrSel) : panelOrSel;
    if (!el) return;
    el.classList.toggle('open', Boolean(isOpen));
    el.setAttribute('aria-hidden', String(!isOpen));
  }

  function syncClearButton(inputEl, clearBtnEl) {
    if (!inputEl || !clearBtnEl) return;
    const hasVal = inputEl.value.trim().length > 0;
    clearBtnEl.classList.toggle('visible', hasVal);
  }

  function animateNumber(el, fromVal, toVal) {
    if (!el) return;
    if (fromVal === toVal || prefersReducedMotion()) {
      el.textContent = String(toVal);
      return;
    }
    if (el._raf) cancelAnimationFrame(el._raf);
    const start = performance.now();
    const dur = 280;
    el.classList.add('rolling');

    const tick = (now) => {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      const cur = Math.round(fromVal + (toVal - fromVal) * eased);
      el.textContent = String(cur);
      if (t < 1) {
        el._raf = requestAnimationFrame(tick);
      } else {
        el.textContent = String(toVal);
        el.classList.remove('rolling');
        el._raf = null;
      }
    };
    el._raf = requestAnimationFrame(tick);
  }

  function scrollChipIntoCenter(chipEl) {
    if (!chipEl || typeof chipEl.scrollIntoView !== 'function') return;
    chipEl.scrollIntoView({
      behavior: prefersReducedMotion() ? 'instant' : 'smooth',
      block: 'nearest',
      inline: 'center',
    });
  }

  // =========================================================================
  // 2. NON-INTRUSIVE FLOATING TOAST (With Optional 1-Tap Undo)
  // =========================================================================
  function showToast(msg, opts = {}) {
    const el = $('#toast');
    const msgEl = $('#toast-msg');
    const actEl = $('#toast-action');
    if (!el || !msgEl) return;

    msgEl.textContent = msg;
    if (actEl) {
      if (opts.actionLabel && typeof opts.onAction === 'function') {
        actEl.textContent = opts.actionLabel;
        actEl.hidden = false;
        actEl.onclick = () => {
          el.classList.remove('show');
          opts.onAction();
        };
      } else {
        actEl.hidden = true;
        actEl.onclick = null;
      }
    }

    el.classList.add('show');
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove('show'), opts.ms || 3000);
  }

  // =========================================================================
  // 3. 1:1 RESIZE-SAFE GLIDING THUMB & INDICATOR PHYSICS
  // =========================================================================
  function positionSegThumb(segSel, thumbSel, activeBtn, instant = false) {
    const seg = typeof segSel === 'string' ? $(segSel) : segSel;
    const thumb = typeof thumbSel === 'string' ? $(thumbSel) : thumbSel;
    if (!seg || !thumb) return;
    const clientW = seg.clientWidth;
    if (clientW <= 0) return; // Hidden tab — will be measured synchronously when revealed

    const btns = $$('.seg-btn', seg);
    const idx = activeBtn ? btns.indexOf(activeBtn) : btns.findIndex((b) => b.classList.contains('active'));
    const safeIdx = Math.max(0, idx);
    const count = btns.length || 1;
    const pad = 3;
    const itemW = Math.max(0, clientW - pad * 2) / count;

    if (instant) {
      const prev = thumb.style.transition;
      thumb.style.transition = 'none';
      thumb.style.width = `${itemW}px`;
      thumb.style.transform = `translate3d(${safeIdx * itemW}px, 0, 0)`;
      void thumb.offsetWidth;
      thumb.style.transition = prev;
    } else {
      thumb.style.width = `${itemW}px`;
      thumb.style.transform = `translate3d(${safeIdx * itemW}px, 0, 0)`;
    }
  }

  function positionTabIndicator(instant = false) {
    const bar = $('.tab-bar-inner');
    const ind = $('#tab-indicator');
    if (!bar || !ind || bar.clientWidth <= 0) return;
    const idx = Math.max(0, TAB_ORDER.indexOf(STATE.activeTab));
    const pad = 6;
    const itemW = Math.max(0, bar.clientWidth - pad * 2) / TAB_ORDER.length;

    if (instant) {
      const prev = ind.style.transition;
      ind.style.transition = 'none';
      ind.style.width = `${itemW}px`;
      ind.style.transform = `translate3d(${idx * itemW}px, 0, 0)`;
      void ind.offsetWidth;
      ind.style.transition = prev;
    } else {
      ind.style.width = `${itemW}px`;
      ind.style.transform = `translate3d(${idx * itemW}px, 0, 0)`;
    }
  }

  function syncAllGlidingIndicators(instant = false) {
    positionSegThumb('#reading-level-seg', '#reading-level-thumb', null, instant);
    positionSegThumb('#science-sub-seg', '#science-sub-thumb', null, instant);
    positionSegThumb('#dossiers-sub-seg', '#dossiers-sub-thumb', null, instant);
    positionSegThumb('#tools-sub-seg', '#tools-sub-thumb', null, instant);
    positionTabIndicator(instant);
  }

  function initResizeTracking() {
    let resizeTimer = null;
    const onResize = () => {
      document.body.classList.add('is-resizing');
      syncAllGlidingIndicators(true);
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        document.body.classList.remove('is-resizing');
      }, 120);
    };

    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(onResize);
      const shell = $('#app-shell');
      if (shell) ro.observe(shell);
    } else {
      window.addEventListener('resize', onResize, { passive: true });
    }
  }

  // =========================================================================
  // 4. INITIALIZATION, 0ms HYDRATION & NON-INTERRUPTING SILENT SYNC
  // =========================================================================
  function computeFingerprint(kg, feed, prov) {
    const pHash = prov?.feed_sha256 || '';
    const kgDate = kg?.meta?.as_of_date || '';
    const actLen = kg?.actives?.length || 0;
    const feedLen = feed?.items?.length || 0;
    return `${kgDate}:${actLen}:${feedLen}:${pHash}`;
  }

  async function init() {
    initTheme();
    applyReadingLevel(STATE.level, false);
    bindStaticEvents();
    initSheetGestures();
    initResizeTracking();
    registerServiceWorker();

    // 0ms instant hydration from bundled snapshot.js
    if (window.__DERMA_KG__) {
      STATE.kg = window.__DERMA_KG__;
      STATE.feed = window.__DERMA_FEED__ || { meta: {}, items: [] };
      STATE.provenance = window.__DERMA_PROVENANCE__ || null;
      STATE.dataFingerprint = computeFingerprint(STATE.kg, STATE.feed, STATE.provenance);
      renderAll();
      const shortT = (STATE.feed?.meta?.generated_cst || '').replace(/^\d{4}-/, '').replace(' CST', '');
      updateSyncStatus(`已同步 · ${shortT || '已就绪'}`, 'ok');
    }

    // Measure indicators synchronously with transition suppressed, then arm gliding transitions
    syncAllGlidingIndicators(true);
    requestAnimationFrame(() => {
      document.documentElement.dataset.thumbsReady = 'true';
    });

    // Silent background check for newer GitHub Pages JSONs — NEVER interrupts user if unchanged!
    try {
      const bust = `?v=${Date.now()}`;
      const [kgRes, feedRes, provRes] = await Promise.all([
        fetch(`./data/knowledge_graph.json${bust}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(`./data/live_feed.json${bust}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(`./data/provenance.json${bust}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);

      const nextKg = kgRes || STATE.kg;
      const nextFeed = feedRes || STATE.feed;
      const nextProv = provRes || STATE.provenance;

      if (nextKg || nextFeed) {
        const nextFp = computeFingerprint(nextKg, nextFeed, nextProv);
        const changed = nextFp !== STATE.dataFingerprint;
        STATE.kg = nextKg;
        STATE.feed = nextFeed;
        STATE.provenance = nextProv;
        STATE.dataFingerprint = nextFp;

        if (changed) {
          // Update calmly without clobbering active typing focus
          const activeTag = document.activeElement?.tagName;
          const userIsTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA';
          if (!userIsTyping) {
            renderAll();
          } else {
            renderRadarKpis();
            renderFeed();
          }
        }
        const shortT = (STATE.feed?.meta?.generated_cst || '').replace(/^\d{4}-/, '').replace(' CST', '');
        updateSyncStatus(`已同步 · ${shortT || '最新'}`, 'ok');
      }
    } catch (_) {
      if (!STATE.kg) updateSyncStatus('离线模式 · 请检查网络', 'offline');
    }

    // Silent freshness check when user returns to PWA after >5 mins
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - STATE.lastLiveSyncMs > 5 * 60 * 1000) {
        silentBrowserSync();
      }
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  function initTheme() {
    const saved = localStorage.getItem(STORAGE_KEYS.theme);
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(saved || (prefersDark ? 'dark' : 'light'));
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_KEYS.theme, theme);
    const meta = $('#meta-theme-color');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0D1114' : '#F6F5F0');
  }

  function applyReadingLevel(level, animate = true) {
    STATE.level = level === 'advanced' ? 'advanced' : 'basic';
    document.documentElement.setAttribute('data-level', STATE.level);
    localStorage.setItem(STORAGE_KEYS.level, STATE.level);

    $$('#reading-level-seg .seg-btn').forEach((btn) => {
      const active = btn.dataset.level === STATE.level;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    positionSegThumb('#reading-level-seg', '#reading-level-thumb');

    if (STATE.kg) {
      renderRadar();
      // Preserve focus if user is filtering actives while toggling reading level
      if (STATE.scienceSub === 'actives' && $('#active-cards-list')) {
        renderActiveCardsOnly();
      } else {
        renderScienceStage();
      }
      renderDossiersStage();
      updateRoutineReportInPlace();
      if (STATE.toolsSub === 'inci') renderInciOutput();
      if (STATE.toolsSub === 'delivery') updateQ4VerdictInPlace();
      renderFeed();

      // Update currently open sheet in-place WITHOUT resetting sheet scroll position!
      if (STATE.openSheetContext && STATE.openSheetContext.type === 'entity') {
        const savedScroll = $('#sheet-body')?.scrollTop || 0;
        openEntitySheet(STATE.openSheetContext.ref, { replaceCurrent: true, preserveScroll: savedScroll });
      }

      if (animate) {
        const activePanel = $(`.tab-panel[data-tab="${STATE.activeTab}"]`);
        runMotion(activePanel, [
          { opacity: 0.72, transform: 'translate3d(0, 3px, 0)' },
          { opacity: 1, transform: 'translate3d(0, 0, 0)' },
        ], 190);
      }
    }
  }

  function updateSyncStatus(text, mode = 'ok') {
    const lbl = $('#sync-label');
    const dot = $('#sync-dot');
    if (lbl) lbl.textContent = text;
    if (dot) {
      dot.classList.toggle('loading', mode === 'loading');
      dot.classList.toggle('offline', mode === 'offline');
    }
  }

  // =========================================================================
  // 5. ONE-TAP REAL-TIME UPDATE (4-State Morph: Idle -> Spin -> Done / Error)
  // =========================================================================
  async function silentBrowserSync() {
    if (!window.DermaLiveAPI) return;
    STATE.lastLiveSyncMs = Date.now();
    const res = await window.DermaLiveAPI.fetchLiveGlobalScience('');
    if (res.ok && res.items.length) {
      STATE.liveBrowserItems = res.items;
      renderFeed();
      renderRadarKpis();
      updateSyncStatus(`实时直连 · ${res.fetchedAt}`, 'ok');
    }
  }

  async function handleOneTapRefresh() {
    const btn = $('#btn-live-refresh');
    if (btn && btn.classList.contains('spinning')) return;

    if (btn) {
      btn.classList.remove('done', 'error');
      btn.classList.add('spinning');
    }
    updateSyncStatus('正在直连全球医学与监管库…', 'loading');

    try {
      const bust = `?v=${Date.now()}`;
      const [feedJson, provJson, liveRes] = await Promise.all([
        fetch(`./data/live_feed.json${bust}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(`./data/provenance.json${bust}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        window.DermaLiveAPI ? window.DermaLiveAPI.fetchLiveGlobalScience('') : Promise.resolve({ ok: false, items: [] }),
      ]);

      STATE.lastLiveSyncMs = Date.now();
      if (feedJson) STATE.feed = feedJson;
      if (provJson) STATE.provenance = provJson;
      if (liveRes && liveRes.ok) STATE.liveBrowserItems = liveRes.items;

      const anySuccess = Boolean(feedJson || (liveRes && liveRes.ok));
      renderFeed();
      renderRadarKpis();

      if (!anySuccess) {
        throw new Error('All live endpoints unreachable');
      }

      if (btn) {
        btn.classList.remove('spinning');
        btn.classList.add('done');
        setTimeout(() => btn.classList.remove('done'), 1400);
      }

      if (liveRes && liveRes.ok) {
        updateSyncStatus(`实时直连 · ${liveRes.fetchedAt}`, 'ok');
        showToast(`已实时同步 ${liveRes.items.length} 条最新全球文献 (${liveRes.sources.join(' + ')})`);
      } else {
        const shortTime = (STATE.feed?.meta?.generated_cst || '').replace(/^\d{4}-/, '').replace(' CST', '');
        updateSyncStatus(`云端快照 · ${shortTime || '已同步'}`, 'ok');
        showToast('已同步最新云端公开数据快照');
      }
    } catch (_) {
      if (btn) {
        btn.classList.remove('spinning');
        btn.classList.add('error');
        setTimeout(() => btn.classList.remove('error'), 1600);
      }
      updateSyncStatus('离线保护 · 已保留本地快照', 'offline');
      showToast('当前网络受限，已无缝保留离线循证库');
    }
  }

  // =========================================================================
  // 6. TAB SWITCHING WITH INTERRUPTIBLE DIRECTIONAL MOTION & SCROLL MEMORY
  // =========================================================================
  function switchTab(nextTab) {
    if (!TAB_ORDER.includes(nextTab)) return;

    // Apple iOS convention: tapping already-active bottom tab scrolls smoothly back to top
    if (nextTab === STATE.activeTab) {
      if (window.scrollY > 20) {
        window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'instant' : 'smooth' });
      }
      return;
    }

    const prevIdx = TAB_ORDER.indexOf(STATE.activeTab);
    const nextIdx = TAB_ORDER.indexOf(nextTab);
    const dirX = nextIdx > prevIdx ? 12 : -12;

    STATE.tabScroll[STATE.activeTab] = window.scrollY;
    STATE.activeTab = nextTab;

    let targetPanel = null;
    $$('.tab-panel').forEach((panel) => {
      const isTarget = panel.dataset.tab === nextTab;
      if (isTarget) {
        panel.hidden = false;
        panel.classList.add('active');
        targetPanel = panel;
      } else {
        panel.hidden = true;
        panel.classList.remove('active');
      }
    });

    $$('.tab-item').forEach((btn) => {
      const isTarget = btn.dataset.tab === nextTab;
      btn.classList.toggle('active', isTarget);
      if (isTarget) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });

    // Glide bottom tab indicator + measure newly revealed sub-segmented thumb synchronously (instant=true so no 0px slide!)
    positionTabIndicator(false);
    if (nextTab === 'science') positionSegThumb('#science-sub-seg', '#science-sub-thumb', null, true);
    if (nextTab === 'dossiers') positionSegThumb('#dossiers-sub-seg', '#dossiers-sub-thumb', null, true);
    if (nextTab === 'tools') positionSegThumb('#tools-sub-seg', '#tools-sub-thumb', null, true);

    window.scrollTo({ top: STATE.tabScroll[nextTab] || 0, behavior: 'instant' });
    $('#top-bar')?.classList.toggle('scrolled', window.scrollY > 6);

    if (targetPanel) {
      runMotion(targetPanel, [
        { opacity: 0, transform: `translate3d(${dirX}px, 0, 0)` },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ], 220);
    }
  }

  // =========================================================================
  // 6B. CROSS-DOMAIN CLINICAL CONTEXT, CUSTOM BOTTLE SHELF & GRADE EXPLAINER
  // =========================================================================
  function renderContextBadge(verdict) {
    if (!verdict) return '';
    return `<span class="badge ctx-badge-${esc(verdict.status)}">${esc(verdict.badge)}</span>`;
  }

  function renderContextCallout(verdict) {
    if (!verdict) return '';
    if (verdict.status === 'avoid') {
      return `
        <div class="warn-box" style="margin-top:0;margin-bottom:10px;">
          <strong>结合您的当前状态 · ${esc(verdict.badge)}：</strong>${esc(verdict.reason)}
        </div>
      `;
    }
    if (verdict.status === 'caution') {
      return `
        <div class="takeaway-box" style="margin-top:0;margin-bottom:10px;background:var(--grade-c-bg);color:var(--grade-c-ink);">
          <strong>结合您的当前状态 · ${esc(verdict.badge)}：</strong>${esc(verdict.reason)}
        </div>
      `;
    }
    return `
      <div class="takeaway-box" style="margin-top:0;margin-bottom:10px;background:var(--grade-reg-bg);color:var(--grade-reg-ink);">
        <strong>结合您的当前状态 · ${esc(verdict.badge)}：</strong>${esc(verdict.reason)}
      </div>
    `;
  }

  function isBottleInShelf(bottleId) {
    return STATE.selectedRoutine.includes(bottleId);
  }

  function jumpToRoutineTool() {
    closeSheet();
    STATE.toolsSub = 'routine';
    syncSubSegActive('#tools-sub-seg', 'routine');
    renderToolsStage();
    switchTab('tools');
  }

  function toggleBottleInShelf(bottleObj) {
    if (!bottleObj || !bottleObj.id) return { added: false };
    const id = bottleObj.id;
    const idx = STATE.selectedRoutine.indexOf(id);

    if (idx >= 0) {
      STATE.selectedRoutine.splice(idx, 1);
      saveJson(STORAGE_KEYS.routine, STATE.selectedRoutine);
      if (STATE.dossiersSub === 'products') renderDossiersStage();
      if (STATE.toolsSub === 'routine') renderToolsStage();
      showToast(`已从冲突排程移出「${bottleObj.name}」`, {
        actionLabel: '撤销',
        onAction: () => {
          if (!STATE.selectedRoutine.includes(id)) {
            STATE.selectedRoutine.push(id);
            saveJson(STORAGE_KEYS.routine, STATE.selectedRoutine);
            if (STATE.dossiersSub === 'products') renderDossiersStage();
            if (STATE.toolsSub === 'routine') renderToolsStage();
            if (STATE.toolsSub === 'inci') updateInciLiveBar();
          }
        },
      });
      return { added: false };
    }

    // Ensure custom bottle definition is stored & fresh
    const existingIdx = STATE.customBottles.findIndex((b) => b.id === id);
    if (existingIdx >= 0) {
      STATE.customBottles[existingIdx] = bottleObj;
    } else {
      STATE.customBottles.unshift(bottleObj);
      if (STATE.customBottles.length > 20) STATE.customBottles.pop();
    }
    STATE.selectedRoutine.push(id);
    saveJson(STORAGE_KEYS.customBottles, STATE.customBottles);
    saveJson(STORAGE_KEYS.routine, STATE.selectedRoutine);

    if (STATE.dossiersSub === 'products') renderDossiersStage();
    if (STATE.toolsSub === 'routine') renderToolsStage();

    // Immediately evaluate conflicts & personal skin context so the user gets instant feedback!
    const report = window.DermaRoutine && STATE.kg
      ? window.DermaRoutine.evaluateRoutine(STATE.selectedRoutine, STATE.kg.compatibility_rules, STATE.customBottles, STATE.skinContexts)
      : null;
    const hasAlert = report && (report.avoidBottleIds.length > 0 || report.conflicts.length > 0);
    showToast(
      hasAlert
        ? `已加入排程 · 检出冲突/暂避项，系统已自动分流`
        : `已加入「冲突排程」· ${bottleObj.viscLabel}`,
      {
        actionLabel: hasAlert ? '去排程看方案' : '查看排程',
        onAction: jumpToRoutineTool,
        ms: 3600,
      }
    );
    return { added: true };
  }

  function removeCustomBottle(bottleId) {
    const prevBottles = STATE.customBottles.slice();
    const prevSelected = STATE.selectedRoutine.slice();
    const target = prevBottles.find((b) => b.id === bottleId);
    if (!target) return;

    STATE.customBottles = STATE.customBottles.filter((b) => b.id !== bottleId);
    STATE.selectedRoutine = STATE.selectedRoutine.filter((id) => id !== bottleId);
    saveJson(STORAGE_KEYS.customBottles, STATE.customBottles);
    saveJson(STORAGE_KEYS.routine, STATE.selectedRoutine);

    if (STATE.dossiersSub === 'products') renderDossiersStage();
    if (STATE.toolsSub === 'routine') renderToolsStage();
    if (STATE.toolsSub === 'inci') updateInciLiveBar();

    showToast(`已移出导入单品「${target.name}」`, {
      actionLabel: '撤销',
      onAction: () => {
        STATE.customBottles = prevBottles;
        STATE.selectedRoutine = prevSelected;
        saveJson(STORAGE_KEYS.customBottles, prevBottles);
        saveJson(STORAGE_KEYS.routine, prevSelected);
        if (STATE.dossiersSub === 'products') renderDossiersStage();
        if (STATE.toolsSub === 'routine') renderToolsStage();
        if (STATE.toolsSub === 'inci') updateInciLiveBar();
      },
    });
  }

  function refreshContextViews() {
    if (STATE.scienceSub === 'actives') renderActiveCardsOnly();
    if (STATE.dossiersSub === 'products') renderDossiersStage();
    if (STATE.toolsSub === 'inci' && STATE.inciResult) renderInciOutput(false);
    if (STATE.toolsSub === 'routine') updateRoutineReportInPlace(true);
    if (STATE.openSheetContext?.type === 'entity' && STATE.openSheetContext.ref) {
      const bodyEl = $('#sheet-body');
      openEntitySheet(STATE.openSheetContext.ref, {
        replaceCurrent: true,
        preserveScroll: bodyEl ? bodyEl.scrollTop : 0,
      });
    }
  }

  function renderSkinContextBar() {
    const card = $('#skin-context-card');
    const chipsWrap = $('#skin-context-chips');
    const statusEl = $('#skin-context-status');
    const clearBtn = $('#btn-clear-context');
    if (!card || !chipsWrap || !window.DermaRoutine) return;

    const contexts = window.DermaRoutine.SKIN_CONTEXTS;
    const activeSet = new Set(STATE.skinContexts);
    card.classList.toggle('has-active', activeSet.size > 0);
    if (clearBtn) clearBtn.hidden = activeSet.size === 0;

    if (statusEl) {
      if (activeSet.size === 0) {
        statusEl.textContent = '点选后全站自动替您标红禁忌与优选（仅存本机）';
      } else {
        const names = contexts.filter((c) => activeSet.has(c.id)).map((c) => c.shortLabel);
        statusEl.textContent = `已启用「${names.join(' + ')}」· 跨全站 5 页实时生效`;
      }
    }

    chipsWrap.innerHTML = contexts.map((c) => {
      const on = activeSet.has(c.id);
      return `<button type="button" class="qtag${on ? ' active' : ''}" data-skin-ctx="${esc(c.id)}" aria-pressed="${on}">${esc(c.label)}</button>`;
    }).join('');

    $$('[data-skin-ctx]', chipsWrap).forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.skinCtx;
        const idx = STATE.skinContexts.indexOf(cid);
        if (idx >= 0) STATE.skinContexts.splice(idx, 1);
        else STATE.skinContexts.push(cid);
        saveJson(STORAGE_KEYS.skinContext, STATE.skinContexts);
        renderSkinContextBar();
        refreshContextViews();
        const meta = contexts.find((x) => x.id === cid);
        if (meta && idx < 0) {
          showToast(`已开启「${meta.shortLabel}」全站智能研判`, { ms: 2400 });
        }
      });
    });

    if (clearBtn && !clearBtn._bound) {
      clearBtn._bound = true;
      clearBtn.addEventListener('click', () => {
        const prev = STATE.skinContexts.slice();
        if (!prev.length) return;
        STATE.skinContexts = [];
        saveJson(STORAGE_KEYS.skinContext, []);
        renderSkinContextBar();
        refreshContextViews();
        showToast('已重置个人肤质状态滤镜', {
          actionLabel: '撤销',
          onAction: () => {
            STATE.skinContexts = prev;
            saveJson(STORAGE_KEYS.skinContext, prev);
            renderSkinContextBar();
            refreshContextViews();
          },
        });
      });
    }
  }

  function openEvidenceBenchSheet(focusGrade = '') {
    const fg = String(focusGrade || '').toUpperCase();
    const rows = [
      { key: 'A', cls: 'badge-a', title: 'GRADE A · 高确定性临床证据', desc: '多项随机双盲对照人体临床（RCT）或系统综述反复验证，机制与终点指标均清晰。' },
      { key: 'B', cls: 'badge-b', title: 'GRADE B · 中高层人体临床', desc: '具备人体对照试验或半脸实测支持，但在不同配方载体、浓度或肤质下存在效果差异。' },
      { key: 'C', cls: 'badge-c', title: 'GRADE C · 初步人体观察', desc: '以小样本人体测试、非盲观察或原料商数据为主，建议关注成品是否公开人体实测。' },
      { key: 'D', cls: 'badge-d', title: 'GRADE D · 体外细胞/机理探索', desc: '目前主要停留在细胞、离体皮肤或理论构效阶段，切勿轻信“已证实逆龄/再生”宣传。' },
      { key: 'REG', cls: 'badge-reg', title: '官方监管标准与法典', desc: '源自中国 NMPA、欧盟 SCCS/EC 1223/2009、美国 FDA、CIR 等法定公开监管文件。' },
      { key: 'TRIAL', cls: 'badge-b', title: 'NIH ClinicalTrials 注册临床', desc: '正在招募或进行中的注册临床方案，代表前沿研发动向，不代表已获得最终疗效结论。' },
      { key: 'TECH', cls: 'badge-c', title: '专业研发技术与会议报道', desc: '来自 IFSCC、in-cosmetics 或行业权威刊物的技术进展，阅读时须区分媒体报道与同行评议论文。' },
    ];

    const html = `
      <div class="takeaway-box" style="margin-top:0;margin-bottom:12px;">
        <strong>为什么本平台绝不打“安全 85 分”或红绿灯？</strong><br>
        毒理学核心公理是 <strong>风险 = 危害 × 暴露量</strong>。同一成分在驻留面霜与冲洗洁面、0.05% 与 10%、健康皮与破损屏障下的风险完全不同；单一总分只会制造伪科学焦虑。
      </div>

      <div class="four-card-block">
        <div class="four-card-num" style="margin-bottom:8px;">GRADE 证据确定性与动态标签标尺</div>
        <div class="card-stack" style="gap:8px;">
          ${rows.map((r) => `
            <div style="padding:9px 10px;border-radius:10px;background:${fg === r.key ? 'var(--accent-soft)' : 'var(--bg)'};border:1px solid ${fg === r.key ? 'var(--accent)' : 'var(--border)'};">
              <div style="margin-bottom:3px;"><span class="badge ${r.cls}">${esc(r.title)}</span></div>
              <p class="muted-xs" style="margin:0;color:var(--ink-2);line-height:1.5;">${esc(r.desc)}</p>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="four-card-block">
        <div class="four-card-num" style="margin-bottom:6px;">配料表 0.1% / 1% 分界线与 Fail-Closed 熔断</div>
        <ul class="sci-list" style="margin-top:0;">
          <li><strong>中国法规 0.1% 分界线：</strong>含量超过 0.1% 按降序排列；≤0.1% 归入“其他微量成分”可无序排列，排位不代表谁多谁少。</li>
          <li><strong>欧美 ~1% 推算锚点：</strong>含量 &gt;1% 降序排列；≤1% 可无序排列，系统自动定位防腐剂/香精等常见 1% 锚点。</li>
          <li><strong>Fail-Closed 安全熔断：</strong>遇到省略号、文本过短或营销摘录时，系统强制拒绝给出“安全/无致敏”放行结论。</li>
        </ul>
      </div>
    `;

    openSheet('透明循证方法论 · Evidence Bench v1.0', '证据等级与毒理标尺说明', html, { type: 'guide', ref: `guide:${fg}` });
  }

  // =========================================================================
  // 7. RENDER ALL TABS (With Stateful Accordions & Smooth Rolling KPIs)
  // =========================================================================
  function renderAll() {
    if (!STATE.kg) return;
    renderRadar();
    renderScienceStage();
    renderDossiersStage();
    renderToolsStage();
    renderFeed();
  }

  function renderRadarKpis() {
    const el = $('#radar-kpi-strip');
    if (!el || !STATE.kg) return;

    const nextActives = STATE.kg.actives.length;
    const nextDossiers = STATE.kg.dossiers.length;
    const nextFeed = getMergedFeedItems().length;

    if (!STATE.kpiMounted || !$('#kpi-num-feed', el)) {
      el.innerHTML = `
        <button type="button" class="kpi-tile" data-jump="science:actives">
          <span class="kpi-num" id="kpi-num-actives">${nextActives}</span>
          <span class="kpi-lbl">规范分子库</span>
        </button>
        <button type="button" class="kpi-tile" data-jump="dossiers:products">
          <span class="kpi-num" id="kpi-num-dossiers">${nextDossiers}</span>
          <span class="kpi-lbl">四卡标杆库</span>
        </button>
        <button type="button" class="kpi-tile" data-jump="feed:all">
          <span class="kpi-num" id="kpi-num-feed">${nextFeed}</span>
          <span class="kpi-lbl">可查证文献</span>
        </button>
      `;
      STATE.kpiValues = { actives: nextActives, dossiers: nextDossiers, feed: nextFeed };
      STATE.kpiMounted = true;
      return;
    }

    animateNumber($('#kpi-num-actives', el), STATE.kpiValues.actives, nextActives);
    animateNumber($('#kpi-num-dossiers', el), STATE.kpiValues.dossiers, nextDossiers);
    animateNumber($('#kpi-num-feed', el), STATE.kpiValues.feed, nextFeed);
    STATE.kpiValues = { actives: nextActives, dossiers: nextDossiers, feed: nextFeed };
  }

  function renderRadar() {
    const kg = STATE.kg;
    if (!kg) return;
    renderSkinContextBar();
    renderRadarKpis();

    const copyEl = $('#principle-copy');
    if (copyEl) {
      copyEl.textContent = STATE.level === 'basic'
        ? '零打分 · 风险=危害×暴露 · GRADE A–D'
        : 'GRADE 双轴定级 · 包装版本脊柱 · 方法论';
    }

    const frList = $('#frontier-radar-list');
    if (frList) {
      frList.innerHTML = kg.frontier_radar.map((item) => {
        const isOpen = STATE.openAccordions.has(item.id);
        const fullText = STATE.level === 'basic' ? item.basic : item.advanced;
        return `
          <article class="acc-item${isOpen ? ' open' : ''}" data-acc-id="${esc(item.id)}">
            <button type="button" class="acc-trigger" aria-expanded="${isOpen}">
              <div style="min-width:0;">
                <div class="card-top-row" style="margin-bottom:4px;">
                  <span class="badge ${gradeBadgeClass(item.grade)}">${esc(item.track)} · GRADE ${esc(item.grade)}</span>
                  <span class="badge badge-neutral">${esc(item.maturity)}</span>
                </div>
                <h3 class="card-title" style="margin-bottom:2px;">${esc(item.name)}</h3>
                <p class="tldr-line clamp-1">${esc(tldrSentence(fullText, 52))}</p>
              </div>
              <svg class="acc-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg>
            </button>
            <div class="acc-collapse">
              <div class="acc-inner">
                <div class="acc-body">
                  <p class="muted-xs" style="margin-bottom:6px;">周期：${esc(item.horizon)}</p>
                  <p class="card-body dual-text">${esc(fullText)}</p>
                  <div class="pill-row">
                    ${(item.key_signals || []).map((s) => `<span class="signal-tag">${esc(s)}</span>`).join('')}
                  </div>
                  ${(item.linked_techs || []).length ? `
                    <div class="pill-row">
                      ${item.linked_techs.map((tid) => {
                        const t = kg.technologies.find((x) => x.id === tid);
                        return t ? `<button type="button" class="entity-pill" data-open-entity="tech:${t.id}">技术解剖：${esc(t.name.split('（')[0])}</button>` : '';
                      }).join('')}
                    </div>` : ''}
                  ${renderCitations(item.citations)}
                </div>
              </div>
            </div>
          </article>
        `;
      }).join('');
    }

    const patList = $('#patent-cliff-list');
    if (patList) {
      patList.innerHTML = kg.patents_and_history.patent_cliff_calendar.map((p, idx) => {
        const accId = `pat-${idx}`;
        const isOpen = STATE.openAccordions.has(accId);
        const fullImpact = STATE.level === 'basic' ? p.impact_basic : p.impact_advanced;
        return `
          <article class="timeline-card acc-item${isOpen ? ' open' : ''}" data-acc-id="${accId}" style="padding:0;">
            <button type="button" class="acc-trigger" aria-expanded="${isOpen}" style="padding:12px 13px;">
              <div style="min-width:0;">
                <div class="card-top-row" style="margin-bottom:4px;">
                  <span class="badge badge-b">${esc(p.expiry_date)}</span>
                  <span class="badge badge-neutral">${esc(p.status)}</span>
                </div>
                <h3 class="card-title" style="margin-bottom:2px;">${esc(p.title)}</h3>
                <p class="tldr-line clamp-1">${esc(tldrSentence(fullImpact, 48))}</p>
              </div>
              <svg class="acc-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg>
            </button>
            <div class="acc-collapse">
              <div class="acc-inner">
                <div class="acc-body">
                  <p class="muted-xs" style="margin-bottom:6px;">${esc(p.owner)} · <code>${esc(p.patent_no)}</code></p>
                  <p class="card-body dual-text">${esc(fullImpact)}</p>
                  <div class="cite-list">
                    <a class="cite-link" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">
                      <span>查证原始专利 / 法规来源</span>
                      <span class="cite-code">${esc(p.patent_no)} ↗</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </article>
        `;
      }).join('');
    }
  }

  // =========================================================================
  // TAB 2: SCIENCE (20% Scannable Accordions & 1-Line TL;DR Cards -> 80% Drawer)
  // =========================================================================
  function renderScienceStage() {
    const stage = $('#science-stage');
    const kg = STATE.kg;
    if (!stage || !kg) return;

    if (STATE.scienceSub === 'foundations') {
      stage.innerHTML = `<div class="card-stack">${kg.foundations.map((fd) => {
        const layer = fd[STATE.level];
        const isOpen = STATE.openAccordions.has(fd.id);
        return `
          <article class="acc-item${isOpen ? ' open' : ''}" data-acc-id="${esc(fd.id)}">
            <button type="button" class="acc-trigger" aria-expanded="${isOpen}">
              <div style="min-width:0;">
                <div class="card-top-row" style="margin-bottom:4px;">
                  <span class="badge ${gradeBadgeClass(fd.grade)}">GRADE ${esc(fd.grade)}</span>
                  <span class="muted-xs" style="margin:0;">${esc(fd.module)}</span>
                </div>
                <h3 class="card-title" style="margin-bottom:2px;">${esc(fd.title)}</h3>
                <p class="tldr-line clamp-1">${esc(tldrSentence(layer.lead || fd.subtitle, 52))}</p>
              </div>
              <svg class="acc-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg>
            </button>
            <div class="acc-collapse">
              <div class="acc-inner">
                <div class="acc-body dual-text">
                  <p class="card-body"><strong>${esc(layer.lead)}</strong></p>
                  <ul class="sci-list">
                    ${layer.points.map((pt) => `<li>${esc(pt)}</li>`).join('')}
                  </ul>
                  <div class="takeaway-box"><strong>核心结论：</strong>${esc(layer.takeaway)}</div>
                  ${(fd.myths_debunked || []).map((m) => `
                    <div class="warn-box">
                      <strong>常见误区：</strong>“${esc(m.myth)}”<br>
                      <strong>循证事实：</strong>${esc(m.truth)}
                    </div>
                  `).join('')}
                  <div class="pill-row">
                    ${(fd.linked_actives || []).map((aid) => {
                      const a = kg.actives.find((x) => x.id === aid);
                      return a ? `<button type="button" class="entity-pill" data-open-entity="active:${a.id}">${esc(a.cn_name.split('（')[0])}</button>` : '';
                    }).join('')}
                  </div>
                  ${renderCitations(fd.citations)}
                </div>
              </div>
            </div>
          </article>
        `;
      }).join('')}</div>`;
      return;
    }

    if (STATE.scienceSub === 'pathways') {
      const groups = [...new Set(kg.pathways.map((p) => p.group))];
      stage.innerHTML = groups.map((grp) => `
        <div class="section-head" style="margin-top:8px;">
          <div>
            <h3 class="section-title">${esc(grp)}</h3>
            <p class="section-sub">点任意通路展开机理与对应分子（含 ${termTipHtml('DEJ', 'DEJ')} / ${termTipHtml('AGEs', 'AGEs')} / ${termTipHtml('TEWL', 'TEWL')} 术语速查）</p>
          </div>
        </div>
        <div class="card-stack">
          ${kg.pathways.filter((p) => p.group === grp).map((pw) => {
            const accId = `pw-acc-${pw.id}`;
            const isOpen = STATE.openAccordions.has(accId);
            const fullDesc = STATE.level === 'basic' ? pw.basic : pw.advanced;
            const actCount = (pw.linked_actives || []).length;
            return `
              <article class="acc-item${isOpen ? ' open' : ''}" data-acc-id="${esc(accId)}">
                <button type="button" class="acc-trigger" aria-expanded="${isOpen}">
                  <div style="min-width:0;">
                    <div class="card-top-row" style="margin-bottom:4px;">
                      <span class="badge badge-a">${esc(pw.step)}</span>
                      <span class="badge badge-neutral">${esc(pw.layer)} · ${actCount} 分子</span>
                    </div>
                    <h4 class="card-title" style="margin-bottom:2px;">${esc(pw.name)}</h4>
                    <p class="tldr-line clamp-1">${esc(tldrSentence(fullDesc, 52))}</p>
                  </div>
                  <svg class="acc-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg>
                </button>
                <div class="acc-collapse">
                  <div class="acc-inner">
                    <div class="acc-body">
                      <p class="card-body dual-text">${esc(fullDesc)}</p>
                      <div class="pill-row">
                        ${(pw.linked_actives || []).map((aid) => {
                          const a = kg.actives.find((x) => x.id === aid);
                          return a ? `<button type="button" class="entity-pill" data-open-entity="active:${a.id}">${esc(a.cn_name.split('（')[0])}</button>` : '';
                        }).join('')}
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      `).join('');
      return;
    }

    if (STATE.scienceSub === 'actives') {
      // Mount persistent search bar + toggleable category chips ONCE so Chinese Pinyin IME composition is NEVER interrupted!
      stage.innerHTML = `
        <div class="search-card" style="margin-bottom:12px;">
          <div class="search-field">
            <svg class="ic search-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
            </svg>
            <input type="search" class="unified-search-input" id="active-filter-input" value="${esc(STATE.activeFilter)}" placeholder="搜任意成分/品牌/CAS（如：熊果苷、光甘草定、B5、水飞蓟素）" autocomplete="off">
            <button type="button" class="search-clear${STATE.activeFilter.trim() ? ' visible' : ''}" id="btn-clear-active-filter" aria-label="清空分子筛选" tabindex="-1">×</button>
          </div>
          <div class="quick-tags" id="active-cat-chips">
            ${ACTIVE_CAT_FILTERS.map((cf) => {
              const lbl = cf.id === 'all' ? `全部 ${kg.actives.length}` : cf.label;
              return `<button type="button" class="qtag${STATE.activeCatChip === cf.id ? ' active' : ''}" data-act-cat="${cf.id}">${esc(lbl)}</button>`;
            }).join('')}
          </div>
        </div>
        <div class="card-stack card-grid-wide" id="active-cards-list"></div>
      `;

      renderActiveCardsOnly();

      const inp = $('#active-filter-input', stage);
      const clr = $('#btn-clear-active-filter', stage);
      if (inp) {
        inp.addEventListener('input', (e) => {
          STATE.activeFilter = e.target.value;
          syncClearButton(inp, clr);
          renderActiveCardsOnly();
        });
      }
      if (clr) {
        clr.addEventListener('click', () => {
          STATE.activeFilter = '';
          if (inp) { inp.value = ''; inp.focus(); }
          syncClearButton(inp, clr);
          renderActiveCardsOnly();
        });
      }
      $$('[data-act-cat]', stage).forEach((chip) => {
        chip.addEventListener('click', () => {
          const clicked = chip.dataset.actCat;
          STATE.activeCatChip = (STATE.activeCatChip === clicked && clicked !== 'all') ? 'all' : clicked;
          $$('[data-act-cat]', stage).forEach((c) => c.classList.toggle('active', c.dataset.actCat === STATE.activeCatChip));
          scrollChipIntoCenter(chip);
          renderActiveCardsOnly();
        });
      });
      return;
    }

    if (STATE.scienceSub === 'techs') {
      stage.innerHTML = `
        <p class="section-sub" style="margin:0 2px 12px;">穿透 ${termTipHtml('500 Da', '500 Da')} 透皮壁垒的关键工艺（含 ${termTipHtml('SLP', 'SLP')} 与 ${termTipHtml('PDI', 'PDI')} 核验）· 点开查看详情</p>
        <div class="card-stack">
          ${kg.technologies.map((t) => {
            const accId = `tech-acc-${t.id}`;
            const isOpen = STATE.openAccordions.has(accId);
            return `
              <article class="acc-item${isOpen ? ' open' : ''}" data-acc-id="${esc(accId)}">
                <button type="button" class="acc-trigger" aria-expanded="${isOpen}">
                  <div style="min-width:0;">
                    <div class="card-top-row" style="margin-bottom:4px;">
                      <span class="badge badge-b">${esc(t.category)}</span>
                      <span class="badge badge-neutral">${esc(t.maturity)}</span>
                    </div>
                    <h3 class="card-title" style="margin-bottom:2px;">${esc(t.name)}</h3>
                    <p class="tldr-line clamp-1">${esc(t.key_metrics)}</p>
                  </div>
                  <svg class="acc-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg>
                </button>
                <div class="acc-collapse">
                  <div class="acc-inner">
                    <div class="acc-body">
                      <p class="muted-xs" style="margin-bottom:6px;">代表推动方：${esc(t.developer)}</p>
                      <div class="takeaway-box" style="margin-top:0;margin-bottom:8px;"><strong>核心工程指标：</strong>${esc(t.key_metrics)}</div>
                      <p class="card-body dual-text">${esc(STATE.level === 'basic' ? t.basic : t.advanced)}</p>
                      <div class="pill-row">
                        ${(t.linked_actives || []).map((aid) => {
                          const a = kg.actives.find((x) => x.id === aid);
                          return a ? `<button type="button" class="entity-pill" data-open-entity="active:${a.id}">分子：${esc(a.cn_name.split('（')[0])}</button>` : '';
                        }).join('')}
                        ${(t.linked_dossiers || []).map((did) => {
                          const d = kg.dossiers.find((x) => x.id === did);
                          return d ? `<button type="button" class="entity-pill" data-open-entity="dossier:${d.id}">单品：${esc(d.name.split('（')[0])}</button>` : '';
                        }).join('')}
                      </div>
                      ${renderCitations(t.citations)}
                    </div>
                  </div>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      `;
    }
  }

  function renderActiveCardsOnly() {
    const listEl = $('#active-cards-list');
    const kg = STATE.kg;
    if (!listEl || !kg) return;

    const q = STATE.activeFilter.trim();
    const catRule = ACTIVE_CAT_FILTERS.find((c) => c.id === STATE.activeCatChip);

    const filtered = kg.actives.filter((a) => {
      if (catRule && catRule.match && !catRule.match.test(a.category)) return false;
      if (!q) return true;
      const prodsText = (a.representative_products || []).map((p) => `${p.brand} ${p.product} ${p.formula_ratio}`).join(' ');
      const usageText = a.usage_guide ? `${a.usage_guide.timing} ${a.usage_guide.pairing_do}` : '';
      return matchesSearch(`${a.cn_name} ${a.inci} ${(a.aliases || []).join(' ')} ${a.cas} ${a.category} ${prodsText} ${usageText}`, q);
    });

    const baseHits = q && window.DermaINCI?.searchBaseIngredients ? window.DermaINCI.searchBaseIngredients(q) : [];

    if (!filtered.length) {
      const hasOtherCat = STATE.activeCatChip !== 'all';
      listEl.innerHTML = `
        ${baseHits.length ? baseHits.map((b) => `
          <button type="button" class="card card-interactive" data-open-base="${esc(b.id)}">
            <div>
              <div class="card-top-row">
                <span class="badge badge-neutral">配方基质 / 助剂词条</span>
                ${b.isAnchor1Pct ? '<span class="badge badge-c">~1% 锚点</span>' : ''}
              </div>
              <h3 class="card-title">${highlightMatch(b.cn, q)}</h3>
              <p class="muted-xs" style="margin-bottom:4px;">INCI: ${highlightMatch(b.canonical, q)}</p>
              <p class="tldr-line clamp-1">${esc(b.role)}</p>
            </div>
            <div class="pill-row">
              <span class="signal-tag">点此展开详解 ↗</span>
            </div>
          </button>
        `).join('') : ''}
        <div class="card" style="grid-column: 1 / -1;">
          <div id="active-live-fallback-slot">
            <p class="card-body" style="margin-bottom:6px;">
              本地 ${kg.actives.length} 种精选专论${hasOtherCat ? '（当前分类下）' : ''}暂未直接收录「<strong>${esc(q)}</strong>」
            </p>
          </div>
          <div class="btn-row" style="margin-top:8px;">
            ${hasOtherCat ? `<button type="button" class="btn-secondary" id="btn-search-all-cats" style="min-height:34px;font-size:0.78rem;">切至全部 ${kg.actives.length} 种重新检索</button>` : ''}
            <button type="button" class="btn-secondary" id="btn-reset-active-search" style="min-height:34px;font-size:0.78rem;">清空筛选</button>
          </div>
        </div>
      `;

      $$('[data-open-base]', listEl).forEach((btn) => {
        btn.addEventListener('click', () => {
          const entry = baseHits.find((x) => x.id === btn.dataset.openBase);
          if (entry) openBaseIngredientSheet(entry);
        });
      });

      $('#btn-search-all-cats', listEl)?.addEventListener('click', () => {
        STATE.activeCatChip = 'all';
        renderScienceStage();
      });
      $('#btn-reset-active-search', listEl)?.addEventListener('click', () => {
        STATE.activeFilter = '';
        STATE.activeCatChip = 'all';
        renderScienceStage();
      });

      if (q.length >= 2) {
        triggerAutoLiveMoleculeLookup(q, $('#active-live-fallback-slot', listEl));
      }
      return;
    }

    listEl.innerHTML = filtered.map((a) => {
      const reps = a.representative_products || [];
      const brandPreview = reps.slice(0, 2).map((p) => shortBrandLabel(p.brand)).join(' · ');
      const ctxVerdict = window.DermaRoutine?.evaluateActivesForContext([a.id], STATE.skinContexts);
      const tldr = tldrSentence(STATE.level === 'basic' ? a.basic : a.advanced, 50);
      return `
        <button type="button" class="card card-interactive" data-open-entity="active:${a.id}">
          <div>
            <div class="card-top-row">
              <span class="badge ${gradeBadgeClass(a.grade)}">GRADE ${esc(a.grade)}</span>
              <span class="muted-xs" style="margin:0;">${esc(formatMw(a.mw_da))} · ${esc(a.typical_conc.split('（')[0])}</span>
            </div>
            <h3 class="card-title" style="margin-bottom:2px;">${highlightMatch(a.cn_name, STATE.activeFilter)}</h3>
            <p class="muted-xs" style="margin-bottom:4px;">${highlightMatch(a.inci, STATE.activeFilter)} · ${esc(a.category)}</p>
            <p class="tldr-line clamp-1 dual-text">${esc(tldr)}</p>
          </div>
          <div class="pill-row">
            ${renderContextBadge(ctxVerdict)}
            ${reps.length ? `<span class="badge badge-a">${esc(brandPreview)} 等 ${reps.length} 款 · 用法与比例 ↗</span>` : ''}
          </div>
        </button>
      `;
    }).join('');
  }

  // =========================================================================
  // TAB 3: DOSSIERS (20% Scannable Cards & History/NMPA Accordions -> 80% Drawer)
  // =========================================================================
  function renderDossiersStage() {
    const stage = $('#dossiers-stage');
    const kg = STATE.kg;
    if (!stage || !kg) return;

    if (STATE.dossiersSub === 'products') {
      const isAdv = STATE.level === 'advanced';
      stage.innerHTML = `
        <button type="button" class="bench-strip" data-explain-grade="A" style="margin-bottom:12px;">
          <span class="badge badge-reg">四卡分离</span>
          <span class="bench-strip-text">${isAdv
            ? '零单一总分 · 包装指纹与本机手账物理隔离'
            : '零红绿灯打分 · 点击单品展开四维标签卡'
          }</span>
          <span class="bench-strip-arrow" aria-hidden="true">?</span>
        </button>
        <div class="card-stack card-grid-wide">
          ${kg.dossiers.map((d) => {
            const hasLocalNote = Boolean(STATE.sensoryJournal[d.id]);
            const inShelf = isBottleInShelf(`bottle-dossier-${d.id}`);
            const ctxVerdict = window.DermaRoutine?.evaluateDossierForContext(d, STATE.skinContexts);
            const tldr = tldrSentence(isAdv ? d.engineering.solvent_emulsion : d.rheology_baseline.note, 48);
            return `
              <button type="button" class="card card-interactive" data-open-entity="dossier:${d.id}">
                <div>
                  <div class="card-top-row">
                    <span class="badge ${gradeBadgeClass(d.evidence_risk.clinical_grade)}">临床 GRADE ${esc(d.evidence_risk.clinical_grade)}</span>
                    <span class="badge badge-neutral">${esc(d.category)}</span>
                  </div>
                  <h3 class="card-title" style="margin-bottom:2px;">${esc(d.brand)} · ${esc(d.name)}</h3>
                  <p class="tldr-line clamp-1 dual-text">${esc(tldr)}</p>
                </div>
                <div class="pill-row">
                  ${renderContextBadge(ctxVerdict)}
                  ${inShelf ? '<span class="badge badge-a">已在排程 ✓</span>' : ''}
                  <span class="signal-tag">黏度 L${d.engineering.viscosity_level}</span>
                  ${d.diff_comparison ? '<span class="signal-tag">含 Diff</span>' : ''}
                  ${hasLocalNote ? '<span class="badge badge-neutral">已记手账</span>' : ''}
                </div>
              </button>
            `;
          }).join('')}
        </div>
      `;
      return;
    }

    if (STATE.dossiersSub === 'history') {
      const hist = kg.patents_and_history;
      stage.innerHTML = `
        <div class="section-head" style="margin-top:4px;">
          <div>
            <h3 class="section-title">活性成分代际演进树</h3>
            <p class="section-sub">点任意演进树展开各代际突破时间线</p>
          </div>
        </div>
        <div class="card-stack">
          ${hist.ingredient_evolution_trees.map((tree, idx) => {
            const accId = `evo-${idx}`;
            const isOpen = STATE.openAccordions.has(accId);
            return `
              <article class="acc-item${isOpen ? ' open' : ''}" data-acc-id="${accId}">
                <button type="button" class="acc-trigger" aria-expanded="${isOpen}">
                  <div style="min-width:0;">
                    <div class="card-top-row" style="margin-bottom:4px;">
                      <span class="badge badge-a">${tree.nodes.length} 代演进</span>
                    </div>
                    <h4 class="card-title" style="margin-bottom:2px;">${esc(tree.title)}</h4>
                    <p class="tldr-line clamp-1">${esc(tree.summary)}</p>
                  </div>
                  <svg class="acc-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg>
                </button>
                <div class="acc-collapse">
                  <div class="acc-inner">
                    <div class="acc-body">
                      <div class="timeline-list">
                        ${tree.nodes.map((n) => `
                          <div class="timeline-card" style="box-shadow:none;background:var(--bg);">
                            <div class="card-top-row" style="margin-bottom:4px;">
                              <span class="badge badge-a">${esc(n.year)}</span>
                              <span class="muted-xs" style="margin:0;font-weight:600;">${esc(n.stage)}</span>
                            </div>
                            <p class="card-body">${esc(n.desc)}</p>
                          </div>
                        `).join('')}
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            `;
          }).join('')}
        </div>

        <div class="section-head">
          <div>
            <h3 class="section-title">经典大单品迭代家族树</h3>
            <p class="section-sub">点任意经典系列展开历代增删配方沿革</p>
          </div>
        </div>
        <div class="card-stack">
          ${hist.product_family_trees.map((fam, idx) => {
            const accId = `fam-${idx}`;
            const isOpen = STATE.openAccordions.has(accId);
            return `
              <article class="acc-item${isOpen ? ' open' : ''}" data-acc-id="${accId}">
                <button type="button" class="acc-trigger" aria-expanded="${isOpen}">
                  <div style="min-width:0;">
                    <div class="card-top-row" style="margin-bottom:4px;">
                      <span class="badge badge-b">始于 ${fam.origin_year}</span>
                      <span class="muted-xs" style="margin:0;">${esc(fam.brand)} · ${fam.versions.length} 代</span>
                    </div>
                    <h4 class="card-title" style="margin-bottom:2px;">${esc(fam.product)}</h4>
                    <p class="tldr-line clamp-1">最新：${esc(fam.versions[fam.versions.length - 1]?.title || '')}</p>
                  </div>
                  <svg class="acc-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg>
                </button>
                <div class="acc-collapse">
                  <div class="acc-inner">
                    <div class="acc-body">
                      <div class="timeline-list">
                        ${fam.versions.map((v) => `
                          <div class="timeline-card" style="box-shadow:none;background:var(--bg);">
                            <div class="card-top-row" style="margin-bottom:3px;">
                              <span class="badge badge-neutral">${esc(v.ver)}</span>
                              <strong style="font-size:0.83rem;">${esc(v.title)}</strong>
                            </div>
                            <p class="card-body">${esc(v.diff)}</p>
                          </div>
                        `).join('')}
                      </div>
                      <div class="pill-row">
                        ${fam.flankers.map((fl) => `<span class="signal-tag">衍生线：${esc(fl)}</span>`).join('')}
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      `;
      return;
    }

    if (STATE.dossiersSub === 'nmpa') {
      stage.innerHTML = `
        <p class="section-sub" style="margin:0 2px 12px;">${termTipHtml('NMPA', 'NMPA')} 将 26 类化妆品功效分为 4 个法定验证梯队 · 点任意梯队展开对应清单</p>
        <div class="card-stack">
          ${kg.nmpa_efficacy_tiers.map((t, idx) => {
            const accId = `nmpa-${idx}`;
            const isOpen = STATE.openAccordions.has(accId);
            return `
              <article class="acc-item${isOpen ? ' open' : ''}" data-acc-id="${accId}">
                <button type="button" class="acc-trigger" aria-expanded="${isOpen}">
                  <div style="min-width:0;">
                    <div class="card-top-row" style="margin-bottom:4px;">
                      <span class="badge ${idx === 0 ? 'badge-a' : idx === 1 ? 'badge-b' : idx === 2 ? 'badge-c' : 'badge-d'}">${esc(t.tier)}</span>
                      <span class="muted-xs" style="margin:0;">含 ${t.categories.length} 类功效</span>
                    </div>
                    <p class="tldr-line clamp-1" style="color:var(--ink-1);font-weight:500;">${esc(tldrSentence(t.requirement, 46))}</p>
                  </div>
                  <svg class="acc-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg>
                </button>
                <div class="acc-collapse">
                  <div class="acc-inner">
                    <div class="acc-body">
                      <p class="card-body" style="margin-bottom:9px;">${esc(t.requirement)}</p>
                      <div class="pill-row">
                        ${t.categories.map((c) => `<span class="signal-tag">${esc(c)}</span>`).join('')}
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      `;
    }
  }

  // =========================================================================
  // TAB 4: FOUR INTERACTIVE SCIENCE TOOLS (Auto-Judge, In-Place 60fps Motion)
  // =========================================================================
  function renderToolsStage() {
    const stage = $('#tools-stage');
    const kg = STATE.kg;
    if (!stage || !kg) return;

    // TOOL 1: Zero-Click Auto-Parsing 6-Rule INCI Engine + Fail-Closed + Token Inspector
    if (STATE.toolsSub === 'inci') {
      const samples = window.DermaINCI ? window.DermaINCI.SAMPLE_FORMULAS : [];
      const hasClipboard = Boolean(navigator.clipboard && navigator.clipboard.readText);
      const hasText = STATE.inciInput.trim().length > 0;

      stage.innerHTML = `
        <div class="card" style="margin-bottom:12px;">
          <div class="card-top-row">
            <h3 class="card-title-sm">6 规则 ${termTipHtml('INCI', 'INCI')} 透视器</h3>
            <button type="button" class="qtag${STATE.obfBoxOpen ? ' active' : ''}" id="btn-toggle-obf-panel" style="padding:3px 9px;font-size:0.72rem;" aria-expanded="${STATE.obfBoxOpen}">
              ${STATE.obfBoxOpen ? '收起条码库 ↑' : '查全球条码库 ↓'}
            </button>
          </div>
          <p class="muted-xs" style="margin-bottom:8px;">
            粘贴或长按「扫描文本」即自动识别 ${termTipHtml('0.1%分界线', '0.1%/1%分界')} 与 ${termTipHtml('Fail-Closed', 'Fail-Closed')}。
          </p>

          <div class="collapsible-panel${STATE.obfBoxOpen ? ' open' : ''}" id="obf-panel-collapse" aria-hidden="${!STATE.obfBoxOpen}">
            <div class="collapsible-inner">
              <form class="live-search-form" id="obf-search-form" style="margin-top:0;margin-bottom:10px;">
                <div class="search-field" style="flex:1;">
                  <svg class="ic search-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
                  </svg>
                  <input type="search" class="unified-search-input" id="obf-query-input" value="${esc(STATE.obfResults?.query || '')}" placeholder="品牌品名或条码（如 CeraVe）" autocomplete="off">
                  <button type="button" class="search-clear${STATE.obfResults?.query ? ' visible' : ''}" id="btn-clear-obf" aria-label="清空公开库搜索" tabindex="-1">×</button>
                </div>
                <button type="submit" class="btn-secondary" id="btn-obf-search">查库</button>
              </form>
              <div class="collapsible-panel${STATE.obfResults ? ' open' : ''}" id="obf-results-collapse" aria-hidden="${!STATE.obfResults}">
                <div class="collapsible-inner">
                  <div id="obf-results-box"></div>
                </div>
              </div>
            </div>
          </div>

          <textarea class="inci-textarea" id="inci-textarea" placeholder="粘贴中文或英文配料表，自动出报告…">${esc(STATE.inciInput)}</textarea>

          <div class="quick-tags" style="margin-top:8px;" aria-label="示范配方（再点一次可收回）">
            ${samples.map((s) => `<button type="button" class="qtag${STATE.activeSampleId === s.id ? ' active' : ''}" data-inci-sample="${s.id}">${esc(s.label)}</button>`).join('')}
          </div>

          <div class="inci-live-bar" id="inci-live-bar" hidden></div>

          <div class="btn-row" id="inci-action-row" ${(!hasText && !hasClipboard) ? 'hidden' : ''}>
            ${hasClipboard ? `<button type="button" class="btn-secondary" id="btn-paste-inci" ${hasText ? 'hidden' : ''} style="min-height:36px;font-size:0.8rem;">粘贴剪贴板配料</button>` : ''}
            <button type="button" class="btn-danger-ghost" id="btn-clear-inci" ${!hasText ? 'hidden' : ''} style="min-height:36px;font-size:0.8rem;">清空配料表</button>
          </div>
        </div>
        <div id="inci-output-wrap"></div>
      `;

      renderObfResults();
      renderInciOutput();
      bindInciToolEvents(stage);
      return;
    }

    // TOOL 2: Cross-Bottle Biochemical Conflict & Viscosity Scheduler (In-Place 60fps Toggle)
    if (STATE.toolsSub === 'routine') {
      const catalog = window.DermaRoutine.ROUTINE_CATALOG;
      const customList = STATE.customBottles || [];

      stage.innerHTML = `
        <div class="card" style="margin-bottom:12px;">
          <div class="card-top-row">
            <h3 class="card-title-sm">勾选你正在使用的护肤品类型</h3>
            <button type="button" class="btn-danger-ghost" id="btn-clear-routine" ${STATE.selectedRoutine.length === 0 ? 'hidden' : ''} style="min-height:30px;padding:0 10px;font-size:0.75rem;">清空已选</button>
          </div>
          <p class="muted-xs">系统自动排查低 pH 失活、屏障过载与个人肤质禁忌，并按流变黏度从薄到厚自动编排早晚及隔夜流程。</p>

          <div class="quick-tags" id="routine-presets-bar" aria-label="常见护肤组合一键套用">
            ${ROUTINE_PRESETS.map((pr) => {
              const isMatch = isSameSet(STATE.selectedRoutine, pr.items);
              return `<button type="button" class="qtag${isMatch ? ' active' : ''}" data-rt-preset="${pr.id}">${esc(pr.label)}</button>`;
            }).join('')}
          </div>

          ${customList.length ? `
            <div style="margin-top:12px;margin-bottom:6px;">
              <div class="card-top-row" style="margin-bottom:6px;">
                <span class="four-card-num" style="margin:0;">从档案 / INCI 解析导入的真实单品 (${customList.length})</span>
              </div>
              <div class="routine-grid" id="routine-custom-grid" style="margin-top:0;">
                ${customList.map((item) => {
                  const sel = STATE.selectedRoutine.includes(item.id);
                  return `
                    <div style="display:flex;align-items:stretch;gap:6px;">
                      <button type="button" class="routine-toggle${sel ? ' selected' : ''}" data-rt-id="${esc(item.id)}" aria-pressed="${sel}" style="flex:1;">
                        <div style="min-width:0;">
                          <div style="font-size:0.84rem;font-weight:600;word-break:break-word;">${esc(item.name)}</div>
                          <div class="muted-xs">L${item.viscosity} · ${esc(item.viscLabel)} · ${item.sourceType === 'dossier' ? '四卡档案' : 'INCI 导入'}</div>
                        </div>
                        <span class="routine-check">${CHECK_SVG}</span>
                      </button>
                      <button type="button" class="btn-danger-ghost" data-remove-custom="${esc(item.id)}" aria-label="移出导入单品" title="移出导入单品" style="min-height:36px;padding:0 10px;font-size:0.86rem;flex-shrink:0;">×</button>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}

          <div class="routine-grid" id="routine-catalog-grid">
            ${catalog.map((item) => {
              const sel = STATE.selectedRoutine.includes(item.id);
              return `
                <button type="button" class="routine-toggle${sel ? ' selected' : ''}" data-rt-id="${item.id}" aria-pressed="${sel}">
                  <div>
                    <div style="font-size:0.84rem;font-weight:600;">${esc(item.name)}</div>
                    <div class="muted-xs">L${item.viscosity} · ${esc(item.viscLabel)}</div>
                  </div>
                  <span class="routine-check">${CHECK_SVG}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <div id="routine-results-zone"></div>
      `;

      updateRoutineReportInPlace(false);
      bindRoutineToolEvents(stage);
      return;
    }

    // TOOL 3: Cross-Generation / Cross-Market Formula Diff Bench
    if (STATE.toolsSub === 'diff') {
      const diffDossiers = kg.dossiers.filter((d) => d.diff_comparison);
      const current = diffDossiers.find((d) => d.id === STATE.selectedDiffId) || diffDossiers[0];

      stage.innerHTML = `
        <div class="card" style="margin-bottom:12px;">
          <div class="card-top-row">
            <h3 class="card-title-sm">同口径跨代 / 跨国配方 Diff 对比台</h3>
            <span class="badge badge-reg">合规同口径</span>
          </div>
          <p class="muted-xs" style="margin-bottom:10px;">严守 2026《网络测评活动规范》：仅基于公开备案配料表与专利法规参数做同口径事实对照，不作主观拉踩打分。</p>
          <div class="filter-bar" id="diff-chip-bar" style="margin-bottom:0;">
            ${diffDossiers.map((d) => `
              <button type="button" class="chip${d.id === current.id ? ' active' : ''}" data-diff-id="${d.id}">${esc(shortBrandLabel(d.brand))} · ${esc(d.name.split('（')[0])}</button>
            `).join('')}
          </div>
        </div>
        <div id="diff-detail-card"></div>
      `;

      renderDiffDetailCard(current, false);

      $$('[data-diff-id]', stage).forEach((btn) => {
        btn.addEventListener('click', () => {
          if (STATE.selectedDiffId === btn.dataset.diffId) return;
          STATE.selectedDiffId = btn.dataset.diffId;
          $$('[data-diff-id]', stage).forEach((b) => b.classList.toggle('active', b === btn));
          scrollChipIntoCenter(btn);
          const nextDossier = diffDossiers.find((d) => d.id === STATE.selectedDiffId) || diffDossiers[0];
          renderDiffDetailCard(nextDossier, true);
        });
      });
      return;
    }

    // TOOL 4: 4-Question Nano/Microcapsule Delivery Verification Bench (In-Place 60fps Bar & Check)
    if (STATE.toolsSub === 'delivery') {
      const qs = [
        { key: 'q1', title: '第一问 · 粒径实测与分散度（DLS & PDI）', desc: '品牌或原料报告是否公布动态光散射（DLS）实测的流体力学直径（nm）与多分散系数（PDI < 0.3）？只喊“纳米微囊”无数值不算测量。' },
        { key: 'q2', title: '第二问 · 脂质仿生构成透明度', desc: '是否明确列示载体由角质层同源脂质（如神经酰胺 NP/AP/EOP、胆固醇、氢化卵磷脂、脂肪酸）或特定环肽/聚合物构成，而非模糊营销黑话？' },
        { key: 'q3', title: '第三问 · 货架加速热稳定性验证', desc: '在指定温度周期（如 40–45°C 加速测试或 4 个月留样）内，载体粒径是否未发生明显漂移絮凝，且核心活性物保留率公开可查？' },
        { key: 'q4', title: '第四问 · 成品透皮沉积实测证据', desc: '终端成品是否提供胶带剥离（Tape Stripping）、Franz 扩散池或共聚焦拉曼光谱（Confocal Raman）等真实透皮/滞留对比数据？' },
      ];

      stage.innerHTML = `
        <div class="card" style="margin-bottom:12px;">
          <div class="card-top-row">
            <h3 class="card-title-sm">纳米 / 微囊 / 促渗宣称「四问检验标尺」</h3>
            <div style="display:flex;align-items:center;gap:6px;">
              <span class="badge" id="q4-score-badge">0 / 4 达标</span>
              <button type="button" class="btn-secondary" id="btn-reset-q4" hidden style="min-height:26px;padding:0 9px;font-size:0.72rem;">重置</button>
            </div>
          </div>
          <p class="muted-xs" style="margin-bottom:10px;">遇到宣称“纳米微囊直达肌底、促渗 10 倍”的产品，逐项勾选品牌实际披露的客观证据，系统即时研判。</p>

          <div class="spectrum-track" style="height:9px;margin-bottom:10px;">
            <div class="spectrum-fill" id="q4-progress-fill" style="transform:scaleX(0.04);"></div>
          </div>
          <div class="takeaway-box" id="q4-verdict-box" style="margin-top:0;margin-bottom:12px;"></div>

          ${qs.map((q) => {
            const on = STATE.q4Checks[q.key];
            return `
              <button type="button" class="q4-item${on ? ' checked' : ''}" data-q4="${q.key}" aria-pressed="${on}">
                <span class="routine-check" style="margin-top:2px;">${CHECK_SVG}</span>
                <div>
                  <div style="font-size:0.86rem;font-weight:700;margin-bottom:2px;">${esc(q.title)}</div>
                  <div class="muted-xs" style="line-height:1.5;">${esc(q.desc)}</div>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      `;

      updateQ4VerdictInPlace();

      $$('[data-q4]', stage).forEach((btn) => {
        btn.addEventListener('click', () => {
          const k = btn.dataset.q4;
          const next = !STATE.q4Checks[k];
          STATE.q4Checks[k] = next;
          btn.classList.toggle('checked', next);
          btn.setAttribute('aria-pressed', String(next));
          updateQ4VerdictInPlace();
        });
      });

      $('#btn-reset-q4', stage)?.addEventListener('click', () => {
        const prev = { ...STATE.q4Checks };
        STATE.q4Checks = { q1: false, q2: false, q3: false, q4: false };
        $$('[data-q4]', stage).forEach((btn) => {
          btn.classList.remove('checked');
          btn.setAttribute('aria-pressed', 'false');
        });
        updateQ4VerdictInPlace();
        showToast('已重置四问核验勾选', {
          actionLabel: '撤销',
          onAction: () => {
            STATE.q4Checks = prev;
            if (STATE.toolsSub === 'delivery') renderToolsStage();
          },
        });
      });
    }
  }

  function isSameSet(a, b) {
    if (a.length !== b.length) return false;
    const s = new Set(a);
    return b.every((x) => s.has(x));
  }

  function updateQ4VerdictInPlace() {
    const badgeEl = $('#q4-score-badge');
    const fillEl = $('#q4-progress-fill');
    const boxEl = $('#q4-verdict-box');
    const resetBtn = $('#btn-reset-q4');
    if (!badgeEl || !fillEl || !boxEl) return;

    const score = Object.values(STATE.q4Checks).filter(Boolean).length;
    const verdict = score === 4
      ? { badge: 'badge-a', label: '证据链完整 · 工程级可信递送', msg: '四项核心物化与透皮实证齐备，属于具备扎实递送工程门槛的配方宣称。' }
      : score >= 2
        ? { badge: 'badge-c', label: '部分证据支撑 · 仍需追问成品实测', msg: '具备一定载体表征信息，但缺失货架稳定性或成品透皮沉积数据时，需理性看待“直达肌底”类宣传。' }
        : score === 1
          ? { badge: 'badge-warn', label: '单一维度披露 · 证据缺口较大', msg: '仅披露 1 项基础信息，尚不足以证明活性物在货架期内保持包封并有效透皮沉积。' }
          : { badge: 'badge-neutral', label: '待勾选核查 · 点击下方四项标尺逐一比对', msg: '遇到“纳米/微囊/超渗透”宣称时，看品牌详情页是否给出下方四类实测数据。' };

    badgeEl.className = `badge ${verdict.badge}`;
    badgeEl.textContent = `${score} / 4 达标`;
    fillEl.style.transform = `scaleX(${Math.max(0.03, score / 4)})`;
    boxEl.innerHTML = `<strong>${esc(verdict.label)}：</strong>${esc(verdict.msg)}`;
    if (resetBtn) resetBtn.hidden = score === 0;
  }

  function renderDiffDetailCard(current, animate = false) {
    const box = $('#diff-detail-card');
    if (!box || !current || !current.diff_comparison) return;
    const diff = current.diff_comparison;
    box.innerHTML = `
      <div class="card">
        <h4 class="card-title">${esc(diff.compare_title)}</h4>
        <div style="overflow-x:auto;">
          <table class="diff-table">
            <thead>
              <tr>
                <th style="width:24%;">核查维度</th>
                <th style="width:38%;">${esc(diff.left_label)}</th>
                <th style="width:38%;">${esc(diff.right_label)}</th>
              </tr>
            </thead>
            <tbody>
              ${diff.rows.map((r) => `
                <tr class="diff-row-${esc(r.status)}">
                  <td><strong>${esc(r.dim)}</strong></td>
                  <td>${esc(r.left)}</td>
                  <td>${esc(r.right)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div class="btn-row">
          <button type="button" class="btn-secondary" data-open-entity="dossier:${current.id}">查看完整四卡循证档案 ↗</button>
        </div>
      </div>
    `;
    if (animate) {
      runMotion(box, [
        { opacity: 0.5, transform: 'translate3d(0, 5px, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ], 200);
    }
  }

  function bindRoutineToolEvents(stage) {
    const syncCatalogUI = () => {
      $$('.routine-toggle', stage).forEach((b) => {
        const on = STATE.selectedRoutine.includes(b.dataset.rtId);
        b.classList.toggle('selected', on);
        b.setAttribute('aria-pressed', String(on));
      });
      $$('[data-rt-preset]', stage).forEach((pBtn) => {
        const pr = ROUTINE_PRESETS.find((x) => x.id === pBtn.dataset.rtPreset);
        pBtn.classList.toggle('active', Boolean(pr && isSameSet(STATE.selectedRoutine, pr.items)));
      });
      const clr = $('#btn-clear-routine', stage);
      if (clr) clr.hidden = STATE.selectedRoutine.length === 0;
    };

    $$('.routine-toggle', stage).forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.rtId;
        const idx = STATE.selectedRoutine.indexOf(id);
        if (idx >= 0) STATE.selectedRoutine.splice(idx, 1);
        else STATE.selectedRoutine.push(id);
        saveJson(STORAGE_KEYS.routine, STATE.selectedRoutine);
        syncCatalogUI();
        updateRoutineReportInPlace(true);
      });
    });

    $$('[data-rt-preset]', stage).forEach((pBtn) => {
      pBtn.addEventListener('click', () => {
        const pr = ROUTINE_PRESETS.find((x) => x.id === pBtn.dataset.rtPreset);
        if (!pr) return;
        const prev = STATE.selectedRoutine.slice();
        // Tap active preset again -> retract/clear ("按下去有回应，再按能收回")
        if (isSameSet(STATE.selectedRoutine, pr.items)) {
          STATE.selectedRoutine = [];
        } else {
          STATE.selectedRoutine = pr.items.slice();
        }
        saveJson(STORAGE_KEYS.routine, STATE.selectedRoutine);
        scrollChipIntoCenter(pBtn);
        syncCatalogUI();
        updateRoutineReportInPlace(true);
        if (STATE.selectedRoutine.length === 0 && prev.length > 0) {
          showToast(`已收回「${pr.label}」`, {
            actionLabel: '恢复',
            onAction: () => {
              STATE.selectedRoutine = prev;
              saveJson(STORAGE_KEYS.routine, prev);
              if (STATE.toolsSub === 'routine') { syncCatalogUI(); updateRoutineReportInPlace(true); }
            },
          });
        }
      });
    });

    $('#btn-clear-routine', stage)?.addEventListener('click', () => {
      const prev = STATE.selectedRoutine.slice();
      if (!prev.length) return;
      STATE.selectedRoutine = [];
      saveJson(STORAGE_KEYS.routine, []);
      syncCatalogUI();
      updateRoutineReportInPlace(true);
      showToast('已清空护肤流程选择', {
        actionLabel: '撤销',
        onAction: () => {
          STATE.selectedRoutine = prev;
          saveJson(STORAGE_KEYS.routine, prev);
          if (STATE.toolsSub === 'routine') { syncCatalogUI(); updateRoutineReportInPlace(true); }
        },
      });
    });

    $$('[data-remove-custom]', stage).forEach((rmBtn) => {
      rmBtn.addEventListener('click', () => {
        removeCustomBottle(rmBtn.dataset.removeCustom);
      });
    });
  }

  function updateRoutineReportInPlace(animate = false) {
    const zone = $('#routine-results-zone');
    if (!zone || !STATE.kg || !window.DermaRoutine) return;

    const report = window.DermaRoutine.evaluateRoutine(
      STATE.selectedRoutine,
      STATE.kg.compatibility_rules,
      STATE.customBottles,
      STATE.skinContexts
    );
    const activeCtxLabels = window.DermaRoutine.SKIN_CONTEXTS
      .filter((c) => STATE.skinContexts.includes(c.id))
      .map((c) => c.shortLabel);
    const alertByBottle = new Map((report.contextAlerts || []).map((a) => [a.bottleId, a]));

    if (report.selectedCount === 0) {
      zone.innerHTML = `
        <div class="card">
          <p class="card-body" style="text-align:center;">请勾选上方在用护肤品（或轻点一键预设组合），系统即时输出配伍诊断与早晚黏度排程。</p>
        </div>
      `;
    } else {
      zone.innerHTML = `
        <div class="card" style="margin-bottom:12px;">
          <div class="card-top-row">
            <span class="badge ${report.statusLevel === 'conflict' ? 'badge-warn' : report.statusLevel === 'caution' ? 'badge-c' : 'badge-reg'}">系统智能研判</span>
            <span class="muted-xs" style="margin:0;">已选 ${report.selectedCount} 瓶${activeCtxLabels.length ? ` · 已联动「${esc(activeCtxLabels.join('+'))}」` : ''}</span>
          </div>
          <h3 class="card-title">${esc(report.statusTitle)}</h3>

          ${report.contextAlerts.length ? `
            ${report.contextAlerts.map((ca) => `
              <div class="${ca.status === 'avoid' ? 'warn-box' : 'takeaway-box'}" style="${ca.status === 'caution' ? 'background:var(--grade-c-bg);color:var(--grade-c-ink);' : ''}">
                <strong>个人状态拦截 · ${esc(ca.bottleName)}（${esc(ca.badge)}）：</strong>${esc(ca.reason)}
              </div>
            `).join('')}
            ${report.avoidBottleIds.length ? `
              <div class="btn-row" style="margin-top:8px;">
                <button type="button" class="btn-primary" id="btn-auto-prune-avoid" style="min-height:36px;font-size:0.8rem;">按我的状态自动剔除 ${report.avoidBottleIds.length} 项暂避单品</button>
              </div>
            ` : ''}
          ` : ''}

          ${report.conflicts.map((c) => `
            <div class="warn-box">
              <strong>生化冲突 · ${esc(c.pair_labels.join(' × '))}：</strong>${esc(c.verdict)}<br>
              <span class="dual-text">${esc(STATE.level === 'basic' ? c.reason_basic : c.reason_advanced)}</span>
            </div>
          `).join('')}

          ${report.cautions.map((c) => `
            <div class="takeaway-box" style="background:var(--grade-c-bg);color:var(--grade-c-ink);">
              <strong>屏障叠加警示 · ${esc(c.pair_labels.join(' × '))}：</strong>${esc(c.verdict)}<br>
              <span class="dual-text">${esc(STATE.level === 'basic' ? c.reason_basic : c.reason_advanced)}</span>
            </div>
          `).join('')}

          ${report.mythBusters.map((m) => `
            <div class="takeaway-box" style="background:var(--grade-reg-bg);color:var(--grade-reg-ink);">
              <strong>科学辟谣 · ${esc(m.pair_labels.join(' × '))}：</strong>${esc(m.verdict)}<br>
              <span class="dual-text">${esc(STATE.level === 'basic' ? m.reason_basic : m.reason_advanced)}</span>
            </div>
          `).join('')}

          ${report.synergies.map((s) => `
            <div class="takeaway-box">
              <strong>协同增效 · ${esc(s.pair_labels.join(' + '))}：</strong>${esc(s.verdict)}<br>
              <span class="dual-text">${esc(STATE.level === 'basic' ? s.reason_basic : s.reason_advanced)}</span>
            </div>
          `).join('')}

          ${report.needsUvReminder ? `
            <div class="warn-box">
              <strong>光防护缺口提醒：</strong>流程含维 A、果酸或围术期护理，建议日间补齐广谱防晒。
              <button type="button" class="entity-pill" id="btn-auto-add-uv" style="margin-top:6px;">一键补齐日间广谱防晒</button>
            </div>
          ` : ''}
        </div>

        <div class="card-stack">
          ${renderScheduleCard('AM · 早间防护排程（按黏度由薄至厚）', report.schedules.am, 'badge-b', alertByBottle)}
          ${renderScheduleCard(
            report.schedules.useAlternatingPm ? 'PM · 晚间 A 夜（主力抗老/维 A 排程）' : 'PM · 晚间修护抗老排程（按黏度由薄至厚）',
            report.schedules.pmA,
            'badge-a',
            alertByBottle
          )}
          ${report.schedules.useAlternatingPm
            ? renderScheduleCard('PM · 晚间 B 夜（隔夜交替 · 酸类或蓝铜分流）', report.schedules.pmB, 'badge-c', alertByBottle)
            : ''}
        </div>
      `;

      // "能替人做的，就直接做": 1-tap safe prune for avoid bottles with Undo
      $('#btn-auto-prune-avoid', zone)?.addEventListener('click', () => {
        const prev = STATE.selectedRoutine.slice();
        const removedCount = report.avoidBottleIds.length;
        STATE.selectedRoutine = report.safeFilteredIds.slice();
        saveJson(STORAGE_KEYS.routine, STATE.selectedRoutine);
        renderToolsStage();
        if (STATE.dossiersSub === 'products') renderDossiersStage();
        showToast(`已自动剔除 ${removedCount} 项暂避单品`, {
          actionLabel: '撤销',
          onAction: () => {
            STATE.selectedRoutine = prev;
            saveJson(STORAGE_KEYS.routine, prev);
            if (STATE.toolsSub === 'routine') renderToolsStage();
            if (STATE.dossiersSub === 'products') renderDossiersStage();
          },
        });
      });

      // "能替人做的，就直接做": 1-tap auto-add UV protection right from the reminder
      $('#btn-auto-add-uv', zone)?.addEventListener('click', () => {
        if (!STATE.selectedRoutine.includes('rt-uv')) {
          STATE.selectedRoutine.push('rt-uv');
          saveJson(STORAGE_KEYS.routine, STATE.selectedRoutine);
          renderToolsStage();
          showToast('已为您自动补齐日间广谱防晒');
        }
      });
    }

    if (animate) {
      runMotion(zone, [
        { opacity: 0.65, transform: 'translate3d(0, 4px, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ], 180);
    }
  }

  function renderScheduleCard(title, list, badgeCls, alertByBottle = null) {
    if (!list || !list.length) return '';
    return `
      <article class="card">
        <div class="card-top-row">
          <span class="badge ${badgeCls}">${esc(title)}</span>
          <span class="muted-xs" style="margin:0;">共 ${list.length} 步</span>
        </div>
        <div class="timeline-list" style="margin-top:8px;">
          ${list.map((step, i) => {
            const stepAlert = alertByBottle ? alertByBottle.get(step.id) : null;
            return `
              <div class="timeline-card" style="box-shadow:none;background:var(--bg);padding:10px 12px;">
                <div class="card-top-row" style="margin-bottom:3px;">
                  <strong style="font-size:0.86rem;">Step ${i + 1} · ${esc(step.name)}</strong>
                  <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
                    ${stepAlert ? renderContextBadge(stepAlert) : ''}
                    <span class="badge badge-neutral">黏度 L${step.viscosity}</span>
                  </div>
                </div>
                <p class="muted-xs" style="margin:0;">${esc(step.scheduleNote || step.note)}</p>
              </div>
            `;
          }).join('')}
        </div>
      </article>
    `;
  }

  // =========================================================================
  // INCI AUTO-PARSE, CLIPBOARD, SAMPLE TOGGLE, UNDO CLEAR & TOKEN INSPECTOR
  // =========================================================================
  function autoResizeTextarea(ta) {
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(230, Math.max(98, ta.scrollHeight))}px`;
  }

  function bindInciToolEvents(stage) {
    const ta = $('#inci-textarea', stage);
    const clrBtn = $('#btn-clear-inci', stage);
    const pasteBtn = $('#btn-paste-inci', stage);
    const actionRow = $('#inci-action-row', stage);
    let debounceTimer = null;

    const syncInciControls = () => {
      const hasText = STATE.inciInput.trim().length > 0;
      if (clrBtn) clrBtn.hidden = !hasText;
      if (pasteBtn) pasteBtn.hidden = hasText;
      if (actionRow) actionRow.hidden = !hasText && !pasteBtn;
      $$('[data-inci-sample]', stage).forEach((b) => {
        b.classList.toggle('active', STATE.activeSampleId === b.dataset.inciSample);
      });
    };

    const runAnalysisNow = (txt, animate = true) => {
      STATE.inciInput = txt;
      STATE.inspectedTokenKey = null;
      STATE.inciResult = txt.trim() ? window.DermaINCI.analyzeINCI(txt) : null;
      syncInciControls();
      renderInciOutput(animate);
    };

    if (ta) {
      autoResizeTextarea(ta);
      // Paste -> 0ms immediate parse ("能替人做的，就直接做")
      ta.addEventListener('paste', () => {
        clearTimeout(debounceTimer);
        setTimeout(() => {
          STATE.activeSampleId = '';
          autoResizeTextarea(ta);
          runAnalysisNow(ta.value, true);
        }, 0);
      });

      // Typing -> smooth 200ms debounced silent auto-parse
      ta.addEventListener('input', (e) => {
        if (e.isComposing) return;
        STATE.inciInput = ta.value;
        STATE.activeSampleId = '';
        autoResizeTextarea(ta);
        syncInciControls();
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          runAnalysisNow(ta.value, false);
        }, 200);
      });

      ta.addEventListener('compositionend', () => {
        STATE.inciInput = ta.value;
        autoResizeTextarea(ta);
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => runAnalysisNow(ta.value, false), 160);
      });
    }

    // 1-tap Clipboard Paste when empty
    if (pasteBtn) {
      pasteBtn.addEventListener('click', async () => {
        try {
          const clip = (await navigator.clipboard.readText()).trim();
          if (!clip) {
            showToast('剪贴板暂无文本，请长按输入框使用「扫描文本」或粘贴');
            return;
          }
          STATE.activeSampleId = '';
          if (ta) { ta.value = clip; autoResizeTextarea(ta); }
          runAnalysisNow(clip, true);
          showToast('已自动粘贴并完成 6 规则解析');
        } catch (_) {
          ta?.focus();
          showToast('请长按输入框点「粘贴」或「扫描文本」');
        }
      });
    }

    // Toggleable Sample Chips: tap once to load, tap same active chip again to retract!
    $$('[data-inci-sample]', stage).forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.inciSample;
        if (STATE.activeSampleId === sid) {
          STATE.activeSampleId = '';
          if (ta) { ta.value = ''; autoResizeTextarea(ta); }
          runAnalysisNow('', true);
          return;
        }
        const s = window.DermaINCI.SAMPLE_FORMULAS.find((x) => x.id === sid);
        if (!s) return;
        STATE.activeSampleId = sid;
        if (ta) { ta.value = s.text; autoResizeTextarea(ta); }
        scrollChipIntoCenter(btn);
        runAnalysisNow(s.text, true);
      });
    });

    // Guarded Clear with 1-tap Undo ("会丢东西的难误碰")
    if (clrBtn) {
      clrBtn.addEventListener('click', () => {
        const prevText = STATE.inciInput;
        const prevSample = STATE.activeSampleId;
        if (!prevText.trim()) return;
        STATE.activeSampleId = '';
        if (ta) { ta.value = ''; autoResizeTextarea(ta); }
        runAnalysisNow('', false);
        showToast('已清空配料表', {
          actionLabel: '撤销',
          onAction: () => {
            STATE.activeSampleId = prevSample;
            if (ta) { ta.value = prevText; autoResizeTextarea(ta); }
            runAnalysisNow(prevText, true);
          },
        });
      });
    }

    // Collapsible Open Beauty Facts global lookup toggle ("此刻没用的，就不出现")
    const obfToggleBtn = $('#btn-toggle-obf-panel', stage);
    const obfInput = $('#obf-query-input', stage);
    const obfClear = $('#btn-clear-obf', stage);
    if (obfToggleBtn) {
      obfToggleBtn.addEventListener('click', () => {
        STATE.obfBoxOpen = !STATE.obfBoxOpen;
        obfToggleBtn.classList.toggle('active', STATE.obfBoxOpen);
        obfToggleBtn.setAttribute('aria-expanded', String(STATE.obfBoxOpen));
        obfToggleBtn.textContent = STATE.obfBoxOpen ? '收起条码库 ↑' : '查全球条码库 ↓';
        setCollapsible('#obf-panel-collapse', STATE.obfBoxOpen);
        if (STATE.obfBoxOpen) obfInput?.focus();
      });
    }
    if (obfInput) {
      obfInput.addEventListener('input', () => syncClearButton(obfInput, obfClear));
    }
    if (obfClear) {
      obfClear.addEventListener('click', () => {
        if (obfInput) { obfInput.value = ''; obfInput.focus(); }
        syncClearButton(obfInput, obfClear);
        STATE.obfResults = null;
        setCollapsible('#obf-results-collapse', false);
      });
    }

    const obfForm = $('#obf-search-form', stage);
    if (obfForm) {
      obfForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const q = obfInput?.value.trim();
        if (!q) return;
        const btn = $('#btn-obf-search', stage);
        if (btn) { btn.disabled = true; btn.textContent = '检索中…'; }
        const res = await window.DermaLiveAPI.searchOpenBeautyFacts(q);
        STATE.obfResults = { query: q, ...res };
        if (btn) { btn.disabled = false; btn.textContent = '查公开库'; }
        renderObfResults();
        setCollapsible('#obf-results-collapse', true);
      });
    }
  }

  function renderObfResults() {
    const box = $('#obf-results-box');
    if (!box) return;
    if (!STATE.obfResults) {
      box.innerHTML = '';
      setCollapsible('#obf-results-collapse', false);
      return;
    }
    if (!STATE.obfResults.ok) {
      box.innerHTML = `<p class="muted-xs" style="margin-bottom:10px;color:var(--grade-warn-ink);">Open Beauty Facts 公开库暂不可达，您仍可直接粘贴配料表离线解析。</p>`;
      return;
    }
    if (!STATE.obfResults.products.length) {
      box.innerHTML = `<p class="muted-xs" style="margin-bottom:10px;">未在 Open Beauty Facts 查到「${esc(STATE.obfResults.query)}」，建议使用 iPhone「扫描文本」直接录入瓶身配料。</p>`;
      return;
    }
    box.innerHTML = `
      <div style="margin-bottom:10px;padding:8px;border-radius:10px;background:var(--bg);border:1px solid var(--border);">
        <div class="card-top-row" style="margin-bottom:4px;">
          <span class="muted-xs" style="margin:0;">Open Beauty Facts 公开库命中（点按即自动解析）：</span>
          <button type="button" class="qtag" id="btn-close-obf-box" style="padding:2px 8px;font-size:0.7rem;">收起</button>
        </div>
        ${STATE.obfResults.products.map((p, idx) => `
          <button type="button" class="search-hit" data-obf-idx="${idx}" style="padding:7px 6px;">
            <div style="min-width:0;">
              <div style="font-size:0.82rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(p.brand)} · ${esc(p.name)}</div>
              <div class="muted-xs" style="margin:0;">${p.ingredients ? `含公开配料表 (${p.ingredients.length} 字符)` : '该条目暂无配料文本'} · GTIN: ${esc(p.code || '无')}</div>
            </div>
            <span class="badge ${p.ingredients ? 'badge-a' : 'badge-neutral'}">${p.ingredients ? '载入解析' : '无配料'}</span>
          </button>
        `).join('')}
      </div>
    `;

    $('#btn-close-obf-box', box)?.addEventListener('click', () => {
      STATE.obfResults = null;
      setCollapsible('#obf-results-collapse', false);
    });

    $$('[data-obf-idx]', box).forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = STATE.obfResults.products[Number(btn.dataset.obfIdx)];
        if (!p || !p.ingredients) {
          showToast('该公开条码尚未录全配料文本，请粘贴瓶身配料');
          return;
        }
        STATE.activeSampleId = '';
        STATE.inciInput = p.ingredients;
        const ta = $('#inci-textarea');
        if (ta) { ta.value = p.ingredients; autoResizeTextarea(ta); }
        STATE.inciResult = window.DermaINCI.analyzeINCI(p.ingredients);
        const clrBtn = $('#btn-clear-inci');
        if (clrBtn) clrBtn.hidden = false;
        const pasteBtn = $('#btn-paste-inci');
        if (pasteBtn) pasteBtn.hidden = true;
        renderInciOutput(true);
        showToast(`已自动解析：${p.name}`);
      });
    });
  }

  function evaluateInFormulaPairs(tokens) {
    if (!STATE.kg || !tokens) return [];
    const activeSet = new Set(tokens.map((t) => t.activeId).filter(Boolean));
    if (activeSet.size < 2) return [];
    return (STATE.kg.compatibility_rules || []).filter((rule) => {
      const [a1, a2] = rule.pair || [];
      return activeSet.has(a1) && activeSet.has(a2);
    });
  }

  function updateInciLiveBar() {
    const bar = $('#inci-live-bar');
    if (!bar) return;
    const r = STATE.inciResult;
    if (!r || !r.totalTokens) {
      bar.hidden = true;
      bar.innerHTML = '';
      return;
    }

    const activeSample = window.DermaINCI?.SAMPLE_FORMULAS?.find((s) => s.id === STATE.activeSampleId);
    const customName = activeSample ? activeSample.label.split('（')[0] : '';
    const bottleObj = window.DermaRoutine ? window.DermaRoutine.buildBottleFromInci(r, customName) : null;
    const inShelf = bottleObj ? isBottleInShelf(bottleObj.id) : false;

    bar.hidden = false;
    bar.innerHTML = `
      <span class="muted-xs" style="margin:0;color:var(--ink-1);">
        已解析 <strong>${r.totalTokens}</strong> 项 · <strong>${r.summary.activesCount}</strong> 活性${r.summary.allergens.length ? ` · <span style="color:var(--grade-warn-ink);">${r.summary.allergens.length} 致敏提醒</span>` : ''}
      </span>
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
        ${bottleObj ? `
          <button type="button" class="btn-shelf-toggle${inShelf ? ' in-shelf' : ''}" id="btn-inci-add-shelf" style="min-height:30px;padding:0 10px;font-size:0.74rem;">
            ${inShelf ? '已在排程中 ✓' : '+ 加入冲突排程'}
          </button>
        ` : ''}
        <button type="button" class="qtag" id="btn-inci-jump-report" style="padding:4px 9px;font-size:0.73rem;">看报告 ↓</button>
      </div>
    `;

    $('#btn-inci-add-shelf', bar)?.addEventListener('click', () => {
      if (!bottleObj) return;
      toggleBottleInShelf(bottleObj);
      updateInciLiveBar();
    });

    $('#btn-inci-jump-report', bar)?.addEventListener('click', () => {
      $('#inci-report-card')?.scrollIntoView({
        behavior: prefersReducedMotion() ? 'instant' : 'smooth',
        block: 'start',
      });
    });
  }

  function renderInciOutput(animate = false) {
    const wrap = $('#inci-output-wrap');
    updateInciLiveBar();
    if (!wrap) return;
    const r = STATE.inciResult;
    if (!r) { wrap.innerHTML = ''; return; }

    const isAdv = STATE.level === 'advanced';
    const formulaPairs = evaluateInFormulaPairs(r.tokens);
    const ctxVerdict = window.DermaRoutine?.evaluateInciForContext(r, STATE.skinContexts);

    wrap.innerHTML = `
      <div class="card" id="inci-report-card">
        <div class="card-top-row">
          <span class="badge badge-a">${esc(r.marketLabel)}</span>
          <span class="muted-xs" style="margin:0;">共 ${r.totalTokens} 项词元 / ${r.uniqueRanks} 个排位</span>
        </div>

        ${renderContextCallout(ctxVerdict)}

        ${r.failClosed.tripped ? `
          <div class="warn-box" style="margin-top:4px;margin-bottom:10px;">
            <strong>Fail-Closed 安全熔断已触发（拒绝出具“无致敏/安全”放行结论）：</strong>
            <ul class="sci-list" style="margin-top:4px;color:inherit;">
              ${r.failClosed.reasons.map((x) => `<li>${esc(x)}</li>`).join('')}
            </ul>
            <div style="margin-top:5px;">请补全整段配料表，系统会自动解除熔断并更新核验。</div>
          </div>
        ` : ''}

        <div class="takeaway-box" style="margin-top:4px;">
          <strong>浓度分界判定：</strong>${esc(r.boundary.type)}<br>
          <span class="muted-xs" style="color:var(--ink-2);">${esc(r.boundary.explanation)}</span>
        </div>

        ${formulaPairs.length ? `
          <div class="takeaway-box" style="margin-top:8px;">
            <strong>配方内活性物关系自动研判：</strong>
            ${formulaPairs.map((fp) => `
              <div style="margin-top:4px;">• <strong>${esc(fp.pair_labels.join(' + '))}</strong>：${esc(fp.verdict)}（${esc(isAdv ? fp.reason_advanced : fp.reason_basic)}）</div>
            `).join('')}
          </div>
        ` : ''}

        ${r.summary.nanoItems.length ? `
          <div class="warn-box">
            <strong>欧盟 [nano] 纳米安全标记已强制保留 (${r.summary.nanoItems.length} 项)：</strong>
            ${r.summary.nanoItems.map((n) => esc(n.display)).join('、')} — 乳霜涂抹通常无吸入风险，但欧盟严禁纳米颗粒用于可产生肺部吸入暴露的喷雾与疏松散粉。
          </div>
        ` : ''}

        ${r.summary.allergens.length ? `
          <div class="warn-box">
            <strong>检出香精或 30+ 精油潜在致敏原 (${r.summary.allergens.length} 项)：</strong>
            <ul class="sci-list" style="margin-top:4px;color:inherit;">
              ${r.summary.allergens.map((a) => `<li>#${a.rank} ${esc(a.label)}（来源：${esc(a.source)}）</li>`).join('')}
            </ul>
          </div>
        ` : (!r.failClosed.tripped ? `
          <div class="takeaway-box" style="background:var(--grade-reg-bg);color:var(--grade-reg-ink);">
            <strong>香料与常见致敏精油核查：</strong>未在当前文本中检出合成香精 (Parfum) 或 30+ 常见氧化致敏精油组分（仍须以完整瓶身标签为准）。
          </div>
        ` : '')}

        ${r.summary.exposureAlerts.length ? `
          <article class="acc-item" style="margin-top:10px;margin-bottom:10px;box-shadow:none;">
            <button type="button" class="acc-trigger" aria-expanded="false" style="padding:10px 12px;">
              <div>
                <span class="four-card-num" style="margin:0;">场景化毒理暴露提示（${r.summary.exposureAlerts.length} 项 · 点此展开）</span>
              </div>
              <svg class="acc-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg>
            </button>
            <div class="acc-collapse">
              <div class="acc-inner">
                <div class="acc-body">
                  <ul class="sci-list" style="margin-top:0;">
                    ${r.summary.exposureAlerts.map((e) => `<li><strong>#${e.rank} ${esc(e.name)}：</strong>${esc(e.detail)}</li>`).join('')}
                  </ul>
                </div>
              </div>
            </div>
          </article>
        ` : ''}

        <div style="margin-top:10px;">
          <div class="four-card-num" style="margin-bottom:4px;">结构化 INCI 词元流（点高亮分子看专论，点任意基质词元看职能，再点可收回）</div>
          <div class="inci-flow" id="inci-parsed-flow">
            ${r.tokens.map((t, i) => {
              const divider = i === r.boundary.index
                ? `<div class="boundary-divider">${r.market === 'CN' ? '▼ 0.1% 微量分界参照线（以下排序无浓度高低含义）▼' : '▼ ~1% 浓度推算锚点（以下允许无序排列）▼'}</div>`
                : '';
              const cls = t.isNano || t.allergens.length ? 'is-warn' : (t.activeId ? 'is-active' : '');
              const labelText = isAdv && t.canonical && t.canonical !== t.display
                ? `#${t.rank} ${t.display} (${t.canonical})`
                : `#${t.rank} ${t.display}`;
              const tag = t.activeId
                ? `<button type="button" class="inci-chip ${cls}" data-open-entity="active:${t.activeId}">${esc(labelText)}${t.isPreblend ? ' [复配]' : ''} ↗</button>`
                : `<button type="button" class="inci-chip ${cls}" data-inspect-idx="${i}">${esc(labelText)}${t.isPreblend ? ' [复配]' : ''}${t.isColorant ? ' [色号]' : ''}</button>`;
              return divider + tag;
            }).join('')}
          </div>
          <div class="collapsible-panel" id="inci-token-inspector-collapse" aria-hidden="true">
            <div class="collapsible-inner">
              <div class="inci-inspector-card" id="inci-token-inspector-body"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    bindTokenInspectorEvents(wrap, r.tokens, r.boundary.index, r.market, '#inci-token-inspector-collapse', '#inci-token-inspector-body');

    if (animate) {
      runMotion($('#inci-report-card', wrap), [
        { opacity: 0, transform: 'translate3d(0, 6px, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ], 210);
    }
  }

  function bindTokenInspectorEvents(container, tokens, boundaryIdx, market, collapseSel, bodySel) {
    let openIdx = -1;
    $$('[data-inspect-idx]', container).forEach((chip) => {
      chip.addEventListener('click', () => {
        const idx = Number(chip.dataset.inspectIdx);
        const collapseEl = $(collapseSel, container);
        const bodyEl = $(bodySel, container);
        if (!collapseEl || !bodyEl) return;

        // Tap same chip again -> retract cleanly!
        if (openIdx === idx) {
          openIdx = -1;
          chip.classList.remove('is-selected');
          setCollapsible(collapseEl, false);
          return;
        }

        openIdx = idx;
        $$('[data-inspect-idx]', container).forEach((c) => c.classList.toggle('is-selected', c === chip));
        const t = tokens[idx];
        if (!t) return;
        const zoneNote = boundaryIdx >= 0
          ? (idx < boundaryIdx
            ? `位于分界线前（按含量降序排列，第 #${t.rank} 位主体/功能区）`
            : `位于 ${market === 'CN' ? '0.1% 微量线' : '1% 推算锚点'}之后（低添加/微量区，排序不代表浓度高低）`)
          : `配方排位第 #${t.rank} 位`;

        bodyEl.innerHTML = `
          <div class="card-top-row" style="margin-bottom:3px;">
            <strong>#${t.rank} ${esc(t.cnName ? `${t.cnName} · ${t.canonical}` : t.display)}</strong>
            <button type="button" class="qtag" data-close-inspector="1" style="padding:2px 8px;font-size:0.7rem;">收起</button>
          </div>
          <div><strong>配方职能：</strong>${esc(t.role)}</div>
          <div class="muted-xs" style="margin-top:2px;"><strong>排位解读：</strong>${esc(zoneNote)}${t.riskTag ? ` · ${esc(t.riskTag)}` : ''}</div>
        `;
        setCollapsible(collapseEl, true);

        $('[data-close-inspector]', bodyEl)?.addEventListener('click', () => {
          openIdx = -1;
          chip.classList.remove('is-selected');
          setCollapsible(collapseEl, false);
        });
      });
    });
  }

  // =========================================================================
  // TAB 5: GLOBAL LIVE FEED (20% Scannable Headlines -> 80% Abstract Accordion)
  // =========================================================================
  function getMergedFeedItems() {
    const cloud = STATE.feed?.items || [];
    const seen = new Set();
    const out = [];
    [...STATE.liveBrowserItems, ...cloud].forEach((it) => {
      const key = String(it.title || '').toLowerCase().slice(0, 60);
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push(it);
    });
    return out;
  }

  function updateFeedFilterChipCounts(sourceList) {
    const counts = { all: sourceList.length, paper: 0, trial: 0, regulatory: 0, tech: 0 };
    sourceList.forEach((it) => {
      if (counts[it.category] !== undefined) counts[it.category]++;
    });
    const labels = { all: '全部动态', paper: '顶刊论文', trial: '注册临床', regulatory: '官方监管', tech: '技术报道' };
    $$('#feed-cat-filters .chip').forEach((btn) => {
      const cat = btn.dataset.cat;
      const c = counts[cat] ?? 0;
      btn.innerHTML = `${esc(labels[cat] || cat)} <span class="chip-count">${c}</span>`;
    });
  }

  function renderFeed(animate = false) {
    const listEl = $('#live-feed-list');
    if (!listEl) return;

    const sourceList = STATE.liveSearchResults ? STATE.liveSearchResults.items : getMergedFeedItems();
    updateFeedFilterChipCounts(sourceList);

    const filtered = STATE.feedCat === 'all'
      ? sourceList
      : sourceList.filter((it) => it.category === STATE.feedCat);

    if (!filtered.length) {
      listEl.innerHTML = `
        <div class="card" style="text-align:center;">
          <p class="card-body">当前分类暂无匹配条目。</p>
          ${STATE.feedCat !== 'all' ? `
            <div class="btn-row" style="justify-content:center;">
              <button type="button" class="btn-secondary" id="btn-reset-feed-cat" style="min-height:34px;font-size:0.78rem;">切回全部动态 (${sourceList.length})</button>
            </div>
          ` : ''}
        </div>
      `;
      $('#btn-reset-feed-cat', listEl)?.addEventListener('click', () => {
        STATE.feedCat = 'all';
        $$('#feed-cat-filters .chip').forEach((c) => c.classList.toggle('active', c.dataset.cat === 'all'));
        renderFeed(true);
      });
      return;
    }

    const isAdv = STATE.level === 'advanced';
    listEl.innerHTML = filtered.slice(0, 42).map((it, idx) => {
      const feedKey = String(it.citation_id || it.title || idx).slice(0, 48);
      const summaryText = String(it.summary || '');
      const isExpanded = STATE.expandedFeedIds.has(feedKey);
      return `
        <article class="card feed-card">
          <div class="card-top-row">
            <button type="button" class="badge ${gradeBadgeClass(it.grade)} badge-explain" data-explain-grade="${esc(String(it.grade || '').toUpperCase())}">${esc(it.grade_label || gradeShortText(it.grade))}</button>
            <span class="muted-xs" style="margin:0;">${esc(it.published_at || '最新')}</span>
          </div>
          <h3 class="card-title clamp-2" style="margin-bottom:4px;">${esc(it.title)}</h3>
          <p class="muted-xs" style="margin-bottom:4px;">
            ${esc(it.source)} · ${esc(it.topic_label || it.category_label)}${it.cited_by ? ` · 被引 ${it.cited_by}` : ''}${it.is_live_browser ? ' · <strong style="color:var(--accent-ink);">实时直连</strong>' : ''}
          </p>
          ${it.boundary_note ? `
            <div class="feed-boundary-line">
              <span class="clamp-1"><strong>${isAdv ? '边界：' : '提示：'}</strong>${esc(it.boundary_note)}</span>
            </div>
          ` : ''}
          <div class="collapsible-panel${isExpanded ? ' open' : ''}" data-feed-panel="${esc(feedKey)}" aria-hidden="${!isExpanded}">
            <div class="collapsible-inner">
              <div style="padding-top:4px;">
                <p class="card-body">${esc(summaryText)}</p>
                ${it.boundary_note ? `<p class="muted-xs" style="margin-top:5px;"><strong>完整方法学边界：</strong>${esc(it.boundary_note)}</p>` : ''}
              </div>
            </div>
          </div>
          <div class="feed-card-footer">
            <button type="button" class="mini-acc-btn" data-toggle-feed="${esc(feedKey)}" aria-expanded="${isExpanded}">
              ${isExpanded ? '收起摘要 ↑' : '展开摘要 ↓'}
            </button>
            <a class="feed-ext-link" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">
              <span>${esc(it.citation_id || '核验原文')}</span> ↗
            </a>
          </div>
        </article>
      `;
    }).join('');

    $$('[data-toggle-feed]', listEl).forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.toggleFeed;
        const card = btn.closest('.feed-card');
        const panel = card ? $('[data-feed-panel]', card) : null;
        const willExpand = !STATE.expandedFeedIds.has(key);
        if (willExpand) STATE.expandedFeedIds.add(key);
        else STATE.expandedFeedIds.delete(key);
        if (panel) setCollapsible(panel, willExpand);
        btn.setAttribute('aria-expanded', String(willExpand));
        btn.textContent = willExpand ? '收起摘要 ↑' : '展开摘要 ↓';
      });
    });

    if (animate) {
      runMotion(listEl, [
        { opacity: 0.6, transform: 'translate3d(0, 5px, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ], 200);
    }
  }

  function renderCitations(citations) {
    if (!citations || !citations.length) return '';
    return `
      <div class="cite-list">
        ${citations.map((c) => `
          <a class="cite-link" href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">
            <span>${esc(c.label)}</span>
            <span class="cite-code">${esc(c.id)} ↗</span>
          </a>
        `).join('')}
      </div>
    `;
  }

  // =========================================================================
  // 8. SMART GLOBAL SEARCH (Full Graph + Auto INCI List Detection + Toggle Tags)
  // =========================================================================
  function runGlobalSearch(rawQuery) {
    const collapseEl = $('#global-search-collapse');
    const wrap = $('#global-search-results');
    const gInput = $('#global-search-input');
    const clearBtn = $('#btn-clear-search');
    const q = String(rawQuery || '').trim();

    if (gInput && clearBtn) syncClearButton(gInput, clearBtn);

    // Sync active quick tag highlight
    $$('#quick-search-tags .qtag').forEach((b) => {
      b.classList.toggle('active', Boolean(q && b.dataset.query === q));
    });

    if (!wrap || !STATE.kg) return;
    if (!q) {
      STATE.activeQuickTag = '';
      setCollapsible(collapseEl, false);
      return;
    }

    // 1. "系统能判断的，不留给用户": Auto-detect if user pasted a full INCI ingredient list!
    if (window.DermaINCI && window.DermaINCI.isLikelyIngredientList(q)) {
      const preview = window.DermaINCI.analyzeINCI(q);
      if (preview && preview.totalTokens >= 3) {
        wrap.innerHTML = `
          <div class="takeaway-box" style="margin-top:0;">
            <div class="card-top-row" style="margin-bottom:4px;">
              <span class="badge badge-a">系统已自动识别为配料表</span>
              <span class="muted-xs" style="margin:0;">${preview.totalTokens} 项词元 · ${esc(preview.marketLabel)}</span>
            </div>
            <div style="font-size:0.82rem;margin-bottom:8px;">
              检出 <strong>${preview.summary.activesCount}</strong> 项核心活性分子、<strong>${preview.summary.allergens.length}</strong> 项香精/精油潜在致敏原${preview.failClosed.tripped ? '（触发残缺熔断提醒）' : ''}。
            </div>
            <button type="button" class="btn-primary" id="btn-jump-auto-inci" style="min-height:36px;font-size:0.8rem;">一键展开完整 6 规则透视报告 ↗</button>
          </div>
        `;
        setCollapsible(collapseEl, true);
        $('#btn-jump-auto-inci', wrap)?.addEventListener('click', () => {
          STATE.inciInput = q;
          STATE.activeSampleId = '';
          STATE.inciResult = preview;
          STATE.toolsSub = 'inci';
          syncSubSegActive('#tools-sub-seg', 'inci');
          renderToolsStage();
          switchTab('tools');
        });
        return;
      }
    }

    const hits = [];

    // Tier 1: Curated 64 Canonical Actives (Greek/hyphen/alias/CAS fuzzy matching)
    STATE.kg.actives.forEach((a) => {
      const prodsText = (a.representative_products || []).map((p) => `${p.brand} ${p.product}`).join(' ');
      if (matchesSearch(`${a.cn_name} ${a.inci} ${(a.aliases || []).join(' ')} ${a.cas} ${a.category} ${a.basic} ${prodsText}`, q)) {
        const repShort = (a.representative_products || []).slice(0, 2).map((p) => shortBrandLabel(p.brand)).join(' / ');
        hits.push({
          kind: '分子专论',
          title: a.cn_name,
          sub: `${a.inci}${repShort ? ` · 涉及 ${repShort} 等` : ''}`,
          ref: `active:${a.id}`,
          badge: gradeBadgeClass(a.grade),
        });
      }
    });

    // Tier 2: Base Cosmetic Excipients / Solvents / Preservatives from INCI Engine
    if (window.DermaINCI?.searchBaseIngredients) {
      window.DermaINCI.searchBaseIngredients(q).slice(0, 4).forEach((b) => {
        hits.push({
          kind: '基质/助剂',
          title: b.cn,
          sub: `${b.canonical} · ${b.role}`,
          action: () => openBaseIngredientSheet(b),
          badge: 'badge-neutral',
        });
      });
    }

    STATE.kg.dossiers.forEach((d) => {
      if (matchesSearch(`${d.brand} ${d.name} ${d.category} ${d.ingredients.join(' ')}`, q)) {
        hits.push({ kind: '四卡档案', title: `${d.brand} · ${d.name}`, sub: d.spine.market, ref: `dossier:${d.id}`, badge: 'badge-b' });
      }
    });
    STATE.kg.technologies.forEach((t) => {
      if (matchesSearch(`${t.name} ${t.developer} ${t.basic} ${t.key_metrics}`, q)) {
        hits.push({ kind: '递送技术', title: t.name, sub: t.category, ref: `tech:${t.id}`, badge: 'badge-c' });
      }
    });
    STATE.kg.foundations.forEach((f) => {
      if (matchesSearch(`${f.title} ${f.subtitle} ${f.basic.lead} ${f.advanced.lead}`, q)) {
        hits.push({ kind: '经典基石', title: f.title, sub: f.module, ref: `foundation:${f.id}`, badge: 'badge-reg' });
      }
    });
    STATE.kg.frontier_radar.forEach((fr) => {
      if (matchesSearch(`${fr.name} ${fr.basic} ${fr.advanced} ${(fr.key_signals || []).join(' ')}`, q)) {
        hits.push({ kind: '前沿航道', title: fr.name, sub: fr.horizon, action: () => {
          STATE.openAccordions.add(fr.id);
          renderRadar();
          const card = $(`[data-acc-id="${fr.id}"]`);
          card?.scrollIntoView({ behavior: prefersReducedMotion() ? 'instant' : 'smooth', block: 'center' });
        }, badge: 'badge-a' });
      }
    });
    STATE.kg.patents_and_history.patent_cliff_calendar.forEach((pt) => {
      if (matchesSearch(`${pt.title} ${pt.patent_no} ${pt.owner} ${pt.impact_basic} ${pt.impact_advanced}`, q)) {
        hits.push({ kind: '专利里程碑', title: pt.title, sub: `${pt.expiry_date} · ${pt.patent_no}`, url: pt.url, badge: 'badge-b' });
      }
    });
    getMergedFeedItems().slice(0, 50).forEach((it) => {
      if (matchesSearch(`${it.title} ${it.source} ${it.summary}`, q)) {
        hits.push({ kind: '公开文献', title: it.title, sub: `${it.source} · ${it.citation_id}`, url: it.url, badge: 'badge-d' });
      }
    });

    // Tier 3: Zero local hits -> Automatically resolve via NIH PubChem + Europe PMC + ClinicalTrials right in-place!
    if (!hits.length) {
      wrap.innerHTML = `<div id="global-live-fallback-slot" style="padding:4px 2px;"></div>`;
      setCollapsible(collapseEl, true);
      triggerAutoLiveMoleculeLookup(q, $('#global-live-fallback-slot', wrap));
      return;
    }

    wrap.innerHTML = hits.slice(0, 10).map((h, i) => {
      if (h.url) {
        return `
          <a class="search-hit" href="${esc(h.url)}" target="_blank" rel="noopener noreferrer">
            <div style="min-width:0;">
              <div style="font-size:0.85rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--ink-1);">${highlightMatch(h.title, q)}</div>
              <div class="muted-xs" style="margin:0;">${highlightMatch(h.sub, q)} ↗</div>
            </div>
            <span class="badge ${h.badge}">${esc(h.kind)}</span>
          </a>
        `;
      }
      return `
        <button type="button" class="search-hit" ${h.ref ? `data-open-entity="${esc(h.ref)}"` : `data-hit-action="${i}"`}>
          <div style="min-width:0;">
            <div style="font-size:0.85rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${highlightMatch(h.title, q)}</div>
            <div class="muted-xs" style="margin:0;">${highlightMatch(h.sub, q)}</div>
          </div>
          <span class="badge ${h.badge}">${esc(h.kind)}</span>
        </button>
      `;
    }).join('');

    $$('[data-hit-action]', wrap).forEach((btn) => {
      btn.addEventListener('click', () => {
        const hit = hits[Number(btn.dataset.hitAction)];
        if (hit && typeof hit.action === 'function') hit.action();
      });
    });

    setCollapsible(collapseEl, true);
  }

  // =========================================================================
  // 8B. TIER-2 BASE EXCIPIENT SHEET & TIER-3 AUTO LIVE PUBCHEM RESOLVER
  // =========================================================================
  let liveLookupTimer = null;
  let liveLookupCtrl = null;

  function triggerAutoLiveMoleculeLookup(rawQuery, slotEl) {
    if (!slotEl || !window.DermaLiveAPI?.fetchLiveMoleculeIntel) return;
    const q = String(rawQuery || '').trim();
    if (q.length < 2) return;

    clearTimeout(liveLookupTimer);
    if (liveLookupCtrl) {
      try { liveLookupCtrl.abort(); } catch (_) {}
      liveLookupCtrl = null;
    }

    const mappedPreview = window.DermaLiveAPI.resolveChemicalName(q);
    slotEl.innerHTML = `
      <div class="takeaway-box" style="margin-top:0;">
        <div class="card-top-row" style="margin-bottom:4px;">
          <span class="badge badge-b">全球公开库实时查证中…</span>
          ${mappedPreview !== q ? `<span class="muted-xs" style="margin:0;">学术映射：<code>${esc(mappedPreview)}</code></span>` : ''}
        </div>
        <p class="muted-xs" style="margin:0;">本地未直接收录「${esc(q)}」，系统正自动直连 NIH PubChem 分子库、Europe PMC 论文库与 ClinicalTrials 临床库…</p>
      </div>
    `;

    liveLookupTimer = setTimeout(async () => {
      if (!slotEl.isConnected) return;
      const ctrl = new AbortController();
      liveLookupCtrl = ctrl;
      try {
        const intel = await window.DermaLiveAPI.fetchLiveMoleculeIntel(q, ctrl.signal);
        if (!slotEl.isConnected || ctrl.signal.aborted) return;

        if (intel.ok) {
          const pc = intel.pubchem;
          slotEl.innerHTML = `
            <div class="takeaway-box" style="margin-top:0;background:var(--bg);border:1px solid var(--border-strong);">
              <div class="card-top-row" style="margin-bottom:5px;">
                <span class="badge badge-a">全球公开库实时命中</span>
                <span class="muted-xs" style="margin:0;">${pc ? `CID ${pc.cid} · ${pc.mw ? `${pc.mw} Da` : pc.formula}` : `学术词：${esc(intel.chemName)}`}</span>
              </div>
              <div style="font-size:0.88rem;font-weight:700;color:var(--ink-1);margin-bottom:3px;">
                ${esc(q)}${intel.chemName.toLowerCase() !== q.toLowerCase() ? ` · ${esc(intel.chemName)}` : ''}
              </div>
              ${pc ? `<p class="muted-xs" style="margin:0 0 6px;color:var(--ink-2);">${esc(pc.daltonNote || `分子式 ${pc.formula}`)}</p>` : ''}
              <div class="pill-row" style="margin-top:0;margin-bottom:8px;">
                ${pc ? `<span class="signal-tag">分子式 ${esc(pc.formula)}</span>` : ''}
                ${intel.papers.length ? `<span class="signal-tag">Europe PMC 论文 ${intel.papers.length} 篇</span>` : ''}
                ${intel.trials.length ? `<span class="signal-tag">NIH 注册临床 ${intel.trials.length} 项</span>` : ''}
              </div>
              <div class="btn-row" style="margin-top:0;">
                <button type="button" class="btn-primary" data-open-live-intel="1" style="min-height:34px;font-size:0.78rem;">展开实时分子档案与文献 ↗</button>
                <a class="btn-secondary" href="${esc(intel.cosingUrl)}" target="_blank" rel="noopener noreferrer" style="min-height:34px;font-size:0.78rem;">查欧盟 CosIng ↗</a>
              </div>
            </div>
          `;
          $('[data-open-live-intel]', slotEl)?.addEventListener('click', () => openLiveMoleculeSheet(intel));
          runMotion(slotEl, [
            { opacity: 0.4, transform: 'translate3d(0, 4px, 0)' },
            { opacity: 1, transform: 'translate3d(0, 0, 0)' },
          ], 180);
        } else {
          slotEl.innerHTML = `
            <div style="padding:4px 2px;">
              <p class="muted-xs" style="margin:0 0 8px;">暂未在本地图谱与 PubChem 直接命中「${esc(q)}」（若为品牌自造商业俗名，建议尝试输入外包装英文 INCI 名）：</p>
              <div class="btn-row" style="margin-top:0;">
                <button type="button" class="btn-primary" data-jump-live-feed="1" style="min-height:34px;font-size:0.78rem;">去文献库深搜「${esc(q)}」</button>
                <a class="btn-secondary" href="${esc(intel.cosingUrl)}" target="_blank" rel="noopener noreferrer" style="min-height:34px;font-size:0.78rem;">查欧盟 CosIng ↗</a>
              </div>
            </div>
          `;
          $('[data-jump-live-feed]', slotEl)?.addEventListener('click', () => {
            switchTab('feed');
            const inp = $('#live-science-input');
            const clr = $('#btn-clear-live-input');
            if (inp) { inp.value = q; syncClearButton(inp, clr); }
            executeLiveScienceSearch(q);
          });
        }
      } catch (_) {
        // Silently aborted when user kept typing
      }
    }, 260);
  }

  function openBaseIngredientSheet(entry) {
    if (!entry) return;
    const html = `
      <div class="card-top-row" style="margin-bottom:10px;">
        <span class="badge badge-neutral">配方基质 / 功能助剂</span>
        ${entry.isAnchor1Pct ? '<span class="badge badge-c">~1% 浓度参照锚点</span>' : ''}
      </div>
      <p class="muted-xs" style="margin-bottom:10px;">标准 INCI：<strong>${esc(entry.canonical)}</strong> · 别名：${esc((entry.aliases || []).slice(0, 6).join(' / '))}</p>
      <div class="four-card-block">
        <div class="four-card-num" style="margin-bottom:5px;">配方工程职能</div>
        <p class="card-body">${esc(entry.role)}</p>
        ${entry.isAnchor1Pct ? '<p class="muted-xs" style="margin-top:6px;">该成分在欧美与国际配方中通常添加 ≤1%，因此在 INCI 解析器中常作为 1% 浓度经验分界锚点使用。</p>' : ''}
      </div>
      ${entry.riskTag ? `<div class="warn-box" style="margin-top:0;margin-bottom:12px;"><strong>暴露与耐受提醒：</strong>${esc(entry.riskTag)}</div>` : ''}
      <div id="base-sheet-live-slot"></div>
    `;
    openSheet('配方基质与助剂词典 · INCI Base', entry.cn, html, { type: 'base', ref: `base:${entry.id}` });
    triggerAutoLiveMoleculeLookup(entry.canonical, $('#base-sheet-live-slot'));
  }

  function openLiveMoleculeSheet(intel) {
    if (!intel) return;
    const pc = intel.pubchem;
    const html = `
      <div class="takeaway-box" style="margin-top:0;margin-bottom:12px;">
        <strong>零黑箱实时溯源：</strong>本页物化参数与医学文献均由您的设备实时直连美国 NIH PubChem、欧洲生物医学库 Europe PMC 与 ClinicalTrials.gov 公开接口生成，随时点击原文核验。
      </div>

      ${pc ? `
        <div class="four-card-block">
          <div class="four-card-head">
            <span class="four-card-num">NIH PubChem 权威物化参数</span>
            <span class="badge badge-a">PubChem CID ${pc.cid}</span>
          </div>
          <ul class="sci-list" style="margin-top:0;">
            <li><strong>分子式：</strong><code>${esc(pc.formula)}</code></li>
            ${pc.mw ? `<li><strong>精确分子量：</strong>${pc.mw} Da</li>` : ''}
            ${pc.xlogp !== null ? `<li><strong>脂水分配系数（XLogP）：</strong>${pc.xlogp}</li>` : ''}
            ${pc.iupac ? `<li><strong>IUPAC 命名：</strong><span style="word-break:break-word;">${esc(pc.iupac)}</span></li>` : ''}
          </ul>
          ${pc.daltonNote ? `<div class="takeaway-box" style="margin-top:8px;font-size:0.8rem;"><strong>500 Da 经皮规律自动研判：</strong>${esc(pc.daltonNote)}</div>` : ''}
          ${pc.logpNote ? `<p class="muted-xs" style="margin-top:6px;"><strong>亲水/亲脂评估：</strong>${esc(pc.logpNote)}</p>` : ''}
        </div>
      ` : ''}

      ${intel.papers.length ? `
        <div class="four-card-block">
          <div class="four-card-head">
            <span class="four-card-num">Europe PMC 同行评议皮肤文献 (${intel.papers.length})</span>
            <span class="badge badge-b">实时直连</span>
          </div>
          <div class="card-stack" style="gap:8px;">
            ${intel.papers.map((p) => `
              <a class="cite-link" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer" style="flex-direction:column;align-items:flex-start;">
                <div style="display:flex;align-items:center;justify-content:space-between;width:100%;gap:6px;">
                  <span class="badge ${gradeBadgeClass(p.grade)}">${esc(p.gradeLabel)}</span>
                  <span class="muted-xs" style="margin:0;">${esc(p.year)}${p.citedBy ? ` · 被引 ${p.citedBy}` : ''}</span>
                </div>
                <div style="font-size:0.82rem;font-weight:600;color:var(--ink-1);line-height:1.45;margin-top:4px;">${esc(p.title)}</div>
                <div class="cite-code" style="margin-top:2px;">${esc(p.journal)} · ${esc(p.citationId)} ↗</div>
              </a>
            `).join('')}
          </div>
        </div>
      ` : ''}

      ${intel.trials.length ? `
        <div class="four-card-block">
          <div class="four-card-head">
            <span class="four-card-num">NIH ClinicalTrials 注册人体临床 (${intel.trials.length})</span>
            <span class="badge badge-reg">临床追踪</span>
          </div>
          <div class="cite-list" style="margin-top:0;padding-top:0;border-top:none;">
            ${intel.trials.map((t) => `
              <a class="cite-link" href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">
                <span style="flex:1;min-width:0;color:var(--ink-1);">${esc(t.title)}</span>
                <span class="cite-code">${esc(t.nct)} ↗</span>
              </a>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <div class="cite-list">
        ${pc ? `<a class="cite-link" href="${esc(pc.url)}" target="_blank" rel="noopener noreferrer"><span>直达美国 NIH PubChem 完整毒理与化合物档案</span><span class="cite-code">CID ${pc.cid} ↗</span></a>` : ''}
        <a class="cite-link" href="${esc(intel.cosingUrl)}" target="_blank" rel="noopener noreferrer"><span>直达欧盟委员会 CosIng 化妆品官方成分法规库</span><span class="cite-code">EU CosIng ↗</span></a>
      </div>
    `;

    openSheet(
      `实时全球分子情报 · ${intel.chemName}`,
      intel.query,
      html,
      { type: 'live_molecule', ref: `live:${intel.chemName}` }
    );
  }

  // =========================================================================
  // 9. COMPOSITOR-ONLY BOTTOM SHEET WITH BACK STACK & 1:1 SCRIM VELOCITY DRAG
  // =========================================================================
  function syncSheetBackButton() {
    const backBtn = $('#btn-sheet-back');
    const backLbl = $('#sheet-back-label');
    if (!backBtn) return;
    if (STATE.sheetHistory.length > 0) {
      const prev = STATE.sheetHistory[STATE.sheetHistory.length - 1];
      const shortPrev = String(prev.title || '上一层').split('（')[0].slice(0, 8);
      if (backLbl) backLbl.textContent = shortPrev;
      backBtn.hidden = false;
    } else {
      backBtn.hidden = true;
    }
  }

  function openSheet(kicker, title, htmlContent, contextObj = null, navOpts = {}) {
    const backdrop = $('#sheet-backdrop');
    const scrim = $('#sheet-scrim');
    const dialog = $('#sheet-dialog');
    const bodyEl = $('#sheet-body');
    if (!backdrop || !dialog || !bodyEl) return;

    const alreadyOpen = !backdrop.hidden && backdrop.classList.contains('visible');

    // Push previous entity onto back stack when drilling deeper inside an open sheet
    if (alreadyOpen && !navOpts.replaceCurrent && !navOpts.isPop && STATE.openSheetContext) {
      if (STATE.openSheetContext.ref !== contextObj?.ref) {
        STATE.sheetHistory.push({
          ...STATE.openSheetContext,
          kicker: $('#sheet-kicker')?.textContent || '',
          title: $('#sheet-title')?.textContent || '',
          scrollTop: bodyEl.scrollTop,
        });
      }
    } else if (!alreadyOpen && !navOpts.isPop) {
      STATE.sheetHistory = [];
    }

    STATE.openSheetContext = contextObj;
    $('#sheet-kicker').textContent = kicker;
    $('#sheet-title').textContent = title;
    bodyEl.innerHTML = htmlContent;
    bodyEl.scrollTop = navOpts.preserveScroll ?? 0;
    syncSheetBackButton();

    $('#btn-settings')?.classList.toggle('active', contextObj?.type === 'settings');

    if (alreadyOpen) {
      if (!navOpts.replaceCurrent) {
        const dx = navOpts.isPop ? -16 : 16;
        runMotion(bodyEl, [
          { opacity: 0.45, transform: `translate3d(${dx}px, 0, 0)` },
          { opacity: 1, transform: 'translate3d(0, 0, 0)' },
        ], 200);
      }
      return;
    }

    dialog.style.transform = '';
    if (scrim) scrim.style.opacity = '';
    backdrop.hidden = false;
    backdrop.setAttribute('aria-hidden', 'false');
    document.body.classList.add('sheet-open');

    requestAnimationFrame(() => {
      backdrop.classList.add('visible');
    });
  }

  function popSheetHistory() {
    if (!STATE.sheetHistory.length) {
      closeSheet();
      return;
    }
    const prev = STATE.sheetHistory.pop();
    if (prev.type === 'entity' && prev.ref) {
      openEntitySheet(prev.ref, { isPop: true, preserveScroll: prev.scrollTop || 0 });
    } else if (prev.type === 'guide') {
      openEvidenceBenchSheet((prev.ref || '').split(':')[1] || '');
    } else {
      closeSheet();
    }
  }

  function closeSheet() {
    const backdrop = $('#sheet-backdrop');
    const scrim = $('#sheet-scrim');
    const dialog = $('#sheet-dialog');
    if (!backdrop || backdrop.hidden) return;

    STATE.openSheetContext = null;
    STATE.sheetHistory = [];
    hideTermTooltip();
    $('#btn-settings')?.classList.remove('active');
    backdrop.classList.remove('visible');
    dialog.style.transform = '';
    if (scrim) scrim.style.opacity = '';
    document.body.classList.remove('sheet-open');

    const waitMs = prefersReducedMotion() ? 10 : 320;
    setTimeout(() => {
      if (!backdrop.classList.contains('visible')) {
        backdrop.hidden = true;
        backdrop.setAttribute('aria-hidden', 'true');
      }
    }, waitMs);
  }

  function initSheetGestures() {
    const zone = $('#sheet-drag-zone');
    const header = $('.sheet-header');
    const bodyEl = $('#sheet-body');
    const dialog = $('#sheet-dialog');
    const scrim = $('#sheet-scrim');
    if (!zone || !dialog) return;

    let startY = 0;
    let lastY = 0;
    let lastT = 0;
    let velocityY = 0;
    let currentY = 0;
    let dragging = false;

    const isMobileSheet = () => window.innerWidth < 768;

    const beginDrag = (y) => {
      if (!isMobileSheet()) return;
      dragging = true;
      startY = y;
      lastY = y;
      lastT = performance.now();
      velocityY = 0;
      currentY = 0;
      dialog.classList.add('dragging');
      scrim?.classList.add('dragging');
    };

    const moveDrag = (y) => {
      if (!dragging) return;
      const now = performance.now();
      const dt = Math.max(1, now - lastT);
      velocityY = (y - lastY) / dt; // px per ms
      lastY = y;
      lastT = now;

      const dy = y - startY;
      currentY = dy > 0 ? dy : dy * 0.15;
      dialog.style.transform = `translate3d(0, ${currentY}px, 0)`;
      if (scrim && currentY >= 0) {
        const progress = Math.min(0.88, currentY / 360);
        scrim.style.opacity = String(1 - progress);
      }
    };

    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      dialog.classList.remove('dragging');
      scrim?.classList.remove('dragging');
      // Dismiss on distance (>95px) OR natural downward flick velocity (>0.55 px/ms)
      if (currentY > 95 || (currentY > 28 && velocityY > 0.55)) {
        closeSheet();
      } else {
        dialog.style.transform = '';
        if (scrim) scrim.style.opacity = '';
      }
    };

    // Handle + Header drag (Mobile Bottom Sheet only)
    [zone, header].forEach((el) => {
      if (!el) return;
      el.addEventListener('touchstart', (e) => {
        if (!isMobileSheet() || e.target.closest('button')) return;
        beginDrag(e.touches[0].clientY);
      }, { passive: true });
      el.addEventListener('touchmove', (e) => moveDrag(e.touches[0].clientY), { passive: true });
      el.addEventListener('touchend', endDrag);
    });

    // Pointer drag on handle for mobile-width mouse testing
    zone.addEventListener('pointerdown', (e) => {
      if (!isMobileSheet() || e.pointerType === 'touch') return;
      zone.setPointerCapture(e.pointerId);
      beginDrag(e.clientY);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      moveDrag(e.clientY);
    });
    zone.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch') return;
      endDrag();
    });

    // Natural iOS pull-down-from-top inside sheet-body when scrollTop === 0
    if (bodyEl) {
      let bodyTouchStartY = 0;
      let canPullSheet = false;
      bodyEl.addEventListener('touchstart', (e) => {
        if (!isMobileSheet() || e.target.closest('input[type="range"]')) { canPullSheet = false; return; }
        bodyTouchStartY = e.touches[0].clientY;
        canPullSheet = bodyEl.scrollTop <= 0;
      }, { passive: true });

      bodyEl.addEventListener('touchmove', (e) => {
        if (!canPullSheet || !isMobileSheet()) return;
        const y = e.touches[0].clientY;
        const dy = y - bodyTouchStartY;
        if (!dragging && dy > 10 && bodyEl.scrollTop <= 0) {
          beginDrag(y);
        }
        if (dragging) {
          if (e.cancelable) e.preventDefault();
          moveDrag(y);
        }
      }, { passive: false });

      bodyEl.addEventListener('touchend', () => {
        if (dragging) endDrag();
        canPullSheet = false;
      });
    }
  }

  function bindDrawerTabs(bodyEl) {
    if (!bodyEl) return;
    const tabs = $$('.drawer-tab', bodyEl);
    const panes = $$('.drawer-pane', bodyEl);
    if (!tabs.length || !panes.length) return;

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        if (tab.classList.contains('active')) return;
        const targetKey = tab.dataset.pane;
        hideTermTooltip();
        tabs.forEach((t) => {
          const on = t === tab;
          t.classList.toggle('active', on);
          t.setAttribute('aria-selected', String(on));
        });
        panes.forEach((pane) => {
          const match = pane.dataset.pane === targetKey;
          pane.hidden = !match;
          if (match) {
            runMotion(pane, [
              { opacity: 0, transform: 'translate3d(0, 6px, 0)' },
              { opacity: 1, transform: 'translate3d(0, 0, 0)' },
            ], 160);
          }
        });
        if (bodyEl.scrollTop > 120) {
          bodyEl.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
        }
      });
    });
  }

  function openEntitySheet(ref, navOpts = {}) {
    if (!STATE.kg || !ref) return;
    const [kind, id] = ref.split(':');

    if (kind === 'active') {
      const a = STATE.kg.actives.find((x) => x.id === id);
      if (!a) return;
      const linkedDossiers = STATE.kg.dossiers.filter((d) => (d.engineering.linked_actives || []).includes(a.id));
      const fg = a.formula_ratio_guide;
      const reps = a.representative_products || [];
      const ug = a.usage_guide;
      const ctxVerdict = window.DermaRoutine?.evaluateActivesForContext([a.id], STATE.skinContexts);
      const activeText = STATE.level === 'basic' ? a.basic : a.advanced;
      const html = `
        <div class="card-top-row" style="margin-bottom:8px;">
          <button type="button" class="badge ${gradeBadgeClass(a.grade)} badge-explain" data-explain-grade="${esc(String(a.grade || '').toUpperCase())}">${esc(a.grade_label)}</button>
          <span class="badge badge-neutral">MW ${esc(formatMw(a.mw_da))} · CAS ${esc(a.cas)}</span>
        </div>
        <p class="muted-xs" style="margin-bottom:6px;">${termTipHtml('INCI', 'INCI')}: <strong>${esc(a.inci)}</strong> · 起效区间：${esc(a.typical_conc)}</p>
        <p class="tldr-line" style="margin-bottom:10px;">${esc(tldrSentence(activeText, 72))}</p>

        ${renderContextCallout(ctxVerdict)}

        <div class="drawer-tabs" role="tablist" aria-label="活性分子详情分页">
          <button type="button" class="drawer-tab active" role="tab" aria-selected="true" data-pane="usage">核心与用法</button>
          <button type="button" class="drawer-tab" role="tab" aria-selected="false" data-pane="brands">品牌与配方 (${reps.length})</button>
          <button type="button" class="drawer-tab" role="tab" aria-selected="false" data-pane="evidence">法规与文献</button>
        </div>

        <div class="drawer-pane" data-pane="usage">
          <div class="four-card-block">
            <div class="four-card-num" style="margin-bottom:5px;">${STATE.level === 'basic' ? '通俗基础版机理' : '硬核进阶版药理与构效机制'}</div>
            <p class="card-body dual-text">${esc(activeText)}</p>
          </div>

          ${ug ? `
          <div class="four-card-block">
            <div class="four-card-head">
              <span class="four-card-num">科学使用说明（时段 · 频次 · 步骤 · 避坑）</span>
              <span class="badge badge-reg">实操指南</span>
            </div>
            <div class="usage-grid">
              <div class="usage-cell">
                <span class="usage-cell-lbl">推荐时段</span>
                ${esc(ug.timing)}
              </div>
              <div class="usage-cell">
                <span class="usage-cell-lbl">使用频次与耐受</span>
                ${esc(ug.frequency)}
              </div>
              <div class="usage-cell usage-cell-wide">
                <span class="usage-cell-lbl">推荐用量与上脸步骤</span>
                ${esc(ug.dosage_step)}
              </div>
              <div class="usage-cell usage-cell-wide">
                <span class="usage-cell-lbl">黄金协同搭档</span>
                ${esc(ug.pairing_do)}
              </div>
              <div class="usage-cell usage-cell-wide usage-cell-warn">
                <span class="usage-cell-lbl">慎用、错开与特殊人群提醒</span>
                ${esc(ug.pairing_avoid)}
              </div>
            </div>
          </div>
          ` : ''}
        </div>

        <div class="drawer-pane" data-pane="brands" hidden>
          ${(fg || reps.length) ? `
          <div class="four-card-block">
            <div class="four-card-head">
              <span class="four-card-num">涉及化妆品牌、代表产品与配方比例</span>
              <span class="badge badge-a">收录 ${reps.length} 款</span>
            </div>
            ${fg ? `
              <div class="takeaway-box" style="margin-top:0;margin-bottom:8px;font-size:0.8rem;">
                <div><strong>有效浓度阶梯：</strong>${esc(fg.effective_range)}</div>
                <div style="margin-top:4px;"><strong>经典协同比例：</strong>${esc(fg.golden_ratio)}</div>
                <div style="margin-top:4px;color:var(--ink-2);"><strong>配方防坑提示：</strong>${esc(fg.formulation_notes)}</div>
              </div>
            ` : ''}
            <div class="rep-prod-list">
              ${reps.map((p) => `
                <div class="rep-prod-item">
                  <div class="rep-prod-head">
                    <span class="rep-prod-brand">${esc(p.brand)}</span>
                    ${p.dossier_id ? `<button type="button" class="entity-pill" style="padding:3px 8px;font-size:0.7rem;" data-open-entity="dossier:${esc(p.dossier_id)}">穿透四卡档案</button>` : ''}
                  </div>
                  <p class="rep-prod-name">${esc(p.product)}</p>
                  <p class="rep-prod-ratio"><strong>配方比例：</strong>${esc(p.formula_ratio)}</p>
                </div>
              `).join('')}
            </div>
            <p class="muted-xs" style="margin-top:8px;">依据《商标法》第73条仅作客观科普列举，未公开商业机密比例项如实标注行业公开典型区间，无商业合作或带货导流。</p>
          </div>
          ` : '<p class="muted-xs">暂无收录代表产品。</p>'}
        </div>

        <div class="drawer-pane" data-pane="evidence" hidden>
          <div class="four-card-block">
            <div class="four-card-num" style="margin-bottom:6px;">四大市场独立法规状态（非单一打分）</div>
            <ul class="sci-list" style="margin-top:0;">
              <li><strong>中国 CN（${termTipHtml('NMPA', 'NMPA')}）：</strong>${esc(a.reg.CN)}</li>
              <li><strong>欧盟 EU（${termTipHtml('SCCS', 'SCCS')}）：</strong>${esc(a.reg.EU)}</li>
              <li><strong>美国 US：</strong>${esc(a.reg.US)}</li>
              <li><strong>加拿大 CA：</strong>${esc(a.reg.CA)}</li>
            </ul>
          </div>

          <div class="four-card-block">
            <div class="four-card-num" style="margin-bottom:6px;">场景化暴露与使用边界提醒</div>
            <ul class="sci-list" style="margin-top:0;">
              ${(a.exposure_notes || []).map((n) => `<li>${esc(n)}</li>`).join('')}
            </ul>
          </div>

          ${linkedDossiers.length ? `
            <div class="pill-row" style="margin-bottom:10px;">
              ${linkedDossiers.map((d) => `<button type="button" class="entity-pill" data-open-entity="dossier:${d.id}">代表单品档案：${esc(d.name.split('（')[0])}</button>`).join('')}
            </div>
          ` : ''}

          ${renderCitations(a.citations)}
        </div>
      `;
      openSheet('规范活性分子专论 · Canonical Active', a.cn_name, html, { type: 'entity', ref }, navOpts);
      bindDrawerTabs($('#sheet-body'));
      return;
    }

    if (kind === 'tech') {
      const t = STATE.kg.technologies.find((x) => x.id === id);
      if (!t) return;
      const html = `
        <div class="card-top-row" style="margin-bottom:10px;">
          <span class="badge badge-b">${esc(t.category)}</span>
          <span class="badge badge-neutral">${esc(t.maturity)}</span>
        </div>
        <div class="takeaway-box" style="margin-top:0;margin-bottom:10px;"><strong>关键工程指标：</strong>${esc(t.key_metrics)}</div>
        <p class="card-body dual-text">${esc(STATE.level === 'basic' ? t.basic : t.advanced)}</p>
        <div class="pill-row">
          ${(t.linked_actives || []).map((aid) => {
            const a = STATE.kg.actives.find((x) => x.id === aid);
            return a ? `<button type="button" class="entity-pill" data-open-entity="active:${a.id}">关联分子：${esc(a.cn_name.split('（')[0])}</button>` : '';
          }).join('')}
          ${(t.linked_dossiers || []).map((did) => {
            const d = STATE.kg.dossiers.find((x) => x.id === did);
            return d ? `<button type="button" class="entity-pill" data-open-entity="dossier:${d.id}">搭载单品：${esc(d.name.split('（')[0])}</button>` : '';
          }).join('')}
        </div>
        ${renderCitations(t.citations)}
      `;
      openSheet('底层递送与工艺工程 · Technology', t.name, html, { type: 'entity', ref }, navOpts);
      return;
    }

    if (kind === 'foundation') {
      const fd = STATE.kg.foundations.find((x) => x.id === id);
      if (!fd) return;
      const layer = fd[STATE.level];
      const html = `
        <p class="card-body"><strong>${esc(layer.lead)}</strong></p>
        <ul class="sci-list">${layer.points.map((pt) => `<li>${esc(pt)}</li>`).join('')}</ul>
        <div class="takeaway-box"><strong>核心结论：</strong>${esc(layer.takeaway)}</div>
        ${renderCitations(fd.citations)}
      `;
      openSheet(fd.module, fd.title, html, { type: 'entity', ref }, navOpts);
      return;
    }

    if (kind === 'dossier') {
      const d = STATE.kg.dossiers.find((x) => x.id === id);
      if (!d) return;
      const savedEntry = STATE.sensoryJournal[d.id];
      const localNote = savedEntry || { ...d.rheology_baseline };
      const hasCustomJournal = Boolean(savedEntry);
      const ctxVerdict = window.DermaRoutine?.evaluateDossierForContext(d, STATE.skinContexts);
      const bottleObj = window.DermaRoutine ? window.DermaRoutine.buildBottleFromDossier(d) : null;
      const inShelf = bottleObj ? isBottleInShelf(bottleObj.id) : false;

      // Parse dossier ingredients with the exact same 6-rule engine so every chip is interactive ("同一件事，处处一样")
      const rawIngString = d.ingredients.join('\n').replace(/--- 中国法规 0\.1% 其他微量成分分界线 ---/, '其他微量成分：');
      const parsedDossierInci = window.DermaINCI ? window.DermaINCI.analyzeINCI(rawIngString) : null;
      const dTokens = parsedDossierInci ? parsedDossierInci.tokens : [];
      const dBoundaryIdx = parsedDossierInci && parsedDossierInci.boundary.index >= 0
        ? parsedDossierInci.boundary.index
        : d.concentration_boundary.anchor_index;

      const html = `
        <div class="card-top-row" style="margin-bottom:8px;">
          <span class="badge badge-neutral">${esc(d.spine.market)} · ${esc(d.dossier_version)}</span>
          <button type="button" class="badge ${gradeBadgeClass(d.evidence_risk.clinical_grade)} badge-explain" data-explain-grade="${esc(String(d.evidence_risk.clinical_grade || '').toUpperCase())}">${esc(gradeShortText(d.evidence_risk.clinical_grade))}</button>
        </div>
        <p class="tldr-line" style="margin-bottom:8px;">${esc(tldrSentence(d.summary, 70))}</p>

        ${renderContextCallout(ctxVerdict)}

        ${bottleObj ? `
          <div class="btn-row" style="margin-top:0;margin-bottom:10px;">
            <button type="button" class="btn-shelf-toggle${inShelf ? ' in-shelf' : ''}" id="btn-dossier-shelf-toggle" aria-pressed="${inShelf}">
              ${inShelf ? '已在我的冲突排程中 ✓（再点可移出）' : '+ 加入我的冲突排程'}
            </button>
          </div>
        ` : ''}

        <div class="drawer-tabs" role="tablist" aria-label="四卡分离档案分页">
          <button type="button" class="drawer-tab active" role="tab" aria-selected="true" data-pane="inci">配料分界</button>
          <button type="button" class="drawer-tab" role="tab" aria-selected="false" data-pane="craft">配方工艺</button>
          <button type="button" class="drawer-tab" role="tab" aria-selected="false" data-pane="risk">功效风险</button>
          <button type="button" class="drawer-tab" role="tab" aria-selected="false" data-pane="sensory">肤感手账</button>
        </div>

        <!-- PANE 1: CARD 1 COMPLIANCE INCI & BOUNDARY -->
        <div class="drawer-pane" data-pane="inci">
          <section class="four-card-block" id="dossier-card-1">
            <div class="four-card-head">
              <span class="four-card-num">第一卡 · 合规配料与${termTipHtml('0.1%分界线', '浓度分界线')}</span>
              <span class="badge badge-c">${esc(d.concentration_boundary.rule.split('（')[0])}</span>
            </div>
            <p class="muted-xs" style="margin-bottom:6px;">${esc(d.concentration_boundary.note)}</p>
            <p class="muted-xs" style="margin-bottom:6px;color:var(--accent-ink);">点高亮活性物直达专论，点任意基质词元展开职能（再点收回）：</p>
            <div class="inci-flow">
              ${dTokens.map((t, idx) => {
                const divider = idx === dBoundaryIdx
                  ? `<div class="boundary-divider">${d.ingredients.some((x) => x.startsWith('---')) ? '▼ 中国法规 0.1% 其他微量成分强制分界线（以下排序无浓度高低含义）▼' : '▼ ~1% 浓度经验推算锚点 ▼'}</div>`
                  : '';
                const cls = t.isNano || t.allergens.length ? 'is-warn' : (t.activeId ? 'is-active' : '');
                const chipHtml = t.activeId
                  ? `<button type="button" class="inci-chip ${cls}" data-open-entity="active:${t.activeId}">#${t.rank} ${esc(t.display)} ↗</button>`
                  : `<button type="button" class="inci-chip ${cls}" data-inspect-idx="${idx}">#${t.rank} ${esc(t.display)}</button>`;
                return divider + chipHtml;
              }).join('')}
            </div>
            <div class="collapsible-panel" id="dossier-token-inspector-collapse" aria-hidden="true">
              <div class="collapsible-inner">
                <div class="inci-inspector-card" id="dossier-token-inspector-body"></div>
              </div>
            </div>
            <div class="btn-row">
              <button type="button" class="btn-secondary" id="btn-send-dossier-to-inci" style="min-height:34px;font-size:0.78rem;">在 6 规则 INCI 工具中打开完整报告 ↗</button>
            </div>
          </section>
        </div>

        <!-- PANE 2: CARD 2 FORMULATION ENGINEERING & PACK SPINE + INLINE DIFF -->
        <div class="drawer-pane" data-pane="craft" hidden>
          <section class="four-card-block">
            <div class="four-card-head">
              <span class="four-card-num">第二卡 · 配方工程与技术双向互链</span>
              <span class="badge badge-neutral">黏度 L${d.engineering.viscosity_level}</span>
            </div>
            <ul class="sci-list" style="margin-top:0;">
              <li><strong>主攻通路：</strong>${esc(d.engineering.target_pathways.join(' / '))}</li>
              <li><strong>剂型与溶剂体系：</strong>${esc(d.engineering.solvent_emulsion)}</li>
              <li><strong>包材工程：</strong>${esc(d.engineering.packaging)}</li>
              <li><strong>版本与工艺注记：</strong>${esc(d.engineering.version_diff_note)}</li>
            </ul>
            <div class="pill-row">
              ${(d.engineering.linked_techs || []).map((tid) => {
                const t = STATE.kg.technologies.find((x) => x.id === tid);
                return t ? `<button type="button" class="entity-pill" data-open-entity="tech:${t.id}">技术：${esc(t.name.split('（')[0])}</button>` : '';
              }).join('')}
              ${(d.engineering.linked_actives || []).map((aid) => {
                const a = STATE.kg.actives.find((x) => x.id === aid);
                return a ? `<button type="button" class="entity-pill" data-open-entity="active:${a.id}">分子：${esc(a.cn_name.split('（')[0])}</button>` : '';
              }).join('')}
            </div>
            ${d.diff_comparison ? `
              <div class="btn-row" style="margin-top:10px;">
                <button type="button" class="btn-secondary" id="btn-toggle-inline-diff" aria-expanded="false" style="min-height:34px;font-size:0.78rem;">展开同品跨代 / 跨国 Diff 对照 ↓</button>
              </div>
              <div class="collapsible-panel" id="dossier-inline-diff-collapse" aria-hidden="true">
                <div class="collapsible-inner">
                  <div style="margin-top:10px;overflow-x:auto;">
                    <div class="muted-xs" style="margin-bottom:4px;font-weight:600;color:var(--ink-1);">${esc(d.diff_comparison.compare_title)}</div>
                    <table class="diff-table">
                      <thead>
                        <tr>
                          <th style="width:24%;">维度</th>
                          <th style="width:38%;">${esc(d.diff_comparison.left_label)}</th>
                          <th style="width:38%;">${esc(d.diff_comparison.right_label)}</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${d.diff_comparison.rows.map((r) => `
                          <tr class="diff-row-${esc(r.status)}">
                            <td><strong>${esc(r.dim)}</strong></td>
                            <td>${esc(r.left)}</td>
                            <td>${esc(r.right)}</td>
                          </tr>
                        `).join('')}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ` : ''}
          </section>

          <div class="dossier-spine-box">
            <strong>物理包装版本脊柱（Pack Versioning Spine）：</strong><br>
            市场版本：${esc(d.spine.market)}｜档案版本：${esc(d.dossier_version)}<br>
            备案/合规说明：${esc(d.spine.reg_no)}<br>
            版本锚点：${esc(d.spine.gtin_note)}
          </div>
        </div>

        <!-- PANE 3: CARD 3 LEGAL EFFICACY EVIDENCE & SCENARIO EXPOSURE RISKS -->
        <div class="drawer-pane" data-pane="risk" hidden>
          <section class="four-card-block">
            <div class="four-card-head">
              <span class="four-card-num">第三卡 · 法定功效证据与多维场景风险</span>
              <button type="button" class="badge ${gradeBadgeClass(d.evidence_risk.clinical_grade)} badge-explain" data-explain-grade="${esc(String(d.evidence_risk.clinical_grade || '').toUpperCase())}">${esc(gradeShortText(d.evidence_risk.clinical_grade))}</button>
            </div>
            <p class="card-body" style="margin-bottom:6px;"><strong>${termTipHtml('NMPA', 'NMPA')} 法定功效层级：</strong>${esc(d.evidence_risk.nmpa_tier)}</p>
            <p class="card-body" style="margin-bottom:8px;"><strong>同行评议 / 临床证据摘要：</strong>${esc(d.evidence_risk.clinical_summary)}</p>
            ${d.evidence_risk.exposure_risks.map((er) => `
              <div class="warn-box" style="margin-top:6px;"><strong>场景暴露提醒 · ${esc(er.type)}：</strong>${esc(er.detail)}</div>
            `).join('')}
            <div class="pill-row" style="margin-top:10px;">
              <span class="signal-tag">CN: ${esc(d.evidence_risk.regional_reg.CN)}</span>
              <span class="signal-tag">EU: ${esc(d.evidence_risk.regional_reg.EU)}</span>
              <span class="signal-tag">US: ${esc(d.evidence_risk.regional_reg.US)}</span>
            </div>
          </section>

          <div class="muted-xs" style="padding:4px 2px;">
            <strong>品牌方辩驳与更正权（Right of Reply）：</strong>如发现包装改版、批次配料更新或法定功效摘要变动，欢迎凭官方备案/法定凭证通过 GitHub Issue 通道提交修订，经核查后公开追加带时间戳的修订日志。
          </div>
        </div>

        <!-- PANE 4: CARD 4 AUTO-SAVING DUAL-MARKER RHEOLOGY & LOCAL PERSONAL JOURNAL -->
        <div class="drawer-pane" data-pane="sensory" hidden>
          <section class="four-card-block" style="border-style:dashed;" id="dossier-card-4">
            <div class="four-card-head">
              <span class="four-card-num">第四卡 · 物理隔离流变基线 &amp; 个人实测手账</span>
              <span class="badge ${hasCustomJournal ? 'badge-a' : 'badge-neutral'}" id="sensory-save-badge">
                ${hasCustomJournal ? `已自动保存至本机 (${esc(savedEntry.savedAt || '刚刚')})` : '客观流变基线 · 拖动即自动记录'}
              </span>
            </div>
            <p class="muted-xs" style="margin-bottom:10px;">
              坚持<strong>零伪造网友评分</strong>。竖线刻度代表配方客观流变基线（${esc(d.rheology_baseline.note)}）；拖动滑块即<strong>自动保存</strong>您本机专属肤感，绝不打断阅读。
            </p>

            ${renderSensorySliderRow('texture', '质地轻薄度', '极稀水感', '丰润厚霜', d.rheology_baseline.texture, localNote.texture)}
            ${renderSensorySliderRow('finish', '成膜光泽感', '哑光干爽', '油润光泽', d.rheology_baseline.finish, localNote.finish)}
            ${renderSensorySliderRow('absorption', '吸收速度', '偏慢微黏', '瞬吸清爽', d.rheology_baseline.absorption, localNote.absorption)}
            ${renderSensorySliderRow('pilling_risk', '叠搭搓泥感', '极难搓泥', '较易搓泥', d.rheology_baseline.pilling_risk, localNote.pilling_risk)}
            ${renderSensorySliderRow('scent', '气味存在感', '几乎无味', '气味明显', d.rheology_baseline.scent, localNote.scent)}

            <div class="btn-row" id="sensory-reset-row" ${!hasCustomJournal ? 'hidden' : ''} style="margin-top:8px;">
              <button type="button" class="btn-secondary" id="btn-reset-sensory" style="min-height:34px;font-size:0.78rem;">恢复客观流变基线</button>
            </div>
          </section>
        </div>
      `;

      openSheet(`${d.brand} · 四卡分离循证档案`, d.name, html, { type: 'entity', ref }, navOpts);
      bindDrawerTabs($('#sheet-body'));

      const card1El = $('#dossier-card-1');
      if (card1El && parsedDossierInci) {
        bindTokenInspectorEvents(card1El, dTokens, dBoundaryIdx, parsedDossierInci.market, '#dossier-token-inspector-collapse', '#dossier-token-inspector-body');
      }

      // 1-tap reversible Add-to-Routine toggle
      const shelfBtn = $('#btn-dossier-shelf-toggle');
      if (shelfBtn && bottleObj) {
        shelfBtn.addEventListener('click', () => {
          const res = toggleBottleInShelf(bottleObj);
          shelfBtn.classList.toggle('in-shelf', res.added);
          shelfBtn.setAttribute('aria-pressed', String(res.added));
          shelfBtn.textContent = res.added ? '已在我的冲突排程中 ✓（再点可移出）' : '+ 加入我的冲突排程';
        });
      }

      // Inline collapsible Diff toggle inside Card 2
      const diffBtn = $('#btn-toggle-inline-diff');
      if (diffBtn) {
        let diffOpen = false;
        diffBtn.addEventListener('click', () => {
          diffOpen = !diffOpen;
          setCollapsible('#dossier-inline-diff-collapse', diffOpen);
          diffBtn.setAttribute('aria-expanded', String(diffOpen));
          diffBtn.textContent = diffOpen ? '收起跨代 / 跨国 Diff 对照 ↑' : '展开同品跨代 / 跨国 Diff 对照 ↓';
        });
      }

      // Send to Tool 1
      $('#btn-send-dossier-to-inci')?.addEventListener('click', () => {
        STATE.inciInput = rawIngString;
        STATE.activeSampleId = '';
        STATE.inciResult = parsedDossierInci;
        closeSheet();
        STATE.toolsSub = 'inci';
        syncSubSegActive('#tools-sub-seg', 'inci');
        renderToolsStage();
        switchTab('tools');
        showToast('已将该单品全成分载入 6 规则 INCI 解析器');
      });

      // Instant 1:1 Auto-Save Sensory Sliders (Zero scroll jump, zero manual Save click!)
      const card4El = $('#dossier-card-4');
      const saveBadge = $('#sensory-save-badge');
      const resetRow = $('#sensory-reset-row');

      const persistSlidersSilent = () => {
        const record = { savedAt: new Date().toLocaleDateString('zh-CN') };
        let differsFromBaseline = false;
        $$('.sensory-slider', card4El).forEach((sl) => {
          const k = sl.dataset.metric;
          const v = Number(sl.value);
          record[k] = v;
          if (v !== d.rheology_baseline[k]) differsFromBaseline = true;
        });

        if (differsFromBaseline) {
          STATE.sensoryJournal[d.id] = record;
          saveJson(STORAGE_KEYS.journal, STATE.sensoryJournal);
          if (saveBadge) {
            saveBadge.className = 'badge badge-a';
            saveBadge.textContent = '已自动保存至本机';
          }
          if (resetRow) resetRow.hidden = false;
        } else {
          delete STATE.sensoryJournal[d.id];
          saveJson(STORAGE_KEYS.journal, STATE.sensoryJournal);
          if (saveBadge) {
            saveBadge.className = 'badge badge-neutral';
            saveBadge.textContent = '与流变基线一致';
          }
          if (resetRow) resetRow.hidden = true;
        }
        if (STATE.dossiersSub === 'products') renderDossiersStage();
      };

      $$('.sensory-slider', card4El).forEach((sl) => {
        const key = sl.dataset.metric;
        const fillEl = $(`#fill-${key}`, card4El);
        const valEl = $(`#val-${key}`, card4El);
        const baseVal = d.rheology_baseline[key];

        sl.addEventListener('pointerdown', () => fillEl?.classList.add('dragging'));
        sl.addEventListener('pointerup', () => fillEl?.classList.remove('dragging'));
        sl.addEventListener('input', () => {
          const v = Number(sl.value);
          if (fillEl) fillEl.style.transform = `scaleX(${Math.max(0.01, v / 100)})`;
          if (valEl) {
            const delta = v - baseVal;
            valEl.textContent = delta === 0 ? `${v}` : `${v} (${delta > 0 ? `+${delta}` : delta})`;
          }
          persistSlidersSilent();
        });
      });

      // Smooth in-place reset to baseline with 1-tap Undo (Zero scroll jump!)
      $('#btn-reset-sensory')?.addEventListener('click', () => {
        const backup = STATE.sensoryJournal[d.id] ? { ...STATE.sensoryJournal[d.id] } : null;
        delete STATE.sensoryJournal[d.id];
        saveJson(STORAGE_KEYS.journal, STATE.sensoryJournal);

        const applyValuesInPlace = (vals, isCustom) => {
          $$('.sensory-slider', card4El).forEach((sl) => {
            const k = sl.dataset.metric;
            const v = vals[k];
            const baseV = d.rheology_baseline[k];
            sl.value = String(v);
            const fillEl = $(`#fill-${k}`, card4El);
            if (fillEl) {
              fillEl.classList.remove('dragging');
              fillEl.style.transform = `scaleX(${Math.max(0.01, v / 100)})`;
            }
            const valEl = $(`#val-${k}`, card4El);
            if (valEl) {
              const delta = v - baseV;
              valEl.textContent = delta === 0 ? `${v}` : `${v} (${delta > 0 ? `+${delta}` : delta})`;
            }
          });
          if (saveBadge) {
            saveBadge.className = isCustom ? 'badge badge-a' : 'badge badge-neutral';
            saveBadge.textContent = isCustom ? '已恢复您的个人记录' : '已回归客观流变基线';
          }
          if (resetRow) resetRow.hidden = !isCustom;
          if (STATE.dossiersSub === 'products') renderDossiersStage();
        };

        applyValuesInPlace(d.rheology_baseline, false);

        if (backup) {
          showToast('已恢复客观流变基线', {
            actionLabel: '撤销',
            onAction: () => {
              STATE.sensoryJournal[d.id] = backup;
              saveJson(STORAGE_KEYS.journal, STATE.sensoryJournal);
              applyValuesInPlace(backup, true);
            },
          });
        }
      });
    }
  }

  function renderSensorySliderRow(key, title, leftLbl, rightLbl, baselineVal, currentVal) {
    const delta = currentVal - baselineVal;
    const valText = delta === 0 ? `${currentVal}` : `${currentVal} (${delta > 0 ? `+${delta}` : delta})`;
    return `
      <div class="spectrum-row">
        <div class="spectrum-labels">
          <span><strong>${esc(title)}</strong>（${esc(leftLbl)} → ${esc(rightLbl)}）</span>
          <span style="font-variant-numeric:tabular-nums;">基线 ${baselineVal} · 当前 <strong id="val-${key}" style="color:var(--accent-ink);">${esc(valText)}</strong></span>
        </div>
        <div class="sensory-track-wrap">
          <div class="baseline-tick" style="left:${baselineVal}%;" title="配方客观流变基线 ${baselineVal}"></div>
          <div class="spectrum-track">
            <div class="spectrum-fill" id="fill-${key}" style="transform:scaleX(${Math.max(0.01, currentVal / 100)});"></div>
          </div>
          <input type="range" class="sensory-slider" min="0" max="100" value="${currentVal}" data-metric="${key}" aria-label="${esc(title)}">
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 10. PROVENANCE AUDIT SHEET & SETTINGS / COMPLIANCE SHEET
  // =========================================================================
  function openProvenanceSheet() {
    const p = STATE.provenance;
    const html = `
      <div class="takeaway-box" style="margin-top:0;margin-bottom:12px;">
        <strong>零黑箱可随时核验：</strong>本平台所有科研与监管动态均来自 100% 合法公开 API 与白名单专业媒体，严禁爬取商业同行成分库，每次自动抓取均生成 SHA-256 数据指纹。
      </div>
      ${p ? `
        <div class="four-card-block">
          <div class="four-card-num" style="margin-bottom:6px;">最新云端构建审计</div>
          <ul class="sci-list" style="margin-top:0;">
            <li><strong>生成时间：</strong>${esc(p.generated_cst)}（${esc(p.generated_utc)}）</li>
            <li><strong>公开源连通：</strong>${p.ok_sources} / ${p.total_sources} 绿灯正常</li>
            <li><strong>校验条数：</strong>${p.total_verified_items} 条（外加浏览器实时直连 ${STATE.liveBrowserItems.length} 条）</li>
            <li><strong>SHA-256 指纹：</strong><code style="word-break:break-all;">${esc(p.feed_sha256)}</code></li>
          </ul>
        </div>
        <div class="card-stack">
          ${(p.sources || []).map((s) => `
            <a class="cite-link" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">
              <div>
                <div style="font-weight:600;color:var(--ink-1);">${esc(s.name)}</div>
                <div class="muted-xs" style="margin:0;">${esc(s.tier)} · 抓取 ${s.count} 条</div>
              </div>
              <span class="badge ${s.ok ? 'badge-reg' : 'badge-warn'}">${s.ok ? 'HTTP 200' : '降级'}</span>
            </a>
          `).join('')}
        </div>
      ` : '<p class="card-body">正在读取溯源清单…</p>'}
    `;
    openSheet('透明可查证治理底座', '全球公开数据源溯源审计', html, { type: 'provenance' });
  }

  function openSettingsSheet() {
    const savedPat = localStorage.getItem(STORAGE_KEYS.pat) || '';
    const journalCount = Object.keys(STATE.sensoryJournal).length;
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

    const html = `
      ${!isStandalone ? `
      <div class="four-card-block">
        <div class="four-card-num" style="margin-bottom:6px;">添加到 iPhone 主屏幕（获得原生 App 体验）</div>
        <ol class="sci-list" style="margin-top:0;">
          <li>使用苹果手机 <strong>Safari 浏览器</strong> 打开本页网址；</li>
          <li>轻点底部菜单栏中间的 <strong>「分享」按钮（方框带向上箭头）</strong>；</li>
          <li>下滑选择 <strong>「添加到主屏幕」</strong>，即可获得独立图标、灵动岛全屏适配与 0ms 离线秒开体验。</li>
        </ol>
      </div>
      ` : ''}

      <div class="four-card-block">
        <div class="four-card-num" style="margin-bottom:6px;">本机个人肤感手账管理（已记录 ${journalCount} 款）</div>
        ${journalCount > 0 ? `
          <p class="muted-xs" style="margin-bottom:8px;">手账数据仅保存在当前手机本地，绝不上传任何第三方服务器。</p>
          <div class="btn-row" style="margin-top:4px;">
            <button type="button" class="btn-secondary" id="btn-export-journal">导出手账 JSON 备份</button>
            <button type="button" class="btn-danger-ghost" id="btn-wipe-journal">清空全部本地手账</button>
          </div>
        ` : `
          <p class="muted-xs" style="margin:0;">暂无本机手账记录（在任意单品档案「第四卡」拖动肤感滑块即可自动保存）。</p>
        `}
      </div>

      <div class="four-card-block">
        <div class="four-card-num" style="margin-bottom:6px;">高级选项：远程一键唤醒 GitHub Actions 云端重抓</div>
        <p class="muted-xs" style="margin-bottom:8px;">
          日常点右上角刷新已自动从手机直连 Europe PMC &amp; ClinicalTrials 实时拉取；如需立刻触发 GitHub 云端全量深抓，可填入仅存于本机的 Fine-Grained PAT（仅需 <code>actions:write</code> 权限）。
        </p>
        <input type="password" class="text-input" id="pat-input" style="padding:9px 12px;" value="${esc(savedPat)}" placeholder="github_pat_...（仅保存在当前设备本地）">
        <div class="btn-row">
          <button type="button" class="btn-primary" id="btn-trigger-actions">保存并唤醒云端抓取</button>
          ${savedPat ? '<button type="button" class="btn-danger-ghost" id="btn-clear-pat">清除本地 Token</button>' : ''}
        </div>
      </div>

      <div class="four-card-block">
        <div class="four-card-num" style="margin-bottom:6px;">六道 2025–2026 法规防弹与科学治理章程</div>
        <ul class="sci-list" style="margin-top:0;">
          ${(STATE.kg?.meta?.governance_principles || []).map((g) => `<li>${esc(g)}</li>`).join('')}
        </ul>
      </div>
    `;
    openSheet('偏好、离线备份与合规治理', '循证美研 · 系统设置', html, { type: 'settings' }, { replaceCurrent: STATE.openSheetContext?.type === 'settings' });

    STATE.clearJournalArmed = false;
    STATE.clearPatArmed = false;

    const triggerBtn = $('#btn-trigger-actions');
    if (triggerBtn) {
      triggerBtn.addEventListener('click', async () => {
        const val = ($('#pat-input')?.value || '').trim();
        if (!val) { showToast('请先输入 GitHub Token'); return; }
        localStorage.setItem(STORAGE_KEYS.pat, val);
        triggerBtn.disabled = true;
        triggerBtn.textContent = '正在唤醒云端…';
        const res = await window.DermaLiveAPI.triggerCloudWorkflow(val);
        triggerBtn.disabled = false;
        triggerBtn.textContent = '保存并唤醒云端抓取';
        showToast(res.message, { ms: 4200 });
        openSettingsSheet();
      });
    }

    const clearPatBtn = $('#btn-clear-pat');
    if (clearPatBtn) {
      let patArmTimer = null;
      clearPatBtn.addEventListener('click', () => {
        if (!STATE.clearPatArmed) {
          STATE.clearPatArmed = true;
          clearPatBtn.textContent = '再点一次确认清除';
          patArmTimer = setTimeout(() => {
            STATE.clearPatArmed = false;
            if (clearPatBtn.isConnected) clearPatBtn.textContent = '清除本地 Token';
          }, 3500);
          return;
        }
        clearTimeout(patArmTimer);
        const prevPat = localStorage.getItem(STORAGE_KEYS.pat);
        localStorage.removeItem(STORAGE_KEYS.pat);
        openSettingsSheet();
        showToast('已清除本地保存的 GitHub Token', {
          actionLabel: '撤销',
          onAction: () => {
            if (prevPat) localStorage.setItem(STORAGE_KEYS.pat, prevPat);
            if (STATE.openSheetContext?.type === 'settings') openSettingsSheet();
          },
        });
      });
    }

    $('#btn-export-journal')?.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(STATE.sensoryJournal, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `derma-evidence-journal-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('已导出个人手账 JSON 备份');
    });

    const wipeBtn = $('#btn-wipe-journal');
    if (wipeBtn) {
      let wipeArmTimer = null;
      wipeBtn.addEventListener('click', () => {
        if (!STATE.clearJournalArmed) {
          STATE.clearJournalArmed = true;
          wipeBtn.textContent = '再点一次确认清空';
          wipeArmTimer = setTimeout(() => {
            STATE.clearJournalArmed = false;
            if (wipeBtn.isConnected) wipeBtn.textContent = '清空全部本地手账';
          }, 3500);
          return;
        }
        clearTimeout(wipeArmTimer);
        const backup = { ...STATE.sensoryJournal };
        STATE.sensoryJournal = {};
        saveJson(STORAGE_KEYS.journal, {});
        renderDossiersStage();
        openSettingsSheet();
        showToast('已清空全部本地个人手账', {
          actionLabel: '撤销',
          onAction: () => {
            STATE.sensoryJournal = backup;
            saveJson(STORAGE_KEYS.journal, backup);
            renderDossiersStage();
            if (STATE.openSheetContext?.type === 'settings') openSettingsSheet();
          },
        });
      });
    }
  }

  // =========================================================================
  // 11. ON-DEMAND GLOBAL BIOMEDICAL LIVE SEARCH (With Calm Skeletons & Retry)
  // =========================================================================
  async function executeLiveScienceSearch(query) {
    const collapseEl = $('#live-search-status-collapse');
    const statusEl = $('#live-search-status');
    const listEl = $('#live-feed-list');
    const btn = $('#btn-live-science-go');
    const clean = String(query || '').trim();

    if (!clean) {
      STATE.liveSearchResults = null;
      setCollapsible(collapseEl, false);
      renderFeed(true);
      return;
    }

    if (btn) { btn.disabled = true; btn.textContent = '直连中…'; }
    if (statusEl) {
      statusEl.innerHTML = `<p class="muted-xs" style="margin-top:8px;">正在从浏览器直连 Europe PMC &amp; ClinicalTrials.gov 检索「${esc(clean)}」…</p>`;
      setCollapsible(collapseEl, true);
    }
    if (listEl) {
      listEl.innerHTML = `
        <div class="skeleton-stack" aria-hidden="true">
          <div class="skeleton-card"><div class="skel-line w-40"></div><div class="skel-line w-75"></div><div class="skel-line w-95"></div></div>
          <div class="skeleton-card"><div class="skel-line w-40"></div><div class="skel-line w-75"></div><div class="skel-line w-95"></div></div>
        </div>
      `;
    }

    const res = await window.DermaLiveAPI.fetchLiveGlobalScience(clean);
    if (btn) { btn.disabled = false; btn.textContent = '实时检索'; }

    if (res.ok && res.items.length) {
      STATE.liveSearchResults = res;
      STATE.feedCat = 'all';
      $$('#feed-cat-filters .chip').forEach((c) => c.classList.toggle('active', c.dataset.cat === 'all'));
      if (statusEl) {
        statusEl.innerHTML = `
          <div class="card-top-row" style="margin-top:9px;margin-bottom:0;">
            <span class="muted-xs" style="margin:0;">已直连 ${esc(res.sources.join(' + '))} 命中 <strong>${res.items.length}</strong> 条（映射学术词：<code>${esc(res.mappedQuery)}</code>）</span>
            <button type="button" class="qtag" id="btn-exit-live-search">返回全部实时流</button>
          </div>
        `;
        $('#btn-exit-live-search', statusEl)?.addEventListener('click', () => {
          STATE.liveSearchResults = null;
          const inp = $('#live-science-input');
          const clr = $('#btn-clear-live-input');
          if (inp) { inp.value = ''; syncClearButton(inp, clr); }
          setCollapsible(collapseEl, false);
          renderFeed(true);
        });
      }
      renderFeed(true);
    } else {
      STATE.liveSearchResults = null;
      renderFeed(false);
      if (statusEl) {
        statusEl.innerHTML = `
          <div class="card-top-row" style="margin-top:8px;margin-bottom:0;">
            <span class="muted-xs" style="margin:0;color:var(--grade-warn-ink);">暂未命中「${esc(clean)}」或当前外网受限，已保留下方本地循证流。</span>
            <button type="button" class="qtag" id="btn-retry-live-search">重试</button>
          </div>
        `;
        $('#btn-retry-live-search', statusEl)?.addEventListener('click', () => executeLiveScienceSearch(clean));
      }
    }
  }

  // =========================================================================
  // 12. EVENT DELEGATION & BINDINGS
  // =========================================================================
  function bindStaticEvents() {
    // Bottom Tab Bar
    $$('.tab-item').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Global Dual-Layer Reading Level Switch
    $$('#reading-level-seg .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.level !== STATE.level) {
          applyReadingLevel(btn.dataset.level, true);
          showToast(btn.dataset.level === 'basic' ? '已切至「通俗基础版」· 结论直给' : '已切至「硬核进阶版」· 展开通路与文献参数');
        }
      });
    });

    // Sub-segmented controls (Science / Dossiers / Tools) with directional stage swap
    bindSubSeg('#science-sub-seg', '#science-sub-thumb', (val, dirX) => {
      STATE.scienceSub = val;
      renderScienceStage();
      animateStageSwap('#science-stage', dirX);
    });
    bindSubSeg('#dossiers-sub-seg', '#dossiers-sub-thumb', (val, dirX) => {
      STATE.dossiersSub = val;
      renderDossiersStage();
      animateStageSwap('#dossiers-stage', dirX);
    });
    bindSubSeg('#tools-sub-seg', '#tools-sub-thumb', (val, dirX) => {
      STATE.toolsSub = val;
      renderToolsStage();
      animateStageSwap('#tools-stage', dirX);
    });

    // Top Actions
    $('#btn-live-refresh')?.addEventListener('click', handleOneTapRefresh);
    $('#btn-provenance')?.addEventListener('click', openProvenanceSheet);
    $('#btn-settings')?.addEventListener('click', () => {
      // Tap gear while settings is open -> retract cleanly ("按下去有回应，再按能收回")
      if (STATE.openSheetContext?.type === 'settings') closeSheet();
      else openSettingsSheet();
    });
    $('#btn-theme')?.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
    });

    // Global Search + Toggleable Quick Tags
    const gSearch = $('#global-search-input');
    const gClear = $('#btn-clear-search');
    gSearch?.addEventListener('input', (e) => {
      if (e.isComposing) return;
      runGlobalSearch(e.target.value);
    });
    gSearch?.addEventListener('compositionend', (e) => runGlobalSearch(e.target.value));
    gSearch?.addEventListener('paste', () => {
      setTimeout(() => runGlobalSearch(gSearch.value), 0);
    });
    gClear?.addEventListener('click', () => {
      if (gSearch) { gSearch.value = ''; gSearch.focus(); }
      runGlobalSearch('');
    });

    $$('#quick-search-tags .qtag').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = btn.dataset.query;
        // Tap same active quick tag again -> retract cleanly!
        if (gSearch && gSearch.value.trim() === q) {
          gSearch.value = '';
          runGlobalSearch('');
          return;
        }
        if (gSearch) gSearch.value = q;
        scrollChipIntoCenter(btn);
        runGlobalSearch(q);
      });
    });

    // Feed Category Filter Pills (Tap active category again -> retract to 'all')
    $$('#feed-cat-filters .chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const clicked = btn.dataset.cat;
        const nextCat = (STATE.feedCat === clicked && clicked !== 'all') ? 'all' : clicked;
        if (nextCat === STATE.feedCat) return;
        STATE.feedCat = nextCat;
        $$('#feed-cat-filters .chip').forEach((c) => c.classList.toggle('active', c.dataset.cat === nextCat));
        scrollChipIntoCenter(btn);
        renderFeed(true);
      });
    });

    // Feed Live Biomedical Search Form + Unified Clear Button
    const liveInp = $('#live-science-input');
    const liveClr = $('#btn-clear-live-input');
    liveInp?.addEventListener('input', () => syncClearButton(liveInp, liveClr));
    liveClr?.addEventListener('click', () => {
      if (liveInp) { liveInp.value = ''; liveInp.focus(); }
      syncClearButton(liveInp, liveClr);
      if (STATE.liveSearchResults) {
        STATE.liveSearchResults = null;
        setCollapsible('#live-search-status-collapse', false);
        renderFeed(true);
      }
    });
    $('#live-science-search-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      executeLiveScienceSearch(liveInp?.value || '');
    });

    // Compact Evidence Bench Guide Strip
    $('#btn-evidence-guide')?.addEventListener('click', () => openEvidenceBenchSheet(''));

    // Scroll-aware frosted header elevation (iOS native continuity) + dismiss floating tooltip on scroll
    const topBarEl = $('#top-bar');
    if (topBarEl) {
      let scrollTicking = false;
      window.addEventListener('scroll', () => {
        if (activeTipTarget) hideTermTooltip();
        if (scrollTicking) return;
        scrollTicking = true;
        requestAnimationFrame(() => {
          topBarEl.classList.toggle('scrolled', window.scrollY > 6);
          scrollTicking = false;
        });
      }, { passive: true });
    }
    $('#sheet-body')?.addEventListener('scroll', () => {
      if (activeTipTarget) hideTermTooltip();
    }, { passive: true });

    // Hover & keyboard focus for Term Tooltips (fine pointers only; mobile uses tap-toggle)
    const isFinePointer = () => Boolean(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
    document.addEventListener('mouseover', (e) => {
      if (!isFinePointer()) return;
      const tipBtn = e.target.closest('.term-tip');
      if (tipBtn && (!activeTipPinned || activeTipTarget !== tipBtn)) {
        showTermTooltip(tipBtn, false);
      }
    });
    document.addEventListener('mouseout', (e) => {
      if (!isFinePointer() || activeTipPinned) return;
      const tipBtn = e.target.closest('.term-tip');
      if (tipBtn && (!e.relatedTarget || !tipBtn.contains(e.relatedTarget))) {
        hideTermTooltip();
      }
    });
    document.addEventListener('focusin', (e) => {
      const tipBtn = e.target.closest?.('.term-tip');
      if (tipBtn && !activeTipPinned) showTermTooltip(tipBtn, false);
    });
    document.addEventListener('focusout', (e) => {
      const tipBtn = e.target.closest?.('.term-tip');
      if (tipBtn && !activeTipPinned) hideTermTooltip();
    });

    // Bottom Sheet Navigation Back & Close + Desktop Raycast-style Quick Search (/ or ⌘K)
    $('#btn-sheet-back')?.addEventListener('click', popSheetHistory);
    $('#btn-sheet-close')?.addEventListener('click', closeSheet);
    $('#sheet-backdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'sheet-backdrop' || e.target.id === 'sheet-scrim') closeSheet();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (activeTipTarget) {
          hideTermTooltip();
          return;
        }
        closeSheet();
        return;
      }
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select' || document.activeElement?.isContentEditable;
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        closeSheet();
        switchTab('radar');
        $('#global-search-input')?.focus();
      } else if (e.key === '/' && !isTyping && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        closeSheet();
        switchTab('radar');
        $('#global-search-input')?.focus();
      }
    });

    // Global Delegation for Term Tooltips, GRADE Explainer, Accordions (persisting state!), Entity Cross-Links & KPI Jumps
    document.addEventListener('click', (e) => {
      const tipBtn = e.target.closest('.term-tip');
      if (tipBtn) {
        e.stopPropagation();
        e.preventDefault();
        if (activeTipTarget === tipBtn && activeTipPinned) hideTermTooltip();
        else showTermTooltip(tipBtn, true);
        return;
      }
      if (activeTipTarget && !e.target.closest('#floating-tooltip')) {
        hideTermTooltip();
      }

      const explainBtn = e.target.closest('[data-explain-grade]');
      if (explainBtn) {
        e.stopPropagation();
        openEvidenceBenchSheet(explainBtn.dataset.explainGrade || '');
        return;
      }

      const accBtn = e.target.closest('.acc-trigger');
      if (accBtn) {
        const item = accBtn.closest('.acc-item');
        if (item) {
          const isOpen = item.classList.toggle('open');
          accBtn.setAttribute('aria-expanded', String(isOpen));
          const accId = item.dataset.accId;
          if (accId) {
            if (isOpen) STATE.openAccordions.add(accId);
            else STATE.openAccordions.delete(accId);
          }
        }
        return;
      }

      const entBtn = e.target.closest('[data-open-entity]');
      if (entBtn) {
        openEntitySheet(entBtn.dataset.openEntity);
        return;
      }

      const jumpBtn = e.target.closest('[data-jump]');
      if (jumpBtn) {
        const [tab, sub] = jumpBtn.dataset.jump.split(':');
        if (tab === 'science' && sub) {
          STATE.scienceSub = sub;
          syncSubSegActive('#science-sub-seg', sub);
          renderScienceStage();
        } else if (tab === 'dossiers' && sub) {
          STATE.dossiersSub = sub;
          syncSubSegActive('#dossiers-sub-seg', sub);
          renderDossiersStage();
        } else if (tab === 'feed' && sub) {
          STATE.feedCat = sub;
          $$('#feed-cat-filters .chip').forEach((c) => c.classList.toggle('active', c.dataset.cat === sub));
          renderFeed(false);
        }
        switchTab(tab);
      }
    });
  }

  function bindSubSeg(segSel, thumbSel, onChange) {
    const seg = $(segSel);
    if (!seg) return;
    const btns = $$('.seg-btn', seg);
    btns.forEach((btn, nextIdx) => {
      btn.addEventListener('click', () => {
        if (btn.classList.contains('active')) return;
        const prevIdx = btns.findIndex((b) => b.classList.contains('active'));
        const dirX = nextIdx >= prevIdx ? 10 : -10;
        btns.forEach((b) => {
          const on = b === btn;
          b.classList.toggle('active', on);
          b.setAttribute('aria-selected', String(on));
        });
        positionSegThumb(segSel, thumbSel, btn);
        onChange(btn.dataset.sub, dirX);
      });
    });
  }

  function syncSubSegActive(segSel, subVal) {
    const seg = $(segSel);
    if (!seg) return;
    $$('.seg-btn', seg).forEach((b) => {
      const on = b.dataset.sub === subVal;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
  }

  function animateStageSwap(stageSel, dirX = 8) {
    const el = $(stageSel);
    if (!el) return;
    runMotion(el, [
      { opacity: 0, transform: `translate3d(${dirX}px, 0, 0)` },
      { opacity: 1, transform: 'translate3d(0, 0, 0)' },
    ], 200);
  }

  document.addEventListener('DOMContentLoaded', init);
})();

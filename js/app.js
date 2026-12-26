/* ==========================================================================
   DermaEvidence — Calm, Human-First iPhone PWA Controller
   - System judges first, hides irrelevant noise, automates silently
   - Unified Apple-style state-change motion grammar (gliding thumbs,
     directional tabs, CSS Grid accordions, finger-tracking bottom sheet,
     refresh spin -> checkmark morph, non-blocking Undo toasts)
   ========================================================================== */

(function () {
  'use strict';

  const TAB_ORDER = ['radar', 'science', 'dossiers', 'tools', 'feed'];
  const STORAGE_KEYS = {
    theme: 'derma_theme_v1',
    level: 'derma_level_v1',
    routine: 'derma_routine_v1',
    journal: 'derma_sensory_journal_v1',
    pat: 'derma_gh_pat_v1',
  };

  const STATE = {
    kg: null,
    feed: null,
    provenance: null,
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
    inciInput: '',
    inciResult: null,
    obfResults: null,
    selectedRoutine: loadJson(STORAGE_KEYS.routine, ['rt-laa', 'rt-retinol', 'rt-ceramide', 'rt-uv']),
    selectedDiffId: 'dos-lrp-uvmune',
    q4Checks: { q1: false, q2: false, q3: false, q4: false },
    sensoryJournal: loadJson(STORAGE_KEYS.journal, {}),
    openSheetContext: null,
    lastLiveSyncMs: 0,
    clearJournalArmed: false,
    clearPatArmed: false,
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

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
  // 1. NON-INTRUSIVE FLOATING TOAST (With Optional 1-Tap Undo)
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
  // 2. UNIFIED GLIDING THUMB & INDICATOR PHYSICS
  // =========================================================================
  function positionSegThumb(segId, thumbId, activeBtn) {
    const seg = typeof segId === 'string' ? $(segId) : segId;
    const thumb = typeof thumbId === 'string' ? $(thumbId) : thumbId;
    if (!seg || !thumb) return;
    const btns = $$('.seg-btn', seg);
    const idx = activeBtn ? btns.indexOf(activeBtn) : btns.findIndex((b) => b.classList.contains('active'));
    const safeIdx = Math.max(0, idx);
    const count = btns.length || 1;
    const pad = 3;
    const usableW = Math.max(0, seg.clientWidth - pad * 2);
    const itemW = usableW / count;
    thumb.style.width = `${itemW}px`;
    thumb.style.transform = `translate3d(${safeIdx * itemW}px, 0, 0)`;
  }

  function positionTabIndicator() {
    const bar = $('.tab-bar-inner');
    const ind = $('#tab-indicator');
    if (!bar || !ind) return;
    const idx = Math.max(0, TAB_ORDER.indexOf(STATE.activeTab));
    const pad = 6;
    const usableW = Math.max(0, bar.clientWidth - pad * 2);
    const itemW = usableW / TAB_ORDER.length;
    ind.style.width = `${itemW}px`;
    ind.style.transform = `translate3d(${idx * itemW}px, 0, 0)`;
  }

  function syncAllGlidingIndicators() {
    positionSegThumb('#reading-level-seg', '#reading-level-thumb');
    positionSegThumb('#science-sub-seg', '#science-sub-thumb');
    positionSegThumb('#dossiers-sub-seg', '#dossiers-sub-thumb');
    positionSegThumb('#tools-sub-seg', '#tools-sub-thumb');
    positionTabIndicator();
  }

  // =========================================================================
  // 3. INITIALIZATION & 0ms INSTANT HYDRATION + SILENT FRESHNESS
  // =========================================================================
  async function init() {
    initTheme();
    applyReadingLevel(STATE.level, false);
    bindStaticEvents();
    initSheetGestures();
    registerServiceWorker();

    // 0ms instant hydration from bundled snapshot.js
    if (window.__DERMA_KG__) {
      STATE.kg = window.__DERMA_KG__;
      STATE.feed = window.__DERMA_FEED__ || { meta: {}, items: [] };
      STATE.provenance = window.__DERMA_PROVENANCE__ || null;
      renderAll();
      const shortT = (STATE.feed?.meta?.generated_cst || '').replace(/^\d{4}-/, '').replace(' CST', '');
      updateSyncStatus(`已同步 · ${shortT || '已就绪'}`, 'ok');
    }

    requestAnimationFrame(syncAllGlidingIndicators);
    window.addEventListener('resize', () => requestAnimationFrame(syncAllGlidingIndicators), { passive: true });

    // Silent background fetch of latest GitHub Pages JSONs (never blocks UI)
    try {
      const bust = `?v=${Date.now()}`;
      const [kgRes, feedRes, provRes] = await Promise.all([
        fetch(`./data/knowledge_graph.json${bust}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(`./data/live_feed.json${bust}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(`./data/provenance.json${bust}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      if (kgRes) STATE.kg = kgRes;
      if (feedRes) STATE.feed = feedRes;
      if (provRes) STATE.provenance = provRes;
      if (kgRes || feedRes) {
        renderAll();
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
    const theme = saved || (prefersDark ? 'dark' : 'light');
    applyTheme(theme);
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

    if (animate) {
      document.body.classList.remove('level-switching');
      void document.body.offsetWidth;
      document.body.classList.add('level-switching');
      setTimeout(() => document.body.classList.remove('level-switching'), 260);
    }

    if (STATE.kg) {
      renderRadar();
      renderScienceStage();
      renderDossiersStage();
      renderToolsStage();
      // Refresh currently open sheet so depth toggle works live inside sheets too!
      if (STATE.openSheetContext) reopenSheetInPlace();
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
  // 4. ONE-TAP REAL-TIME UPDATE (Dual-Track: Cloud JSON + Browser CORS APIs)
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
      btn.classList.remove('done');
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

      renderFeed();
      renderRadarKpis();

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
      if (btn) btn.classList.remove('spinning');
      updateSyncStatus('网络波动 · 已保留本地快照', 'offline');
      showToast('当前网络受限，已无缝保留离线循证库');
    }
  }

  // =========================================================================
  // 5. TAB SWITCHING WITH DIRECTIONAL MOTION & SCROLL MEMORY
  // =========================================================================
  function switchTab(nextTab) {
    if (!TAB_ORDER.includes(nextTab) || nextTab === STATE.activeTab) return;

    const prevIdx = TAB_ORDER.indexOf(STATE.activeTab);
    const nextIdx = TAB_ORDER.indexOf(nextTab);
    const goingRight = nextIdx > prevIdx;

    // Remember current scroll position
    STATE.tabScroll[STATE.activeTab] = window.scrollY;
    STATE.activeTab = nextTab;

    $$('.tab-panel').forEach((panel) => {
      const isTarget = panel.dataset.tab === nextTab;
      panel.classList.remove('enter-from-right', 'enter-from-left');
      if (isTarget) {
        panel.hidden = false;
        panel.classList.add('active', goingRight ? 'enter-from-right' : 'enter-from-left');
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

    positionTabIndicator();
    requestAnimationFrame(() => {
      syncAllGlidingIndicators();
      window.scrollTo({ top: STATE.tabScroll[nextTab] || 0, behavior: 'instant' });
    });
  }

  // =========================================================================
  // 6. RENDER ALL TABS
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
    const totalFeed = getMergedFeedItems().length;
    el.innerHTML = `
      <button type="button" class="kpi-tile" data-jump="science:actives">
        <span class="kpi-num">${STATE.kg.actives.length}</span>
        <span class="kpi-lbl">规范分子库</span>
      </button>
      <button type="button" class="kpi-tile" data-jump="dossiers:products">
        <span class="kpi-num">${STATE.kg.dossiers.length}</span>
        <span class="kpi-lbl">四卡标杆库</span>
      </button>
      <button type="button" class="kpi-tile" data-jump="feed:all">
        <span class="kpi-num">${totalFeed}</span>
        <span class="kpi-lbl">可查证文献</span>
      </button>
    `;
  }

  function renderRadar() {
    const kg = STATE.kg;
    if (!kg) return;
    renderRadarKpis();

    const copyEl = $('#principle-copy');
    if (copyEl) {
      copyEl.innerHTML = STATE.level === 'basic'
        ? '皮肤安全遵循毒理学公式 <strong>风险 = 危害 × 暴露量</strong>。点击任一标签即可穿透「皮肤通路 ↔ 活性分子 ↔ 递送工艺 ↔ 真实单品四卡档案」。'
        : '全站贯彻 <strong>Evidence Publisher</strong> 架构：以 GRADE 双轴证据确定性替代二元断言，以包装版本脊柱锁定 GTIN/区域/配料指纹，严守 2026《网络测评活动规范》与《商标法》第73条。';
    }

    // 6 Frontier Radar Cards (Smooth Accordions so screen stays calm & scannable)
    const frList = $('#frontier-radar-list');
    if (frList) {
      frList.innerHTML = kg.frontier_radar.map((item, idx) => `
        <article class="acc-item${idx === 0 ? ' open' : ''}">
          <button type="button" class="acc-trigger" aria-expanded="${idx === 0}">
            <div>
              <div class="card-top-row" style="margin-bottom:5px;">
                <span class="badge ${gradeBadgeClass(item.grade)}">${esc(item.track)} · ${esc(gradeShortText(item.grade))}</span>
                <span class="badge badge-neutral">${esc(item.maturity)}</span>
              </div>
              <h3 class="card-title" style="margin-bottom:2px;">${esc(item.name)}</h3>
              <p class="muted-xs">${esc(item.horizon)}</p>
            </div>
            <svg class="acc-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg>
          </button>
          <div class="acc-collapse">
            <div class="acc-inner">
              <div class="acc-body">
                <p class="card-body dual-text">${esc(STATE.level === 'basic' ? item.basic : item.advanced)}</p>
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
      `).join('');
    }

    // Patent Cliff Timeline
    const patList = $('#patent-cliff-list');
    if (patList) {
      patList.innerHTML = kg.patents_and_history.patent_cliff_calendar.map((p) => `
        <article class="timeline-card">
          <div class="card-top-row">
            <span class="badge badge-b">${esc(p.expiry_date)}</span>
            <span class="badge badge-neutral">${esc(p.status)}</span>
          </div>
          <h3 class="card-title">${esc(p.title)}</h3>
          <p class="muted-xs" style="margin-bottom:6px;">${esc(p.owner)} · <code>${esc(p.patent_no)}</code></p>
          <p class="card-body dual-text">${esc(STATE.level === 'basic' ? p.impact_basic : p.impact_advanced)}</p>
          <div class="cite-list">
            <a class="cite-link" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">
              <span>查证原始专利 / 法规来源</span>
              <span class="cite-code">${esc(p.patent_no)} ↗</span>
            </a>
          </div>
        </article>
      `).join('');
    }
  }

  // =========================================================================
  // TAB 2: SCIENCE (Foundations / Pathways / Actives / Delivery Techs)
  // =========================================================================
  function renderScienceStage() {
    const stage = $('#science-stage');
    const kg = STATE.kg;
    if (!stage || !kg) return;

    if (STATE.scienceSub === 'foundations') {
      stage.innerHTML = `<div class="card-stack">${kg.foundations.map((fd, idx) => {
        const layer = fd[STATE.level];
        return `
          <article class="acc-item${idx === 0 ? ' open' : ''}">
            <button type="button" class="acc-trigger" aria-expanded="${idx === 0}">
              <div>
                <div class="card-top-row" style="margin-bottom:5px;">
                  <span class="badge ${gradeBadgeClass(fd.grade)}">${esc(fd.grade_label)}</span>
                  <span class="muted-xs" style="margin:0;">${esc(fd.module)}</span>
                </div>
                <h3 class="card-title">${esc(fd.title)}</h3>
                <p class="muted-xs">${esc(fd.subtitle)}</p>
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
            <p class="section-sub">点击下方分子标签直接穿透查看对应活性成分专论与文献</p>
          </div>
        </div>
        <div class="card-stack">
          ${kg.pathways.filter((p) => p.group === grp).map((pw) => `
            <article class="card">
              <div class="card-top-row">
                <span class="badge badge-a">${esc(pw.step)}</span>
                <span class="badge badge-neutral">作用层：${esc(pw.layer)}</span>
              </div>
              <h4 class="card-title">${esc(pw.name)}</h4>
              <p class="card-body dual-text">${esc(STATE.level === 'basic' ? pw.basic : pw.advanced)}</p>
              <div class="pill-row">
                ${(pw.linked_actives || []).map((aid) => {
                  const a = kg.actives.find((x) => x.id === aid);
                  return a ? `<button type="button" class="entity-pill" data-open-entity="active:${a.id}">${esc(a.cn_name.split('（')[0])}</button>` : '';
                }).join('')}
              </div>
            </article>
          `).join('')}
        </div>
      `).join('');
      return;
    }

    if (STATE.scienceSub === 'actives') {
      const q = STATE.activeFilter.trim().toLowerCase();
      const filtered = kg.actives.filter((a) => {
        if (!q) return true;
        const prodsText = (a.representative_products || []).map((p) => `${p.brand} ${p.product} ${p.formula_ratio}`).join(' ');
        const usageText = a.usage_guide ? `${a.usage_guide.timing} ${a.usage_guide.pairing_do}` : '';
        return `${a.cn_name} ${a.inci} ${(a.aliases || []).join(' ')} ${a.category} ${prodsText} ${usageText}`.toLowerCase().includes(q);
      });

      stage.innerHTML = `
        <div class="search-card" style="margin-bottom:12px;">
          <input type="search" class="text-input" id="active-filter-input" style="padding:9px 12px;" value="${esc(STATE.activeFilter)}" placeholder="搜分子、品牌或产品名（如：视黄醇、修丽可、宝拉珍选、晚间）">
        </div>
        <div class="card-stack">
          ${filtered.map((a) => {
            const reps = a.representative_products || [];
            const brandPreview = reps.slice(0, 2).map((p) => {
              const firstPart = p.brand.split('/')[0].trim();
              const cnMatch = firstPart.match(/[\u4e00-\u9fa5A-Za-z0-9·]+$/);
              const cnOnly = firstPart.match(/[\u4e00-\u9fa5]{2,}/);
              return cnOnly ? cnOnly[0] : (cnMatch ? firstPart.split('（')[0].trim() : firstPart);
            }).join(' · ');
            const shortTiming = a.usage_guide ? a.usage_guide.timing.split('（')[0].split('，')[0] : '';
            return `
            <button type="button" class="card card-interactive" data-open-entity="active:${a.id}">
              <div class="card-top-row">
                <span class="badge ${gradeBadgeClass(a.grade)}">${esc(gradeShortText(a.grade))}</span>
                <span class="muted-xs" style="margin:0;">${a.mw_da} Da · ${esc(a.cas)}</span>
              </div>
              <h3 class="card-title">${esc(a.cn_name)}</h3>
              <p class="muted-xs" style="margin-bottom:6px;">INCI: ${esc(a.inci)} · ${esc(a.category)}</p>
              <p class="card-body dual-text">${esc(STATE.level === 'basic' ? a.basic : a.advanced)}</p>
              <div class="pill-row">
                <span class="signal-tag">起效比例：${esc(a.typical_conc.split('（')[0])}</span>
                ${shortTiming ? `<span class="signal-tag">${esc(shortTiming)}</span>` : ''}
                ${reps.length ? `<span class="badge badge-a">涉及：${esc(brandPreview)} 等 ${reps.length} 款 · 看配方与用法 ↗</span>` : ''}
              </div>
            </button>
          `;
          }).join('') || '<p class="muted-xs" style="text-align:center;padding:24px;">未匹配到对应活性分子或涉及品牌</p>'}
        </div>
      `;

      const inp = $('#active-filter-input', stage);
      if (inp) {
        inp.addEventListener('input', (e) => {
          STATE.activeFilter = e.target.value;
          const pos = e.target.selectionStart;
          renderScienceStage();
          const nextInp = $('#active-filter-input');
          if (nextInp) { nextInp.focus(); nextInp.setSelectionRange(pos, pos); }
        });
      }
      return;
    }

    if (STATE.scienceSub === 'techs') {
      stage.innerHTML = `
        <p class="section-sub" style="margin:0 2px 12px;">借鉴 Notebookcheck「底层芯片 ↔ 终端整机」双向互链架构：看透决定吸收与稳态的核心递送工程。</p>
        <div class="card-stack">
          ${kg.technologies.map((t) => `
            <article class="card">
              <div class="card-top-row">
                <span class="badge badge-b">${esc(t.category)}</span>
                <span class="badge badge-neutral">${esc(t.maturity)}</span>
              </div>
              <h3 class="card-title">${esc(t.name)}</h3>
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
                  return d ? `<button type="button" class="entity-pill" data-open-entity="dossier:${d.id}">搭载单品：${esc(d.name.split('（')[0])}</button>` : '';
                }).join('')}
              </div>
              ${renderCitations(t.citations)}
            </article>
          `).join('')}
        </div>
      `;
    }
  }

  // =========================================================================
  // TAB 3: DOSSIERS (4-Card Products / History Museum / NMPA 26 Tiers)
  // =========================================================================
  function renderDossiersStage() {
    const stage = $('#dossiers-stage');
    const kg = STATE.kg;
    if (!stage || !kg) return;

    if (STATE.dossiersSub === 'products') {
      stage.innerHTML = `
        <div class="principle-banner" style="margin-bottom:12px;">
          <div class="principle-head">
            <span class="badge badge-reg">四卡分离 · 杜绝误导性总分</span>
          </div>
          <p class="principle-copy">每款标杆档案均锁定「物理包装版本脊柱」，将<strong>合规配料分界线</strong>、<strong>配方工艺</strong>、<strong>法定功效与场景风险</strong>、<strong>客观流变基线与个人手账</strong>物理隔离。</p>
        </div>
        <div class="card-stack">
          ${kg.dossiers.map((d) => {
            const hasLocalNote = Boolean(STATE.sensoryJournal[d.id]);
            return `
              <button type="button" class="card card-interactive" data-open-entity="dossier:${d.id}">
                <div class="card-top-row">
                  <span class="badge ${gradeBadgeClass(d.evidence_risk.clinical_grade)}">临床证据 ${esc(gradeShortText(d.evidence_risk.clinical_grade))}</span>
                  <span class="badge badge-neutral">${esc(d.category)}</span>
                </div>
                <h3 class="card-title">${esc(d.brand)} · ${esc(d.name)}</h3>
                <p class="muted-xs" style="margin-bottom:8px;">版本脊柱：${esc(d.spine.market)} · ${esc(d.dossier_version)}</p>
                <p class="card-body">${esc(d.engineering.solvent_emulsion)}</p>
                <div class="pill-row">
                  <span class="signal-tag">黏度层级 L${d.engineering.viscosity_level} · ${esc(d.engineering.viscosity_label.split('（')[0])}</span>
                  ${d.diff_comparison ? '<span class="signal-tag">含跨代/跨国 Diff</span>' : ''}
                  ${hasLocalNote ? '<span class="badge badge-a">已记个人肤感手账</span>' : ''}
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
            <p class="section-sub">辨别真实代际跃升还是旧瓶装新酒</p>
          </div>
        </div>
        <div class="card-stack">
          ${hist.ingredient_evolution_trees.map((tree) => `
            <article class="card">
              <h4 class="card-title">${esc(tree.title)}</h4>
              <p class="muted-xs" style="margin-bottom:12px;">${esc(tree.summary)}</p>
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
            </article>
          `).join('')}
        </div>

        <div class="section-head">
          <div>
            <h3 class="section-title">经典大单品迭代家族树（Original → Vn → Flankers）</h3>
            <p class="section-sub">借鉴 Fragrantica 谱系思路，逐代拆解配方增删沿革</p>
          </div>
        </div>
        <div class="card-stack">
          ${hist.product_family_trees.map((fam) => `
            <article class="card">
              <div class="card-top-row">
                <span class="badge badge-b">始于 ${fam.origin_year}</span>
                <span class="muted-xs" style="margin:0;">${esc(fam.brand)}</span>
              </div>
              <h4 class="card-title">${esc(fam.product)}</h4>
              <div class="timeline-list" style="margin-top:10px;">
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
            </article>
          `).join('')}
        </div>
      `;
      return;
    }

    if (STATE.dossiersSub === 'nmpa') {
      stage.innerHTML = `
        <div class="principle-banner" style="margin-bottom:12px;">
          <div class="principle-head">
            <span class="badge badge-reg">《化妆品功效宣称评价规范》+ 2026年第70号公告</span>
          </div>
          <p class="principle-copy">中国将 26 类化妆品功效划分为四个法定验证梯队。读懂这张表，就能一眼识破“普通备案面霜越界吹淡斑”或“拿原料论文冒充成品人体实测”。</p>
        </div>
        <div class="card-stack">
          ${kg.nmpa_efficacy_tiers.map((t, idx) => `
            <article class="card">
              <div class="card-top-row">
                <span class="badge ${idx === 0 ? 'badge-a' : idx === 1 ? 'badge-b' : idx === 2 ? 'badge-c' : 'badge-d'}">${esc(t.tier)}</span>
              </div>
              <p class="card-body" style="margin-bottom:9px;">${esc(t.requirement)}</p>
              <div class="pill-row">
                ${t.categories.map((c) => `<span class="signal-tag">${esc(c)}</span>`).join('')}
              </div>
            </article>
          `).join('')}
        </div>
      `;
    }
  }

  // =========================================================================
  // TAB 4: FOUR INTERACTIVE SCIENCE TOOLS
  // =========================================================================
  function renderToolsStage() {
    const stage = $('#tools-stage');
    const kg = STATE.kg;
    if (!stage || !kg) return;

    // TOOL 1: 6-Rule INCI Parser + Open Beauty Facts + Fail-Closed Guard
    if (STATE.toolsSub === 'inci') {
      const samples = window.DermaINCI ? window.DermaINCI.SAMPLE_FORMULAS : [];
      stage.innerHTML = `
        <div class="card" style="margin-bottom:12px;">
          <div class="card-top-row">
            <h3 class="card-title-sm">6 规则 INCI 语法解析与浓度分界透视器</h3>
            <span class="badge badge-reg">Fail-Closed 防呆</span>
          </div>
          <p class="muted-xs" style="margin-bottom:10px;">
            iPhone 技巧：长按输入框 → 点「扫描文本 (Live Text)」直接对准瓶身配料表录入；或先在下方检索全球公开美妆库自动填入。
          </p>

          <form class="live-search-form" id="obf-search-form" style="margin-top:0;margin-bottom:10px;">
            <input type="search" id="obf-query-input" placeholder="查全球公开美妆库：输品牌品名或条码（如 CeraVe / 3337875597388）" autocomplete="off">
            <button type="submit" class="btn-secondary" id="btn-obf-search">查公开库</button>
          </form>
          <div id="obf-results-box"></div>

          <textarea class="inci-textarea" id="inci-textarea" placeholder="粘贴完整中文或英文 INCI 配料表（支持中国“其他微量成分”0.1%线、欧盟 [nano] 与 (and) 复配语法）…">${esc(STATE.inciInput)}</textarea>
          <div class="quick-tags" style="margin-top:8px;">
            ${samples.map((s) => `<button type="button" class="qtag" data-inci-sample="${s.id}">${esc(s.label)}</button>`).join('')}
          </div>
          <div class="btn-row">
            <button type="button" class="btn-primary" id="btn-run-inci">开始专业解析</button>
            <button type="button" class="btn-secondary" id="btn-clear-inci">清空</button>
          </div>
        </div>
        <div id="inci-output-wrap"></div>
      `;

      renderObfResults();
      renderInciOutput();
      bindInciToolEvents(stage);
      return;
    }

    // TOOL 2: Cross-Bottle Biochemical Conflict & Viscosity Scheduler
    if (STATE.toolsSub === 'routine') {
      const catalog = window.DermaRoutine.ROUTINE_CATALOG;
      const report = window.DermaRoutine.evaluateRoutine(STATE.selectedRoutine, kg.compatibility_rules);

      stage.innerHTML = `
        <div class="card" style="margin-bottom:12px;">
          <div class="card-top-row">
            <h3 class="card-title-sm">勾选你正在使用的护肤品类型</h3>
            <button type="button" class="btn-secondary" id="btn-clear-routine" style="min-height:30px;padding:0 10px;font-size:0.75rem;">重置选择</button>
          </div>
          <p class="muted-xs">系统自动排查低 pH 失活、屏障过载冲突，并按流变黏度从薄到厚自动编排早晚与隔夜流程。</p>
          <div class="routine-grid">
            ${catalog.map((item) => {
              const sel = STATE.selectedRoutine.includes(item.id);
              return `
                <button type="button" class="routine-toggle${sel ? ' selected' : ''}" data-rt-id="${item.id}" aria-pressed="${sel}">
                  <div>
                    <div style="font-size:0.84rem;font-weight:600;">${esc(item.name)}</div>
                    <div class="muted-xs">L${item.viscosity} · ${esc(item.viscLabel)}</div>
                  </div>
                  <span class="routine-check">${sel ? '✓' : ''}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        ${report.selectedCount === 0 ? `
          <div class="card"><p class="card-body" style="text-align:center;">请至少勾选 2 项常用护肤品，系统将即时为您完成生化配伍核验与黏度排程。</p></div>
        ` : `
          <div class="card" style="margin-bottom:12px;">
            <div class="card-top-row">
              <span class="badge ${report.statusLevel === 'conflict' ? 'badge-warn' : report.statusLevel === 'caution' ? 'badge-c' : 'badge-reg'}">系统智能研判</span>
              <span class="muted-xs" style="margin:0;">已选 ${report.selectedCount} 瓶</span>
            </div>
            <h3 class="card-title">${esc(report.statusTitle)}</h3>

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
              <div class="warn-box"><strong>光防护缺口提醒：</strong>您的流程包含维 A 或果酸，强烈建议勾选并落实日间广谱防晒。</div>
            ` : ''}
          </div>

          <div class="card-stack">
            ${renderScheduleCard('AM · 早间防护排程（按黏度由薄至厚）', report.schedules.am, 'badge-b')}
            ${renderScheduleCard(
              report.schedules.useAlternatingPm ? 'PM · 晚间 A 夜（主力抗老/维 A 排程）' : 'PM · 晚间修护抗老排程（按黏度由薄至厚）',
              report.schedules.pmA,
              'badge-a'
            )}
            ${report.schedules.useAlternatingPm
              ? renderScheduleCard('PM · 晚间 B 夜（隔夜交替 · 酸类或蓝铜分流）', report.schedules.pmB, 'badge-c')
              : ''}
          </div>
        `}
      `;

      $$('.routine-toggle', stage).forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.rtId;
          const idx = STATE.selectedRoutine.indexOf(id);
          if (idx >= 0) STATE.selectedRoutine.splice(idx, 1);
          else STATE.selectedRoutine.push(id);
          saveJson(STORAGE_KEYS.routine, STATE.selectedRoutine);
          renderToolsStage();
        });
      });

      const clearBtn = $('#btn-clear-routine', stage);
      if (clearBtn) {
        clearBtn.addEventListener('click', () => {
          const prev = STATE.selectedRoutine.slice();
          if (!prev.length) return;
          STATE.selectedRoutine = [];
          saveJson(STORAGE_KEYS.routine, []);
          renderToolsStage();
          showToast('已清空护肤流程选择', {
            actionLabel: '撤销',
            onAction: () => {
              STATE.selectedRoutine = prev;
              saveJson(STORAGE_KEYS.routine, prev);
              renderToolsStage();
            },
          });
        });
      }
      return;
    }

    // TOOL 3: Cross-Generation / Cross-Market Formula Diff Bench
    if (STATE.toolsSub === 'diff') {
      const diffDossiers = kg.dossiers.filter((d) => d.diff_comparison);
      const current = diffDossiers.find((d) => d.id === STATE.selectedDiffId) || diffDossiers[0];
      const diff = current.diff_comparison;

      stage.innerHTML = `
        <div class="card" style="margin-bottom:12px;">
          <div class="card-top-row">
            <h3 class="card-title-sm">同口径跨代 / 跨国配方 Diff 对比台</h3>
            <span class="badge badge-reg">合规同口径</span>
          </div>
          <p class="muted-xs" style="margin-bottom:10px;">严守 2026《网络测评活动规范》：仅基于公开备案配料表与专利法规参数做同口径事实对照，不作主观拉踩打分。</p>
          <div class="filter-bar" style="margin-bottom:0;">
            ${diffDossiers.map((d) => `
              <button type="button" class="chip${d.id === current.id ? ' active' : ''}" data-diff-id="${d.id}">${esc(d.brand.split(' ')[0])} · ${esc(d.name.split('（')[0])}</button>
            `).join('')}
          </div>
        </div>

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

      $$('[data-diff-id]', stage).forEach((btn) => {
        btn.addEventListener('click', () => {
          STATE.selectedDiffId = btn.dataset.diffId;
          renderToolsStage();
        });
      });
      return;
    }

    // TOOL 4: 4-Question Nano/Microcapsule Delivery Verification Bench
    if (STATE.toolsSub === 'delivery') {
      const qs = [
        { key: 'q1', title: '第一问 · 粒径实测与分散度（DLS & PDI）', desc: '品牌或原料报告是否公布动态光散射（DLS）实测的流体力学直径（nm）与多分散系数（PDI < 0.3）？只喊“纳米微囊”无数值不算测量。' },
        { key: 'q2', title: '第二问 · 脂质仿生构成透明度', desc: '是否明确列示载体由角质层同源脂质（如神经酰胺 NP/AP/EOP、胆固醇、氢化卵磷脂、脂肪酸）或特定环肽/聚合物构成，而非模糊营销黑话？' },
        { key: 'q3', title: '第三问 · 货架加速热稳定性验证', desc: '在指定温度周期（如 40–45°C 加速测试或 4 个月留样）内，载体粒径是否未发生明显漂移絮凝，且核心活性物保留率公开可查？' },
        { key: 'q4', title: '第四问 · 成品透皮沉积实测证据', desc: '终端成品是否提供胶带剥离（Tape Stripping）、Franz 扩散池或共聚焦拉曼光谱（Confocal Raman）等真实透皮/滞留对比数据？' },
      ];
      const score = Object.values(STATE.q4Checks).filter(Boolean).length;
      const verdict = score === 4
        ? { badge: 'badge-a', label: '证据链完整 · 工程级可信递送', msg: '四项核心物化与透皮实证齐备，属于具备扎实递送工程门槛的配方宣称。' }
        : score >= 2
          ? { badge: 'badge-c', label: '部分证据支撑 · 仍需追问成品实测', msg: '具备一定载体表征信息，但缺失货架稳定性或成品透皮沉积数据时，需理性看待“直达肌底”类宣传。' }
          : { badge: 'badge-warn', label: '疑似营销概念包装 · 缺乏测量锚点', msg: '目前核查到的客观测量证据不足 2 项。“纳米/微囊/超渗透”缺乏 DLS 与透皮实测时，极易流于概念添加。' };

      stage.innerHTML = `
        <div class="card" style="margin-bottom:12px;">
          <div class="card-top-row">
            <h3 class="card-title-sm">纳米 / 微囊 / 促渗宣称「四问检验标尺」</h3>
            <span class="badge ${verdict.badge}">${score} / 4 达标</span>
          </div>
          <p class="muted-xs" style="margin-bottom:10px;">遇到宣称“纳米微囊直达肌底、促渗 10 倍”的产品，逐项勾选品牌实际披露的证据，系统即时判定证据完整度。</p>

          <div class="spectrum-track" style="height:9px;margin-bottom:10px;">
            <div class="spectrum-fill" style="transform:scaleX(${Math.max(0.04, score / 4)});"></div>
          </div>
          <div class="takeaway-box" style="margin-top:0;margin-bottom:12px;">
            <strong>${esc(verdict.label)}：</strong>${esc(verdict.msg)}
          </div>

          ${qs.map((q) => {
            const on = STATE.q4Checks[q.key];
            return `
              <button type="button" class="q4-item${on ? ' checked' : ''}" data-q4="${q.key}" aria-pressed="${on}">
                <span class="routine-check" style="margin-top:2px;">${on ? '✓' : ''}</span>
                <div>
                  <div style="font-size:0.86rem;font-weight:700;margin-bottom:2px;">${esc(q.title)}</div>
                  <div class="muted-xs" style="line-height:1.5;">${esc(q.desc)}</div>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      `;

      $$('[data-q4]', stage).forEach((btn) => {
        btn.addEventListener('click', () => {
          const k = btn.dataset.q4;
          STATE.q4Checks[k] = !STATE.q4Checks[k];
          renderToolsStage();
        });
      });
    }
  }

  function renderScheduleCard(title, list, badgeCls) {
    if (!list || !list.length) return '';
    return `
      <article class="card">
        <div class="card-top-row">
          <span class="badge ${badgeCls}">${esc(title)}</span>
          <span class="muted-xs" style="margin:0;">共 ${list.length} 步</span>
        </div>
        <div class="timeline-list" style="margin-top:8px;">
          ${list.map((step, i) => `
            <div class="timeline-card" style="box-shadow:none;background:var(--bg);padding:10px 12px;">
              <div class="card-top-row" style="margin-bottom:3px;">
                <strong style="font-size:0.86rem;">Step ${i + 1} · ${esc(step.name)}</strong>
                <span class="badge badge-neutral">黏度 L${step.viscosity}</span>
              </div>
              <p class="muted-xs" style="margin:0;">${esc(step.scheduleNote || step.note)}</p>
            </div>
          `).join('')}
        </div>
      </article>
    `;
  }

  function bindInciToolEvents(stage) {
    const ta = $('#inci-textarea', stage);
    if (ta) {
      ta.addEventListener('input', (e) => { STATE.inciInput = e.target.value; });
    }

    $$('[data-inci-sample]', stage).forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = window.DermaINCI.SAMPLE_FORMULAS.find((x) => x.id === btn.dataset.inciSample);
        if (!s) return;
        STATE.inciInput = s.text;
        if (ta) ta.value = s.text;
        STATE.inciResult = window.DermaINCI.analyzeINCI(s.text);
        renderInciOutput();
        showToast(`已载入示范：${s.label}`);
      });
    });

    const runBtn = $('#btn-run-inci', stage);
    if (runBtn) {
      runBtn.addEventListener('click', () => {
        const txt = (ta ? ta.value : STATE.inciInput).trim();
        if (!txt) {
          showToast('请先粘贴配料表或点击上方示范样本');
          return;
        }
        STATE.inciInput = txt;
        STATE.inciResult = window.DermaINCI.analyzeINCI(txt);
        renderInciOutput();
      });
    }

    const clrBtn = $('#btn-clear-inci', stage);
    if (clrBtn) {
      clrBtn.addEventListener('click', () => {
        STATE.inciInput = '';
        STATE.inciResult = null;
        STATE.obfResults = null;
        if (ta) ta.value = '';
        renderObfResults();
        renderInciOutput();
      });
    }

    const obfForm = $('#obf-search-form', stage);
    if (obfForm) {
      obfForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const q = $('#obf-query-input', stage)?.value.trim();
        if (!q) return;
        const btn = $('#btn-obf-search', stage);
        if (btn) { btn.disabled = true; btn.textContent = '检索中…'; }
        const res = await window.DermaLiveAPI.searchOpenBeautyFacts(q);
        STATE.obfResults = { query: q, ...res };
        if (btn) { btn.disabled = false; btn.textContent = '查公开库'; }
        renderObfResults();
      });
    }
  }

  function renderObfResults() {
    const box = $('#obf-results-box');
    if (!box) return;
    if (!STATE.obfResults) { box.innerHTML = ''; return; }
    if (!STATE.obfResults.ok) {
      box.innerHTML = `<p class="muted-xs" style="margin-bottom:8px;color:var(--grade-warn-ink);">Open Beauty Facts 公开库暂不可达，您仍可直接粘贴配料表离线解析。</p>`;
      return;
    }
    if (!STATE.obfResults.products.length) {
      box.innerHTML = `<p class="muted-xs" style="margin-bottom:8px;">未在 Open Beauty Facts 查到「${esc(STATE.obfResults.query)}」，建议使用 iPhone「扫描文本」直接粘贴瓶身配料。</p>`;
      return;
    }
    box.innerHTML = `
      <div style="margin-bottom:10px;padding:8px;border-radius:10px;background:var(--bg);border:1px solid var(--border);">
        <div class="muted-xs" style="margin:0 0 6px;">Open Beauty Facts 公开库命中（点按载入其 INCI 配料表）：</div>
        ${STATE.obfResults.products.map((p, idx) => `
          <button type="button" class="search-hit" data-obf-idx="${idx}" style="padding:7px 6px;">
            <div style="min-width:0;">
              <div style="font-size:0.82rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(p.brand)} · ${esc(p.name)}</div>
              <div class="muted-xs" style="margin:0;">${p.ingredients ? `含公开配料表 (${p.ingredients.length} 字符)` : '该条目暂无配料文本'} · GTIN: ${esc(p.code || '无')}</div>
            </div>
            <span class="badge badge-a">载入</span>
          </button>
        `).join('')}
      </div>
    `;

    $$('[data-obf-idx]', box).forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = STATE.obfResults.products[Number(btn.dataset.obfIdx)];
        if (!p || !p.ingredients) {
          showToast('该公开条码尚未录全配料文本，请粘贴瓶身配料');
          return;
        }
        STATE.inciInput = p.ingredients;
        const ta = $('#inci-textarea');
        if (ta) ta.value = p.ingredients;
        STATE.inciResult = window.DermaINCI.analyzeINCI(p.ingredients);
        renderInciOutput();
        showToast(`已载入并解析：${p.name}`);
      });
    });
  }

  function renderInciOutput() {
    const wrap = $('#inci-output-wrap');
    if (!wrap) return;
    const r = STATE.inciResult;
    if (!r) { wrap.innerHTML = ''; return; }

    wrap.innerHTML = `
      <div class="card" style="animation: soft-swap 220ms var(--ease-spring) both;">
        <div class="card-top-row">
          <span class="badge badge-a">${esc(r.marketLabel)}</span>
          <span class="muted-xs" style="margin:0;">共 ${r.totalTokens} 项词元 / ${r.uniqueRanks} 个排位</span>
        </div>

        ${r.failClosed.tripped ? `
          <div class="warn-box" style="margin-top:4px;margin-bottom:10px;">
            <strong>Fail-Closed 安全熔断已触发（拒绝出具“无致敏/安全”放行结论）：</strong>
            <ul class="sci-list" style="margin-top:4px;color:inherit;">
              ${r.failClosed.reasons.map((x) => `<li>${esc(x)}</li>`).join('')}
            </ul>
            <div style="margin-top:5px;">请重新完整拍摄或粘贴全成分表后再行判断，避免 OCR 残缺漏筛致敏原。</div>
          </div>
        ` : ''}

        <div class="takeaway-box" style="margin-top:4px;">
          <strong>浓度分界判定：</strong>${esc(r.boundary.type)}<br>
          <span class="muted-xs" style="color:var(--ink-2);">${esc(r.boundary.explanation)}</span>
        </div>

        ${r.summary.nanoItems.length ? `
          <div class="warn-box">
            <strong>欧盟 [nano] 纳米安全标记已强制保留 (${r.summary.nanoItems.length} 项)：</strong>
            ${r.summary.nanoItems.map((n) => esc(n.display)).join('、')} — 乳霜涂抹通常无吸入风险，但欧盟严格禁止纳米颗粒用于可产生肺部吸入暴露的喷雾与疏松散粉。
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
            <strong>香料与常见致敏精油核查：</strong>未在已提供文本中检出合成香精 (Parfum) 或 30+ 常见氧化致敏精油组分（仍须以完整瓶身标签为准）。
          </div>
        ` : '')}

        ${r.summary.exposureAlerts.length ? `
          <div class="four-card-block" style="margin-top:10px;margin-bottom:10px;">
            <div class="four-card-num" style="margin-bottom:6px;">场景化毒理暴露提示（风险 = 危害 × 暴露量）</div>
            <ul class="sci-list" style="margin-top:0;">
              ${r.summary.exposureAlerts.map((e) => `<li><strong>#${e.rank} ${esc(e.name)}：</strong>${esc(e.detail)}</li>`).join('')}
            </ul>
          </div>
        ` : ''}

        <div style="margin-top:10px;">
          <div class="four-card-num" style="margin-bottom:4px;">结构化 INCI 词元流（点击高亮活性分子查看专论）</div>
          <div class="inci-flow">
            ${r.tokens.map((t, i) => {
              const divider = i === r.boundary.index
                ? `<div class="boundary-divider">${r.market === 'CN' ? '▼ 0.1% 微量分界参照线（以下排序无浓度高低含义）▼' : '▼ ~1% 浓度推算锚点（以下允许无序排列）▼'}</div>`
                : '';
              const cls = t.isNano || t.allergens.length ? 'is-warn' : (t.activeId ? 'is-active' : '');
              const tag = t.activeId
                ? `<button type="button" class="inci-chip ${cls}" data-open-entity="active:${t.activeId}">#${t.rank} ${esc(t.display)}${t.isPreblend ? ' [复配]' : ''} ↗</button>`
                : `<span class="inci-chip ${cls}" title="${esc(t.role)}">#${t.rank} ${esc(t.display)}${t.isPreblend ? ' [复配]' : ''}${t.isColorant ? ' [色号]' : ''}</span>`;
              return divider + tag;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // TAB 5: GLOBAL LIVE FEED & ON-DEMAND BIOMEDICAL SEARCH
  // =========================================================================
  function getMergedFeedItems() {
    const cloud = STATE.feed?.items || [];
    const seen = new Set();
    const out = [];
    // Prefer fresh browser CORS live items first, deduplicate by title
    [...STATE.liveBrowserItems, ...cloud].forEach((it) => {
      const key = String(it.title || '').toLowerCase().slice(0, 60);
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push(it);
    });
    return out;
  }

  function renderFeed() {
    const listEl = $('#live-feed-list');
    if (!listEl) return;

    const sourceList = STATE.liveSearchResults ? STATE.liveSearchResults.items : getMergedFeedItems();
    const filtered = STATE.feedCat === 'all'
      ? sourceList
      : sourceList.filter((it) => it.category === STATE.feedCat);

    if (!filtered.length) {
      listEl.innerHTML = `<div class="card"><p class="card-body" style="text-align:center;">该分类下暂无条目，可点击右上角一键实时抓取或切换“全部动态”。</p></div>`;
      return;
    }

    listEl.innerHTML = filtered.slice(0, 40).map((it) => `
      <article class="card">
        <div class="card-top-row">
          <span class="badge ${gradeBadgeClass(it.grade)}">${esc(it.grade_label || gradeShortText(it.grade))}</span>
          <span class="muted-xs" style="margin:0;">${esc(it.published_at || '最新')}</span>
        </div>
        <h3 class="card-title">${esc(it.title)}</h3>
        <p class="muted-xs" style="margin-bottom:6px;">
          ${esc(it.source)} · ${esc(it.topic_label || it.category_label)}
          ${it.is_live_browser ? ' · <strong style="color:var(--accent-ink);">实时直连</strong>' : ''}
        </p>
        <p class="card-body">${esc(it.summary)}</p>
        <div class="takeaway-box" style="margin-top:8px;font-size:0.78rem;">
          <strong>循证边界提醒：</strong>${esc(it.boundary_note)}
        </div>
        <div class="cite-list">
          <a class="cite-link" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">
            <span>直达权威原始出处核验${it.cited_by ? `（被引 ${it.cited_by} 次）` : ''}</span>
            <span class="cite-code">${esc(it.citation_id)} ↗</span>
          </a>
        </div>
      </article>
    `).join('');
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
  // 7. GLOBAL MULTI-HOP SEARCH (Radar Tab)
  // =========================================================================
  function runGlobalSearch(rawQuery) {
    const wrap = $('#global-search-results');
    const clearBtn = $('#btn-clear-search');
    const q = String(rawQuery || '').trim();
    if (clearBtn) clearBtn.hidden = !q;
    if (!wrap || !STATE.kg) return;
    if (!q) {
      wrap.hidden = true;
      wrap.innerHTML = '';
      return;
    }

    const low = q.toLowerCase();
    const hits = [];

    STATE.kg.actives.forEach((a) => {
      const prodsText = (a.representative_products || []).map((p) => `${p.brand} ${p.product}`).join(' ');
      if (`${a.cn_name} ${a.inci} ${(a.aliases || []).join(' ')} ${a.category} ${a.basic} ${prodsText}`.toLowerCase().includes(low)) {
        const repShort = (a.representative_products || []).slice(0, 2).map((p) => {
          const firstPart = p.brand.split('/')[0].trim();
          const cnOnly = firstPart.match(/[\u4e00-\u9fa5]{2,}/);
          return cnOnly ? cnOnly[0] : firstPart.split('（')[0].trim();
        }).join(' / ');
        hits.push({
          kind: '分子专论',
          title: a.cn_name,
          sub: `${a.inci}${repShort ? ` · 涉及 ${repShort} 等` : ''}`,
          ref: `active:${a.id}`,
          badge: gradeBadgeClass(a.grade),
        });
      }
    });
    STATE.kg.dossiers.forEach((d) => {
      if (`${d.brand} ${d.name} ${d.category} ${d.ingredients.join(' ')}`.toLowerCase().includes(low)) {
        hits.push({ kind: '四卡档案', title: `${d.brand} · ${d.name}`, sub: d.spine.market, ref: `dossier:${d.id}`, badge: 'badge-b' });
      }
    });
    STATE.kg.technologies.forEach((t) => {
      if (`${t.name} ${t.developer} ${t.basic} ${t.key_metrics}`.toLowerCase().includes(low)) {
        hits.push({ kind: '递送技术', title: t.name, sub: t.category, ref: `tech:${t.id}`, badge: 'badge-c' });
      }
    });
    STATE.kg.foundations.forEach((f) => {
      if (`${f.title} ${f.subtitle} ${f.basic.lead}`.toLowerCase().includes(low)) {
        hits.push({ kind: '经典基石', title: f.title, sub: f.module, ref: `foundation:${f.id}`, badge: 'badge-reg' });
      }
    });

    wrap.hidden = false;
    if (!hits.length) {
      wrap.innerHTML = `
        <div style="padding:8px 4px;">
          <p class="muted-xs" style="margin:0 0 8px;">本地核心图谱未直接命中「${esc(q)}」，可直接一键向全球医学库实时深搜：</p>
          <button type="button" class="btn-primary" id="btn-jump-live-search" style="min-height:36px;font-size:0.8rem;">去 Europe PMC &amp; ClinicalTrials 实时搜「${esc(q)}」</button>
        </div>
      `;
      const jumpBtn = $('#btn-jump-live-search', wrap);
      if (jumpBtn) {
        jumpBtn.addEventListener('click', () => {
          switchTab('feed');
          const inp = $('#live-science-input');
          if (inp) inp.value = q;
          executeLiveScienceSearch(q);
        });
      }
      return;
    }

    wrap.innerHTML = hits.slice(0, 8).map((h) => `
      <button type="button" class="search-hit" data-open-entity="${esc(h.ref)}">
        <div style="min-width:0;">
          <div style="font-size:0.85rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(h.title)}</div>
          <div class="muted-xs" style="margin:0;">${esc(h.sub)}</div>
        </div>
        <span class="badge ${h.badge}">${esc(h.kind)}</span>
      </button>
    `).join('');
  }

  // =========================================================================
  // 8. APPLE-STYLE DRAG-TO-DISMISS DETAIL BOTTOM SHEET
  // =========================================================================
  function openSheet(kicker, title, htmlContent, contextObj = null) {
    const backdrop = $('#sheet-backdrop');
    const dialog = $('#sheet-dialog');
    if (!backdrop || !dialog) return;

    STATE.openSheetContext = contextObj;
    $('#sheet-kicker').textContent = kicker;
    $('#sheet-title').textContent = title;
    $('#sheet-body').innerHTML = htmlContent;
    $('#sheet-body').scrollTop = 0;

    dialog.style.transform = '';
    backdrop.hidden = false;
    backdrop.setAttribute('aria-hidden', 'false');
    document.body.classList.add('sheet-open');

    requestAnimationFrame(() => {
      backdrop.classList.add('visible');
    });
  }

  function closeSheet() {
    const backdrop = $('#sheet-backdrop');
    const dialog = $('#sheet-dialog');
    if (!backdrop || backdrop.hidden) return;

    STATE.openSheetContext = null;
    backdrop.classList.remove('visible');
    dialog.style.transform = '';
    document.body.classList.remove('sheet-open');

    setTimeout(() => {
      if (!backdrop.classList.contains('visible')) {
        backdrop.hidden = true;
        backdrop.setAttribute('aria-hidden', 'true');
      }
    }, 320);
  }

  function reopenSheetInPlace() {
    const ctx = STATE.openSheetContext;
    if (!ctx) return;
    if (ctx.type === 'entity') openEntitySheet(ctx.ref);
  }

  function initSheetGestures() {
    const zone = $('#sheet-drag-zone');
    const dialog = $('#sheet-dialog');
    if (!zone || !dialog) return;

    let startY = 0;
    let currentY = 0;
    let dragging = false;

    const onStart = (y) => {
      dragging = true;
      startY = y;
      currentY = 0;
      dialog.classList.add('dragging');
    };
    const onMove = (y) => {
      if (!dragging) return;
      const dy = y - startY;
      // 1:1 follow downward, damped elastic resistance upward
      currentY = dy > 0 ? dy : dy * 0.16;
      dialog.style.transform = `translate3d(0, ${currentY}px, 0)`;
    };
    const onEnd = () => {
      if (!dragging) return;
      dragging = false;
      dialog.classList.remove('dragging');
      if (currentY > 105) {
        closeSheet();
      } else {
        dialog.style.transform = '';
      }
    };

    zone.addEventListener('touchstart', (e) => onStart(e.touches[0].clientY), { passive: true });
    zone.addEventListener('touchmove', (e) => onMove(e.touches[0].clientY), { passive: true });
    zone.addEventListener('touchend', onEnd);

    zone.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      zone.setPointerCapture(e.pointerId);
      onStart(e.clientY);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      onMove(e.clientY);
    });
    zone.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch') return;
      onEnd();
    });
  }

  function openEntitySheet(ref) {
    if (!STATE.kg || !ref) return;
    const [kind, id] = ref.split(':');

    if (kind === 'active') {
      const a = STATE.kg.actives.find((x) => x.id === id);
      if (!a) return;
      const linkedDossiers = STATE.kg.dossiers.filter((d) => (d.engineering.linked_actives || []).includes(a.id));
      const fg = a.formula_ratio_guide;
      const reps = a.representative_products || [];
      const ug = a.usage_guide;
      const html = `
        <div class="card-top-row" style="margin-bottom:10px;">
          <span class="badge ${gradeBadgeClass(a.grade)}">${esc(a.grade_label)}</span>
          <span class="badge badge-neutral">MW ${a.mw_da} Da · CAS ${esc(a.cas)}</span>
        </div>
        <p class="muted-xs" style="margin-bottom:10px;">PCPC INCI: <strong>${esc(a.inci)}</strong> · 常见起效区间：${esc(a.typical_conc)}</p>

        <div class="four-card-block">
          <div class="four-card-num" style="margin-bottom:5px;">${STATE.level === 'basic' ? '通俗基础版机理' : '硬核进阶版药理与构效机制'}</div>
          <p class="card-body dual-text">${esc(STATE.level === 'basic' ? a.basic : a.advanced)}</p>
        </div>

        ${(fg || reps.length) ? `
        <div class="four-card-block">
          <div class="four-card-head">
            <span class="four-card-num">涉及化妆品牌、代表产品与配方比例</span>
            <span class="badge badge-a">收录 ${reps.length} 款代表品</span>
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
        ` : ''}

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

        <div class="four-card-block">
          <div class="four-card-num" style="margin-bottom:6px;">四大市场独立法规状态（非单一打分）</div>
          <ul class="sci-list" style="margin-top:0;">
            <li><strong>中国 CN：</strong>${esc(a.reg.CN)}</li>
            <li><strong>欧盟 EU：</strong>${esc(a.reg.EU)}</li>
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
      `;
      openSheet('规范活性分子专论 · Canonical Active', a.cn_name, html, { type: 'entity', ref });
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
      openSheet('底层递送与工艺工程 · Technology', t.name, html, { type: 'entity', ref });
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
      openSheet(fd.module, fd.title, html, { type: 'entity', ref });
      return;
    }

    if (kind === 'dossier') {
      const d = STATE.kg.dossiers.find((x) => x.id === id);
      if (!d) return;
      const localNote = STATE.sensoryJournal[d.id] || { ...d.rheology_baseline, savedAt: null };

      const html = `
        <div class="dossier-spine-box">
          <strong>物理包装版本脊柱（Pack Versioning Spine）：</strong><br>
          市场版本：${esc(d.spine.market)}｜档案版本：${esc(d.dossier_version)}<br>
          备案/合规说明：${esc(d.spine.reg_no)}<br>
          版本锚点：${esc(d.spine.gtin_note)}
        </div>

        <!-- CARD 1: COMPLIANCE INCI & BOUNDARY -->
        <section class="four-card-block">
          <div class="four-card-head">
            <span class="four-card-num">第一卡 · 合规配料与浓度分界线</span>
            <span class="badge badge-c">${esc(d.concentration_boundary.rule.split('（')[0])}</span>
          </div>
          <p class="muted-xs" style="margin-bottom:8px;">${esc(d.concentration_boundary.note)}</p>
          <div class="inci-flow">
            ${d.ingredients.map((ing, idx) => {
              if (ing.startsWith('---')) {
                return `<div class="boundary-divider">▼ 中国法规 0.1% 其他微量成分强制分界线（以下排序无浓度高低含义）▼</div>`;
              }
              const divider = (!d.ingredients.some((x) => x.startsWith('---')) && idx === d.concentration_boundary.anchor_index)
                ? `<div class="boundary-divider">▼ ~1% 浓度经验推算锚点 ▼</div>`
                : '';
              return `${divider}<span class="inci-chip">${esc(ing)}</span>`;
            }).join('')}
          </div>
          <div class="btn-row">
            <button type="button" class="btn-secondary" id="btn-send-dossier-to-inci" style="min-height:34px;font-size:0.78rem;">送入 6 规则 INCI 解析器深度透视 ↗</button>
          </div>
        </section>

        <!-- CARD 2: FORMULATION ENGINEERING & TECH LINKS -->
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
        </section>

        <!-- CARD 3: LEGAL EFFICACY EVIDENCE & SCENARIO EXPOSURE RISKS -->
        <section class="four-card-block">
          <div class="four-card-head">
            <span class="four-card-num">第三卡 · 法定功效证据与多维场景风险</span>
            <span class="badge ${gradeBadgeClass(d.evidence_risk.clinical_grade)}">${esc(gradeShortText(d.evidence_risk.clinical_grade))}</span>
          </div>
          <p class="card-body" style="margin-bottom:6px;"><strong>NMPA 法定功效层级：</strong>${esc(d.evidence_risk.nmpa_tier)}</p>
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

        <!-- CARD 4: PHYSICALLY ISOLATED RHEOLOGY BASELINE & LOCAL PERSONAL JOURNAL -->
        <section class="four-card-block" style="border-style:dashed;">
          <div class="four-card-head">
            <span class="four-card-num">第四卡 · 物理隔离流变基线 &amp; 个人实测手账</span>
            <span class="badge badge-neutral">绝不干扰科学定级</span>
          </div>
          <p class="muted-xs" style="margin-bottom:10px;">
            本平台坚持<strong>零伪造网友评分</strong>。下方基线基于溶剂/乳化体系客观推演（${esc(d.rheology_baseline.note)}）；您可拖动滑块记录仅存于本机 iPhone 的个人真实肤感。
          </p>

          ${renderSensorySliderRow('texture', '质地轻薄度', '极稀水感', '丰润厚霜', d.rheology_baseline.texture, localNote.texture)}
          ${renderSensorySliderRow('finish', '成膜光泽感', '哑光干爽', '油润光泽', d.rheology_baseline.finish, localNote.finish)}
          ${renderSensorySliderRow('absorption', '吸收速度', '偏慢微黏', '瞬吸清爽', d.rheology_baseline.absorption, localNote.absorption)}
          ${renderSensorySliderRow('pilling_risk', '叠搭搓泥感', '极难搓泥', '较易搓泥', d.rheology_baseline.pilling_risk, localNote.pilling_risk)}
          ${renderSensorySliderRow('scent', '气味存在感', '几乎无味', '气味明显', d.rheology_baseline.scent, localNote.scent)}

          <div class="btn-row" style="margin-top:10px;">
            <button type="button" class="btn-primary" id="btn-save-sensory" style="min-height:36px;font-size:0.8rem;">保存至本机个人手账</button>
            ${STATE.sensoryJournal[d.id] ? '<button type="button" class="btn-secondary" id="btn-reset-sensory" style="min-height:36px;font-size:0.8rem;">恢复流变基线</button>' : ''}
          </div>
        </section>

        <div class="muted-xs" style="padding:4px 2px;">
          <strong>品牌方辩驳与更正权（Right of Reply）：</strong>如发现包装改版、批次配料更新或法定功效摘要变动，欢迎凭官方备案/法定凭证通过 GitHub Issue 通道提交修订，经核查后公开追加带时间戳的修订日志。
        </div>
      `;

      openSheet(`${d.brand} · 四卡分离循证档案`, d.name, html, { type: 'entity', ref });

      // Bind sheet-specific interactions
      const sendBtn = $('#btn-send-dossier-to-inci');
      if (sendBtn) {
        sendBtn.addEventListener('click', () => {
          const text = d.ingredients.filter((x) => !x.startsWith('---')).join(', ');
          STATE.inciInput = d.ingredients.join('\n').replace(/--- 中国法规 0\.1% 其他微量成分分界线 ---/, '其他微量成分：');
          STATE.inciResult = window.DermaINCI.analyzeINCI(STATE.inciInput);
          closeSheet();
          STATE.toolsSub = 'inci';
          switchTab('tools');
          renderToolsStage();
          showToast('已将该单品全成分送入 6 规则 INCI 解析器');
        });
      }

      const saveBtn = $('#btn-save-sensory');
      if (saveBtn) {
        saveBtn.addEventListener('click', () => {
          const record = { savedAt: new Date().toLocaleDateString('zh-CN') };
          $$('.sensory-slider').forEach((sl) => { record[sl.dataset.metric] = Number(sl.value); });
          STATE.sensoryJournal[d.id] = record;
          saveJson(STORAGE_KEYS.journal, STATE.sensoryJournal);
          renderDossiersStage();
          showToast('已保存个人实测肤感手账（仅存于本机）');
          openEntitySheet(ref);
        });
      }

      const resetBtn = $('#btn-reset-sensory');
      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          const backup = STATE.sensoryJournal[d.id];
          delete STATE.sensoryJournal[d.id];
          saveJson(STORAGE_KEYS.journal, STATE.sensoryJournal);
          renderDossiersStage();
          openEntitySheet(ref);
          showToast('已恢复客观流变基线', {
            actionLabel: '撤销',
            onAction: () => {
              STATE.sensoryJournal[d.id] = backup;
              saveJson(STORAGE_KEYS.journal, STATE.sensoryJournal);
              renderDossiersStage();
            },
          });
        });
      }
    }
  }

  function renderSensorySliderRow(key, title, leftLbl, rightLbl, baselineVal, currentVal) {
    return `
      <div class="spectrum-row">
        <div class="spectrum-labels">
          <span><strong>${esc(title)}</strong>（${esc(leftLbl)}）</span>
          <span>基线 ${baselineVal} · 当前 <strong id="val-${key}">${currentVal}</strong>（${esc(rightLbl)}）</span>
        </div>
        <input type="range" class="sensory-slider" min="0" max="100" value="${currentVal}" data-metric="${key}" oninput="document.getElementById('val-${key}').textContent=this.value">
      </div>
    `;
  }

  // =========================================================================
  // 9. PROVENANCE AUDIT SHEET & SETTINGS / COMPLIANCE SHEET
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
    openSheet('透明可查证治理底座', '全球公开数据源溯源审计', html);
  }

  function openSettingsSheet() {
    const savedPat = localStorage.getItem(STORAGE_KEYS.pat) || '';
    const journalCount = Object.keys(STATE.sensoryJournal).length;
    const html = `
      <div class="four-card-block">
        <div class="four-card-num" style="margin-bottom:6px;">添加到 iPhone 主屏幕（获得原生 App 体验）</div>
        <ol class="sci-list" style="margin-top:0;">
          <li>使用苹果手机 <strong>Safari 浏览器</strong> 打开本页网址；</li>
          <li>轻点底部菜单栏中间的 <strong>「分享」按钮（方框带向上箭头）</strong>；</li>
          <li>下滑选择 <strong>「添加到主屏幕」</strong>，即可获得独立图标、灵动岛全屏适配与 0ms 离线秒开体验。</li>
        </ol>
      </div>

      <div class="four-card-block">
        <div class="four-card-num" style="margin-bottom:6px;">可选引擎三：远程一键唤醒 GitHub Actions 云端重抓</div>
        <p class="muted-xs" style="margin-bottom:8px;">
          日常点右上角刷新已自动从手机直连 Europe PMC &amp; ClinicalTrials 实时拉取；如需立刻触发 GitHub 云端全量深抓（含专业媒体与监管汇总），可填入仅存于本机的 Fine-Grained PAT（仅需 <code>actions:write</code> 权限）。
        </p>
        <input type="password" class="text-input" id="pat-input" style="padding:9px 12px;" value="${esc(savedPat)}" placeholder="github_pat_...（仅保存在当前 iPhone 本地）">
        <div class="btn-row">
          <button type="button" class="btn-primary" id="btn-trigger-actions">保存并唤醒云端抓取</button>
          ${savedPat ? '<button type="button" class="btn-danger-ghost" id="btn-clear-pat">清除本地 Token</button>' : ''}
        </div>
      </div>

      <div class="four-card-block">
        <div class="four-card-num" style="margin-bottom:6px;">本机个人肤感手账数据管理（共 ${journalCount} 条）</div>
        <div class="btn-row" style="margin-top:4px;">
          <button type="button" class="btn-secondary" id="btn-export-journal">导出手账 JSON 备份</button>
          <button type="button" class="btn-danger-ghost" id="btn-wipe-journal">清空全部本地手账</button>
        </div>
      </div>

      <div class="four-card-block">
        <div class="four-card-num" style="margin-bottom:6px;">六道 2025–2026 法规防弹与科学治理章程</div>
        <ul class="sci-list" style="margin-top:0;">
          ${(STATE.kg?.meta?.governance_principles || []).map((g) => `<li>${esc(g)}</li>`).join('')}
        </ul>
      </div>
    `;
    openSheet('偏好、离线备份与合规治理', '循证美研 · 系统设置', html);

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
      });
    }

    const clearPatBtn = $('#btn-clear-pat');
    if (clearPatBtn) {
      clearPatBtn.addEventListener('click', () => {
        if (!STATE.clearPatArmed) {
          STATE.clearPatArmed = true;
          clearPatBtn.textContent = '再点一次确认清除';
          return;
        }
        localStorage.removeItem(STORAGE_KEYS.pat);
        showToast('已清除本地保存的 GitHub Token');
        openSettingsSheet();
      });
    }

    const exportBtn = $('#btn-export-journal');
    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        const blob = new Blob([JSON.stringify(STATE.sensoryJournal, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `derma-evidence-journal-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('已导出个人手账 JSON 备份');
      });
    }

    const wipeBtn = $('#btn-wipe-journal');
    if (wipeBtn) {
      wipeBtn.addEventListener('click', () => {
        if (!Object.keys(STATE.sensoryJournal).length) {
          showToast('当前本地手账为空');
          return;
        }
        if (!STATE.clearJournalArmed) {
          STATE.clearJournalArmed = true;
          wipeBtn.textContent = '再点一次确认清空';
          return;
        }
        STATE.sensoryJournal = {};
        saveJson(STORAGE_KEYS.journal, {});
        renderDossiersStage();
        showToast('已清空全部本地个人肤感手账');
        openSettingsSheet();
      });
    }
  }

  // =========================================================================
  // 10. ON-DEMAND GLOBAL BIOMEDICAL LIVE SEARCH (Feed Tab)
  // =========================================================================
  async function executeLiveScienceSearch(query) {
    const statusEl = $('#live-search-status');
    const btn = $('#btn-live-science-go');
    const clean = String(query || '').trim();
    if (!clean) {
      STATE.liveSearchResults = null;
      if (statusEl) statusEl.hidden = true;
      renderFeed();
      return;
    }

    if (btn) { btn.disabled = true; btn.textContent = '直连中…'; }
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.innerHTML = `<p class="muted-xs" style="margin-top:8px;">正在从手机浏览器直连 Europe PMC &amp; ClinicalTrials.gov 检索「${esc(clean)}」…</p>`;
    }

    const res = await window.DermaLiveAPI.fetchLiveGlobalScience(clean);
    if (btn) { btn.disabled = false; btn.textContent = '实时检索'; }

    if (res.ok && res.items.length) {
      STATE.liveSearchResults = res;
      if (statusEl) {
        statusEl.innerHTML = `
          <div class="card-top-row" style="margin-top:9px;margin-bottom:0;">
            <span class="muted-xs" style="margin:0;">已直连 ${esc(res.sources.join(' + '))} 命中 <strong>${res.items.length}</strong> 条（映射学术检索词：<code>${esc(res.mappedQuery)}</code>）</span>
            <button type="button" class="qtag" id="btn-exit-live-search">返回全部实时流</button>
          </div>
        `;
        const exitBtn = $('#btn-exit-live-search', statusEl);
        if (exitBtn) {
          exitBtn.addEventListener('click', () => {
            STATE.liveSearchResults = null;
            const inp = $('#live-science-input');
            if (inp) inp.value = '';
            statusEl.hidden = true;
            renderFeed();
          });
        }
      }
      renderFeed();
    } else {
      if (statusEl) {
        statusEl.innerHTML = `<p class="muted-xs" style="margin-top:8px;color:var(--grade-warn-ink);">暂未检索到对应英文文献或当前网络受限，请尝试更换更通用的成分名（如 retinol / ceramide / sunscreen）。</p>`;
      }
    }
  }

  // =========================================================================
  // 11. EVENT DELEGATION & BINDINGS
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
          showToast(btn.dataset.level === 'basic' ? '已切至「通俗基础版」· 结论直给' : '已切至「硬核进阶版」· 展开机理与文献参数');
        }
      });
    });

    // Sub-segmented controls (Science / Dossiers / Tools)
    bindSubSeg('#science-sub-seg', '#science-sub-thumb', (val) => {
      STATE.scienceSub = val;
      triggerSwap('#science-stage');
      renderScienceStage();
    });
    bindSubSeg('#dossiers-sub-seg', '#dossiers-sub-thumb', (val) => {
      STATE.dossiersSub = val;
      triggerSwap('#dossiers-stage');
      renderDossiersStage();
    });
    bindSubSeg('#tools-sub-seg', '#tools-sub-thumb', (val) => {
      STATE.toolsSub = val;
      triggerSwap('#tools-stage');
      renderToolsStage();
    });

    // Top Actions
    $('#btn-live-refresh')?.addEventListener('click', handleOneTapRefresh);
    $('#btn-provenance')?.addEventListener('click', openProvenanceSheet);
    $('#btn-settings')?.addEventListener('click', openSettingsSheet);
    $('#btn-theme')?.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
    });

    // Global Search
    const gSearch = $('#global-search-input');
    gSearch?.addEventListener('input', (e) => runGlobalSearch(e.target.value));
    $('#btn-clear-search')?.addEventListener('click', () => {
      if (gSearch) { gSearch.value = ''; gSearch.focus(); }
      runGlobalSearch('');
    });
    $$('#quick-search-tags .qtag').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (gSearch) gSearch.value = btn.dataset.query;
        runGlobalSearch(btn.dataset.query);
      });
    });

    // Feed Category Filter Pills
    $$('#feed-cat-filters .chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        STATE.feedCat = btn.dataset.cat;
        $$('#feed-cat-filters .chip').forEach((c) => c.classList.toggle('active', c === btn));
        renderFeed();
      });
    });

    // Feed Live Biomedical Search Form
    $('#live-science-search-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      executeLiveScienceSearch($('#live-science-input')?.value || '');
    });

    // Bottom Sheet Close
    $('#btn-sheet-close')?.addEventListener('click', closeSheet);
    $('#sheet-backdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'sheet-backdrop') closeSheet();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeSheet();
    });

    // Global Event Delegation for Accordions, Entity Cross-Links & KPI Jumps
    document.addEventListener('click', (e) => {
      const accBtn = e.target.closest('.acc-trigger');
      if (accBtn) {
        const item = accBtn.closest('.acc-item');
        if (item) {
          const isOpen = item.classList.toggle('open');
          accBtn.setAttribute('aria-expanded', String(isOpen));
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
        }
        switchTab(tab);
      }
    });
  }

  function bindSubSeg(segSel, thumbSel, onChange) {
    const seg = $(segSel);
    if (!seg) return;
    $$('.seg-btn', seg).forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.classList.contains('active')) return;
        $$('.seg-btn', seg).forEach((b) => {
          const on = b === btn;
          b.classList.toggle('active', on);
          b.setAttribute('aria-selected', String(on));
        });
        positionSegThumb(segSel, thumbSel, btn);
        onChange(btn.dataset.sub);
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

  function triggerSwap(stageSel) {
    const el = $(stageSel);
    if (!el) return;
    el.classList.remove('fade-swap');
    void el.offsetWidth;
    el.classList.add('fade-swap');
  }

  document.addEventListener('DOMContentLoaded', init);
})();

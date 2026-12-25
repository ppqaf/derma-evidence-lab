/* ==========================================================================
   DermaEvidence — Cross-Bottle Biochemical Conflict & Viscosity Scheduler
   Implements:
     - Evidence-based pairwise compatibility checking (Conflicts, Cautions, Synergies, Myth-Busters)
     - Automatic AM / PM & Alternating-Night routine scheduling
     - Viscosity layering order (1 Watery -> 6 UV Film)
   ========================================================================== */

(function (global) {
  'use strict';

  // Selectable routine building blocks (combinable with built-in dossiers or standalone actives)
  const ROUTINE_CATALOG = [
    { id: 'rt-laa', name: '原型左旋维 C 精华 (CEF 路线)', actives: ['act-laa', 'act-ferulic'], viscosity: 2, viscLabel: '水感低pH精华', preferredTime: 'AM', note: '日间抗氧化首推，搭配防晒增效' },
    { id: 'rt-nia', name: '烟酰胺控油提亮精华 (2%–5%)', actives: ['act-niacinamide'], viscosity: 2, viscLabel: '清爽水感精华', preferredTime: 'BOTH', note: '早晚皆宜，与水杨酸可安心同用' },
    { id: 'rt-ghkcu', name: '蓝铜胜肽修护精华 (GHK-Cu)', actives: ['act-ghkcu'], viscosity: 2, viscLabel: '清透水基精华', preferredTime: 'AM', note: '忌直接叠加低 pH 原型 VC 与强酸' },
    { id: 'rt-rcollagen', name: '重组胶原/依克多因修护次抛', actives: ['act-rcollagen', 'act-ectoin'], viscosity: 2, viscLabel: '极简水感次抛', preferredTime: 'BOTH', note: '极高兼容，屏障维稳打底' },
    { id: 'rt-bha', name: '水杨酸疏通精华/棉片 (BHA ≤2%)', actives: ['act-salicylic'], viscosity: 1, viscLabel: '极稀水状酸类', preferredTime: 'PM', note: '油痘黑头疏通，忌同夜叠加高浓度 A 醇' },
    { id: 'rt-aha', name: '果酸焕肤精华 (乙醇酸 AHA)', actives: ['act-glycolic'], viscosity: 2, viscLabel: '低pH水感酸类', preferredTime: 'PM', note: '具光敏晒伤提醒，宜晚间使用并次日严防晒' },
    { id: 'rt-azelaic', name: '壬二酸淡印褪红凝乳', actives: ['act-azelaic'], viscosity: 4, viscLabel: '微粉乳霜质地', preferredTime: 'PM', note: '红黑痘印/玫瑰痤疮辅助，易搓泥建议精简步骤' },
    { id: 'rt-retinol', name: '视黄醇 / 双 A 抗老精华 (含环肽)', actives: ['act-retinol', 'act-hpr', 'act-argireline'], viscosity: 3, viscLabel: '轻乳液抗老精华', preferredTime: 'PM', note: '晚间黄金抗老，孕期回避，推荐神经酰胺缓冲' },
    { id: 'rt-proxylane', name: '玻色因 / 信号肽紧致精华', actives: ['act-proxylane', 'act-matrixyl'], viscosity: 3, viscLabel: '凝露/微乳精华', preferredTime: 'BOTH', note: '温和无光敏，早晚百搭' },
    { id: 'rt-ceramide', name: '神经酰胺三重脂质修护乳/霜', actives: ['act-ceramide'], viscosity: 5, viscLabel: '液晶封闭保湿乳霜', preferredTime: 'BOTH', note: '锁水补墙，A醇/刷酸最佳缓冲气囊' },
    { id: 'rt-uv', name: '广谱高倍防晒乳 (Tinosorb S / 麦色滤 400)', actives: ['act-tinosorb-s', 'act-mexoryl400'], viscosity: 6, viscLabel: '日间终极成膜防晒层', preferredTime: 'AM', note: '日间最后一步，足量成膜后再上底妆' },
  ];

  function evaluateRoutine(selectedIds, kgRules) {
    const selected = ROUTINE_CATALOG.filter((item) => selectedIds.includes(item.id));
    const activeSet = new Set();
    selected.forEach((it) => it.actives.forEach((a) => activeSet.add(a)));

    const conflicts = [];
    const cautions = [];
    const synergies = [];
    const mythBusters = [];

    // Check against single-source-of-truth compatibility_rules from knowledge_graph.json
    (kgRules || []).forEach((rule) => {
      const [a1, a2] = rule.pair || [];
      // Treat act-glycolic / act-salicylic flexibly for GHK-Cu acid rule
      const hasA1 = activeSet.has(a1) || (a1 === 'act-retinol' && activeSet.has('act-hpr'));
      const hasA2 = activeSet.has(a2) || (a1 === 'act-ghkcu' && a2 === 'act-glycolic' && activeSet.has('act-salicylic'));
      if (hasA1 && hasA2) {
        if (rule.severity === 'conflict') conflicts.push(rule);
        else if (rule.severity === 'caution') cautions.push(rule);
        else if (rule.severity === 'synergy') synergies.push(rule);
        else if (rule.severity === 'myth_busted') mythBusters.push(rule);
      }
    });

    // Extra dynamic safety checks
    const hasAha = activeSet.has('act-glycolic');
    const hasBha = activeSet.has('act-salicylic');
    if (hasAha && hasBha) {
      cautions.push({
        id: 'dyn-aha-bha',
        pair_labels: ['乙醇酸 (AHA)', '水杨酸 (BHA)'],
        severity: 'caution',
        verdict: '不建议全脸同夜双酸暴刷',
        reason_basic: '水溶果酸与脂溶水杨酸同时叠加剥脱力度极强，极易损伤角质层引起泛红刺痛。建议分区使用（T区水杨酸、两颊避开）或隔周交替。',
        reason_advanced: '双重角质松解叠加显著加速 TEWL 上升并降低表皮脂质完整性，仅耐受极高皮脂分泌区可审慎评估。',
      });
    }

    const hasUv = selected.some((s) => s.id === 'rt-uv');
    const needsUvReminder = (activeSet.has('act-retinol') || activeSet.has('act-glycolic') || activeSet.has('act-hpr')) && !hasUv;

    // Auto-schedule into AM, PM Night A, and optional PM Night B (when acid + retinoid or GHK-Cu conflict)
    const amList = [];
    const pmNightA = [];
    const pmNightB = [];

    const hasAcid = hasAha || hasBha;
    const hasRetinoid = activeSet.has('act-retinol') || activeSet.has('act-hpr');
    const hasLaa = activeSet.has('act-laa');
    const hasGhk = activeSet.has('act-ghkcu');

    selected.forEach((item) => {
      if (item.id === 'rt-uv') {
        amList.push({ ...item, scheduleNote: '日间护肤最后一步，待前序吸收 1–2 分钟后足量均匀成膜' });
        return;
      }
      if (item.id === 'rt-laa') {
        amList.push({ ...item, scheduleNote: '洁面后首选第 1 步（确保低 pH 渗透），与防晒协同光防护' });
        return;
      }
      if (item.id === 'rt-ghkcu') {
        if (hasLaa) {
          // Move GHK-Cu away from AM L-AA; put on calm Night B if acids/retinoid exist, else PM
          pmNightB.push({ ...item, scheduleNote: '系统已自动将其与日间原型 VC 及晚间酸类分流，独享修护夜' });
        } else {
          amList.push({ ...item, scheduleNote: '日间温和抗氧化与修护信号，与晚间酸/维 A 天然隔离' });
        }
        return;
      }
      if (item.id === 'rt-retinol') {
        pmNightA.push({ ...item, scheduleNote: '晚间抗老主打（如初用请采用“先薄乳→A醇→再面霜”缓冲法）' });
        return;
      }
      if (item.id === 'rt-aha' || item.id === 'rt-bha') {
        if (hasRetinoid) {
          pmNightB.push({ ...item, scheduleNote: '系统已自动与维 A 醇分拆至「隔夜交替」，避免屏障过载' });
        } else {
          pmNightA.push({ ...item, scheduleNote: '晚间疏通代谢（一周 2–3 次即可，次日严格防晒）' });
        }
        return;
      }
      if (item.preferredTime === 'AM') {
        amList.push({ ...item, scheduleNote: item.note });
      } else if (item.preferredTime === 'PM') {
        pmNightA.push({ ...item, scheduleNote: item.note });
        if (hasAcid && hasRetinoid) pmNightB.push({ ...item, scheduleNote: item.note });
      } else {
        // BOTH: goes to AM and PM
        amList.push({ ...item, scheduleNote: item.note });
        pmNightA.push({ ...item, scheduleNote: item.note });
        if (pmNightB.length > 0 || (hasAcid && hasRetinoid) || (hasLaa && hasGhk)) {
          pmNightB.push({ ...item, scheduleNote: item.note });
        }
      }
    });

    // Ensure PM Night B also gets ceramide/repair base if Night B exists and user selected them
    const useAlternatingPm = pmNightB.length > 0 && (
      (hasAcid && hasRetinoid) || (hasLaa && hasGhk)
    );

    const sortByViscosity = (arr) => arr.slice().sort((a, b) => a.viscosity - b.viscosity);

    // Deduplicate pmNightB if built incrementally
    const dedup = (arr) => {
      const seen = new Set();
      return arr.filter((x) => {
        if (seen.has(x.id)) return false;
        seen.add(x.id);
        return true;
      });
    };

    const finalAm = sortByViscosity(dedup(amList));
    const finalPmA = sortByViscosity(dedup(pmNightA));
    const finalPmB = useAlternatingPm ? sortByViscosity(dedup(pmNightB)) : [];

    // Overall calm judgment
    let statusLevel = 'optimal';
    let statusTitle = '配伍科学合理，可直接按流变黏度顺序执行';
    if (conflicts.length > 0) {
      statusLevel = 'conflict';
      statusTitle = `检出 ${conflicts.length} 项生化配伍冲突 — 系统已为您自动分流排程`;
    } else if (cautions.length > 0) {
      statusLevel = 'caution';
      statusTitle = `检出 ${cautions.length} 项屏障叠加警示 — 已为您拆分为隔夜交替排程`;
    } else if (needsUvReminder) {
      statusLevel = 'caution';
      statusTitle = '含光敏/促更新活性物，建议补选日间广谱防晒';
    }

    return {
      selectedCount: selected.length,
      statusLevel,
      statusTitle,
      needsUvReminder,
      conflicts,
      cautions,
      synergies,
      mythBusters,
      schedules: {
        am: finalAm,
        pmA: finalPmA,
        pmB: finalPmB,
        useAlternatingPm,
      },
    };
  }

  global.DermaRoutine = {
    ROUTINE_CATALOG,
    evaluateRoutine,
  };
})(window);

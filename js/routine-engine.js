/* ==========================================================================
   DermaEvidence — Cross-Domain Clinical Decision & Custom-Bottle Engine
   Inspired by Epocrates / UpToDate Lexidrug + Apple Health Personal Context:
     1. Unified "My Skin Context" clinical judgment across all 5 tabs
     2. Seamless Custom Bottle conversion from 4-Card Dossiers & INCI Parser
     3. Pairwise biochemical conflict detection + automatic AM / PM / Night A-B
        scheduling ordered by rheology viscosity (L1 Watery -> L6 UV Film)
   ========================================================================== */

(function (global) {
  'use strict';

  const SKIN_CONTEXTS = [
    {
      id: 'sensitive',
      label: '敏肌 / 屏障受损',
      shortLabel: '敏肌屏障期',
      hint: '自动前置拦截高刺激酸类、低 pH 维 C、高酒精与 30+ 致敏精油，优先标出修护成分',
    },
    {
      id: 'pregnancy',
      label: '孕期 / 备孕',
      shortLabel: '孕期/备孕',
      hint: '自动标红维 A 家族（A醇/A醛/HPR）及高浓度驻留水杨酸，优先标出温和替代方案',
    },
    {
      id: 'oily_acne',
      label: '油痘 / 易闭口',
      shortLabel: '油痘控油',
      hint: '优先标出脂溶疏通/控油褪红成分，提示高封闭厚重霜体夏季薄涂',
    },
    {
      id: 'dry',
      label: '干皮 / 易拔干',
      shortLabel: '干皮锁水',
      hint: '优先标出液晶仿生脂质与锁水体系，提示高乙醇或纯水感精华需叠加封闭乳霜',
    },
    {
      id: 'peri_procedure',
      label: '轻医美围术期',
      shortLabel: '医美围术期',
      hint: '自动提示暂停所有维 A/刷酸/低 pH 猛药，明示破皮创面须用械字号无菌敷料与严格防晒',
    },
  ];

  // Built-in generic routine templates (combinable with real Dossier & INCI custom bottles)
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

  const RETINOID_IDS = new Set(['act-retinol', 'act-retinal', 'act-hpr']);
  const EXFOLIANT_IDS = new Set(['act-glycolic', 'act-salicylic', 'act-lactic-acid', 'act-mandelic-acid', 'act-lha']);
  const REPAIR_FRIENDLY_IDS = new Set([
    'act-ceramide', 'act-ectoin', 'act-rcollagen', 'act-ha', 'act-proxylane', 'act-txa',
    'act-panthenol', 'act-madecassoside', 'act-centella-asiatica-acid', 'act-bisabolol',
    'act-allantoin', 'act-squalane', 'act-colloidal-oatmeal', 'act-dipotassium-glycyrrhizate',
    'act-b-glucan', 'act-glyceryl-glucoside', 'act-glabridin', 'act-aa2g', 'act-pha',
  ]);
  const UV_IDS = new Set(['act-tinosorb-s', 'act-mexoryl400', 'act-zinc-oxide', 'act-titanium-dioxide', 'act-uvinul-a-plus']);
  const PREG_CAUTION_IDS = new Set(['act-salicylic', 'act-lha', 'act-alpha-arbutin', 'act-beta-arbutin', 'act-kojic-acid', 'act-bpo', 'act-4msk']);
  const SENSITIVE_CAUTION_IDS = new Set(['act-laa', 'act-glycolic', 'act-salicylic', 'act-lactic-acid', 'act-mandelic-acid', 'act-lha', 'act-retinol', 'act-retinal', 'act-bpo', 'act-kojic-acid', 'act-idebenone']);
  const RESORCINOL_IDS = new Set(['act-377', 'act-577']);
  const OILY_FRIENDLY_IDS = new Set(['act-salicylic', 'act-azelaic', 'act-niacinamide', 'act-bpo', 'act-lha', 'act-zinc-pca', 'act-mandelic-acid', 'act-pha', 'act-oct', 'act-olive-leaf']);
  const DRY_FRIENDLY_IDS = new Set(['act-ceramide', 'act-proxylane', 'act-ha', 'act-squalane', 'act-panthenol', 'act-urea', 'act-colloidal-oatmeal', 'act-b-glucan', 'act-glyceryl-glucoside', 'act-lactic-acid']);

  // =========================================================================
  // 1. UNIFIED SKIN CONTEXT JUDGMENT (Single Source of Truth Everywhere)
  // =========================================================================
  function evaluateActivesForContext(activeIds, skinContexts, extraFlags = {}) {
    if (!skinContexts || !skinContexts.length) return null;
    const set = new Set(activeIds || []);
    const ctx = new Set(skinContexts);

    const hasRetinoid = [...RETINOID_IDS].some((id) => set.has(id));
    const hasExfoliant = [...EXFOLIANT_IDS].some((id) => set.has(id));
    const hasLaa = set.has('act-laa');
    const hasResorcinol = [...RESORCINOL_IDS].some((id) => set.has(id));
    const hasBpo = set.has('act-bpo');
    const hasKojic = set.has('act-kojic-acid');
    const hasIdebenone = set.has('act-idebenone');
    const hasRepair = [...REPAIR_FRIENDLY_IDS].some((id) => set.has(id));
    const hasUv = [...UV_IDS].some((id) => set.has(id)) || Boolean(extraFlags.isUv);

    // Priority 1: Hard / High-Priority Contraindications (Avoid)
    if (ctx.has('pregnancy')) {
      if (hasRetinoid) {
        return {
          status: 'avoid',
          badge: '孕期建议暂避',
          reason: '含维 A 家族成分（视黄醇 / 视黄醛 / HPR），孕期及备孕人群谨慎起见建议全程回避，可改选补骨脂酚、玻色因或温和信号肽。',
        };
      }
      if ([...PREG_CAUTION_IDS].some((id) => set.has(id))) {
        const isArb = set.has('act-alpha-arbutin') || set.has('act-beta-arbutin');
        return {
          status: 'caution',
          badge: isArb ? '孕期保守慎用' : '孕期建议慎用',
          reason: isArb
            ? '熊果苷在极端低 pH/高温下存在微量水解氢醌的理论顾虑，孕期谨慎起见建议优先选用烟酰胺、传明酸、AA2G 或光甘草定替代。'
            : '含水杨酸类、曲酸、4MSK 或药用级 BPO，孕期建议避免大面积高频使用，局部用药须严格遵产科/皮肤科医嘱。',
        };
      }
    }

    if (ctx.has('peri_procedure')) {
      if (hasRetinoid || hasExfoliant || hasLaa || hasResorcinol || hasBpo || hasKojic || hasIdebenone) {
        return {
          status: 'avoid',
          badge: '围术期暂避',
          reason: '含维 A / 剥脱酸 / 低 pH 原型 VC / 强效美白或氧化祛痘剂，光电或微针围术期角质受损阶段建议完全暂停，待表皮完全闭合稳定后再评估。',
        };
      }
      if (extraFlags.hasAlcohol) {
        return {
          status: 'avoid',
          badge: '含高乙醇 · 围术期慎用',
          reason: '高排位变性乙醇在光电术后易引发刺痛与经皮失水加剧。',
        };
      }
    }

    // Priority 2: Barrier / Sensitivity Cautions
    if (ctx.has('sensitive')) {
      const hitSens = [...SENSITIVE_CAUTION_IDS].some((id) => set.has(id));
      if (hitSens || extraFlags.hasAlcohol || (extraFlags.allergenCount || 0) > 0) {
        const triggers = [];
        if (hasLaa) triggers.push('低 pH 原型维 C');
        if (hasExfoliant) triggers.push('剥脱酸类');
        if (set.has('act-retinol') || set.has('act-retinal')) triggers.push('传统维 A');
        if (hasBpo) triggers.push('强氧化过氧化苯甲酰');
        if (hasKojic) triggers.push('高活性曲酸');
        if (hasIdebenone) triggers.push('偶发致敏艾地苯醌');
        if (extraFlags.hasAlcohol) triggers.push('高排位变性乙醇');
        if ((extraFlags.allergenCount || 0) > 0) triggers.push(`${extraFlags.allergenCount} 项香精/精油致敏原`);
        return {
          status: 'caution',
          badge: '敏肌屏障期慎用',
          reason: `结合您的「敏肌/屏障受损」状态：检测到 ${triggers.join('、')}，建议屏障维稳后再低频局部试敏。`,
        };
      }
      if (hasResorcinol) {
        return {
          status: 'caution',
          badge: '敏肌先耳后试敏',
          reason: '间苯二酚类（377 / 577）在极敏肌中偶见接触致敏，建议先局部测试 3 天。',
        };
      }
    }

    if (ctx.has('oily_acne')) {
      if ((extraFlags.viscosity || 0) >= 5 && !hasUv && ![...OILY_FRIENDLY_IDS].some((id) => set.has(id))) {
        return {
          status: 'caution',
          badge: '油痘肌宜薄涂',
          reason: '油脂封闭度较高（黏度 L5），油痘肌在湿热季节建议减量薄涂或改用轻盈乳液。',
        };
      }
    }

    if (ctx.has('dry')) {
      if (extraFlags.hasAlcohol && !hasRepair) {
        return {
          status: 'caution',
          badge: '干皮留意拔干',
          reason: '高比例挥发乙醇体系在干皮上易带走表层水分，建议前序做好神经酰胺保湿打底。',
        };
      }
    }

    // Priority 3: Positive Contextual Match (Friendly)
    if (ctx.has('peri_procedure') && (hasRepair || hasUv) && !hasExfoliant && !hasRetinoid) {
      return {
        status: 'friendly',
        badge: '围术期修护适配',
        reason: '契合非破皮围术期舒缓保湿/严格光防护需求（注意：若有开放性渗液创面仍须优先遵医嘱使用械字号无菌医用敷料）。',
      };
    }
    if (ctx.has('pregnancy') && (set.has('act-bakuchiol') || set.has('act-azelaic') || set.has('act-matrixyl') || hasRepair || hasUv)) {
      return {
        status: 'friendly',
        badge: '孕期相对友好',
        reason: '不含维 A 禁忌结构，温和度与外用安全边际高（具体仍以个人产检医嘱为准）。',
      };
    }
    if (ctx.has('sensitive') && (hasRepair || set.has('act-zinc-oxide') || set.has('act-titanium-dioxide'))) {
      return {
        status: 'friendly',
        badge: '敏肌修护优选',
        reason: '契合角质层屏障修护与低敏维稳诉求，耐受度表现稳定。',
      };
    }
    if (ctx.has('oily_acne') && [...OILY_FRIENDLY_IDS].some((id) => set.has(id))) {
      return {
        status: 'friendly',
        badge: '油痘疏通适配',
        reason: '精准匹配油脂调控、毛孔疏通或红黑痘印淡化通路。',
      };
    }
    if (ctx.has('dry') && ([...DRY_FRIENDLY_IDS].some((id) => set.has(id)) || (extraFlags.viscosity || 0) >= 4)) {
      return {
        status: 'friendly',
        badge: '干皮锁水适配',
        reason: '有助于补充脂质或加强表层抓水锁水，缓解干燥紧绷。',
      };
    }

    return null;
  }

  function evaluateDossierForContext(dossier, skinContexts) {
    if (!dossier || !skinContexts || !skinContexts.length) return null;
    const ingBlob = (dossier.ingredients || []).slice(0, 5).join(' ').toLowerCase();
    const hasAlcohol = /alcohol denat|变性乙醇/.test(ingBlob);
    const isUv = dossier.engineering?.viscosity_level === 6 || /防晒/.test(dossier.category || '');
    return evaluateActivesForContext(dossier.engineering?.linked_actives || [], skinContexts, {
      hasAlcohol,
      isUv,
      viscosity: dossier.engineering?.viscosity_level || 3,
      allergenCount: 0,
    });
  }

  function evaluateInciForContext(inciResult, skinContexts) {
    if (!inciResult || !skinContexts || !skinContexts.length) return null;
    const activeIds = (inciResult.tokens || []).map((t) => t.activeId).filter(Boolean);
    const topTokens = (inciResult.tokens || []).slice(0, 6);
    const hasAlcohol = topTokens.some((t) => t.matchedId === 'sol-alcohol');
    const isUv = (inciResult.tokens || []).some((t) => /^uv-|act-tinosorb-s|act-mexoryl400/.test(t.matchedId || ''));
    return evaluateActivesForContext(activeIds, skinContexts, {
      hasAlcohol,
      isUv,
      allergenCount: inciResult.summary?.allergens?.length || 0,
    });
  }

  // =========================================================================
  // 2. CROSS-MODULE BOTTLE BUILDERS (Dossier / Custom INCI -> Routine Shelf)
  // =========================================================================
  function inferPreferredTime(activeIds, isUv) {
    const set = new Set(activeIds || []);
    if (isUv) return 'AM';
    if (set.has('act-laa')) return 'AM';
    if ([...RETINOID_IDS].some((id) => set.has(id)) || [...EXFOLIANT_IDS].some((id) => set.has(id))) return 'PM';
    if (set.has('act-ghkcu')) return 'AM';
    return 'BOTH';
  }

  function buildBottleFromDossier(dossier) {
    const actives = dossier.engineering?.linked_actives || [];
    const isUv = dossier.engineering?.viscosity_level === 6 || /防晒/.test(dossier.category || '');
    const ingTop = (dossier.ingredients || []).slice(0, 5).join(' ').toLowerCase();
    return {
      id: `bottle-dossier-${dossier.id}`,
      sourceType: 'dossier',
      dossierId: dossier.id,
      name: `${dossier.brand.split(' ')[0]} · ${dossier.name.split('（')[0]}`,
      actives,
      viscosity: dossier.engineering?.viscosity_level || 3,
      viscLabel: (dossier.engineering?.viscosity_label || '精华/乳液').split('（')[0],
      preferredTime: inferPreferredTime(actives, isUv),
      note: dossier.engineering?.target_pathways?.[0] || dossier.category,
      isUv,
      hasAlcohol: /alcohol denat|变性乙醇/.test(ingTop),
      allergenCount: 0,
    };
  }

  function buildBottleFromInci(inciResult, customName = '') {
    const tokens = inciResult?.tokens || [];
    const actives = [...new Set(tokens.map((t) => t.activeId).filter(Boolean))];
    const topStr = tokens.slice(0, 8).map((t) => `${t.display} ${t.canonical}`).join(' ').toLowerCase();
    const allStr = tokens.map((t) => `${t.display} ${t.canonical}`).join(' ').toLowerCase();

    const isUv = tokens.some((t) => /^uv-|act-tinosorb-s|act-mexoryl400/.test(t.matchedId || '')) ||
      /ethylhexyl methoxycinnamate|homosalate|octocrylene|ethylhexyl triazone|diethylamino hydroxybenzoyl/i.test(allStr);
    const hasHeavyButter = /butyrospermum|shea|牛油果树|petrolatum|凡士林|helianthus|向日葵籽油|cetearyl alcohol|鲸蜡硬脂醇/i.test(topStr);
    const hasEmulsion = /triglyceride|dimethicone|squalane|角鲨烷|硅氧烷|甘油三酯/i.test(topStr);
    const hasGel = /carbomer|xanthan|卡波姆|黄原胶|peg-8|peg-75/i.test(allStr);

    let viscosity = 2;
    let viscLabel = '推演水感精华';
    if (isUv) {
      viscosity = 6;
      viscLabel = '推演日间防晒成膜层';
    } else if (hasHeavyButter) {
      viscosity = 5;
      viscLabel = '推演丰润乳霜';
    } else if (hasEmulsion) {
      viscosity = 4;
      viscLabel = '推演轻盈乳液';
    } else if (hasGel) {
      viscosity = 3;
      viscLabel = '推演凝露精华';
    } else if (actives.includes('act-salicylic') || actives.includes('act-glycolic')) {
      viscosity = 1;
      viscLabel = '推演清爽水状酸类';
    }

    const activeNames = tokens
      .filter((t) => t.activeId)
      .slice(0, 2)
      .map((t) => (t.cnName || t.display).split('（')[0]);
    const autoName = customName.trim() || (
      isUv
        ? '自定义防晒（INCI 解析导入）'
        : activeNames.length
          ? `自定义 ${activeNames.join('+')} 配方`
          : `自定义配料单品（${tokens.length} 项成分）`
    );

    const fingerprint = `${autoName}-${tokens.slice(0, 5).map((t) => t.display).join('|')}`;
    let hash = 0;
    for (let i = 0; i < fingerprint.length; i++) hash = ((hash << 5) - hash + fingerprint.charCodeAt(i)) | 0;

    return {
      id: `bottle-inci-${Math.abs(hash)}`,
      sourceType: 'inci',
      name: autoName,
      actives,
      viscosity,
      viscLabel,
      preferredTime: inferPreferredTime(actives, isUv),
      note: activeNames.length ? `自动识别核心活性：${activeNames.join('、')}` : '自定义解析导入基础保湿/修护单品',
      isUv,
      hasAlcohol: tokens.slice(0, 6).some((t) => t.matchedId === 'sol-alcohol'),
      allergenCount: inciResult?.summary?.allergens?.length || 0,
    };
  }

  // =========================================================================
  // 3. MAIN ROUTINE EVALUATION ENGINE (Catalog + Custom Bottles + Skin Context)
  // =========================================================================
  function evaluateRoutine(selectedIds, kgRules, customBottles = [], skinContexts = []) {
    const allItems = [...ROUTINE_CATALOG, ...(customBottles || [])];
    const selected = allItems.filter((item) => selectedIds.includes(item.id));
    const activeSet = new Set();
    selected.forEach((it) => (it.actives || []).forEach((a) => activeSet.add(a)));

    const conflicts = [];
    const cautions = [];
    const synergies = [];
    const mythBusters = [];
    const contextAlerts = [];

    // 1. Check Personal Skin Context against every selected bottle!
    if (skinContexts && skinContexts.length) {
      selected.forEach((item) => {
        const verdict = evaluateActivesForContext(item.actives || [], skinContexts, {
          hasAlcohol: Boolean(item.hasAlcohol),
          isUv: Boolean(item.isUv) || item.id === 'rt-uv',
          viscosity: item.viscosity,
          allergenCount: item.allergenCount || 0,
        });
        if (verdict && (verdict.status === 'avoid' || verdict.status === 'caution')) {
          contextAlerts.push({
            bottleId: item.id,
            bottleName: item.name,
            ...verdict,
          });
        }
      });
    }

    // 2. Pairwise Biochemical Compatibility Checks
    (kgRules || []).forEach((rule) => {
      const [a1, a2] = rule.pair || [];
      const hasA1 = activeSet.has(a1) || (a1 === 'act-retinol' && (activeSet.has('act-hpr') || activeSet.has('act-retinal')));
      const hasA2 = activeSet.has(a2) || (a1 === 'act-ghkcu' && a2 === 'act-glycolic' && activeSet.has('act-salicylic'));
      if (hasA1 && hasA2) {
        if (rule.severity === 'conflict') conflicts.push(rule);
        else if (rule.severity === 'caution') cautions.push(rule);
        else if (rule.severity === 'synergy') synergies.push(rule);
        else if (rule.severity === 'myth_busted') mythBusters.push(rule);
      }
    });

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

    const hasUv = selected.some((s) => s.id === 'rt-uv' || s.isUv || (s.actives || []).some((a) => UV_IDS.has(a)));
    const hasRetinoid = activeSet.has('act-retinol') || activeSet.has('act-hpr') || activeSet.has('act-retinal');
    const needsUvReminder = (hasRetinoid || hasAha || (skinContexts || []).includes('peri_procedure')) && !hasUv;

    // 3. Auto-schedule into AM, PM Night A, and optional PM Night B
    const amList = [];
    const pmNightA = [];
    const pmNightB = [];

    const hasAcid = hasAha || hasBha;
    const hasLaa = activeSet.has('act-laa');
    const hasGhk = activeSet.has('act-ghkcu');

    selected.forEach((item) => {
      const itemActives = new Set(item.actives || []);
      const itemIsUv = item.id === 'rt-uv' || item.isUv || [...UV_IDS].some((u) => itemActives.has(u));
      const itemIsLaa = itemActives.has('act-laa');
      const itemIsGhk = itemActives.has('act-ghkcu');
      const itemIsRetinoid = [...RETINOID_IDS].some((r) => itemActives.has(r));
      const itemIsAcid = [...EXFOLIANT_IDS].some((a) => itemActives.has(a));

      if (itemIsUv) {
        amList.push({ ...item, scheduleNote: '日间护肤最后一步，待前序吸收 1–2 分钟后足量均匀成膜' });
        return;
      }
      if (itemIsLaa) {
        amList.push({ ...item, scheduleNote: '洁面后首选第 1 步（确保低 pH 渗透），与防晒协同光防护' });
        return;
      }
      if (itemIsGhk) {
        if (hasLaa) {
          pmNightB.push({ ...item, scheduleNote: '系统已自动将其与日间原型 VC 及晚间酸类分流，独享修护夜' });
        } else {
          amList.push({ ...item, scheduleNote: '日间温和抗氧化与修护信号，与晚间酸/维 A 天然隔离' });
        }
        return;
      }
      if (itemIsRetinoid) {
        pmNightA.push({ ...item, scheduleNote: '晚间抗老主打（如初用请采用“先薄乳→维A→再面霜”缓冲法）' });
        return;
      }
      if (itemIsAcid) {
        if (hasRetinoid) {
          pmNightB.push({ ...item, scheduleNote: '系统已自动与维 A 分拆至「隔夜交替」，避免屏障过载' });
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
        amList.push({ ...item, scheduleNote: item.note });
        pmNightA.push({ ...item, scheduleNote: item.note });
        if ((hasAcid && hasRetinoid) || (hasLaa && hasGhk)) {
          pmNightB.push({ ...item, scheduleNote: item.note });
        }
      }
    });

    const useAlternatingPm = pmNightB.length > 0 && ((hasAcid && hasRetinoid) || (hasLaa && hasGhk));
    const sortByViscosity = (arr) => arr.slice().sort((a, b) => a.viscosity - b.viscosity);
    const dedup = (arr) => {
      const seen = new Set();
      return arr.filter((x) => {
        if (seen.has(x.id)) return false;
        seen.add(x.id);
        return true;
      });
    };

    const avoidBottleIds = new Set(contextAlerts.filter((a) => a.status === 'avoid').map((a) => a.bottleId));
    const safeFilteredIds = selectedIds.filter((id) => !avoidBottleIds.has(id));

    let statusLevel = 'optimal';
    let statusTitle = '配伍科学合理，可直接按流变黏度顺序执行';
    if (avoidBottleIds.size > 0) {
      statusLevel = 'conflict';
      statusTitle = `结合您的个人状态，检出 ${avoidBottleIds.size} 项建议暂避单品`;
    } else if (conflicts.length > 0) {
      statusLevel = 'conflict';
      statusTitle = `检出 ${conflicts.length} 项生化配伍冲突 — 系统已自动为您分流排程`;
    } else if (cautions.length > 0 || contextAlerts.length > 0) {
      statusLevel = 'caution';
      statusTitle = cautions.length > 0
        ? `检出 ${cautions.length} 项叠加警示 — 已为您拆分为隔夜交替排程`
        : `结合您的肤质状态，有 ${contextAlerts.length} 项温和度提示`;
    } else if (needsUvReminder) {
      statusLevel = 'caution';
      statusTitle = '含光敏/围术期护理需求，建议补齐日间广谱防晒';
    }

    return {
      selectedCount: selected.length,
      statusLevel,
      statusTitle,
      needsUvReminder,
      contextAlerts,
      avoidBottleIds: [...avoidBottleIds],
      safeFilteredIds,
      conflicts,
      cautions,
      synergies,
      mythBusters,
      schedules: {
        am: sortByViscosity(dedup(amList)),
        pmA: sortByViscosity(dedup(pmNightA)),
        pmB: useAlternatingPm ? sortByViscosity(dedup(pmNightB)) : [],
        useAlternatingPm,
      },
    };
  }

  global.DermaRoutine = {
    SKIN_CONTEXTS,
    ROUTINE_CATALOG,
    evaluateActivesForContext,
    evaluateDossierForContext,
    evaluateInciForContext,
    buildBottleFromDossier,
    buildBottleFromInci,
    evaluateRoutine,
  };
})(window);

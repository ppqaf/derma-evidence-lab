/* ==========================================================================
   DermaEvidence — 6-Rule Professional INCI Syntax Parser & Fail-Closed Guard
   Implements:
     1. 4-part Botanical Latin Binomial preservation (e.g. Camellia Sinensis Leaf Extract)
     2. Supplier pre-blend (and) operator grouping without inflating ingredient rank
     3. CI NNNNN 5-digit Color Index routing
     4. Canonical normalization & CN/EN/US/UK synonym unification
     5. IUPAC chemical suffix fallback classification
     6. Mandatory [nano] EU inhalation flag preservation & 30+ Essential Oil allergen expansion
     7. Fail-Closed circuit breaker against truncated / low-quality OCR bottle scans
   ========================================================================== */

(function (global) {
  'use strict';

  // 30+ Fragrance & Essential Oil Potential Allergens (EU Annex III + Common Botanical Oils)
  const ALLERGEN_PATTERNS = [
    { re: /\b(parfum|fragrance|aroma)\b|香精|日用香精/i, label: '合成/混合香精 (Parfum)', type: 'fragrance' },
    { re: /\blinalool\b|芳樟醇/i, label: '芳樟醇 (Linalool · 氧化致敏原)', type: 'essential_allergen' },
    { re: /\blimonene\b|柠檬烯|苎烯/i, label: '柠檬烯 (Limonene · 柑橘氧化致敏原)', type: 'essential_allergen' },
    { re: /\bgeraniol\b|香叶醇/i, label: '香叶醇 (Geraniol · 玫瑰/天竺葵致敏原)', type: 'essential_allergen' },
    { re: /\bcitronellol\b|香茅醇/i, label: '香茅醇 (Citronellol)', type: 'essential_allergen' },
    { re: /\bcitral\b|柠檬醛/i, label: '柠檬醛 (Citral)', type: 'essential_allergen' },
    { re: /\beugenol\b|丁香酚/i, label: '丁香酚 (Eugenol)', type: 'essential_allergen' },
    { re: /\bisoeugenol\b|异丁香酚/i, label: '异丁香酚 (Isoeugenol)', type: 'essential_allergen' },
    { re: /\bcoumarin\b|香豆素/i, label: '香豆素 (Coumarin)', type: 'essential_allergen' },
    { re: /\bfarnesol\b|法尼醇/i, label: '法尼醇 (Farnesol)', type: 'essential_allergen' },
    { re: /\bcinnamal\b|肉桂醛/i, label: '肉桂醛 (Cinnamal)', type: 'essential_allergen' },
    { re: /\bcinnamyl alcohol\b|肉桂醇/i, label: '肉桂醇 (Cinnamyl Alcohol)', type: 'essential_allergen' },
    { re: /\bhexyl cinnamal\b|己基肉桂醛/i, label: '己基肉桂醛 (Hexyl Cinnamal)', type: 'essential_allergen' },
    { re: /\bbenzyl salicylate\b|水杨酸苄酯/i, label: '水杨酸苄酯 (Benzyl Salicylate)', type: 'essential_allergen' },
    { re: /\bbenzyl benzoate\b|苯甲酸苄酯/i, label: '苯甲酸苄酯 (Benzyl Benzoate)', type: 'essential_allergen' },
    { re: /\bbenzyl alcohol\b|苯甲醇/i, label: '苯甲醇 (Benzyl Alcohol · 防腐兼香料致敏原)', type: 'essential_allergen' },
    { re: /\bhydroxycitronellal\b|羟基香茅醛/i, label: '羟基香茅醛 (Hydroxycitronellal)', type: 'essential_allergen' },
    { re: /\balpha-isomethyl ionone\b|α-异甲基紫罗兰酮/i, label: 'α-异甲基紫罗兰酮', type: 'essential_allergen' },
    { re: /\blavandula angustifolia.*oil\b|薰衣草油/i, label: '薰衣草精油 (含天然芳樟醇)', type: 'essential_oil' },
    { re: /\bcitrus aurantium.*oil\b|苦橙花油|甜橙油|佛手柑油|香柠檬果油/i, label: '柑橘/佛手柑精油 (潜在致敏与光敏留意)', type: 'essential_oil' },
    { re: /\bcitrus limon.*oil\b|柠檬果皮油/i, label: '柠檬果皮精油 (光敏/柑橘致敏)', type: 'essential_oil' },
    { re: /\bmelaleuca alternifolia.*oil\b|互生叶白千层.*油|茶树油/i, label: '茶树精油 (氧化后致敏风险上升)', type: 'essential_oil' },
    { re: /\brosmarinus officinalis.*oil\b|迷迭香叶油/i, label: '迷迭香精油', type: 'essential_oil' },
    { re: /\bmentha piperita.*oil\b|胡椒薄荷油|薄荷醇|\bmenthol\b/i, label: '薄荷精油/薄荷醇 (冷感刺激)', type: 'essential_oil' },
    { re: /\beucalyptus globulus.*oil\b|蓝桉叶油|桉叶油/i, label: '桉叶精油', type: 'essential_oil' },
    { re: /\bpelargonium graveolens.*oil\b|香叶天竺葵花油/i, label: '天竺葵精油', type: 'essential_oil' },
    { re: /\brosa damascena.*oil\b|突厥蔷薇花油/i, label: '大马士革玫瑰精油', type: 'essential_oil' },
    { re: /\bcananga odorata.*oil\b|依兰花油/i, label: '依兰精油', type: 'essential_oil' },
    { re: /\bjasminum officinale.*oil\b|茉莉花油/i, label: '茉莉精油', type: 'essential_oil' },
    { re: /\bmethylisothiazolinone\b|\bmethylchloroisothiazolinone\b|甲基异噻唑啉酮/i, label: 'MIT / MCI 异噻唑啉酮防腐 (欧盟驻留类禁用，强致敏)', type: 'high_sensitizer' },
  ];

  // Canonical dictionary covering high-frequency cosmetic molecules (CN + EN synonyms)
  const CANONICAL_DB = [
    { id: 'solvent-water', canonical: 'Aqua / Water', cn: '水', role: '基础溶剂', aliases: ['aqua', 'water', 'eau', '水', '纯化水', '去离子水'] },
    { id: 'hum-glycerin', canonical: 'Glycerin', cn: '甘油', role: '经典保湿剂', aliases: ['glycerin', 'glycerine', 'glycerol', '甘油', '丙三醇'] },
    { id: 'hum-bg', canonical: 'Butylene Glycol', cn: '丁二醇', role: '多元醇保湿/促溶', aliases: ['butylene glycol', '丁二醇', '1,3-丁二醇'] },
    { id: 'hum-pg', canonical: 'Propanediol', cn: '1,3-丙二醇', role: '多元醇保湿/促溶', aliases: ['propanediol', 'propylene glycol', '丙二醇', '1,3-丙二醇'] },
    { id: 'sol-ethoxydiglycol', canonical: 'Ethoxydiglycol', cn: '二乙二醇单乙醚', role: '单相促溶/透皮促渗剂', aliases: ['ethoxydiglycol', '二乙二醇单乙醚'] },
    { id: 'sol-alcohol', canonical: 'Alcohol Denat.', cn: '变性乙醇（酒精）', role: '促干挥发溶剂', riskTag: '高排位可能对敏肌/屏障受损肌拔干刺激', aliases: ['alcohol denat.', 'alcohol denat', 'alcohol', '乙醇', '变性乙醇'] },
    { id: 'act-laa', canonical: 'Ascorbic Acid', cn: '抗坏血酸（原型左旋维C）', role: '核心活性 · 抗氧化/美白还原', activeId: 'act-laa', riskTag: '低pH水基体系敏肌易刺痛，注意避光防氧化', aliases: ['ascorbic acid', 'l-ascorbic acid', '抗坏血酸', '左旋维c'] },
    { id: 'act-retinol', canonical: 'Retinol', cn: '视黄醇（维A醇）', role: '核心活性 · 抗皱促胶原', activeId: 'act-retinol', riskTag: '孕期建议回避；夜间使用并循序建立耐受', aliases: ['retinol', '视黄醇', '维a醇'] },
    { id: 'act-retinal', canonical: 'Retinal', cn: '视黄醛（维A醛）', role: '核心活性 · 一步转化抗皱', activeId: 'act-retinal', riskTag: '孕期建议回避；仅晚间使用', aliases: ['retinal', 'retinaldehyde', '视黄醛'] },
    { id: 'act-hpr', canonical: 'Hydroxypinacolone Retinoate', cn: '羟基频哪酮视黄酸酯 (HPR)', role: '核心活性 · 直接受体抗老酯', activeId: 'act-hpr', riskTag: '刺激度低于A醇，孕期仍建议保守回避', aliases: ['hydroxypinacolone retinoate', '羟基频哪酮视黄酸酯'] },
    { id: 'act-bakuchiol', canonical: 'Bakuchiol', cn: '补骨脂酚', role: '核心活性 · 温和类维A替代', activeId: 'act-bakuchiol', aliases: ['bakuchiol', '补骨脂酚'] },
    { id: 'act-niacinamide', canonical: 'Niacinamide', cn: '烟酰胺 (VB3)', role: '核心活性 · 控油/抑黑转运/促神经酰胺', activeId: 'act-niacinamide', aliases: ['niacinamide', 'nicotinamide', '烟酰胺'] },
    { id: 'act-proxylane', canonical: 'Hydroxypropyl Tetrahydropyrantriol', cn: '羟丙基四氢吡喃三醇 (玻色因)', role: '核心活性 · 促GAGs/DEJ紧致', activeId: 'act-proxylane', aliases: ['hydroxypropyl tetrahydropyrantriol', '羟丙基四氢吡喃三醇', '玻色因'] },
    { id: 'act-ceramide', canonical: 'Ceramide NP/AP/EOP', cn: '神经酰胺 (生理脂质)', role: '核心活性 · 屏障砖墙修护', activeId: 'act-ceramide', aliases: ['ceramide np', 'ceramide ap', 'ceramide eop', 'ceramide 3', 'ceramide 6 ii', 'ceramide 1', '神经酰胺 np', '神经酰胺 ap', '神经酰胺 eop', '神经酰胺'] },
    { id: 'act-ghkcu', canonical: 'Copper Tripeptide-1', cn: '三肽-1 铜 (蓝铜胜肽)', role: '核心活性 · 修护信号肽', activeId: 'act-ghkcu', riskTag: '避免与原型VC、果酸、水杨酸同流程直接叠加', aliases: ['copper tripeptide-1', '三肽-1 铜', '三肽-1铜', '蓝铜胜肽'] },
    { id: 'act-argireline', canonical: 'Acetyl Hexapeptide-8', cn: '乙酰基六肽-8', role: '核心活性 · 动态纹舒缓肽', activeId: 'act-argireline', aliases: ['acetyl hexapeptide-8', 'acetyl hexapeptide-3', '乙酰基六肽-8'] },
    { id: 'act-matrixyl', canonical: 'Palmitoyl Pentapeptide-4', cn: '棕榈酰五肽-4', role: '核心活性 · 胶原信号肽', activeId: 'act-matrixyl', aliases: ['palmitoyl pentapeptide-4', '棕榈酰五肽-4'] },
    { id: 'act-cyclic-pep', canonical: 'Cyclic Peptide (环肽)', cn: '环肽类活性物', role: '前沿活性 · 高稳定环状信号肽', aliases: ['环肽-161', 'sh-cyclic peptide', 'cyclic peptide'] },
    { id: 'act-tinosorb-s', canonical: 'Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine', cn: 'Tinosorb S (广谱高稳定防晒剂)', role: '新一代广谱 UV 滤光剂', activeId: 'act-tinosorb-s', aliases: ['bis-ethylhexyloxyphenol methoxyphenyl triazine', 'bemotrizinol', '双-乙基己氧苯酚甲氧苯基三嗪'] },
    { id: 'act-mexoryl400', canonical: 'Methoxypropylamino Cyclohexenylidene Ethoxyethylcyanoacetate', cn: '麦色滤 400 (超长波 UVA1 防晒剂)', role: '超长波 380–400nm 滤光剂', activeId: 'act-mexoryl400', riskTag: '欧盟限用 3%，禁用于可吸入喷雾产品', aliases: ['methoxypropylamino cyclohexenylidene ethoxyethylcyanoacetate', '甲氧基丙氨基环己烯基亚乙基乙氧基乙基氰基乙酸酯'] },
    { id: 'uv-avobenzone', canonical: 'Butyl Methoxydibenzoylmethane', cn: '阿伏苯宗 (UVA 化学防晒剂)', role: '经典 UVA 滤光剂', riskTag: '单用易光降解，需 Tinosorb S 或奥克立林稳态；偶有白衣黄染', aliases: ['butyl methoxydibenzoylmethane', 'avobenzone', '丁基甲氧基二苯甲酰基甲烷'] },
    { id: 'uv-tio2', canonical: 'Titanium Dioxide', cn: '二氧化钛', role: '物理防晒 / 白色着色剂', activeId: 'act-titanium-dioxide', riskTag: '乳霜无吸入风险；欧盟严格限制用于可吸入散粉与喷雾，纳米级须标 [nano]', aliases: ['titanium dioxide', 'ci 77891', '二氧化钛', '钛白粉'] },
    { id: 'uv-zno', canonical: 'Zinc Oxide', cn: '氧化锌', role: '广谱物理防晒 / 舒缓', activeId: 'act-zinc-oxide', riskTag: '纳米级须保留欧盟 [nano] 标识并禁用于可吸入喷雾', aliases: ['zinc oxide', 'ci 77947', '氧化锌'] },
    { id: 'act-uvinul-a-plus', canonical: 'Diethylamino Hydroxybenzoyl Hexyl Benzoate', cn: 'Uvinul A Plus / DHHB (高稳态UVA防晒剂)', role: '新一代光稳定纯 UVA 滤光剂', activeId: 'act-uvinul-a-plus', aliases: ['diethylamino hydroxybenzoyl hexyl benzoate', 'uvinul a plus', 'dhhb', '二乙氨羟苯甲酰基苯甲酸己酯'] },
    { id: 'act-377', canonical: 'Phenylethyl Resorcinol', cn: '苯乙基间苯二酚 (377)', role: '核心活性 · 酪氨酸酶抑制', activeId: 'act-377', riskTag: '中国仅限祛斑美白特证产品添加，极少数存在接触致敏', aliases: ['phenylethyl resorcinol', '苯乙基间苯二酚', 'symwhite 377', '377'] },
    { id: 'act-alpha-arbutin', canonical: 'Alpha-Arbutin', cn: 'α-熊果苷', role: '核心活性 · 温和稳态酪氨酸酶抑制', activeId: 'act-alpha-arbutin', riskTag: '欧盟限值：面部 ≤2%、身体乳 ≤0.5%，严控对苯二酚残留', aliases: ['alpha-arbutin', 'alpha arbutin', 'α-熊果苷', 'α熊果苷', 'a-熊果苷', '阿尔法熊果苷'] },
    { id: 'act-beta-arbutin', canonical: 'Arbutin', cn: 'β-熊果苷 (熊果苷)', role: '核心活性 · 经典植物源抑黑', activeId: 'act-beta-arbutin', riskTag: '欧盟面部上限 7%，避免高温低 pH 水解', aliases: ['arbutin', 'beta-arbutin', '熊果苷', 'β-熊果苷', 'β熊果苷', '熊果素'] },
    { id: 'act-kojic-acid', canonical: 'Kojic Acid', cn: '曲酸', role: '核心活性 · 铜离子螯合抑黑', activeId: 'act-kojic-acid', riskTag: '欧盟最新法定上限 1%（面部/手部）；忌与蓝铜胜肽同用', aliases: ['kojic acid', '曲酸', '麹酸'] },
    { id: 'act-glabridin', canonical: 'Glabridin / Glycyrrhiza Glabra Root Extract', cn: '光甘草定 (光果甘草根提取物)', role: '核心活性 · 高效抗炎抑黑植提', activeId: 'act-glabridin', aliases: ['glabridin', 'glycyrrhiza glabra root extract', 'glycyrrhiza glabra (licorice) root extract', '光甘草定', '光果甘草根提取物'] },
    { id: 'act-577', canonical: '4-Butylresorcinol', cn: '4-丁基间苯二酚 (577)', role: '核心活性 · 双酶强效美白', activeId: 'act-577', riskTag: '高活性间苯二酚类，敏肌建议先局部试敏', aliases: ['4-butylresorcinol', 'butylresorcinol', 'rucinol', '4-丁基间苯二酚', '577'] },
    { id: 'act-thiamidol', canonical: 'Isobutylamido Thiazolyl Resorcinol', cn: 'Thiamidol 630 (肽安密多)', role: '核心活性 · 人源酪氨酸酶靶向专利美白', activeId: 'act-thiamidol', aliases: ['isobutylamido thiazolyl resorcinol', 'thiamidol', '异丁酰胺基噻唑基间苯二酚', '肽安密多', '630'] },
    { id: 'act-4msk', canonical: 'Potassium Methoxysalicylate', cn: '甲氧基水杨酸钾 (4MSK)', role: '核心活性 · 抑黑兼促异常角质排出', activeId: 'act-4msk', aliases: ['potassium methoxysalicylate', '4msk', '甲氧基水杨酸钾'] },
    { id: 'act-eac', canonical: '3-O-Ethyl Ascorbic Acid', cn: '3-O-乙基抗坏血酸 (乙基VC)', role: '核心活性 · 高稳定两亲性维 C 衍生物', activeId: 'act-eac', aliases: ['3-o-ethyl ascorbic acid', 'ethyl ascorbic acid', '3-o-乙基抗坏血酸', '乙基vc'] },
    { id: 'act-aa2g', canonical: 'Ascorbyl Glucoside', cn: '抗坏血酸葡糖苷 (AA2G)', role: '核心活性 · 温和中性稳态维 C 糖苷', activeId: 'act-aa2g', aliases: ['ascorbyl glucoside', 'aa2g', '抗坏血酸葡糖苷'] },
    { id: 'act-ergothioneine', canonical: 'Ergothioneine', cn: '麦角硫因 (EGT)', role: '核心活性 · 线粒体靶向稳态抗氧', activeId: 'act-ergothioneine', aliases: ['ergothioneine', '麦角硫因', 'egt'] },
    { id: 'act-astaxanthin', canonical: 'Astaxanthin', cn: '虾青素', role: '核心活性 · 亲脂单线态氧猝灭抗氧', activeId: 'act-astaxanthin', aliases: ['astaxanthin', 'haematococcus pluvialis extract', '虾青素', '雨生红球藻提取物'] },
    { id: 'act-idebenone', canonical: 'Hydroxydecyl Ubiquinone', cn: '艾地苯醌 (羟癸基泛醌)', role: '核心活性 · 高能亲脂抗光老抗氧', activeId: 'act-idebenone', riskTag: '偶见敏感肌接触致敏，建议先局部试敏', aliases: ['hydroxydecyl ubiquinone', 'idebenone', '羟癸基泛醌', '艾地苯醌', '艾地苯'] },
    { id: 'act-resveratrol', canonical: 'Resveratrol', cn: '白藜芦醇', role: '核心活性 · 夜间多酚 Nrf2 抗氧', activeId: 'act-resveratrol', aliases: ['resveratrol', '白藜芦醇'] },
    { id: 'act-carnosine', canonical: 'Carnosine / Decarboxy Carnosine HCl', cn: '肌肽 / 脱羧肌肽', role: '核心活性 · 抗糖化 (抗 AGEs) 二肽', activeId: 'act-carnosine', aliases: ['carnosine', 'decarboxy carnosine hcl', '肌肽', '脱羧肌肽 hcl', '脱羧肌肽'] },
    { id: 'act-glutathione', canonical: 'Glutathione', cn: '谷胱甘肽 (GSH)', role: '核心活性 · 巯基抗氧与褐黑素偏向', activeId: 'act-glutathione', aliases: ['glutathione', '谷胱甘肽'] },
    { id: 'act-coq10', canonical: 'Ubiquinone', cn: '辅酶 Q10 (泛醌)', role: '核心活性 · 线粒体亲脂辅酶抗氧', activeId: 'act-coq10', aliases: ['ubiquinone', 'coenzyme q10', 'coq10', '泛醌', '辅酶q10'] },
    { id: 'act-fullerene', canonical: 'Fullerenes', cn: '富勒烯 (C60)', role: '核心活性 · 耐光长效自由基清除剂', activeId: 'act-fullerene', aliases: ['fullerenes', 'fullerene', '富勒烯'] },
    { id: 'act-caffeine', canonical: 'Caffeine', cn: '咖啡因', role: '核心活性 · 眼周微循环消肿', activeId: 'act-caffeine', aliases: ['caffeine', '咖啡因'] },
    { id: 'act-azelaic', canonical: 'Azelaic Acid', cn: '壬二酸', role: '核心活性 · 褪红淡印/疏通', activeId: 'act-azelaic', aliases: ['azelaic acid', '壬二酸', '杜鹃花酸'] },
    { id: 'act-salicylic', canonical: 'Salicylic Acid', cn: '水杨酸 (BHA)', role: '核心活性 · 脂溶性角质疏通', activeId: 'act-salicylic', riskTag: '驻留上限 2%，3岁以下儿童禁用，避免与A醇同夜暴刷', aliases: ['salicylic acid', '水杨酸'] },
    { id: 'act-lha', canonical: 'Capryloyl Salicylic Acid', cn: '辛酰水杨酸 (LHA)', role: '核心活性 · 亲脂逐层温和剥脱', activeId: 'act-lha', aliases: ['capryloyl salicylic acid', '辛酰水杨酸', 'lha'] },
    { id: 'act-glycolic', canonical: 'Glycolic Acid', cn: '乙醇酸 (果酸 AHA)', role: '核心活性 · 水溶性焕肤', activeId: 'act-glycolic', riskTag: '具光敏晒伤提醒，中国居家AHA总量 ≤6% 且 pH ≥3.5', aliases: ['glycolic acid', '乙醇酸', '甘醇酸'] },
    { id: 'act-lactic-acid', canonical: 'Lactic Acid', cn: '乳酸 (温和果酸)', role: '核心活性 · 保湿型温和焕肤 AHA', activeId: 'act-lactic-acid', riskTag: '高浓度具光敏提醒，宜晚间使用', aliases: ['lactic acid', '乳酸'] },
    { id: 'act-mandelic-acid', canonical: 'Mandelic Acid', cn: '杏仁酸 (扁桃酸)', role: '核心活性 · 亲脂温和焕肤 AHA', activeId: 'act-mandelic-acid', riskTag: '焕肤期晚间使用并注意日间防晒', aliases: ['mandelic acid', '杏仁酸', '扁桃酸'] },
    { id: 'act-pha', canonical: 'Gluconolactone / Lactobionic Acid', cn: '葡糖酸内酯 / 乳糖酸 (PHA)', role: '核心活性 · 高耐受保湿多羟基酸', activeId: 'act-pha', aliases: ['gluconolactone', 'lactobionic acid', '葡糖酸内酯', '乳糖酸', 'pha'] },
    { id: 'act-bpo', canonical: 'Benzoyl Peroxide', cn: '过氧化苯甲酰 (BPO)', role: '药品级活性 · 氧化杀菌祛痘金标准', activeId: 'act-bpo', riskTag: '中国/欧盟化妆品禁用，仅限正规 OTC/Rx 药品点涂，具漂白织物风险', aliases: ['benzoyl peroxide', '过氧化苯甲酰', '过氧苯甲酰', 'bpo'] },
    { id: 'act-ectoin', canonical: 'Ectoin', cn: '依克多因', role: '核心活性 · 渗透压舒缓保护', activeId: 'act-ectoin', aliases: ['ectoin', '四氢甲基嘧啶羧酸', '依克多因'] },
    { id: 'act-ha', canonical: 'Sodium Hyaluronate', cn: '透明质酸钠', role: '多分子保湿成膜', activeId: 'act-ha', aliases: ['sodium hyaluronate', 'hydrolyzed hyaluronic acid', 'hyaluronic acid', '透明质酸钠', '水解透明质酸钠', '玻尿酸'] },
    { id: 'act-ferulic', canonical: 'Ferulic Acid', cn: '阿魏酸', role: '抗氧化协同稳定剂', activeId: 'act-ferulic', aliases: ['ferulic acid', '阿魏酸'] },
    { id: 'act-txa', canonical: 'Tranexamic Acid', cn: '凝血酸 (传明酸)', role: '核心活性 · 抗炎抑黑', activeId: 'act-txa', aliases: ['tranexamic acid', '凝血酸', '氨甲环酸', '传明酸'] },
    { id: 'act-rcollagen', canonical: 'Soluble Collagen (Recombinant)', cn: '可溶性/重组胶原蛋白', role: '仿生保湿修护蛋白', activeId: 'act-rcollagen', aliases: ['soluble collagen', 'sh-polypeptide-123', '可溶性胶原', '重组胶原蛋白'] },
    { id: 'ao-tocopherol', canonical: 'Tocopherol', cn: '生育酚 (维生素E)', role: '核心活性 · 脂溶性断链抗氧化剂', activeId: 'act-tocopherol', aliases: ['tocopherol', 'tocopheryl acetate', '生育酚', '生育酚（维生素e）', '生育酚乙酸酯', '维生素e'] },
    { id: 'hum-panthenol', canonical: 'Panthenol', cn: '泛醇 (维生素原B5)', role: '核心活性 · 保湿舒缓表皮修护', activeId: 'act-panthenol', aliases: ['panthenol', 'd-panthenol', '泛醇', '维生素原b5'] },
    { id: 'act-madecassoside', canonical: 'Madecassoside / Asiaticoside', cn: '羟基积雪草苷 / 积雪草苷', role: '核心活性 · 三萜皂苷抗炎修护', activeId: 'act-madecassoside', aliases: ['madecassoside', 'asiaticoside', 'centella asiatica extract', '羟基积雪草苷', '积雪草苷', '积雪草提取物'] },
    { id: 'act-centella-asiatica-acid', canonical: 'Madecassic Acid / Asiatic Acid', cn: '羟基积雪草酸 / 积雪草酸', role: '核心活性 · 低分子高渗透舒缓苷元', activeId: 'act-centella-asiatica-acid', aliases: ['madecassic acid', 'asiatic acid', '羟基积雪草酸', '积雪草酸'] },
    { id: 'act-bisabolol', canonical: 'Bisabolol', cn: '红没药醇', role: '核心活性 · 亲脂快速舒缓抗炎', activeId: 'act-bisabolol', aliases: ['bisabolol', '红没药醇', 'α-红没药醇'] },
    { id: 'act-allantoin', canonical: 'Allantoin', cn: '尿囊素', role: '核心活性 · FDA 专论抗刺激皮肤保护', activeId: 'act-allantoin', aliases: ['allantoin', '尿囊素'] },
    { id: 'act-colloidal-oatmeal', canonical: 'Colloidal Oatmeal', cn: '胶态燕麦粉', role: '核心活性 · FDA 湿疹止痒保护标杆', activeId: 'act-colloidal-oatmeal', aliases: ['colloidal oatmeal', 'avena sativa kernel flour', 'avena sativa (oat) kernel flour', '胶态燕麦', '燕麦仁细粉'] },
    { id: 'act-dipotassium-glycyrrhizate', canonical: 'Dipotassium Glycyrrhizate', cn: '甘草酸二钾', role: '核心活性 · 水溶性抗炎褪红盐', activeId: 'act-dipotassium-glycyrrhizate', aliases: ['dipotassium glycyrrhizate', '甘草酸二钾'] },
    { id: 'act-zinc-pca', canonical: 'Zinc PCA', cn: 'PCA 锌 (吡咯烷酮羧酸锌)', role: '核心活性 · 温和源头控油抑脂', activeId: 'act-zinc-pca', aliases: ['zinc pca', '吡咯烷酮羧酸锌', 'pca锌'] },
    { id: 'act-olive-leaf', canonical: 'Olea Europaea (Olive) Leaf Extract', cn: '油橄榄叶提取物 (橄榄苦苷)', role: '核心活性 · 褪红舒缓多酚植提', activeId: 'act-olive-leaf', aliases: ['olea europaea leaf extract', 'olea europaea (olive) leaf extract', 'oleuropein', '油橄榄叶提取物', '橄榄苦苷'] },
    { id: 'act-oct', canonical: 'Piroctone Olamine', cn: '吡罗克酮乙醇胺盐 (OCT)', role: '核心活性 · 温和抗马拉色菌去屑', activeId: 'act-oct', aliases: ['piroctone olamine', '吡罗克酮乙醇胺盐', 'oct'] },
    { id: 'act-urea', canonical: 'Urea / Hydroxyethyl Urea', cn: '尿素 / 羟乙基脲', role: '核心活性 · NMF 保湿与角质软化', activeId: 'act-urea', aliases: ['urea', 'hydroxyethyl urea', '尿素', '羟乙基脲'] },
    { id: 'act-b-glucan', canonical: 'Beta-Glucan', cn: 'β-葡聚糖', role: '核心活性 · 高保湿透气免疫舒缓多糖', activeId: 'act-b-glucan', aliases: ['beta-glucan', 'beta glucan', 'β-葡聚糖', '葡聚糖'] },
    { id: 'act-glyceryl-glucoside', canonical: 'Glyceryl Glucoside', cn: '甘油葡糖苷 (复活草因子)', role: '核心活性 · 激活 AQP3 水通道保湿', activeId: 'act-glyceryl-glucoside', aliases: ['glyceryl glucoside', '甘油葡糖苷'] },
    { id: 'emo-squalane', canonical: 'Squalane', cn: '角鲨烷', role: '核心活性 · 仿生亲肤饱和油脂', activeId: 'act-squalane', aliases: ['squalane', '角鲨烷'] },
    { id: 'emo-shea', canonical: 'Butyrospermum Parkii (Shea) Butter', cn: '牛油果树果脂 (乳木果油)', role: '经典封闭保湿植物脂', aliases: ['butyrospermum parkii butter', 'butyrospermum parkii (shea) butter', 'shea butter', '牛油果树果脂', '乳木果油'] },
    { id: 'emo-petrolatum', canonical: 'Petrolatum', cn: '矿脂 (凡士林)', role: '顶级物理封包锁水剂 (降低 TEWL >98%)', aliases: ['petrolatum', '矿脂', '凡士林'] },
    { id: 'emo-cct', canonical: 'Caprylic/Capric Triglyceride', cn: '辛酸/癸酸甘油三酯', role: '轻质润肤酯类', aliases: ['caprylic/capric triglyceride', '辛酸/癸酸甘油三酯'] },
    { id: 'emo-cetearyl', canonical: 'Cetearyl Alcohol', cn: '鲸蜡硬脂醇', role: '液晶乳化稳定脂肪醇', aliases: ['cetearyl alcohol', 'cetyl alcohol', '鲸蜡硬脂醇', '鲸蜡醇'] },
    { id: 'emo-dimethicone', canonical: 'Dimethicone', cn: '聚二甲基硅氧烷', role: '丝滑透气封闭硅油', aliases: ['dimethicone', 'cyclopentasiloxane', '聚二甲基硅氧烷', '环聚二甲基硅氧烷'] },
    { id: 'lip-cholesterol', canonical: 'Cholesterol', cn: '胆固醇 / 胆甾醇', role: '角质层同源脂质 (与神经酰胺协同)', aliases: ['cholesterol', '胆固醇', '胆甾醇'] },
    { id: 'pres-phenoxy', canonical: 'Phenoxyethanol', cn: '苯氧乙醇', role: '广谱经典防腐剂 (欧盟上限 1%)', isAnchor1Pct: true, aliases: ['phenoxyethanol', '苯氧乙醇'] },
    { id: 'pres-paraben', canonical: 'Methylparaben / Propylparaben', cn: '羟苯甲酯 / 羟苯丙酯', role: '经典高效防腐剂 (法定限量安全)', isAnchor1Pct: true, aliases: ['methylparaben', 'methyl 4-hydroxybenzoate', 'propylparaben', 'ethylparaben', '羟苯甲酯', '羟苯丙酯'] },
    { id: 'pres-ehg', canonical: 'Ethylhexylglycerin', cn: '乙基己基甘油', role: '多元醇防腐增效剂', isAnchor1Pct: true, aliases: ['ethylhexylglycerin', '乙基己基甘油'] },
    { id: 'pres-caprylyl', canonical: 'Caprylyl Glycol', cn: '辛甘醇', role: '保湿兼辅助防腐', isAnchor1Pct: true, aliases: ['caprylyl glycol', '辛甘醇'] },
    { id: 'pres-hap', canonical: 'Hydroxyacetophenone', cn: '对羟基苯乙酮', role: '抗氧兼辅助防腐', isAnchor1Pct: true, aliases: ['hydroxyacetophenone', '对羟基苯乙酮'] },
    { id: 'pres-12hd', canonical: '1,2-Hexanediol', cn: '1,2-己二醇', role: '多元醇溶剂兼辅助防腐', aliases: ['1,2-hexanediol', '1,2-己二醇'] },
    { id: 'rheo-carbomer', canonical: 'Carbomer', cn: '卡波姆', role: '凝胶增稠流变调节剂 (常 <1%)', isAnchor1Pct: true, aliases: ['carbomer', '卡波姆'] },
    { id: 'rheo-xanthan', canonical: 'Xanthan Gum', cn: '黄原胶', role: '天然多糖增稠剂 (常 <1%)', isAnchor1Pct: true, aliases: ['xanthan gum', '黄原胶'] },
    { id: 'ph-citric', canonical: 'Citric Acid / Sodium Citrate', cn: '柠檬酸 / 柠檬酸钠', role: 'pH 酸碱缓冲调节剂', aliases: ['citric acid', 'sodium citrate', '柠檬酸', '柠檬酸钠'] },
    { id: 'chel-edta', canonical: 'Disodium EDTA', cn: 'EDTA 二钠', role: '金属离子螯合稳定剂 (常 ≤0.2%)', isAnchor1Pct: true, aliases: ['disodium edta', 'tetrasodium edta', 'edta 二钠', 'edta二钠'] },
    { id: 'ferm-bifida', canonical: 'Bifida Ferment Lysate', cn: '二裂酵母发酵产物溶胞物', role: '核心活性 · 微生态发酵光修护复合物', activeId: 'act-bifida', aliases: ['bifida ferment lysate', '二裂酵母发酵产物溶胞物', '二裂酵母'] }
  ];

  // Build fast lookup map
  const ALIAS_MAP = new Map();
  CANONICAL_DB.forEach((entry) => {
    entry.aliases.forEach((a) => ALIAS_MAP.set(normalizeKey(a), entry));
  });

  function normalizeKey(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/α/g, 'alpha')
      .replace(/β/g, 'beta')
      .replace(/γ/g, 'gamma')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Rule 5: IUPAC & Cosmetic Suffix Fallback Classifier
  function inferFallbackCategory(cleanName) {
    const low = cleanName.toLowerCase();
    if (/peptide|肽/.test(low)) return '多肽类分子（未收录完整专论，须核查分子量与成品实测）';
    if (/extract|water|flower|leaf|root|seed|bark|提取物|滤液|花水/.test(low)) return '植物/生物提取物（含复杂多组分，敏肌留意个体耐受）';
    if (/oil|butter|油|脂/.test(low)) return '植物油脂/柔润封闭剂';
    if (/siloxane|silicone|dimethicone|methicone|硅氧烷/.test(low)) return '有机硅顺滑/成膜柔润剂';
    if (/peg-|ppg-|polysorbate|ceteareth|steareth|聚山梨醇酯|聚乙二醇/.test(low)) return '乳化剂 / 增溶剂';
    if (/glycol|diol|glycer|二醇|甘油/.test(low)) return '多元醇保湿 / 溶剂';
    if (/acid|酸/.test(low)) return '有机酸 / pH 调节或活性成分';
    if (/ate$|yl$|酯/.test(low)) return '酯类润肤剂 / 表面调节剂 (IUPAC 后缀推断)';
    if (/ol$|醇/.test(low)) return '醇类柔润剂 / 乳化稳定剂 (IUPAC 后缀推断)';
    if (/ide$|one$|酰胺|酮/.test(low)) return '酰胺/酮类功能助剂 (IUPAC 后缀推断)';
    return '常规配方组分（未收录完整专论，仅基于名称索引）';
  }

  /**
   * Smart Splitter preserving parentheses and handling CN/EN delimiters,
   * 0.1% boundary headers, and supplier (and) pre-blends.
   */
  function smartTokenize(rawText) {
    let text = String(rawText || '').trim();
    // Strip common leading labels like "Ingredients:", "成分：", "全成分:"
    text = text.replace(/^(ingredients?|inci|全成分|成分表?|配料表?)\s*[:：]\s*/i, '');

    // Detect explicit China 0.1% boundary marker ("其他微量成分：" or "--- ... 0.1% ---")
    let explicitCnBoundaryMarker = false;
    text = text.replace(/(?:其他微量成分\s*[:：]?|---\s*中国法规\s*0\.1%[^-]*---)/gi, ', __CN_01_BOUNDARY__, ');

    // Split by comma, Chinese comma, semicolon, newline, or dot-bullet ONLY outside parentheses
    const rawTokens = [];
    let buf = '';
    let depth = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '(' || ch === '（' || ch === '[') depth++;
      else if (ch === ')' || ch === '）' || ch === ']') depth = Math.max(0, depth - 1);

      const isChemicalLocantComma = ch === ',' && i > 0 && i + 1 < text.length && /\d/.test(text[i - 1]) && /\d/.test(text[i + 1]);
      const isSep = depth === 0 && !isChemicalLocantComma && (ch === ',' || ch === '、' || ch === '，' || ch === ';' || ch === '；' || ch === '\n' || ch === '•');
      if (isSep) {
        if (buf.trim()) rawTokens.push(buf.trim());
        buf = '';
      } else {
        buf += ch;
      }
    }
    if (buf.trim()) rawTokens.push(buf.trim());

    const parsed = [];
    let rank = 0;
    let cnBoundaryIndex = -1;

    rawTokens.forEach((raw) => {
      if (raw === '__CN_01_BOUNDARY__') {
        explicitCnBoundaryMarker = true;
        cnBoundaryIndex = parsed.length;
        return;
      }

      // Rule 2: Handle supplier pre-blend "(and)" without inflating rank
      const andParts = raw.split(/\s*\(and\)\s*/i).map((s) => s.trim()).filter(Boolean);
      rank += 1;
      const isPreblend = andParts.length > 1;

      andParts.forEach((part) => {
        // Rule 6: Preserve [nano] / (nano) before stripping non-canonical punctuation
        const isNano = /[\[\(]\s*nano\s*[\]\)]/i.test(part);
        const isOrganicStar = /\*/.test(part);

        // Clean organic stars and slash synonyms like "Water\Aqua\Eau" -> primary
        let display = part.replace(/\*+/g, '').replace(/\.$/, '').trim();
        let lookupStr = display.replace(/[\[\(]\s*nano\s*[\]\)]/gi, '').trim();

        // Handle slash/backslash multilingual aliases ("Aqua / Water", "Water\Aqua\Eau")
        const slashCandidates = lookupStr.split(/[\\\/]/).map((s) => s.trim()).filter(Boolean);
        let matched = ALIAS_MAP.get(normalizeKey(lookupStr)) || null;
        if (!matched && slashCandidates.length > 1) {
          for (const cand of slashCandidates) {
            const hit = ALIAS_MAP.get(normalizeKey(cand));
            if (hit) { matched = hit; break; }
          }
        }
        // Also try stripping trailing Chinese parenthetical explanations e.g. "生育酚（维生素E）"
        if (!matched) {
          const strippedParen = lookupStr.replace(/[\(（][^\)）]*[\)）]/g, '').trim();
          matched = ALIAS_MAP.get(normalizeKey(strippedParen)) || null;
        }

        // Rule 3: CI NNNNN 5-digit color index regex routing
        const ciMatch = display.match(/\bCI\s*(\d{5})\b/i);
        const isColorant = Boolean(ciMatch);

        // Rule 1: Detect 4-part Botanical Latin Binomial (e.g. Camellia Sinensis Leaf Extract)
        const isBotanicalBinomial = /^[A-Z][a-z]+\s+[a-z]+\s+(Leaf|Root|Flower|Seed|Fruit|Bark|Stem|Peel|Kernel|Oil)\s+(Extract|Oil|Water|Juice|Powder|Butter)/i.test(display);

        // Rule 6: Check 30+ Essential Oil & Fragrance Allergens
        const allergenHits = [];
        ALLERGEN_PATTERNS.forEach((p) => {
          if (p.re.test(display)) allergenHits.push({ label: p.label, type: p.type });
        });

        parsed.push({
          rank,
          raw: part,
          display: isNano && !/\[nano\]/i.test(display) ? `${display} [nano]` : display,
          canonical: matched ? matched.canonical : display,
          cnName: matched ? matched.cn : null,
          role: isColorant
            ? `法定着色剂 (${ciMatch[0].toUpperCase()} · 独立色号表)`
            : matched
              ? matched.role
              : isBotanicalBinomial
                ? '四段式植物拉丁双名提取物 (完整词元保留)'
                : inferFallbackCategory(display),
          matchedId: matched ? matched.id : null,
          activeId: matched ? matched.activeId || null : null,
          riskTag: matched ? matched.riskTag || null : null,
          isAnchor1Pct: Boolean(matched && matched.isAnchor1Pct),
          isPreblend,
          isNano,
          isOrganicStar,
          isColorant,
          isBotanicalBinomial,
          allergens: allergenHits,
        });
      });
    });

    return { tokens: parsed, explicitCnBoundaryMarker, cnBoundaryIndex };
  }

  /**
   * Fail-Closed Quality & Truncation Gate
   */
  function evaluateFailClosed(rawText, tokens) {
    const reasons = [];
    if (/\.\.\.|…|等等|略\s*$/.test(rawText)) {
      reasons.push('检测到省略号或截断字样（… / 等），配料表不完整。');
    }
    const openP = (rawText.match(/[\(（]/g) || []).length;
    const closeP = (rawText.match(/[\)）]/g) || []).length;
    if (Math.abs(openP - closeP) > 0) {
      reasons.push('括号未成对闭合，疑似曲面瓶身 OCR 扫描裁切残缺。');
    }
    if (tokens.length < 3) {
      reasons.push('有效成分词元少于 3 项，无法构成完整化妆品配方骨架。');
    }
    const hasBase = tokens.some((t) =>
      /solvent-water|hum-|emo-|sol-/.test(t.matchedId || '') ||
      /water|aqua|水|oil|油|glycerin|甘油|glycol|二醇|silicone|硅氧烷/i.test(t.display)
    );
    if (tokens.length >= 3 && !hasBase) {
      reasons.push('未检测到基础溶剂或油脂基质（如水/多元醇/油脂），疑似仅截取了瓶身中后段配料。');
    }

    return {
      tripped: reasons.length > 0,
      reasons,
    };
  }

  /**
   * Main entry: parse raw INCI string -> full structured diagnostic report
   */
  function analyzeINCI(rawText) {
    const cleanInput = String(rawText || '').trim();
    if (!cleanInput) return null;

    const { tokens, explicitCnBoundaryMarker, cnBoundaryIndex } = smartTokenize(cleanInput);
    const failClosed = evaluateFailClosed(cleanInput, tokens);

    // Auto-detect market standard (System judges first!)
    const cnCharCount = (cleanInput.match(/[\u4e00-\u9fa5]/g) || []).length;
    const isChineseMarket = explicitCnBoundaryMarker || cnCharCount > Math.max(6, cleanInput.length * 0.15);

    // Determine concentration boundary index
    let boundaryIndex = -1;
    let boundaryType = '';
    let boundaryExplanation = '';

    if (explicitCnBoundaryMarker && cnBoundaryIndex >= 0) {
      boundaryIndex = cnBoundaryIndex;
      boundaryType = '中国法规 0.1%（w/w）强制分界线（已精确定位）';
      boundaryExplanation = '依据《化妆品标签管理办法》，分界线以下“其他微量成分”均 ≤0.1% 且法规允许不按含量降序排列。胜肽、维 A 醇等 ppm 级高效活性物位于此区完全正常。';
    } else if (isChineseMarket) {
      const anchorIdx = tokens.findIndex((t, idx) => idx >= 3 && (t.isAnchor1Pct || t.isColorant));
      boundaryIndex = anchorIdx;
      boundaryType = anchorIdx >= 0 ? '中国备案 0.1%–1% 经验推算锚点（原文本未粘贴“其他微量成分”字样）' : '中文配料表（建议完整复制含“其他微量成分”行以精准定位 0.1% 线）';
      boundaryExplanation = '未检测到显式“其他微量成分”分隔词，系统依据常见低添加防腐剂/增稠剂位置给出近似参考锚点，仅供辅助判断。';
    } else {
      const anchorIdx = tokens.findIndex((t, idx) => idx >= 2 && (t.isAnchor1Pct || t.allergens.some((a) => a.type === 'fragrance')));
      boundaryIndex = anchorIdx;
      boundaryType = anchorIdx >= 0 ? `欧美 1% 浓度推算锚点（以第 #${tokens[anchorIdx].rank} 位 ${tokens[anchorIdx].display} 倒推）` : '欧美 INCI 体系（未检出苯氧乙醇/香精等典型 1% 锚点）';
      boundaryExplanation = '欧美法规允许含量 ≤1% 的成分按任意顺序排列；借助欧盟法定上限 1% 的苯氧乙醇或典型低添加增稠剂/香精可推算 1% 分界线，分界线后的排序不代表浓度高低。';
    }

    // Aggregate warnings & highlights
    const nanoItems = tokens.filter((t) => t.isNano);
    const allergenMap = new Map();
    tokens.forEach((t) => {
      t.allergens.forEach((a) => {
        if (!allergenMap.has(a.label)) allergenMap.set(a.label, { ...a, source: t.display, rank: t.rank });
      });
    });
    const allergens = Array.from(allergenMap.values());
    const matchedActives = tokens.filter((t) => t.activeId);
    const colorants = tokens.filter((t) => t.isColorant);
    const preblends = tokens.filter((t) => t.isPreblend);
    const exposureAlerts = tokens.filter((t) => t.riskTag).map((t) => ({
      name: t.cnName || t.display,
      rank: t.rank,
      detail: t.riskTag,
    }));

    return {
      market: isChineseMarket ? 'CN' : 'EU/US',
      marketLabel: isChineseMarket ? '中国备案中文标准 (0.1% 规则)' : '欧美 INCI 国际标准 (1% 规则)',
      totalTokens: tokens.length,
      uniqueRanks: tokens.length ? tokens[tokens.length - 1].rank : 0,
      tokens,
      failClosed,
      boundary: {
        index: boundaryIndex,
        type: boundaryType,
        explanation: boundaryExplanation,
      },
      summary: {
        activesCount: matchedActives.length,
        allergens,
        nanoItems,
        colorants,
        preblends,
        exposureAlerts,
      },
    };
  }

  const SAMPLE_FORMULAS = [
    {
      id: 'sample-cn-peptide',
      label: '国货双A环肽精华 (含0.1%线)',
      text: '水、丁二醇、甘油、角鲨烷、辛酸/癸酸甘油三酯、二甲基异山梨醇、烟酰胺、羟丙基四氢吡喃三醇、1,2-己二醇、对羟基苯乙酮、其他微量成分：羟基频哪酮视黄酸酯、视黄醇、乙酰基六肽-8、棕榈酰五肽-4、环肽-161、神经酰胺 NP、生育酚（维生素E）、透明质酸钠'
    },
    {
      id: 'sample-eu-nano',
      label: '欧版防晒+精油+[nano]检验',
      text: 'Aqua / Water, Caprylic/Capric Triglyceride (and) Tocopherol, Zinc Oxide [nano], Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Glycerin, Camellia Sinensis Leaf Extract, Phenoxyethanol, Lavandula Angustifolia Oil, Linalool, Limonene, CI 77492'
    },
    {
      id: 'sample-fail-closed',
      label: '残缺OCR扫描 (触发Fail-Closed熔断)',
      text: 'Retinol, Niacinamide, Sodium Hyaluronate (Low MW...'
    }
  ];

  function isLikelyIngredientList(rawText) {
    const s = String(rawText || '').trim();
    if (s.length < 12) return false;
    const sepMatches = s.match(/[,，、;；\n]/g) || [];
    if (sepMatches.length >= 2) return true;
    if (/^(ingredients?|inci|全成分|成分表?|配料表?)\s*[:：]/i.test(s)) return true;
    return false;
  }

  function searchBaseIngredients(rawQuery) {
    const norm = normalizeKey(rawQuery).replace(/[-\s]/g, '');
    if (!norm) return [];
    return CANONICAL_DB.filter((entry) => {
      if (entry.activeId) return false; // Curated actives already served by Tier-1 Knowledge Graph
      const hay = normalizeKey(`${entry.cn} ${entry.canonical} ${entry.role} ${(entry.aliases || []).join(' ')}`);
      const compact = hay.replace(/[-\s]/g, '');
      return hay.includes(normalizeKey(rawQuery)) || compact.includes(norm);
    });
  }

  global.DermaINCI = {
    analyzeINCI,
    smartTokenize,
    isLikelyIngredientList,
    searchBaseIngredients,
    normalizeKey,
    CANONICAL_DB,
    SAMPLE_FORMULAS,
  };
})(window);

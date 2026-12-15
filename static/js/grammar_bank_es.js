// ====================================================================
// 🇪🇸 西班牙语 DELE 5 大核心语法底层闯关题库（零术语图解 + 剥洋葱透视）
// ====================================================================
window.GRAMMAR_LEVELS_ES = [
  {
    id: 'es_lvl1_gender_pronoun',
    badge: '西语第 1 关',
    title: '性数一致 & 冠词代词（告别阴阳性踩坑）',
    subtitle: '锁定名词阴阳性陷阱 + 宾格/与格代词 lo/la/le/se 一秒辨清',
    focusDesc: '西班牙语名词阴阳性例外(el problema/el agua/la mano)、形容词性数一致、直接宾语代词lo/la/los/las与间接宾语le/les/se连用',
    lesson: [
      { k: '核心铁律 1', t: '-ma 希腊词大多是阳性！', d: 'el problema, el tema, el sistema, el idioma 都是阳性；相反 la mano（手）、la foto（照片）、la radio 是阴性！' },
      { k: '核心铁律 2', t: 'el agua 但形容词仍是阴性', d: '以重读 a/ha 开头的阴性单数名词用 el（如 el agua fría, el águila），复数恢复 las aguas！' },
      { k: '核心铁律 3', t: 'le/les 遇到 lo/la 变 se', d: '给某人某物时不能说 *le lo doy*，必须把 le/les 改成 se → se lo doy（我把它给他）。' }
    ],
    questions: [
      {
        id: 'ES1-1', tier: '基础', tag: '-ma阳性名词例外',
        q: 'Tenemos que resolver _______ problema lo antes posible.',
        peel: 'Tenemos que resolver _______ <span class="gd-subj">problema</span> <span class="gd-mod">lo antes posible</span>.',
        opts: ['A. esta', 'B. este', 'C. estas', 'D. esto'], ans: 'B',
        why: 'problema 虽然以 -a 结尾，但它是希腊词源的阳性名词（el problema），单数阳性指示形容词选 este。',
        cn: '我们必须尽快解决这个问题。'
      },
      {
        id: 'ES1-2', tier: '基础', tag: 'el agua阴性形容词一致',
        q: 'En verano siempre prefiero beber el agua muy _______.',
        peel: '<span class="gd-mod">En verano</span> siempre prefiero beber <span class="gd-sig">el agua</span> muy _______.',
        opts: ['A. frío', 'B. fríos', 'C. fría', 'D. frías'], ans: 'C',
        why: 'agua 本质是阴性名词！只是为了避免 la agua 连读才借用阳性冠词 el，后面的形容词必须乖乖按阴性单数变 fría！',
        cn: '夏天我总是更喜欢喝冰凉的水。'
      },
      {
        id: 'ES1-3', tier: '进阶', tag: '与格+宾格代词变se',
        q: '¿Ya le entregaste el informe a María? — Sí, _______ entregué ayer.',
        peel: '¿Ya <span class="gd-sig">le</span> entregaste <span class="gd-subj">el informe</span> <span class="gd-mod">a María</span>? — Sí, _______ entregué ayer.',
        opts: ['A. le lo', 'B. se la', 'C. se lo', 'D. les lo'], ans: 'C',
        why: 'el informe 是阳性单数用 lo，a María 是与格 le；le + lo 碰撞必须变成 se lo！',
        cn: '你把报告交给玛丽亚了吗？——是的，昨天交给她了。'
      },
      {
        id: 'ES1-4', tier: '进阶', tag: 'la mano阴性例外',
        q: 'Me duele mucho _______ mano derecha desde ayer.',
        peel: 'Me duele mucho _______ <span class="gd-subj">mano</span> <span class="gd-sig">derecha</span> <span class="gd-mod">desde ayer</span>.',
        opts: ['A. el', 'B. la', 'C. los', 'D. un'], ans: 'B',
        why: 'mano 虽然以 -o 结尾，但它是高频阴性名词（la mano），后面 derecha 也是明确阴性信号！',
        cn: '从昨天开始我右手一直很痛。'
      }
    ]
  },
  {
    id: 'es_lvl2_ser_estar',
    badge: '西语第 2 关',
    title: 'Ser vs Estar vs Haber（西语第一生死关）',
    subtitle: '本质特征 vs 位置状态 vs 存在“有”，一套口诀全通杀',
    focusDesc: 'ser(本质/职业/时间/事件举办地) vs estar(人或物地理位置/临时状态/结果) vs haber(hay无定冠词存在)',
    lesson: [
      { k: '核心铁律 1', t: '人/建筑在哪用 estar，活动在哪办用 ser', d: 'El museo está en el centro（建筑位置）；La fiesta es en mi casa（活动举办地用 ser！）。' },
      { k: '核心铁律 2', t: 'Hay 后面不接定冠词 el/la', d: '表示“某地有某物”用 hay + un/muchos/数字；如果是“特定某物在哪”用 el/la + está！' },
      { k: '核心铁律 3', t: 'ser listo vs estar listo', d: 'ser listo = 聪明（本质）；estar listo = 准备好了（状态）。ser aburrido = 无聊的；estar aburrido = 感到无聊。' }
    ],
    questions: [
      {
        id: 'ES2-1', tier: '基础', tag: '活动举办地用ser',
        q: 'La reunión del equipo de marketing _______ en la sala 3 a las diez.',
        peel: '<span class="gd-subj">La reunión</span> <span class="gd-mod">del equipo de marketing</span> _______ <span class="gd-sig">en la sala 3 a las diez</span>.',
        opts: ['A. está', 'B. es', 'C. hay', 'D. son'], ans: 'B',
        why: '主语 La reunión 是一场“活动/会议”不是固定建筑物！表示活动在哪举办永远用 ser（单数 es）！',
        cn: '市场团队的会议十点在 3 号会议室举行。'
      },
      {
        id: 'ES2-2', tier: '基础', tag: 'hay vs estar区分',
        q: 'Perdone, ¿_______ una farmacia abierta cerca de esta estación?',
        peel: 'Perdone, ¿_______ <span class="gd-sig">una farmacia</span> abierta <span class="gd-mod">cerca de esta estación</span>?',
        opts: ['A. está', 'B. es', 'C. hay', 'D. están'], ans: 'C',
        why: '看到不定冠词 una farmacia（泛指“有没有一家药店”），表示存在毫不犹豫选 hay！',
        cn: '请问，这个车站附近有开着的药店吗？'
      },
      {
        id: 'ES2-3', tier: '进阶', tag: 'estar+过去分词表结果',
        q: 'No podemos entrar ahora porque la puerta _______ cerrada con llave.',
        peel: '<span class="gd-mod">No podemos entrar ahora porque</span> <span class="gd-subj">la puerta</span> _______ <span class="gd-sig">cerrada</span> con llave.',
        opts: ['A. es', 'B. hay', 'C. está', 'D. tiene'], ans: 'C',
        why: '表达“门现在处于被锁着的状态/结果”，用 estar + 过去分词（está cerrada）。',
        cn: '我们现在进不去，因为门锁着呢。'
      },
      {
        id: 'ES2-4', tier: '进阶', tag: 'estar listo表准备好',
        q: '¿Ya _______ listos para empezar la presentación?',
        peel: '<span class="gd-sig">¿Ya</span> _______ <span class="gd-sig">listos</span> <span class="gd-mod">para empezar la presentación</span>?',
        opts: ['A. sois', 'B. estáis', 'C. hay', 'D. tenéis'], ans: 'B',
        why: 'estar listo = 准备好了；ser listo = 聪明。这里问“准备好开始演讲了吗”，必须用 estar → estáis！',
        cn: '你们已经准备好开始做演讲了吗？'
      }
    ]
  },
  {
    id: 'es_lvl3_past_tenses',
    badge: '西语第 3 关',
    title: '过去时态铁三角（Indefinido vs Imperfecto）',
    subtitle: '“背景正在做 + 突然发生一件事”画面法秒分西语过去时',
    focusDesc: '简单过去时(Pretérito Indefinido 瞬间完成动作) vs 过去未完成时(Imperfecto 习惯/背景/描述) vs 现在完成时(esta semana/hoy/ya)',
    lesson: [
      { k: '核心铁律 1', t: '背景画布 Imperfecto，闪电动作 Indefinido', d: 'Mientras dormía（背景未完成）, sonó el teléfono（突然响了用简单过去）！' },
      { k: '核心铁律 2', t: '看时间信号词秒杀', d: 'ayer / la semana pasada / en 2020 → 简单过去；siempre / de niño / todos los días → 过去未完成；hoy / esta semana / todavía no → 现在完成（西班牙用法）。' }
    ],
    questions: [
      {
        id: 'ES3-1', tier: '基础', tag: '背景vs突然动作',
        q: 'Mientras yo _______ la cena, sonó el timbre de la puerta.',
        peel: '<span class="gd-sig">Mientras</span> <span class="gd-subj">yo</span> _______ la cena, <span class="gd-sig">sonó</span> el timbre <span class="gd-mod">de la puerta</span>.',
        opts: ['A. preparé', 'B. preparaba', 'C. he preparado', 'D. preparo'], ans: 'B',
        why: 'Mientras（正当……时）引导持续的背景动作，后半句 sonó 是突然打断的瞬间动作，背景必须用过去未完成时 preparaba！',
        cn: '正当我在准备晚饭的时候，门铃响了。'
      },
      {
        id: 'ES3-2', tier: '基础', tag: 'ayer触发简单过去时',
        q: 'Ayer por la tarde _______ con mis compañeros en una cafetería.',
        peel: '<span class="gd-sig">Ayer por la tarde</span> _______ <span class="gd-mod">con mis compañeros en una cafetería</span>.',
        opts: ['A. me reunía', 'B. me reúno', 'C. me reuní', 'D. me he reunido'], ans: 'C',
        why: 'Ayer por la tarde（昨天下午）是彻底结束的过去明确时间点，一次性完成动作选简单过去时 me reuní。',
        cn: '昨天下午我和同学们在一家咖啡馆碰了面。'
      },
      {
        id: 'ES3-3', tier: '进阶', tag: '童年习惯用Imperfecto',
        q: 'Cuando era niño, todos los veranos _______ a la casa de mis abuelos.',
        peel: '<span class="gd-sig">Cuando era niño, todos los veranos</span> _______ <span class="gd-mod">a la casa de mis abuelos</span>.',
        opts: ['A. fui', 'B. iba', 'C. he ido', 'D. voy'], ans: 'B',
        why: 'Cuando era niño + todos los veranos（小时候每个夏天）表示过去反复发生的习惯，必须用 ir 的过去未完成时 iba！',
        cn: '小时候，每年夏天我都会去爷爷奶奶家。'
      },
      {
        id: 'ES3-4', tier: '进阶', tag: 'esta semana现在完成时',
        q: 'Esta semana ya _______ tres capítulos de la novela en español.',
        peel: '<span class="gd-sig">Esta semana ya</span> _______ tres capítulos <span class="gd-mod">de la novela en español</span>.',
        opts: ['A. leía', 'B. leeré', 'C. he leído', 'D. leíste'], ans: 'C',
        why: 'Esta semana（本周尚未结束）+ ya（已经）是 DELE 经典现在完成时信号词 → he leído。',
        cn: '这周我已经读完这本西语小说的三章了。'
      }
    ]
  },
  {
    id: 'es_lvl4_por_para',
    badge: '西语第 4 关',
    title: 'Por vs Para（DELE 必考双雄）',
    subtitle: '回头看原因途径用 por，往前看目的期限用 para',
    focusDesc: 'por(原因/感谢/价格交换/经过路径/时间段) vs para(目的para+动词原形/截止日期/收件人/观点para mí)',
    lesson: [
      { k: '核心铁律 1', t: 'Para = 箭头向前（目标/截止/给谁）', d: 'Estudio para aprobar（为了通过）；Es para mañana（明天截止）；Un regalo para ti（给你的礼物）；Para mí（在我看来）。' },
      { k: '核心铁律 2', t: 'Por = 原因/交换/穿过/方式', d: 'Gracias por tu ayuda（感谢原因）；Pagué 10 euros por el libro（价格交换）；Paseo por el parque（穿过公园）；por correo（通过邮件）。' }
    ],
    questions: [
      {
        id: 'ES4-1', tier: '基础', tag: 'para表截止日期',
        q: 'El profesor dijo que este ensayo es _______ el próximo lunes.',
        peel: '<span class="gd-mod">El profesor dijo que</span> <span class="gd-subj">este ensayo</span> es _______ <span class="gd-sig">el próximo lunes</span>.',
        opts: ['A. por', 'B. para', 'C. desde', 'D. hacia'], ans: 'B',
        why: '看到具体截止日期（el próximo lunes 下周一交作业），表示 Deadline 永远用 para！',
        cn: '老师说这篇论文下周一截止提交。'
      },
      {
        id: 'ES4-2', tier: '基础', tag: 'por表原因感谢',
        q: 'Muchas gracias _______ ayudarme a preparar el examen DELE.',
        peel: '<span class="gd-sig">Muchas gracias</span> _______ ayudarme <span class="gd-mod">a preparar el examen DELE</span>.',
        opts: ['A. para', 'B. por', 'C. a', 'D. con'], ans: 'B',
        why: 'gracias por + 名词/动词原形 是铁打的固定搭配，表示感谢的原因！',
        cn: '非常感谢你帮我准备 DELE 考试。'
      },
      {
        id: 'ES4-3', tier: '进阶', tag: 'por表方式/价格交换',
        q: 'Te enviaré los apuntes de gramática _______ correo electrónico esta noche.',
        peel: 'Te enviaré <span class="gd-subj">los apuntes</span> <span class="gd-mod">de gramática</span> _______ <span class="gd-sig">correo electrónico</span> esta noche.',
        opts: ['A. para', 'B. por', 'C. hasta', 'D. sobre'], ans: 'B',
        why: '通过某种通讯/交通途径（por correo, por teléfono, por avión）一律用 por！',
        cn: '今晚我会通过电子邮件把语法笔记发给你。'
      },
      {
        id: 'ES4-4', tier: '进阶', tag: 'para表目的',
        q: 'Escucho pódcasts todos los días _______ mejorar mi comprensión auditiva.',
        peel: 'Escucho pódcasts <span class="gd-mod">todos los días</span> _______ <span class="gd-sig">mejorar mi comprensión auditiva</span>.',
        opts: ['A. por', 'B. de', 'C. para', 'D. en'], ans: 'C',
        why: '“为了提高听力”表达明确目的，para + 动词原形（mejorar）！',
        cn: '我每天听播客是为了提高我的听力理解能力。'
      }
    ]
  },
  {
    id: 'es_lvl5_subjuntivo',
    badge: '西语第 5 关',
    title: '虚拟式核心触发器（Subjuntivo 破局）',
    subtitle: '掌握“愿望/情感/否定观点 + 将来 cuando/para que”，告别虚拟式恐惧',
    focusDesc: '西班牙语现在虚拟式触发场景：esperar/querer que、no creer que、es importante que、para que、表将来的cuando',
    lesson: [
      { k: '核心铁律 1', t: 'WEIRDO 主句 + que + 不同主语 → 虚拟式', d: 'Quiero que vengas（我希望你来）；No creo que sea fácil（我不认为简单）；Es importante que estudies（你学习很重要）。' },
      { k: '核心铁律 2', t: 'para que 永远虚拟；cuando 表将来用虚拟', d: 'Te explico para que entiendas（为了让你懂）；Cuando llegues a casa, llámame（等你到家时给我打电话）。' }
    ],
    questions: [
      {
        id: 'ES5-1', tier: '基础', tag: 'esperar que触发虚拟式',
        q: 'Espero que _______ un excelente viaje a Madrid este verano.',
        peel: '<span class="gd-sig">Espero que</span> _______ un excelente viaje <span class="gd-mod">a Madrid este verano</span>.',
        opts: ['A. tienes', 'B. tengas', 'C. tendrás', 'D. tenías'], ans: 'B',
        why: 'Espero que（我希望……）表达主观愿望且前后主语不同，必须触发 tener 的现在虚拟式 tengas！',
        cn: '我希望你今年夏天的马德里之旅玩得非常开心。'
      },
      {
        id: 'ES5-2', tier: '基础', tag: 'cuando表将来用虚拟式',
        q: 'Avísame por mensaje cuando _______ al aeropuerto, por favor.',
        peel: 'Avísame <span class="gd-mod">por mensaje</span> <span class="gd-sig">cuando</span> _______ al aeropuerto, por favor.',
        opts: ['A. llegas', 'B. llegarás', 'C. llegues', 'D. llegaste'], ans: 'C',
        why: 'cuando 后面绝对不接将来时！表达“将来某个时候（等你到机场时）”必须用现在虚拟式 llegues（llegar 拼写变 g→gu）。',
        cn: '你到机场的时候请发消息告诉我一声。'
      },
      {
        id: 'ES5-3', tier: '进阶', tag: 'no creer que否定触发虚拟',
        q: 'No creo que ese restaurante _______ abierto los domingos por la noche.',
        peel: '<span class="gd-sig">No creo que</span> <span class="gd-subj">ese restaurante</span> _______ abierto <span class="gd-mod">los domingos por la noche</span>.',
        opts: ['A. está', 'B. esté', 'C. es', 'D. será'], ans: 'B',
        why: '肯定观点 Creo que + 陈述式；否定观点 No creo que（我不认为……）必须触发虚拟式！开着门是状态用 estar → esté！',
        cn: '我觉得那家餐厅周日晚上应该没开门。'
      },
      {
        id: 'ES5-4', tier: '进阶', tag: 'para que永远接虚拟式',
        q: 'Te dejé las llaves en la mesa para que _______ entrar sin problemas.',
        peel: 'Te dejé las llaves <span class="gd-mod">en la mesa</span> <span class="gd-sig">para que</span> _______ entrar <span class="gd-mod">sin problemas</span>.',
        opts: ['A. puedes', 'B. podrás', 'C. puedas', 'D. pudiste'], ans: 'C',
        why: 'para que（以便、为了让你……）是铁打的虚拟式触发器，不管前面什么意思后面一律虚拟式 → puedas！',
        cn: '我把钥匙留在桌上了，好让你能顺利进去。'
      }
    ]
  }
];

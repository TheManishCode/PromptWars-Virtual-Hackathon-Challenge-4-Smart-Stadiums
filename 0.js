
"use strict";

/* ============================================================
   StadiumSense AI — pure business logic
   This block is mirrored byte-for-byte inside stadiumsense.html
   so the app runs standalone while staying testable in Node.
   ============================================================ */

const STADIUM_KB = {
  venue: "Meridian Field",
  gates: [
    { id: "gate-a", name: "Gate A", location: "North plaza", accessible: true, notes: "Step-free, nearest to accessible parking" },
    { id: "gate-b", name: "Gate B", location: "East concourse", accessible: true, notes: "Family and sensory-friendly lane" },
    { id: "gate-c", name: "Gate C", location: "South plaza", accessible: true, notes: "Primary gate for Sections 100-120" },
    { id: "gate-d", name: "Gate D", location: "West concourse", accessible: false, notes: "Stairs only, use Gate C for wheelchair access" }
  ],
  transport: {
    shuttle: "Downtown shuttle departs every 15 minutes from the North plaza transit hub, 3 hours pre-match through 2 hours post-match.",
    metro: "Meridian Central metro station is a 10-minute walk from Gate A.",
    rideshare: "Rideshare pickup/drop-off is at Lot D, not at the gates, to keep pedestrian routes clear."
  },
  accessibility: "Wheelchair seating is available in Sections 108, 114, and 130. Sensory rooms are located near Gate B and Gate C. Companion seating is available on request at any gate.",
  sustainability: [
    "Reusable cup program: return your cup at any kiosk for a refill discount.",
    "Free water refill stations are located at every gate and on each concourse level.",
    "Shuttle and metro use is encouraged over rideshare to reduce match-day emissions.",
    "Waste sorting stations (compost / recycle / landfill) are on every concourse."
  ],
  amenities: "Cooling and water stations are on every concourse. First aid is located behind Sections 105, 120, and 135."
};

const ZONES = [
  { id: "gate-a", name: "Gate A" },
  { id: "gate-b", name: "Gate B" },
  { id: "gate-c", name: "Gate C" },
  { id: "gate-d", name: "Gate D" },
  { id: "concourse-n", name: "North concourse" },
  { id: "concourse-s", name: "South concourse" },
  { id: "section-100s", name: "Sections 100s" },
  { id: "section-130s", name: "Sections 130s" }
];

const SOP_KB = {
  lost_child: "Lost child protocol: stay with the child, radio dispatch with your zone, walk the child to the nearest guest services point, never leave them unattended, do not release them to anyone without staff verifying the guardian.",
  medical: "Medical emergency protocol: call dispatch immediately with exact zone and nature of emergency, clear space around the person, do not move them unless there is immediate danger, direct medical staff to the location on arrival.",
  severe_weather: "Severe weather protocol: await the official hold announcement from ops before directing fans, do not improvise evacuation routes, direct fans to the nearest concourse away from open seating until an all-clear is given.",
  evacuation: "Evacuation protocol: only initiate on explicit instruction from ops command, direct fans to the nearest marked exit (never the one they entered through if it's congested), assist fans who need mobility support first."
};

const LANG_CODES = { English: "en-US", Spanish: "es-ES", Portuguese: "pt-BR", French: "fr-FR", Hindi: "hi-IN", Japanese: "ja-JP", Arabic: "ar-SA" };

/**
 * Classify a zone occupancy percentage into a status level.
 * Clamps input to [0, 100]; throws TypeError on non-numbers.
 */
function occupancyStatus(percent) {
  if (typeof percent !== "number" || Number.isNaN(percent)) {
    throw new TypeError("occupancyStatus expects a number, got " + typeof percent);
  }
  const p = Math.min(100, Math.max(0, percent));
  if (p >= 85) return { level: "critical", label: "At capacity" };
  if (p >= 65) return { level: "elevated", label: "Filling up" };
  if (p >= 30) return { level: "normal", label: "Moderate" };
  return { level: "low", label: "Light" };
}

const INCIDENT_KEYWORDS = {
  critical: ["medical", "collapse", "fire", "crush", "weapon", "unconscious", "seizure"],
  high: ["fight", "trapped", "blocked exit", "smoke", "injury", "fainted"],
  medium: ["lost child", "long queue", "overcrowd", "spill", "broken"]
};

/**
 * Keyword-based incident classification used when the AI call
 * fails or times out. Checks the most severe tier first.
 */
function classifyIncidentFallback(text) {
  if (typeof text !== "string" || text.trim() === "") {
    return {
      severity: "unknown",
      category: "unclassified",
      rationale: "No incident text was provided; classified by offline rules because AI was unavailable."
    };
  }
  const t = text.toLowerCase();
  if (INCIDENT_KEYWORDS.critical.some(function (k) { return t.includes(k); })) {
    return {
      severity: "critical",
      category: "safety",
      rationale: "Matched a critical safety keyword; classified by offline rules because AI was unavailable."
    };
  }
  if (INCIDENT_KEYWORDS.high.some(function (k) { return t.includes(k); })) {
    return {
      severity: "high",
      category: "safety",
      rationale: "Matched a high-priority safety keyword; classified by offline rules because AI was unavailable."
    };
  }
  if (INCIDENT_KEYWORDS.medium.some(function (k) { return t.includes(k); })) {
    return {
      severity: "medium",
      category: "operations",
      rationale: "Matched an operations keyword; classified by offline rules because AI was unavailable."
    };
  }
  return {
    severity: "low",
    category: "general",
    rationale: "No priority keywords matched; classified by offline rules because AI was unavailable."
  };
}

/**
 * Sanitize free-text input before display, storage, or sending
 * to the model: truncate, strip control chars and angle brackets, trim.
 */
function sanitizeUserText(input, maxLength) {
  if (maxLength === undefined) maxLength = 500;
  if (typeof input !== "string") return "";
  return input
    .slice(0, maxLength)
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/[<>]/g, "")
    .trim();
}

/**
 * A zone id is valid only if it appears in the known allowlist.
 */
function isValidZoneId(zoneId, knownZoneIds) {
  return Array.isArray(knownZoneIds) && knownZoneIds.indexOf(zoneId) !== -1;
}

/**
 * A volunteer accreditation id is valid only if it matches the
 * badge format issued to checked-in volunteers: 1-4 letters, a dash,
 * 2-6 digits (e.g. "V-1042"). Used to gate task submission/acceptance.
 */
function isValidVolunteerId(id) {
  if (typeof id !== "string") return false;
  return /^[A-Za-z]{1,4}-\d{2,6}$/.test(id.trim());
}

/**
 * Parse a free-text comma-separated language list into a trimmed,
 * de-duplicated (case-insensitive) array, capped at 8 entries.
 */
function parseLanguageList(raw) {
  if (typeof raw !== "string") return [];
  const seen = {};
  const out = [];
  raw.split(",").forEach(function (part) {
    const lang = part.trim();
    if (!lang || seen[lang.toLowerCase()]) return;
    seen[lang.toLowerCase()] = true;
    out.push(lang);
  });
  return out.slice(0, 8);
}

/**
 * Detect a cluster: `threshold` or more incidents in the same zone
 * within the trailing time window ending at referenceTimeMs.
 */
function detectCluster(incidents, zoneId, referenceTimeMs, windowMinutes, threshold) {
  if (windowMinutes === undefined) windowMinutes = 10;
  if (threshold === undefined) threshold = 2;
  if (!Array.isArray(incidents)) return false;
  const windowMs = windowMinutes * 60000;
  let count = 0;
  for (let i = 0; i < incidents.length; i++) {
    const inc = incidents[i];
    if (!inc || inc.zoneId !== zoneId || typeof inc.timestampMs !== "number") continue;
    const age = referenceTimeMs - inc.timestampMs;
    if (age >= 0 && age <= windowMs) count++;
  }
  return count >= threshold;
}

/**
 * Keyword-routed answer from the static venue knowledge base,
 * used when the AI call fails or times out.
 */
/* Offline fallback answers, translated into every LANG_CODES language other than
   English (which is always composed live from the kb argument). This is what fans
   actually see when the Claude API call fails/is unreachable, so it must not be
   English-only regardless of the selected language — see FALLBACK_I18N. */
const FALLBACK_I18N = {
  Spanish: {
    generic: "No estoy seguro de eso — por favor pregunte a un miembro del personal o visite el punto de servicios al espectador más cercano.",
    accessibility: "Hay asientos para sillas de ruedas disponibles en las Secciones 108, 114 y 130. Las salas sensoriales están ubicadas cerca de la Puerta B y la Puerta C. Los asientos de acompañante están disponibles bajo solicitud en cualquier puerta.",
    transport: "El shuttle al centro sale cada 15 minutos desde el centro de transporte de la plaza norte, desde 3 horas antes hasta 2 horas después del partido. La estación de metro Meridian Central está a 10 minutos a pie de la Puerta A. La recogida y bajada de viajes compartidos es en el Lote D, no en las puertas, para mantener despejadas las rutas peatonales.",
    sustainability: "Programa de vasos reutilizables: devuelva su vaso en cualquier kiosco para obtener un descuento en la recarga. Hay estaciones gratuitas de recarga de agua en cada puerta y en cada nivel del pasillo. Se recomienda usar el shuttle o el metro en lugar de viajes compartidos para reducir las emisiones del día del partido. Hay estaciones de clasificación de residuos (compost / reciclaje / vertedero) en cada pasillo.",
    amenities: "Las estaciones de enfriamiento y agua están en cada pasillo. Los primeros auxilios están ubicados detrás de las Secciones 105, 120 y 135.",
    gates: "Puerta A — Plaza norte. Sin escalones, la más cercana al estacionamiento accesible. Puerta B — Pasillo este. Carril apto para familias y sensorialmente amigable. Puerta C — Plaza sur. Puerta principal para las Secciones 100-120. Puerta D — Pasillo oeste. Solo escaleras, use la Puerta C para acceso en silla de ruedas.",
    notCertain: "No estoy seguro de eso — por favor pregunte al personal. Mientras tanto: "
  },
  Portuguese: {
    generic: "Não tenho certeza sobre isso — por favor, pergunte a um membro da equipe ou visite o ponto de atendimento ao torcedor mais próximo.",
    accessibility: "Assentos para cadeira de rodas estão disponíveis nas Seções 108, 114 e 130. As salas sensoriais ficam perto do Portão B e do Portão C. Assentos para acompanhante estão disponíveis mediante solicitação em qualquer portão.",
    transport: "O shuttle para o centro sai a cada 15 minutos do centro de transporte da praça norte, desde 3 horas antes até 2 horas depois da partida. A estação de metrô Meridian Central fica a 10 minutos a pé do Portão A. O embarque e desembarque de caronas compartilhadas é no Lote D, não nos portões, para manter as rotas de pedestres livres.",
    sustainability: "Programa de copos reutilizáveis: devolva seu copo em qualquer quiosque para um desconto na recarga. Estações gratuitas de reabastecimento de água ficam em cada portão e em cada nível do corredor. O uso de shuttle e metrô é incentivado em vez de caronas compartilhadas para reduzir as emissões no dia da partida. Estações de triagem de resíduos (compostagem / reciclagem / aterro) ficam em cada corredor.",
    amenities: "Estações de resfriamento e água ficam em cada corredor. Os primeiros socorros ficam atrás das Seções 105, 120 e 135.",
    gates: "Portão A — Praça norte. Sem degraus, o mais próximo do estacionamento acessível. Portão B — Corredor leste. Faixa adequada para famílias e sensorialmente amigável. Portão C — Praça sul. Portão principal para as Seções 100-120. Portão D — Corredor oeste. Somente escadas, use o Portão C para acesso em cadeira de rodas.",
    notCertain: "Não tenho certeza sobre isso — por favor, pergunte à equipe. Enquanto isso: "
  },
  French: {
    generic: "Je ne suis pas certain de cela — veuillez demander à un membre du personnel ou vous rendre au point d'accueil des spectateurs le plus proche.",
    accessibility: "Des places pour fauteuils roulants sont disponibles dans les sections 108, 114 et 130. Les salles sensorielles se trouvent près de la Porte B et de la Porte C. Des places accompagnateur sont disponibles sur demande à n'importe quelle porte.",
    transport: "La navette pour le centre-ville part toutes les 15 minutes depuis le pôle de transport de la place nord, de 3 heures avant à 2 heures après le match. La station de métro Meridian Central est à 10 minutes à pied de la Porte A. La prise en charge et la dépose des covoiturages se font au Lot D, et non aux portes, afin de garder les voies piétonnes dégagées.",
    sustainability: "Programme de gobelets réutilisables : rapportez votre gobelet à n'importe quel kiosque pour une remise sur la recharge. Des stations gratuites de recharge en eau se trouvent à chaque porte et à chaque niveau du couloir. L'utilisation de la navette et du métro est encouragée plutôt que le covoiturage afin de réduire les émissions le jour du match. Des stations de tri des déchets (compost / recyclage / décharge) se trouvent à chaque niveau du couloir.",
    amenities: "Des stations de rafraîchissement et d'eau se trouvent à chaque niveau du couloir. Les premiers secours se trouvent derrière les sections 105, 120 et 135.",
    gates: "Porte A — Place nord. Sans marches, la plus proche du parking accessible. Porte B — Couloir est. Voie adaptée aux familles et aux personnes sensibles. Porte C — Place sud. Porte principale pour les sections 100-120. Porte D — Couloir ouest. Escaliers uniquement, utilisez la Porte C pour l'accès en fauteuil roulant.",
    notCertain: "Je ne suis pas certain de cela — veuillez demander au personnel. En attendant : "
  },
  Hindi: {
    generic: "मुझे इसके बारे में पूरा यकीन नहीं है — कृपया किसी स्टाफ सदस्य से पूछें या नज़दीकी गेस्ट सर्विसेज़ पॉइंट पर जाएँ।",
    accessibility: "व्हीलचेयर सीटिंग सेक्शन 108, 114 और 130 में उपलब्ध है। सेंसरी रूम गेट B और गेट C के पास स्थित हैं। साथी बैठने की सुविधा किसी भी गेट पर अनुरोध पर उपलब्ध है।",
    transport: "डाउनटाउन शटल हर 15 मिनट में नॉर्थ प्लाज़ा ट्रांज़िट हब से रवाना होती है, मैच से 3 घंटे पहले से मैच के 2 घंटे बाद तक। मेरिडियन सेंट्रल मेट्रो स्टेशन गेट A से 10 मिनट की पैदल दूरी पर है। राइडशेयर पिकअप/ड्रॉप-ऑफ़ लॉट D पर है, गेटों पर नहीं, ताकि पैदल मार्ग साफ़ रहें।",
    sustainability: "पुनः प्रयोज्य कप कार्यक्रम: रिफिल छूट के लिए अपना कप किसी भी कियोस्क पर लौटाएँ। हर गेट और हर कॉनकोर्स स्तर पर मुफ़्त पानी रिफिल स्टेशन उपलब्ध हैं। मैच-डे उत्सर्जन कम करने के लिए राइडशेयर की बजाय शटल और मेट्रो के उपयोग को प्रोत्साहित किया जाता है। हर कॉनकोर्स पर वेस्ट सॉर्टिंग स्टेशन (कंपोस्ट / रीसाइकल / लैंडफ़िल) मौजूद हैं।",
    amenities: "कूलिंग और पानी के स्टेशन हर कॉनकोर्स पर हैं। प्राथमिक चिकित्सा सेक्शन 105, 120 और 135 के पीछे स्थित है।",
    gates: "गेट A — नॉर्थ प्लाज़ा। बिना सीढ़ियों के, एक्सेसिबल पार्किंग के सबसे नज़दीक। गेट B — ईस्ट कॉनकोर्स। परिवार और संवेदी-अनुकूल लेन। गेट C — साउथ प्लाज़ा। सेक्शन 100-120 के लिए मुख्य गेट। गेट D — वेस्ट कॉनकोर्स। केवल सीढ़ियाँ, व्हीलचेयर पहुँच के लिए गेट C का उपयोग करें।",
    notCertain: "मुझे इसके बारे में पूरा यकीन नहीं है — कृपया स्टाफ से पूछें। तब तक: "
  },
  Japanese: {
    generic: "その件については確信が持てません — スタッフにお尋ねいただくか、最寄りのゲストサービスポイントへお越しください。",
    accessibility: "車椅子席は108、114、130セクションでご利用いただけます。センサリールームはゲートBとゲートCの近くにあります。同伴者席はどのゲートでもリクエストによりご利用いただけます。",
    transport: "ダウンタウン行きシャトルは、試合開始3時間前から終了2時間後まで、ノースプラザ交通ハブから15分ごとに出発します。メリディアン・セントラル駅はゲートAから徒歩10分です。ライドシェアの乗降は、歩行者ルートを確保するためゲートではなくロットDで行われます。",
    sustainability: "リユースカッププログラム：どのキオスクでもカップを返却すると詰め替え割引を受けられます。無料の給水ステーションは各ゲートおよび各コンコースレベルにあります。試合当日の排出量削減のため、ライドシェアよりもシャトルや地下鉄のご利用が推奨されています。各コンコースには廃棄物分別ステーション（堆肥／リサイクル／埋立）があります。",
    amenities: "冷却・給水ステーションは各コンコースにあります。応急処置所はセクション105、120、135の裏手にあります。",
    gates: "ゲートA — ノースプラザ。段差なし、アクセシブル駐車場に最も近い。ゲートB — イーストコンコース。ファミリー・センサリーフレンドリーレーン。ゲートC — サウスプラザ。セクション100〜120のメインゲート。ゲートD — ウェストコンコース。階段のみ、車椅子でのアクセスはゲートCをご利用ください。",
    notCertain: "その件については確信が持てません — スタッフにお尋ねください。それまでの間: "
  },
  Arabic: {
    generic: "لست متأكدًا من ذلك — يرجى سؤال أحد أعضاء الطاقم أو التوجه إلى أقرب نقطة خدمات للجمهور.",
    accessibility: "تتوفر مقاعد الكراسي المتحركة في الأقسام 108 و114 و130. تقع الغرف الحسية بالقرب من البوابة B والبوابة C. تتوفر مقاعد المرافقين عند الطلب في أي بوابة.",
    transport: "تنطلق الحافلة إلى وسط المدينة كل 15 دقيقة من مركز النقل في الساحة الشمالية، من 3 ساعات قبل المباراة حتى ساعتين بعدها. تبعد محطة مترو ميريديان سنترال 10 دقائق سيرًا على الأقدام من البوابة A. يتم صعود ونزول ركاب خدمات النقل التشاركي عند الموقف D، وليس عند البوابات، للحفاظ على مسارات المشاة خالية.",
    sustainability: "برنامج الأكواب القابلة لإعادة الاستخدام: أعد كوبك إلى أي كشك للحصول على خصم عند إعادة التعبئة. تتوفر محطات مجانية لإعادة تعبئة المياه عند كل بوابة وفي كل مستوى من الممر. يُشجَّع استخدام الحافلة والمترو بدلاً من خدمات النقل التشاركي لتقليل الانبعاثات يوم المباراة. تتوفر محطات فرز النفايات (سماد / إعادة تدوير / مكب) في كل ممر.",
    amenities: "تتوفر محطات التبريد والمياه في كل ممر. تقع نقطة الإسعافات الأولية خلف الأقسام 105 و120 و135.",
    gates: "البوابة A — الساحة الشمالية. بلا درجات، الأقرب لموقف السيارات المخصص لذوي الاحتياجات. البوابة B — الممر الشرقي. ممر مناسب للعائلات وصديق للحواس. البوابة C — الساحة الجنوبية. البوابة الرئيسية للأقسام 100-120. البوابة D — الممر الغربي. سلالم فقط، استخدم البوابة C للوصول بالكرسي المتحرك.",
    notCertain: "لست متأكدًا من ذلك — يرجى سؤال الطاقم. في هذه الأثناء: "
  }
};

function answerFromKBFallback(query, kb, language) {
  const i18n = FALLBACK_I18N[language];
  const generic = i18n ? i18n.generic : "I'm not certain about that — please ask a member of staff or visit the nearest guest services point.";
  if (typeof query !== "string" || !kb) return generic;
  const q = query.toLowerCase();
  if (q.includes("access") || q.includes("wheelchair") || q.includes("disab") || q.includes("companion seat")) {
    return i18n ? i18n.accessibility : kb.accessibility;
  }
  if (q.includes("shuttle") || q.includes("transport") || q.includes("metro") || q.includes("ride") || q.includes("bus") || q.includes("parking")) {
    return i18n ? i18n.transport : [kb.transport.shuttle, kb.transport.metro, kb.transport.rideshare].join(" ");
  }
  if (q.includes("sustain") || q.includes("recycle") || q.includes("reuse") || q.includes("environment") || q.includes("green") || q.includes("waste")) {
    return i18n ? i18n.sustainability : kb.sustainability.join(" ");
  }
  if (q.includes("water") || q.includes("cool") || q.includes("first aid") || q.includes("amenit")) {
    return i18n ? i18n.amenities : kb.amenities;
  }
  if (q.includes("gate")) {
    return i18n ? i18n.gates : kb.gates.map(function (g) {
      return g.name + " — " + g.location + ". " + g.notes + ".";
    }).join(" ");
  }
  return i18n ? (i18n.notCertain + i18n.amenities) : ("I'm not certain about that — please ask staff. In the meantime: " + kb.amenities);
}

/* ============================================================
   Indoor routing: weighted graph over the existing ZONES + A*.
   Nodes reuse the same zone ids used everywhere else in the app
   (no new fictional locations); edges add the walkable topology
   between them. Parallel stairs/lift edges between a concourse
   and its sections let the same two nodes have more than one
   route with different cost, accessibility and crowd profiles.
   ============================================================ */

const ROUTE_NODES = [
  { id: "gate-a", label: "Gate A", x: 50, y: 0 },
  { id: "gate-b", label: "Gate B", x: 90, y: 40 },
  { id: "gate-c", label: "Gate C", x: 50, y: 100 },
  { id: "gate-d", label: "Gate D", x: 10, y: 60 },
  { id: "concourse-n", label: "North concourse", x: 50, y: 25 },
  { id: "concourse-s", label: "South concourse", x: 50, y: 75 },
  { id: "section-130s", label: "Sections 130s", x: 50, y: 12 },
  { id: "section-100s", label: "Sections 100s", x: 50, y: 88 }
];

/* distance in metres, timeSec in seconds, crowdBias scales how much
   an edge's own congestion tracks the average occupancy of the zones
   it connects (lifts run quieter than the stairwell next to them). */
const ROUTE_EDGES = [
  { id: "e-gate-a-concourse-n", from: "gate-a", to: "concourse-n", distance: 40, timeSec: 30, wheelchair: true, stairs: false, lift: false, crowdBias: 1.0, lighting: "good", hazard: 0, width: "wide" },
  { id: "e-gate-b-concourse-n", from: "gate-b", to: "concourse-n", distance: 55, timeSec: 42, wheelchair: true, stairs: false, lift: false, crowdBias: 1.0, lighting: "good", hazard: 0, width: "wide" },
  { id: "e-gate-b-concourse-s", from: "gate-b", to: "concourse-s", distance: 60, timeSec: 46, wheelchair: true, stairs: false, lift: false, crowdBias: 1.0, lighting: "good", hazard: 0, width: "wide" },
  { id: "e-gate-d-concourse-n", from: "gate-d", to: "concourse-n", distance: 65, timeSec: 50, wheelchair: false, stairs: true, lift: false, crowdBias: 0.9, lighting: "poor", hazard: 0.2, width: "narrow" },
  { id: "e-gate-d-concourse-s", from: "gate-d", to: "concourse-s", distance: 58, timeSec: 45, wheelchair: false, stairs: true, lift: false, crowdBias: 0.9, lighting: "poor", hazard: 0.2, width: "narrow" },
  { id: "e-gate-c-concourse-s", from: "gate-c", to: "concourse-s", distance: 35, timeSec: 27, wheelchair: true, stairs: false, lift: false, crowdBias: 1.0, lighting: "good", hazard: 0, width: "wide" },
  { id: "e-concourse-ring", from: "concourse-n", to: "concourse-s", distance: 130, timeSec: 100, wheelchair: true, stairs: false, lift: false, crowdBias: 1.1, lighting: "good", hazard: 0, width: "wide" },
  { id: "e-stairs-130", from: "concourse-n", to: "section-130s", distance: 45, timeSec: 55, wheelchair: false, stairs: true, lift: false, crowdBias: 0.85, lighting: "poor", hazard: 0.15, width: "narrow" },
  { id: "e-lift-130", from: "concourse-n", to: "section-130s", distance: 70, timeSec: 65, wheelchair: true, stairs: false, lift: true, crowdBias: 0.55, lighting: "good", hazard: 0, width: "wide" },
  { id: "e-stairs-100", from: "concourse-s", to: "section-100s", distance: 40, timeSec: 50, wheelchair: false, stairs: true, lift: false, crowdBias: 0.85, lighting: "poor", hazard: 0.15, width: "narrow" },
  { id: "e-lift-100", from: "concourse-s", to: "section-100s", distance: 65, timeSec: 60, wheelchair: true, stairs: false, lift: true, crowdBias: 0.55, lighting: "good", hazard: 0, width: "wide" }
];

/* Route priorities. Each adjusts edge cost / filtering rather than
   the search algorithm itself — same A*, different weights. */
const ROUTE_MODES = {
  fastest: { label: "Fastest route", requireWheelchair: false, crowdWeight: 0, safetyWeight: 0, stairsPenalty: 0 },
  crowd: { label: "Least crowded route", requireWheelchair: false, crowdWeight: 140, safetyWeight: 0, stairsPenalty: 0 },
  wheelchair: { label: "Wheelchair-accessible route", requireWheelchair: true, crowdWeight: 40, safetyWeight: 0, stairsPenalty: 0 },
  safest: { label: "Safest route", requireWheelchair: false, crowdWeight: 30, safetyWeight: 120, stairsPenalty: 0 },
  family: { label: "Family-friendly route", requireWheelchair: false, crowdWeight: 60, safetyWeight: 20, stairsPenalty: 90 }
};

function nodeLabel(zoneId) {
  const n = ROUTE_NODES.find(function (nn) { return nn.id === zoneId; });
  return n ? n.label : zoneId;
}

/**
 * Fraction (0..1) of how congested an edge currently is, derived from
 * the live occupancy of the two zones it connects plus a per-edge bias
 * (e.g. a lift runs quieter than the stairwell beside it).
 */
function edgeCrowdFraction(edge, occupancyByZone) {
  if (!edge) return 0;
  const a = occupancyByZone && typeof occupancyByZone[edge.from] === "number" ? occupancyByZone[edge.from] : 0;
  const b = occupancyByZone && typeof occupancyByZone[edge.to] === "number" ? occupancyByZone[edge.to] : 0;
  const bias = typeof edge.crowdBias === "number" ? edge.crowdBias : 1;
  return Math.min(1, Math.max(0, ((a + b) / 2 / 100) * bias));
}

/**
 * Cost of traversing one edge under a given route mode/priority.
 * Returns Infinity when the mode has a hard requirement the edge
 * fails (e.g. wheelchair mode on a stairs-only edge) so A* simply
 * never considers it.
 */
function edgeCost(edge, mode, occupancyByZone) {
  const profile = ROUTE_MODES[mode] || ROUTE_MODES.fastest;
  if (profile.requireWheelchair && !edge.wheelchair) return Infinity;
  let cost = edge.distance;
  if (profile.crowdWeight) cost += edgeCrowdFraction(edge, occupancyByZone) * profile.crowdWeight;
  if (profile.safetyWeight) {
    const hazard = typeof edge.hazard === "number" ? edge.hazard : 0;
    const poorLight = edge.lighting === "poor" ? 0.5 : 0;
    cost += (hazard + poorLight) * profile.safetyWeight;
  }
  if (profile.stairsPenalty && edge.stairs) cost += profile.stairsPenalty;
  return cost;
}

/**
 * A* over ROUTE_NODES/ROUTE_EDGES, cost per edgeCost(), heuristic is
 * straight-line distance to the destination. The graph is small (a
 * handful of nodes) so open-set selection is a plain linear scan
 * rather than a binary heap.
 */
function findRoute(startId, endId, mode, occupancyByZone) {
  const empty = { reachable: false, mode: mode, path: [], steps: [], totalDistance: 0, totalTimeSec: 0 };
  const nodesById = {};
  ROUTE_NODES.forEach(function (n) { nodesById[n.id] = n; });
  if (!nodesById[startId] || !nodesById[endId]) return empty;

  if (startId === endId) {
    return { reachable: true, mode: mode, path: [startId], steps: [], totalDistance: 0, totalTimeSec: 0 };
  }

  const adjacency = {};
  ROUTE_NODES.forEach(function (n) { adjacency[n.id] = []; });
  ROUTE_EDGES.forEach(function (e) {
    adjacency[e.from].push(e);
    adjacency[e.to].push({
      id: e.id, from: e.to, to: e.from, distance: e.distance, timeSec: e.timeSec,
      wheelchair: e.wheelchair, stairs: e.stairs, lift: e.lift, crowdBias: e.crowdBias,
      lighting: e.lighting, hazard: e.hazard, width: e.width
    });
  });

  function heuristic(id) {
    const a = nodesById[id], b = nodesById[endId];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  const gScore = {};
  const fScore = {};
  const cameFrom = {};
  const cameFromEdge = {};
  gScore[startId] = 0;
  fScore[startId] = heuristic(startId);
  const open = [startId];
  const closed = {};

  while (open.length) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      const fi = fScore[open[i]] === undefined ? Infinity : fScore[open[i]];
      const fb = fScore[open[bestIdx]] === undefined ? Infinity : fScore[open[bestIdx]];
      if (fi < fb) bestIdx = i;
    }
    const current = open.splice(bestIdx, 1)[0];
    if (current === endId) break;
    closed[current] = true;

    adjacency[current].forEach(function (edge) {
      if (closed[edge.to]) return;
      const cost = edgeCost(edge, mode, occupancyByZone);
      if (!isFinite(cost)) return;
      const tentativeG = gScore[current] + cost;
      if (gScore[edge.to] === undefined || tentativeG < gScore[edge.to]) {
        gScore[edge.to] = tentativeG;
        fScore[edge.to] = tentativeG + heuristic(edge.to);
        cameFrom[edge.to] = current;
        cameFromEdge[edge.to] = edge;
        if (open.indexOf(edge.to) === -1) open.push(edge.to);
      }
    });
  }

  if (gScore[endId] === undefined) return empty;

  const path = [endId];
  const edgesUsed = [];
  let cur = endId;
  while (cur !== startId) {
    edgesUsed.unshift(cameFromEdge[cur]);
    cur = cameFrom[cur];
    path.unshift(cur);
  }

  let totalDistance = 0;
  let totalTimeSec = 0;
  const steps = edgesUsed.map(function (e) {
    totalDistance += e.distance;
    totalTimeSec += e.timeSec;
    return {
      from: e.from,
      to: e.to,
      distance: e.distance,
      timeSec: e.timeSec,
      stairs: !!e.stairs,
      lift: !!e.lift,
      wheelchair: !!e.wheelchair,
      crowd: edgeCrowdFraction(e, occupancyByZone)
    };
  });

  return { reachable: true, mode: mode, path: path, steps: steps, totalDistance: totalDistance, totalTimeSec: totalTimeSec };
}

/**
 * Deterministic, templated turn-by-turn text for a findRoute() result —
 * the offline fallback used when the AI explanation call is unavailable,
 * mirroring the pattern of answerFromKBFallback.
 */
function describeRoute(routeResult) {
  if (!routeResult || !routeResult.reachable) {
    return ["No route could be found — try a different starting point or destination, or ask a member of staff."];
  }
  if (!routeResult.steps.length) {
    return ["You're already at " + nodeLabel(routeResult.path[0]) + "."];
  }
  const lines = routeResult.steps.map(function (s) {
    let via = "";
    if (s.lift) via = " (via lift)";
    else if (s.stairs) via = " (via stairs)";
    const crowdNote = s.crowd >= 0.65 ? " — busy right now" : (s.crowd <= 0.25 ? " — currently quiet" : "");
    return "Head to " + nodeLabel(s.to) + via + ", about " + s.distance + "m / " + s.timeSec + "s" + crowdNote + ".";
  });
  const minutes = Math.round((routeResult.totalTimeSec / 60) * 10) / 10;
  lines.push("Total: about " + routeResult.totalDistance + "m, roughly " + minutes + " min.");
  return lines;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    STADIUM_KB: STADIUM_KB,
    ZONES: ZONES,
    SOP_KB: SOP_KB,
    LANG_CODES: LANG_CODES,
    FALLBACK_I18N: FALLBACK_I18N,
    occupancyStatus: occupancyStatus,
    classifyIncidentFallback: classifyIncidentFallback,
    sanitizeUserText: sanitizeUserText,
    isValidZoneId: isValidZoneId,
    isValidVolunteerId: isValidVolunteerId,
    parseLanguageList: parseLanguageList,
    detectCluster: detectCluster,
    answerFromKBFallback: answerFromKBFallback,
    ROUTE_NODES: ROUTE_NODES,
    ROUTE_EDGES: ROUTE_EDGES,
    ROUTE_MODES: ROUTE_MODES,
    nodeLabel: nodeLabel,
    edgeCrowdFraction: edgeCrowdFraction,
    edgeCost: edgeCost,
    findRoute: findRoute,
    describeRoute: describeRoute
  };
}

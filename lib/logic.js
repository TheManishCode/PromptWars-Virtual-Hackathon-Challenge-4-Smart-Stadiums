"use strict";

/* ============================================================
   StadiumSense AI — pure business logic
   Plain JS ported verbatim from the original prototype, kept
   framework-free so it stays testable in Node (lib/logic.test.js).
   Types for consumers live in lib/logic.d.ts.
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
  amenities: "Cooling and water stations are on every concourse. First aid is located behind Sections 105, 120, and 135.",
  guest_services: "Guest services points are located inside Gate A, inside Gate C, and on the North concourse. Lost children are cared for at guest services: staff stay with the child and dispatch verifies the guardian before any release. If you are separated from your group or lost, go to the nearest guest services point and staff will help you reconnect.",
  security: "Report unattended bags or suspicious behaviour to any steward or guest services point immediately — do not touch or move unattended items. Security reaches every zone by staff radio. In an emergency, follow steward instructions and use the nearest marked exit, not necessarily the gate you entered through."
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

/* Hand-authored, always-available translations for the highest-visibility
   static strings on the page (hero, scoreboard, nav, toggles) — keyed by
   the exact trimmed English source text. Applied instantly and offline by
   the whole-page translator before it ever calls the AI, so this specific
   set of strings is guaranteed to change language even if the API is
   unreachable; the AI batch call covers everything else on the page as a
   best-effort second pass. Every language object must have exactly the
   same key set (checked in logic.test.js) so a missing translation always
   surfaces as a test failure, not a silent English leftover in production. */
const PAGE_I18N_STATIC = {
  Spanish: {
    "Meridian": "Meridian",
    "Worldcup": "Mundial",
    "The FIFA World Cup 2026 comes to Meridian Field. One GenAI reasoning layer guides 60,000 fans in seven languages and hands ops the answer before the bottleneck happens.":
      "La Copa Mundial de la FIFA 2026 llega a Meridian Field. Una capa de razonamiento GenAI guía a 60.000 aficionados en siete idiomas y le da a las operaciones la respuesta antes de que ocurra el cuello de botella.",
    "Live": "En vivo",
    "Score board": "Marcador",
    "Upcoming": "Próximos",
    "Matches": "Partidos",
    "FIFA'26": "FIFA'26",
    "Point Table": "Tabla de posiciones",
    "Groups": "Grupos",
    "Match Fixtures": "Calendario de partidos",
    "Finished": "Finalizados",
    "Match Report ▸": "Informe del partido ▸",
    "Meridian Field": "Meridian Field",
    "Harbor Stadium": "Estadio Harbor",
    "Summit Park": "Parque Summit",
    "More": "Más",
    "See more matches": "Ver más partidos",
    "Discover": "Descubre",
    "Stadiums": "Estadios",
    "Gate A · North Plaza": "Puerta A · Plaza Norte",
    "Gate B · East Concourse": "Puerta B · Pasillo Este",
    "Gate C · South Plaza": "Puerta C · Plaza Sur",
    "Gate D · West Concourse": "Puerta D · Pasillo Oeste",
    "Venues": "Sedes",
    "Live pulse": "Pulso en vivo",
    "Tickets": "Entradas",
    "Fan zone": "Zona de aficionados",
    "Ops center": "Centro de operaciones",
    "News": "Noticias",
    "Volunteer With Us": "Sé voluntario",
    "Simple language": "Lenguaje simple",
    "High contrast": "Alto contraste",
    "Skip to content": "Saltar al contenido",
    "Step-free and nearest to accessible parking — the calm way in from the North plaza transit hub.": "Sin escalones y lo más cercano al aparcamiento accesible — la vía tranquila de acceso desde el centro de transporte de la plaza Norte.",
    "The family and sensory-friendly lane, beside the East concourse sensory room.": "El carril familiar y sensorialmente accesible, junto a la sala sensorial del vestíbulo Este.",
    "Primary gate for Sections 100–120 — the busiest door on match day. Watch the live badge.": "Puerta principal para las secciones 100–120 — la entrada más concurrida los días de partido. Fíjate en la insignia en vivo.",
    "Stairs only — wheelchair users are routed to Gate C. The assistant reroutes automatically.": "Solo escaleras — los usuarios de silla de ruedas son dirigidos a la puerta C. El asistente redirige automáticamente.",
    "Explore More": "Descubre más",
    "Pulse": "Pulso",
    "Eight zones around the bowl, coloured by live occupancy and refreshed every six seconds. The same numbers feed the fan assistant, so it routes people away from trouble before they walk into it.": "Ocho zonas alrededor del graderío, coloreadas según la ocupación en vivo y actualizadas cada seis segundos. Esos mismos datos alimentan al asistente de aficionados, que así aparta a la gente de posibles problemas antes de que lleguen a ellos.",
    "Crowd Intelligence Agent": "Agente de Inteligencia de Multitudes",
    "Iconic": "Icónico",
    "Players": "Jugadores",
    "Previous players": "Jugadores anteriores",
    "Next players": "Siguientes jugadores",
    "Group": "Fase de grupos",
    "and": "y",
    "Knockout": "eliminatoria",
    "Team": "Equipo",
    "Pld": "PJ",
    "Pts": "Pts",
    "Top 2 advance to the Round of 16": "Los 2 primeros avanzan a los octavos de final",
    "Group A": "Grupo A",
    "Group B": "Grupo B",
    "Group C": "Grupo C",
    "Group D": "Grupo D",
    "Get": "Consigue",
    "Ticket sales happen on the official portal, not here. Buy there, then register your seat below so a volunteer can find and help you quickly if you ever need it.": "La venta de entradas se realiza en el portal oficial, no aquí. Compra allí y después registra tu asiento a continuación para que un voluntario pueda localizarte y ayudarte rápidamente si alguna vez lo necesitas.",
    "Buy on the official ticket portal": "Compra en el portal oficial de entradas",
    "This app doesn't sell tickets — that already exists and is handled by the tournament's official system. Use the link below.": "Esta aplicación no vende entradas — eso ya existe y lo gestiona el sistema oficial del torneo. Usa el enlace de abajo.",
    "Official ticket portal ↗": "Portal oficial de entradas ↗",
    "Placeholder link — opens the real ticket site once configured.": "Enlace de marcador de posición — abrirá el sitio real de entradas una vez configurado.",
    "Register your ticket details": "Registra los datos de tu entrada",
    "Optional. Save your seat and a contact number so a verified volunteer can identify and assist you on match day — this is not a purchase, and no payment details are collected.": "Opcional. Guarda tu asiento y un número de contacto para que un voluntario verificado pueda identificarte y ayudarte el día del partido — esto no es una compra y no se recoge ningún dato de pago.",
    "Name": "Nombre",
    "Contact phone": "Teléfono de contacto",
    "Seat details": "Datos del asiento",
    "Order / confirmation reference": "Referencia de pedido / confirmación",
    "Your name": "Tu nombre",
    "e.g. Guide fans to accessible seating": "p. ej. guiar a los aficionados hasta asientos accesibles",
    "e.g. English, Hindi, Spanish": "p. ej. inglés, hindi, español",
    "e.g. Hindi, Spanish": "p. ej. hindi, español",
    "Save my ticket details": "Guardar los datos de mi entrada",
    "Updates": "Novedades",
    "The FIFA World Cup 2026 comes to Meridian Field — and for the first time, one AI reasoning layer runs the fan experience and the ops room together.": "La Copa Mundial de la FIFA 2026 llega a Meridian Field — y, por primera vez, una única capa de razonamiento de IA gestiona conjuntamente la experiencia de los aficionados y la sala de operaciones.",
    "Fan Festival™ stages first full-scale test event": "El Fan Festival™ celebra su primer evento de prueba a gran escala",
    "Sixty thousand simulated fans, seven languages, one assistant. The dress rehearsal pushed the routing engine through a full match-day surge.": "Sesenta mil aficionados simulados, siete idiomas, un solo asistente. El ensayo general puso a prueba el motor de rutas con una afluencia completa de día de partido.",
    "Meridian to host trophy tour's closing leg": "Meridian será sede de la etapa final de la gira del trofeo",
    "The famous prize has undertaken a global tour in recent months, visiting every qualified nation before settling at Meridian Field.": "El famoso trofeo ha realizado una gira mundial en los últimos meses, visitando cada nación clasificada antes de llegar a Meridian Field.",
    "Gate C — a tribute to the stadium's south side": "Puerta C — un homenaje al lado sur del estadio",
    "Long before kickoff, the south plaza was the city's meeting point. Now its gate carries the heaviest flow — and the smartest routing.": "Mucho antes del saque inicial, la plaza sur ya era el punto de encuentro de la ciudad. Ahora su puerta soporta el mayor flujo — y cuenta con el enrutamiento más inteligente.",
    "Read More ▸": "Leer más ▸",
    "History in the making": "Historia en construcción",
    "The missed penalty that changed a final": "El penalti fallado que cambió una final",
    "In 1994, a World Cup final came down to a penalty shootout for the first time — and one skied kick handed the trophy to Brazil. Moments like that are why every second of crowd flow matters.": "En 1994, una final de la Copa Mundial se decidió por primera vez en la tanda de penaltis — y un lanzamiento que se fue muy alto entregó el trofeo a Brasil. Momentos así son la razón por la que cada segundo del flujo de público importa.",
    "Fan": "Compañero",
    "Companion": "del Aficionado",
    "Ask anything about the venue in your own language. It knows where the crowds are right now — and it will route you around them.": "Pregunta lo que quieras sobre el recinto en tu propio idioma. Sabe dónde está la aglomeración en cada momento — y te guiará para evitarla.",
    "Fan Concierge Agent": "Agente de Conserjería para Aficionados",
    "I'm currently near": "Ahora mismo estoy cerca de",
    "♿ Accessible route to my seat": "♿ Ruta accesible hasta mi asiento",
    "💧 Nearest water station": "💧 Punto de agua más cercano",
    "🚌 Next shuttle downtown": "🚌 Próximo autobús al centro",
    "🌱 Sustainability tip": "🌱 Consejo de sostenibilidad",
    "Ask about routes, transport, food, accessibility…": "Pregunta sobre rutas, transporte, comida, accesibilidad…",
    "Voice input": "Entrada de voz",
    "Read replies aloud": "Leer respuestas en voz alta",
    "Send": "Enviar",
    "Navigation Agent": "Agente de Navegación",
    "Route finder": "Buscador de rutas",
    "A* routing over the venue map, weighted live by crowd, accessibility and safety — pick a priority and it finds the path, not just an answer.": "Enrutamiento A* sobre el mapa del recinto, ponderado en vivo según la afluencia, la accesibilidad y la seguridad — elige una prioridad y encontrará el camino, no solo una respuesta.",
    "From": "Desde",
    "To": "Hasta",
    "Priority": "Prioridad",
    "Find route": "Buscar ruta",
    "Accessibility Agent": "Agente de Accesibilidad",
    "Accessible entry & seating": "Entrada y asientos accesibles",
    "Every gate's step-free status, at a glance — and one tap into a wheelchair-accessible route.": "El estado sin escalones de cada puerta, de un vistazo — y una ruta accesible para silla de ruedas a solo un toque.",
    "Plan a wheelchair-accessible route": "Planificar una ruta accesible para silla de ruedas",
    "Vendor Intelligence Agent": "Agente de Inteligencia de Proveedores",
    "Food & drink wait times": "Tiempos de espera de comida y bebida",
    "Estimated concession line at each zone, from the same live occupancy the Live Pulse bowl shows.": "Cola estimada en cada puesto, a partir de la misma ocupación en vivo que muestra el Pulso en Vivo del graderío.",
    "Volunteer": "Centro",
    "Hub": "de Voluntarios",
    "Get your Verified Volunteer badge, then submit or accept tasks, get fast SOP guidance, and look up a fan's registered seat if they need help finding it.": "Consigue tu insignia de Voluntario Verificado y luego envía o acepta tareas, recibe orientación rápida sobre los protocolos y consulta el asiento registrado de un aficionado si necesita ayuda para encontrarlo.",
    "Volunteer profile": "Perfil de voluntario",
    "Verify your identity once to submit or accept tasks below.": "Verifica tu identidad una vez para enviar o aceptar tareas a continuación.",
    "Become a verified volunteer": "Conviértete en voluntario verificado",
    "Submit a task": "Enviar una tarea",
    "Post a task for other verified volunteers to accept.": "Publica una tarea para que otros voluntarios verificados la acepten.",
    "Zone": "Zona",
    "Task": "Tarea",
    "Details": "Detalles",
    "Languages needed": "Idiomas necesarios",
    "What needs doing, and by when?": "¿Qué hay que hacer y para cuándo?",
    "Submit task": "Enviar tarea",
    "Look up a fan's ticket": "Consultar la entrada de un aficionado",
    "Verify your identity above to search fans who've registered their seat and contact details.": "Verifica tu identidad arriba para buscar a aficionados que hayan registrado su asiento y datos de contacto.",
    "Search by name or order reference": "Buscar por nombre o referencia de pedido",
    "Search": "Buscar",
    "Open tasks": "Tareas abiertas",
    "Accept a task to claim it — your name and languages attach to it for every volunteer to see, and the entry updates like a merged diff.": "Acepta una tarea para asignártela — tu nombre e idiomas quedarán vinculados a ella para que los vea cada voluntario, y la entrada se actualiza como una fusión de cambios.",
    "Volunteer Assistant": "Asistente de Voluntarios",
    "Volunteer SOP assistant": "Asistente de protocolos para voluntarios",
    "Fast triage from approved procedures — never invented protocol.": "Triaje rápido basado en procedimientos aprobados — nunca un protocolo inventado.",
    "Lost child": "Niño perdido",
    "Medical emergency": "Emergencia médica",
    "Severe weather": "Clima severo",
    "Evacuation": "Evacuación",
    "Ask about a procedure…": "Pregunta sobre un procedimiento…",
    "Ask": "Preguntar",
    "Close": "Cerrar",
    "Government ID + a selfie go to manual review before you get a Verified Volunteer badge. Prototype note: no file leaves this browser tab yet — see the code comments for the real upload/review pipeline this will call.": "El documento de identidad y una selfie pasan a revisión manual antes de obtener la insignia de Voluntario Verificado. Nota de prototipo: ningún archivo sale todavía de esta pestaña del navegador — consulta los comentarios del código para ver el flujo real de carga y revisión al que llamará esto.",
    "Volunteer ID": "Identificación de voluntario",
    "Languages you speak": "Idiomas que hablas",
    "Phone or radio channel": "Teléfono o canal de radio",
    "Identity documents": "Documentos de identidad",
    "Government ID (photo or scan)": "Documento de identidad oficial (foto o escaneo)",
    "Selfie": "Selfie",
    "Submit for review": "Enviar para revisión",
    "Ops": "Centro de Mando",
    "Command Center": "de Operaciones",
    "The venue's control room — for stadium staff, not fans or volunteers. Log what's happening, message every fan at once, hand off to the next shift, and reach the volunteers on the ground.": "La sala de control del recinto — para el personal del estadio, no para aficionados ni voluntarios. Registra lo que ocurre, envía mensajes a todos los aficionados a la vez, haz el relevo con el siguiente turno y contacta con los voluntarios sobre el terreno.",
    "Security & Medical Agent": "Agente de Seguridad y Emergencias Médicas",
    "Incident intake": "Registro de incidentes",
    "Describe what's happening and where. This suggests how serious it is and what to do — using AI, or simple keyword rules if AI can't be reached — and automatically raises the alert level if the same zone gets a second report within 10 minutes.": "Describe qué está pasando y dónde. Esto sugiere la gravedad y qué hacer — usando IA, o reglas sencillas por palabras clave si no se puede acceder a la IA — y eleva automáticamente el nivel de alerta si la misma zona recibe un segundo aviso en 10 minutos.",
    "What's happening?": "¿Qué está pasando?",
    "Describe the incident…": "Describe el incidente…",
    "Submit & triage with AI": "Enviar y clasificar con IA",
    "Operations Intelligence Agent": "Agente de Inteligencia de Operaciones",
    "Shift briefing": "Informe de turno",
    "In plain terms: one click writes a short handover note for the next team coming on shift — current crowd levels plus a summary of recent incidents, so nothing gets lost between shifts.": "En pocas palabras: un clic redacta una breve nota de traspaso para el siguiente equipo de turno — niveles de afluencia actuales más un resumen de los incidentes recientes, para que no se pierda nada entre turnos.",
    "Generate shift briefing": "Generar informe de turno",
    "Transportation Agent": "Agente de Transporte",
    "Shuttle & transit watch": "Control de autobuses y transporte",
    "Watches the next shuttle departure against live gate occupancy and flags pickup-lane congestion before it forms.": "Vigila la próxima salida de autobús frente a la ocupación en vivo de las puertas y detecta la congestión en el carril de recogida antes de que se forme.",
    "Next shuttle in": "Próximo autobús en",
    "min": "min",
    "Crowd advisory broadcast": "Aviso de aglomeración",
    "Write one alert and it appears on every fan's screen at once, automatically translated into all seven fan languages — like a PA announcement sent straight to phones.": "Escribe una alerta y aparecerá al instante en la pantalla de todos los aficionados, traducida automáticamente a los siete idiomas — como un aviso de megafonía enviado directamente a los teléfonos.",
    "Severity": "Gravedad",
    "Advisory message": "Mensaje de aviso",
    "e.g. Gate C is congested — use Gate B for faster entry.": "p. ej. la puerta C está congestionada — usa la puerta B para una entrada más rápida.",
    "Draft & broadcast": "Redactar y difundir",
    "Emergency Coordinator": "Coordinador de Emergencias",
    "Evacuation routing draft": "Borrador de ruta de evacuación",
    "Drafts a routing recommendation from live occupancy — pointing fans in any critical zone toward the venue's current lowest-occupancy exit. This is a draft only: it never broadcasts, and stands down to a supervisor and duty manager before any real evacuation call.": "Elabora una recomendación de ruta a partir de la ocupación en vivo — dirigiendo a los aficionados de cualquier zona crítica hacia la salida con menor ocupación en ese momento. Esto es solo un borrador: nunca se difunde y necesita el visto bueno de un supervisor y del jefe de turno antes de cualquier llamado real a la evacuación.",
    "Draft evacuation routing": "Redactar ruta de evacuación",
    "Draft — awaiting sign-off": "Borrador — pendiente de aprobación",
    "Mark reviewed by supervisor": "Marcar como revisado por el supervisor",
    "Volunteer directory": "Directorio de voluntarios",
    "Everyone currently registered as a volunteer, with a badge showing whether they're verified yet and a number to reach them on.": "Todas las personas registradas actualmente como voluntarias, con una insignia que muestra si ya están verificadas y un número para contactarlas.",
    "Stadium": "Estadio",
    "World cup": "Copa del Mundo",
    "Fan Guide": "Guía del Aficionado",
    "Adventure": "Aventura",
    "Art & Culture": "Arte y Cultura",
    "Cultural Awareness": "Sensibilización Cultural",
    "Stay Meridian": "Alojamiento en Meridian",
    "Privacy Policy": "Política de Privacidad",
    "Terms of Service": "Términos de Servicio",
    "Advertise": "Publicidad",
    "All rights reserved by Meridian'26": "Todos los derechos reservados por Meridian'26",
    "All match, occupancy, incident, and transport data on this page is simulated for demonstration. A real deployment would apply the tournament's data protection policy to any personal or operational data it handles.": "Todos los datos de partidos, ocupación, incidentes y transporte en esta página son simulados con fines demostrativos. Una implementación real aplicaría la política de protección de datos del torneo a cualquier dato personal u operativo que gestione."
  },
  Portuguese: {
    "Meridian": "Meridian",
    "Worldcup": "Copa do Mundo",
    "The FIFA World Cup 2026 comes to Meridian Field. One GenAI reasoning layer guides 60,000 fans in seven languages and hands ops the answer before the bottleneck happens.":
      "A Copa do Mundo da FIFA de 2026 chega ao Meridian Field. Uma camada de raciocínio GenAI guia 60.000 torcedores em sete idiomas e entrega à operação a resposta antes que o gargalo aconteça.",
    "Live": "Ao vivo",
    "Score board": "Placar",
    "Upcoming": "Próximos",
    "Matches": "Partidas",
    "FIFA'26": "FIFA'26",
    "Point Table": "Tabela de classificação",
    "Groups": "Grupos",
    "Match Fixtures": "Tabela de jogos",
    "Finished": "Encerradas",
    "Match Report ▸": "Relatório da partida ▸",
    "Meridian Field": "Meridian Field",
    "Harbor Stadium": "Estádio Harbor",
    "Summit Park": "Parque Summit",
    "More": "Mais",
    "See more matches": "Ver mais partidas",
    "Discover": "Descubra",
    "Stadiums": "Estádios",
    "Gate A · North Plaza": "Portão A · Praça Norte",
    "Gate B · East Concourse": "Portão B · Corredor Leste",
    "Gate C · South Plaza": "Portão C · Praça Sul",
    "Gate D · West Concourse": "Portão D · Corredor Oeste",
    "Venues": "Sedes",
    "Live pulse": "Pulso ao vivo",
    "Tickets": "Ingressos",
    "Fan zone": "Zona do torcedor",
    "Ops center": "Central de operações",
    "News": "Notícias",
    "Volunteer With Us": "Seja voluntário",
    "Simple language": "Linguagem simples",
    "High contrast": "Alto contraste",
    "Skip to content": "Pular para o conteúdo",
    "Step-free and nearest to accessible parking — the calm way in from the North plaza transit hub.": "Sem degraus e o mais próximo do estacionamento acessível — o caminho tranquilo de entrada a partir do hub de transporte da praça norte.",
    "The family and sensory-friendly lane, beside the East concourse sensory room.": "A via para famílias e sensorialmente adaptada, ao lado da sala sensorial do saguão leste.",
    "Primary gate for Sections 100–120 — the busiest door on match day. Watch the live badge.": "Portão principal para os Setores 100–120 — a entrada mais movimentada no dia da partida. Fique de olho no indicador ao vivo.",
    "Stairs only — wheelchair users are routed to Gate C. The assistant reroutes automatically.": "Apenas escadas — usuários de cadeira de rodas são direcionados ao Portão C. O assistente reorienta automaticamente.",
    "Explore More": "Explore mais",
    "Pulse": "Pulso",
    "Eight zones around the bowl, coloured by live occupancy and refreshed every six seconds. The same numbers feed the fan assistant, so it routes people away from trouble before they walk into it.": "Oito zonas ao redor do estádio, coloridas conforme a ocupação em tempo real e atualizadas a cada seis segundos. Os mesmos dados alimentam o assistente do torcedor, que direciona as pessoas para longe de problemas antes que eles aconteçam.",
    "Crowd Intelligence Agent": "Agente de Inteligência de Multidão",
    "Iconic": "Jogadores",
    "Players": "Icônicos",
    "Previous players": "Jogadores anteriores",
    "Next players": "Próximos jogadores",
    "Group": "Fase de Grupos",
    "and": "e",
    "Knockout": "Mata-mata",
    "Team": "Equipe",
    "Pld": "J",
    "Pts": "Pts",
    "Top 2 advance to the Round of 16": "Os 2 primeiros avançam para as Oitavas de Final",
    "Group A": "Grupo A",
    "Group B": "Grupo B",
    "Group C": "Grupo C",
    "Group D": "Grupo D",
    "Get": "Garanta",
    "Ticket sales happen on the official portal, not here. Buy there, then register your seat below so a volunteer can find and help you quickly if you ever need it.": "A venda de ingressos acontece no portal oficial, não aqui. Compre por lá e depois registre seu assento abaixo, para que um voluntário possa encontrá-lo e ajudá-lo rapidamente, caso precise.",
    "Buy on the official ticket portal": "Compre no portal oficial de ingressos",
    "This app doesn't sell tickets — that already exists and is handled by the tournament's official system. Use the link below.": "Este aplicativo não vende ingressos — isso já existe e é gerenciado pelo sistema oficial do torneio. Use o link abaixo.",
    "Official ticket portal ↗": "Portal oficial de ingressos ↗",
    "Placeholder link — opens the real ticket site once configured.": "Link provisório — abrirá o site oficial de ingressos assim que for configurado.",
    "Register your ticket details": "Registre os dados do seu ingresso",
    "Optional. Save your seat and a contact number so a verified volunteer can identify and assist you on match day — this is not a purchase, and no payment details are collected.": "Opcional. Salve seu assento e um número de contato para que um voluntário verificado possa identificá-lo e ajudá-lo no dia da partida — isso não é uma compra, e nenhum dado de pagamento é coletado.",
    "Name": "Nome",
    "Contact phone": "Telefone de contato",
    "Seat details": "Detalhes do assento",
    "Order / confirmation reference": "Referência do pedido / confirmação",
    "Your name": "Seu nome",
    "e.g. Guide fans to accessible seating": "ex.: Orientar torcedores até assentos acessíveis",
    "e.g. English, Hindi, Spanish": "ex.: Inglês, Hindi, Espanhol",
    "e.g. Hindi, Spanish": "ex.: Hindi, Espanhol",
    "Save my ticket details": "Salvar os dados do meu ingresso",
    "Updates": "Novidades",
    "The FIFA World Cup 2026 comes to Meridian Field — and for the first time, one AI reasoning layer runs the fan experience and the ops room together.": "A Copa do Mundo FIFA 2026 chega ao Meridian Field — e, pela primeira vez, uma única camada de raciocínio de IA conecta a experiência do torcedor e a sala de operações.",
    "Fan Festival™ stages first full-scale test event": "Fan Festival™ realiza primeiro evento-teste em escala real",
    "Sixty thousand simulated fans, seven languages, one assistant. The dress rehearsal pushed the routing engine through a full match-day surge.": "Sessenta mil torcedores simulados, sete idiomas, um assistente. O ensaio geral testou o motor de roteamento em um pico completo de dia de jogo.",
    "Meridian to host trophy tour's closing leg": "Meridian sediará a etapa final da turnê da taça",
    "The famous prize has undertaken a global tour in recent months, visiting every qualified nation before settling at Meridian Field.": "O famoso troféu percorreu o mundo nos últimos meses, visitando todas as nações classificadas antes de chegar ao Meridian Field.",
    "Gate C — a tribute to the stadium's south side": "Portão C — uma homenagem ao lado sul do estádio",
    "Long before kickoff, the south plaza was the city's meeting point. Now its gate carries the heaviest flow — and the smartest routing.": "Muito antes do apito inicial, a praça sul já era o ponto de encontro da cidade. Hoje, seu portão recebe o maior fluxo — e o roteamento mais inteligente.",
    "Read More ▸": "Leia mais ▸",
    "History in the making": "História em construção",
    "The missed penalty that changed a final": "O pênalti perdido que mudou uma final",
    "In 1994, a World Cup final came down to a penalty shootout for the first time — and one skied kick handed the trophy to Brazil. Moments like that are why every second of crowd flow matters.": "Em 1994, uma final de Copa do Mundo foi decidida nos pênaltis pela primeira vez — e uma cobrança que foi para longe do gol entregou o troféu ao Brasil. Momentos assim são a razão pela qual cada segundo do fluxo de torcedores importa.",
    "Fan": "Companheiro",
    "Companion": "do Torcedor",
    "Ask anything about the venue in your own language. It knows where the crowds are right now — and it will route you around them.": "Pergunte qualquer coisa sobre o estádio no seu próprio idioma. Ele sabe onde estão as multidões agora — e vai te orientar para desviar delas.",
    "Fan Concierge Agent": "Agente Concierge do Torcedor",
    "I'm currently near": "Estou atualmente perto de",
    "♿ Accessible route to my seat": "♿ Rota acessível até meu assento",
    "💧 Nearest water station": "💧 Ponto de água mais próximo",
    "🚌 Next shuttle downtown": "🚌 Próximo ônibus para o centro",
    "🌱 Sustainability tip": "🌱 Dica de sustentabilidade",
    "Ask about routes, transport, food, accessibility…": "Pergunte sobre rotas, transporte, comida, acessibilidade…",
    "Voice input": "Entrada por voz",
    "Read replies aloud": "Ler respostas em voz alta",
    "Send": "Enviar",
    "Navigation Agent": "Agente de Navegação",
    "Route finder": "Localizador de rotas",
    "A* routing over the venue map, weighted live by crowd, accessibility and safety — pick a priority and it finds the path, not just an answer.": "Roteamento A* sobre o mapa do estádio, ponderado em tempo real por multidão, acessibilidade e segurança — escolha uma prioridade e ele encontra o caminho, não apenas uma resposta.",
    "From": "De",
    "To": "Para",
    "Priority": "Prioridade",
    "Find route": "Encontrar rota",
    "Accessibility Agent": "Agente de Acessibilidade",
    "Accessible entry & seating": "Entrada e assentos acessíveis",
    "Every gate's step-free status, at a glance — and one tap into a wheelchair-accessible route.": "O status de acesso sem degraus de cada portão, em um só relance — e um toque para uma rota acessível para cadeira de rodas.",
    "Plan a wheelchair-accessible route": "Planejar uma rota acessível para cadeira de rodas",
    "Vendor Intelligence Agent": "Agente de Inteligência de Fornecedores",
    "Food & drink wait times": "Tempos de espera para comida e bebida",
    "Estimated concession line at each zone, from the same live occupancy the Live Pulse bowl shows.": "Fila estimada nas praças de alimentação de cada zona, com base na mesma ocupação em tempo real exibida no painel Pulso ao Vivo.",
    "Volunteer": "Central",
    "Hub": "de Voluntários",
    "Get your Verified Volunteer badge, then submit or accept tasks, get fast SOP guidance, and look up a fan's registered seat if they need help finding it.": "Obtenha seu selo de Voluntário Verificado e depois publique ou aceite tarefas, receba orientações rápidas de procedimentos e consulte o assento registrado de um torcedor caso ele precise de ajuda para encontrá-lo.",
    "Volunteer profile": "Perfil do voluntário",
    "Verify your identity once to submit or accept tasks below.": "Verifique sua identidade uma vez para publicar ou aceitar tarefas abaixo.",
    "Become a verified volunteer": "Torne-se um voluntário verificado",
    "Submit a task": "Publicar uma tarefa",
    "Post a task for other verified volunteers to accept.": "Publique uma tarefa para que outros voluntários verificados possam aceitá-la.",
    "Zone": "Zona",
    "Task": "Tarefa",
    "Details": "Detalhes",
    "Languages needed": "Idiomas necessários",
    "What needs doing, and by when?": "O que precisa ser feito, e até quando?",
    "Submit task": "Publicar tarefa",
    "Look up a fan's ticket": "Consultar o ingresso de um torcedor",
    "Verify your identity above to search fans who've registered their seat and contact details.": "Verifique sua identidade acima para buscar torcedores que registraram seu assento e dados de contato.",
    "Search by name or order reference": "Buscar por nome ou referência do pedido",
    "Search": "Buscar",
    "Open tasks": "Tarefas em aberto",
    "Accept a task to claim it — your name and languages attach to it for every volunteer to see, and the entry updates like a merged diff.": "Aceite uma tarefa para assumi-la — seu nome e idiomas ficam vinculados a ela para que todos os voluntários vejam, e o registro é atualizado como em um merge de alterações.",
    "Volunteer Assistant": "Assistente do Voluntário",
    "Volunteer SOP assistant": "Assistente de procedimentos do voluntário",
    "Fast triage from approved procedures — never invented protocol.": "Triagem rápida com base em procedimentos aprovados — nunca um protocolo inventado.",
    "Lost child": "Criança perdida",
    "Medical emergency": "Emergência médica",
    "Severe weather": "Clima severo",
    "Evacuation": "Evacuação",
    "Ask about a procedure…": "Pergunte sobre um procedimento…",
    "Ask": "Perguntar",
    "Close": "Fechar",
    "Government ID + a selfie go to manual review before you get a Verified Volunteer badge. Prototype note: no file leaves this browser tab yet — see the code comments for the real upload/review pipeline this will call.": "Documento de identidade + uma selfie passam por revisão manual antes de você receber o selo de Voluntário Verificado. Nota de protótipo: nenhum arquivo sai desta aba do navegador ainda — veja os comentários no código para o pipeline real de envio/revisão que será utilizado.",
    "Volunteer ID": "Identidade do voluntário",
    "Languages you speak": "Idiomas que você fala",
    "Phone or radio channel": "Telefone ou canal de rádio",
    "Identity documents": "Documentos de identidade",
    "Government ID (photo or scan)": "Documento de identidade (foto ou digitalização)",
    "Selfie": "Selfie",
    "Submit for review": "Enviar para revisão",
    "Ops": "Central",
    "Command Center": "de Comando",
    "The venue's control room — for stadium staff, not fans or volunteers. Log what's happening, message every fan at once, hand off to the next shift, and reach the volunteers on the ground.": "A sala de controle do estádio — para a equipe do estádio, não para torcedores ou voluntários. Registre o que está acontecendo, envie mensagens a todos os torcedores de uma só vez, faça a passagem de plantão para a próxima equipe e entre em contato com os voluntários em campo.",
    "Security & Medical Agent": "Agente de Segurança e Saúde",
    "Incident intake": "Registro de incidentes",
    "Describe what's happening and where. This suggests how serious it is and what to do — using AI, or simple keyword rules if AI can't be reached — and automatically raises the alert level if the same zone gets a second report within 10 minutes.": "Descreva o que está acontecendo e onde. O sistema sugere o nível de gravidade e as próximas ações — usando IA, ou regras simples de palavras-chave caso a IA fique indisponível — e eleva automaticamente o nível de alerta se a mesma zona receber um segundo relato em até 10 minutos.",
    "What's happening?": "O que está acontecendo?",
    "Describe the incident…": "Descreva o incidente…",
    "Submit & triage with AI": "Enviar e triar com IA",
    "Operations Intelligence Agent": "Agente de Inteligência de Operações",
    "Shift briefing": "Briefing de plantão",
    "In plain terms: one click writes a short handover note for the next team coming on shift — current crowd levels plus a summary of recent incidents, so nothing gets lost between shifts.": "Em termos simples: um clique gera uma breve nota de passagem de plantão para a próxima equipe — os níveis atuais de público mais um resumo dos incidentes recentes, para que nada se perca entre os turnos.",
    "Generate shift briefing": "Gerar briefing de plantão",
    "Transportation Agent": "Agente de Transporte",
    "Shuttle & transit watch": "Monitoramento de ônibus e transporte",
    "Watches the next shuttle departure against live gate occupancy and flags pickup-lane congestion before it forms.": "Acompanha a próxima saída de ônibus em relação à ocupação dos portões em tempo real e sinaliza congestionamentos na faixa de embarque antes que eles se formem.",
    "Next shuttle in": "Próximo ônibus em",
    "min": "min",
    "Crowd advisory broadcast": "Transmissão de alerta de multidão",
    "Write one alert and it appears on every fan's screen at once, automatically translated into all seven fan languages — like a PA announcement sent straight to phones.": "Escreva um alerta e ele aparece na tela de todos os torcedores ao mesmo tempo, traduzido automaticamente para os sete idiomas do público — como um anúncio de alto-falante enviado direto para os celulares.",
    "Severity": "Gravidade",
    "Advisory message": "Mensagem de alerta",
    "e.g. Gate C is congested — use Gate B for faster entry.": "ex.: O Portão C está congestionado — use o Portão B para uma entrada mais rápida.",
    "Draft & broadcast": "Rascunhar e transmitir",
    "Emergency Coordinator": "Coordenador de Emergência",
    "Evacuation routing draft": "Rascunho de rota de evacuação",
    "Drafts a routing recommendation from live occupancy — pointing fans in any critical zone toward the venue's current lowest-occupancy exit. This is a draft only: it never broadcasts, and stands down to a supervisor and duty manager before any real evacuation call.": "Elabora uma recomendação de rota com base na ocupação em tempo real — direcionando os torcedores em qualquer zona crítica para a saída com menor ocupação no momento. Isso é apenas um rascunho: nunca é transmitido, e depende da aprovação de um supervisor e do gerente de plantão antes de qualquer chamado real de evacuação.",
    "Draft evacuation routing": "Elaborar rota de evacuação",
    "Draft — awaiting sign-off": "Rascunho — aguardando aprovação",
    "Mark reviewed by supervisor": "Marcar como revisado pelo supervisor",
    "Volunteer directory": "Diretório de voluntários",
    "Everyone currently registered as a volunteer, with a badge showing whether they're verified yet and a number to reach them on.": "Todos os que estão atualmente registrados como voluntários, com um selo indicando se já foram verificados e um número para contato.",
    "Stadium": "Estádio",
    "World cup": "Copa do Mundo",
    "Fan Guide": "Guia do Torcedor",
    "Adventure": "Aventura",
    "Art & Culture": "Arte e Cultura",
    "Cultural Awareness": "Consciência Cultural",
    "Stay Meridian": "Fique em Meridian",
    "Privacy Policy": "Política de Privacidade",
    "Terms of Service": "Termos de Serviço",
    "Advertise": "Anuncie",
    "All rights reserved by Meridian'26": "Todos os direitos reservados à Meridian'26",
    "All match, occupancy, incident, and transport data on this page is simulated for demonstration. A real deployment would apply the tournament's data protection policy to any personal or operational data it handles.": "Todos os dados de partidas, ocupação, incidentes e transporte nesta página são simulados para fins de demonstração. Uma implementação real aplicaria a política de proteção de dados do torneio a qualquer dado pessoal ou operacional tratado."
  },
  French: {
    "Meridian": "Meridian",
    "Worldcup": "Coupe du Monde",
    "The FIFA World Cup 2026 comes to Meridian Field. One GenAI reasoning layer guides 60,000 fans in seven languages and hands ops the answer before the bottleneck happens.":
      "La Coupe du Monde de la FIFA 2026 arrive à Meridian Field. Une couche de raisonnement GenAI guide 60 000 supporters en sept langues et donne aux équipes opérationnelles la réponse avant que l'engorgement ne se produise.",
    "Live": "En direct",
    "Score board": "Tableau des scores",
    "Upcoming": "À venir",
    "Matches": "Matchs",
    "FIFA'26": "FIFA'26",
    "Point Table": "Classement",
    "Groups": "Groupes",
    "Match Fixtures": "Calendrier des matchs",
    "Finished": "Terminés",
    "Match Report ▸": "Rapport du match ▸",
    "Meridian Field": "Meridian Field",
    "Harbor Stadium": "Stade Harbor",
    "Summit Park": "Parc Summit",
    "More": "Plus de",
    "See more matches": "Voir plus de matchs",
    "Discover": "Découvrez",
    "Stadiums": "Stades",
    "Gate A · North Plaza": "Porte A · Place Nord",
    "Gate B · East Concourse": "Porte B · Couloir Est",
    "Gate C · South Plaza": "Porte C · Place Sud",
    "Gate D · West Concourse": "Porte D · Couloir Ouest",
    "Venues": "Sites",
    "Live pulse": "Pouls en direct",
    "Tickets": "Billets",
    "Fan zone": "Espace supporters",
    "Ops center": "Centre des opérations",
    "News": "Actualités",
    "Volunteer With Us": "Devenir bénévole",
    "Simple language": "Langage simple",
    "High contrast": "Contraste élevé",
    "Skip to content": "Passer au contenu",
    "Step-free and nearest to accessible parking — the calm way in from the North plaza transit hub.": "Sans marches et le plus proche du parking accessible — l'accès tranquille depuis le pôle de transport de l'esplanade Nord.",
    "The family and sensory-friendly lane, beside the East concourse sensory room.": "La voie adaptée aux familles et aux personnes sensibles, à côté de la salle sensorielle du hall Est.",
    "Primary gate for Sections 100–120 — the busiest door on match day. Watch the live badge.": "Entrée principale pour les sections 100–120 — la porte la plus fréquentée les jours de match. Surveillez le badge en direct.",
    "Stairs only — wheelchair users are routed to Gate C. The assistant reroutes automatically.": "Escaliers uniquement — les personnes en fauteuil roulant sont orientées vers la porte C. L'assistant réoriente automatiquement.",
    "Explore More": "Découvrir plus",
    "Pulse": "Pouls",
    "Eight zones around the bowl, coloured by live occupancy and refreshed every six seconds. The same numbers feed the fan assistant, so it routes people away from trouble before they walk into it.": "Huit zones autour de l'enceinte, colorées selon l'occupation en direct et actualisées toutes les six secondes. Ces mêmes données alimentent l'assistant des supporters, qui les oriente à l'écart des zones à risque avant qu'ils ne s'y retrouvent.",
    "Crowd Intelligence Agent": "Agent d'intelligence des foules",
    "Iconic": "Emblématique",
    "Players": "Joueurs",
    "Previous players": "Joueurs précédents",
    "Next players": "Joueurs suivants",
    "Group": "Groupes",
    "and": "et",
    "Knockout": "Éliminatoires",
    "Team": "Équipe",
    "Pld": "J",
    "Pts": "Pts",
    "Top 2 advance to the Round of 16": "Les 2 premiers se qualifient pour les huitièmes de finale",
    "Group A": "Groupe A",
    "Group B": "Groupe B",
    "Group C": "Groupe C",
    "Group D": "Groupe D",
    "Get": "Obtenir",
    "Ticket sales happen on the official portal, not here. Buy there, then register your seat below so a volunteer can find and help you quickly if you ever need it.": "La vente des billets se fait sur le portail officiel, pas ici. Achetez-les là-bas, puis enregistrez votre place ci-dessous afin qu'un bénévole puisse vous retrouver et vous aider rapidement en cas de besoin.",
    "Buy on the official ticket portal": "Achetez sur le portail officiel de billetterie",
    "This app doesn't sell tickets — that already exists and is handled by the tournament's official system. Use the link below.": "Cette application ne vend pas de billets — cela existe déjà et est géré par le système officiel du tournoi. Utilisez le lien ci-dessous.",
    "Official ticket portal ↗": "Portail officiel de billetterie ↗",
    "Placeholder link — opens the real ticket site once configured.": "Lien provisoire — ouvrira le vrai site de billetterie une fois configuré.",
    "Register your ticket details": "Enregistrez les détails de votre billet",
    "Optional. Save your seat and a contact number so a verified volunteer can identify and assist you on match day — this is not a purchase, and no payment details are collected.": "Facultatif. Enregistrez votre place et un numéro de contact afin qu'un bénévole vérifié puisse vous identifier et vous aider le jour du match — il ne s'agit pas d'un achat, et aucune information de paiement n'est collectée.",
    "Name": "Nom",
    "Contact phone": "Téléphone de contact",
    "Seat details": "Détails de la place",
    "Order / confirmation reference": "Référence de commande / confirmation",
    "Your name": "Votre nom",
    "e.g. Guide fans to accessible seating": "ex. Guider les supporters vers des places accessibles",
    "e.g. English, Hindi, Spanish": "ex. anglais, hindi, espagnol",
    "e.g. Hindi, Spanish": "ex. hindi, espagnol",
    "Save my ticket details": "Enregistrer les détails de mon billet",
    "Updates": "Actualités",
    "The FIFA World Cup 2026 comes to Meridian Field — and for the first time, one AI reasoning layer runs the fan experience and the ops room together.": "La Coupe du Monde de la FIFA 2026 arrive au Meridian Field — et pour la première fois, une seule couche d'intelligence artificielle pilote à la fois l'expérience des supporters et la salle des opérations.",
    "Fan Festival™ stages first full-scale test event": "Le Fan Festival™ organise son premier événement test à grande échelle",
    "Sixty thousand simulated fans, seven languages, one assistant. The dress rehearsal pushed the routing engine through a full match-day surge.": "Soixante mille supporters simulés, sept langues, un seul assistant. Cette répétition générale a soumis le moteur d'orientation à un afflux complet de jour de match.",
    "Meridian to host trophy tour's closing leg": "Meridian accueillera l'étape finale de la tournée du trophée",
    "The famous prize has undertaken a global tour in recent months, visiting every qualified nation before settling at Meridian Field.": "Le célèbre trophée a effectué une tournée mondiale ces derniers mois, visitant chaque nation qualifiée avant de s'installer au Meridian Field.",
    "Gate C — a tribute to the stadium's south side": "Porte C — un hommage au côté sud du stade",
    "Long before kickoff, the south plaza was the city's meeting point. Now its gate carries the heaviest flow — and the smartest routing.": "Bien avant le coup d'envoi, l'esplanade sud était déjà le point de rendez-vous de la ville. Aujourd'hui, sa porte concentre le flux le plus dense — et l'orientation la plus intelligente.",
    "Read More ▸": "Lire la suite ▸",
    "History in the making": "L'histoire en train de s'écrire",
    "The missed penalty that changed a final": "Le penalty manqué qui a changé une finale",
    "In 1994, a World Cup final came down to a penalty shootout for the first time — and one skied kick handed the trophy to Brazil. Moments like that are why every second of crowd flow matters.": "En 1994, une finale de Coupe du Monde s'est jouée pour la première fois aux tirs au but — et un tir envoyé au-dessus de la barre a offert le trophée au Brésil. Ce sont des instants comme celui-ci qui rappellent pourquoi chaque seconde compte dans la gestion des flux de supporters.",
    "Fan": "Compagnon",
    "Companion": "des supporters",
    "Ask anything about the venue in your own language. It knows where the crowds are right now — and it will route you around them.": "Posez n'importe quelle question sur le site dans votre propre langue. Il sait où se trouvent les foules en ce moment — et vous guidera pour les éviter.",
    "Fan Concierge Agent": "Agent Concierge des Supporters",
    "I'm currently near": "Je me trouve actuellement près de",
    "♿ Accessible route to my seat": "♿ Itinéraire accessible vers ma place",
    "💧 Nearest water station": "💧 Point d'eau le plus proche",
    "🚌 Next shuttle downtown": "🚌 Prochaine navette vers le centre-ville",
    "🌱 Sustainability tip": "🌱 Astuce écoresponsable",
    "Ask about routes, transport, food, accessibility…": "Posez une question sur les itinéraires, les transports, la restauration, l'accessibilité…",
    "Voice input": "Saisie vocale",
    "Read replies aloud": "Lire les réponses à voix haute",
    "Send": "Envoyer",
    "Navigation Agent": "Agent de navigation",
    "Route finder": "Recherche d'itinéraire",
    "A* routing over the venue map, weighted live by crowd, accessibility and safety — pick a priority and it finds the path, not just an answer.": "Un algorithme de routage A* sur le plan du site, pondéré en direct par l'affluence, l'accessibilité et la sécurité — choisissez une priorité, et il trouve le chemin, pas seulement une réponse.",
    "From": "Départ",
    "To": "Arrivée",
    "Priority": "Priorité",
    "Find route": "Trouver l'itinéraire",
    "Accessibility Agent": "Agent d'accessibilité",
    "Accessible entry & seating": "Entrées et places accessibles",
    "Every gate's step-free status, at a glance — and one tap into a wheelchair-accessible route.": "L'état sans marches de chaque porte, en un coup d'œil — et un itinéraire accessible en fauteuil roulant à portée d'un simple tap.",
    "Plan a wheelchair-accessible route": "Planifier un itinéraire accessible en fauteuil roulant",
    "Vendor Intelligence Agent": "Agent d'intelligence des points de vente",
    "Food & drink wait times": "Temps d'attente restauration",
    "Estimated concession line at each zone, from the same live occupancy the Live Pulse bowl shows.": "Temps d'attente estimé aux stands de chaque zone, à partir des mêmes données d'occupation en direct affichées par le Pouls en direct.",
    "Volunteer": "Espace",
    "Hub": "Bénévoles",
    "Get your Verified Volunteer badge, then submit or accept tasks, get fast SOP guidance, and look up a fan's registered seat if they need help finding it.": "Obtenez votre badge de Bénévole Vérifié, puis proposez ou acceptez des tâches, accédez rapidement aux procédures, et retrouvez la place enregistrée d'un supporter si vous devez l'aider à la trouver.",
    "Volunteer profile": "Profil du bénévole",
    "Verify your identity once to submit or accept tasks below.": "Vérifiez votre identité une fois pour proposer ou accepter des tâches ci-dessous.",
    "Become a verified volunteer": "Devenir un bénévole vérifié",
    "Submit a task": "Proposer une tâche",
    "Post a task for other verified volunteers to accept.": "Publiez une tâche que d'autres bénévoles vérifiés pourront accepter.",
    "Zone": "Zone",
    "Task": "Tâche",
    "Details": "Détails",
    "Languages needed": "Langues requises",
    "What needs doing, and by when?": "Que faut-il faire, et pour quand ?",
    "Submit task": "Soumettre la tâche",
    "Look up a fan's ticket": "Rechercher le billet d'un supporter",
    "Verify your identity above to search fans who've registered their seat and contact details.": "Vérifiez votre identité ci-dessus pour rechercher les supporters ayant enregistré leur place et leurs coordonnées.",
    "Search by name or order reference": "Rechercher par nom ou référence de commande",
    "Search": "Rechercher",
    "Open tasks": "Tâches ouvertes",
    "Accept a task to claim it — your name and languages attach to it for every volunteer to see, and the entry updates like a merged diff.": "Acceptez une tâche pour vous l'attribuer — votre nom et vos langues y sont associés pour que tous les bénévoles les voient, et l'entrée se met à jour comme une fusion de modifications.",
    "Volunteer Assistant": "Assistant Bénévole",
    "Volunteer SOP assistant": "Assistant des procédures pour bénévoles",
    "Fast triage from approved procedures — never invented protocol.": "Un tri rapide basé sur des procédures validées — jamais de protocole inventé.",
    "Lost child": "Enfant perdu",
    "Medical emergency": "Urgence médicale",
    "Severe weather": "Conditions météo extrêmes",
    "Evacuation": "Évacuation",
    "Ask about a procedure…": "Posez une question sur une procédure…",
    "Ask": "Demander",
    "Close": "Fermer",
    "Government ID + a selfie go to manual review before you get a Verified Volunteer badge. Prototype note: no file leaves this browser tab yet — see the code comments for the real upload/review pipeline this will call.": "Une pièce d'identité officielle et un selfie font l'objet d'une vérification manuelle avant l'obtention du badge de Bénévole Vérifié. Remarque de prototype : aucun fichier ne quitte encore cet onglet du navigateur — consultez les commentaires du code pour le véritable système de téléversement et de vérification qui sera utilisé.",
    "Volunteer ID": "Identifiant bénévole",
    "Languages you speak": "Langues que vous parlez",
    "Phone or radio channel": "Téléphone ou canal radio",
    "Identity documents": "Documents d'identité",
    "Government ID (photo or scan)": "Pièce d'identité officielle (photo ou scan)",
    "Selfie": "Selfie",
    "Submit for review": "Soumettre pour vérification",
    "Ops": "Centre",
    "Command Center": "des Opérations",
    "The venue's control room — for stadium staff, not fans or volunteers. Log what's happening, message every fan at once, hand off to the next shift, and reach the volunteers on the ground.": "La salle de contrôle du site — réservée au personnel du stade, non aux supporters ni aux bénévoles. Consignez les événements, envoyez un message à tous les supporters à la fois, transmettez les informations à l'équipe suivante, et contactez les bénévoles sur le terrain.",
    "Security & Medical Agent": "Agent Sécurité et Médical",
    "Incident intake": "Signalement d'incident",
    "Describe what's happening and where. This suggests how serious it is and what to do — using AI, or simple keyword rules if AI can't be reached — and automatically raises the alert level if the same zone gets a second report within 10 minutes.": "Décrivez ce qui se passe et où. Le système suggère la gravité et la marche à suivre — à l'aide de l'IA, ou de règles simples basées sur des mots-clés si l'IA est indisponible — et relève automatiquement le niveau d'alerte si la même zone fait l'objet d'un second signalement en moins de 10 minutes.",
    "What's happening?": "Que se passe-t-il ?",
    "Describe the incident…": "Décrivez l'incident…",
    "Submit & triage with AI": "Soumettre et trier avec l'IA",
    "Operations Intelligence Agent": "Agent d'intelligence opérationnelle",
    "Shift briefing": "Briefing de relève",
    "In plain terms: one click writes a short handover note for the next team coming on shift — current crowd levels plus a summary of recent incidents, so nothing gets lost between shifts.": "En clair : un seul clic génère une brève note de passation pour l'équipe qui prend la relève — niveaux d'affluence actuels et résumé des incidents récents, pour que rien ne se perde d'une équipe à l'autre.",
    "Generate shift briefing": "Générer le briefing de relève",
    "Transportation Agent": "Agent Transport",
    "Shuttle & transit watch": "Suivi des navettes et transports",
    "Watches the next shuttle departure against live gate occupancy and flags pickup-lane congestion before it forms.": "Compare le départ de la prochaine navette à l'occupation en direct des portes et signale la congestion de la voie de prise en charge avant qu'elle ne se forme.",
    "Next shuttle in": "Prochaine navette dans",
    "min": "min",
    "Crowd advisory broadcast": "Diffusion d'une alerte affluence",
    "Write one alert and it appears on every fan's screen at once, automatically translated into all seven fan languages — like a PA announcement sent straight to phones.": "Rédigez une alerte, et elle apparaît instantanément sur l'écran de chaque supporter, automatiquement traduite dans les sept langues des supporters — comme une annonce sonore envoyée directement sur les téléphones.",
    "Severity": "Gravité",
    "Advisory message": "Message d'alerte",
    "e.g. Gate C is congested — use Gate B for faster entry.": "ex. La porte C est congestionnée — utilisez la porte B pour une entrée plus rapide.",
    "Draft & broadcast": "Rédiger et diffuser",
    "Emergency Coordinator": "Coordinateur des urgences",
    "Evacuation routing draft": "Ébauche d'itinéraire d'évacuation",
    "Drafts a routing recommendation from live occupancy — pointing fans in any critical zone toward the venue's current lowest-occupancy exit. This is a draft only: it never broadcasts, and stands down to a supervisor and duty manager before any real evacuation call.": "Élabore une recommandation d'itinéraire à partir de l'occupation en direct — en orientant les supporters de toute zone critique vers la sortie actuellement la moins fréquentée du site. Il ne s'agit que d'une ébauche : elle n'est jamais diffusée automatiquement, et doit être validée par un superviseur et le responsable de garde avant toute décision réelle d'évacuation.",
    "Draft evacuation routing": "Générer l'ébauche d'itinéraire d'évacuation",
    "Draft — awaiting sign-off": "Ébauche — en attente de validation",
    "Mark reviewed by supervisor": "Marquer comme validé par un superviseur",
    "Volunteer directory": "Annuaire des bénévoles",
    "Everyone currently registered as a volunteer, with a badge showing whether they're verified yet and a number to reach them on.": "Toutes les personnes actuellement inscrites comme bénévoles, avec un badge indiquant si elles sont vérifiées et un numéro pour les joindre.",
    "Stadium": "Stade",
    "World cup": "Coupe du Monde",
    "Fan Guide": "Guide du supporter",
    "Adventure": "Aventure",
    "Art & Culture": "Art et Culture",
    "Cultural Awareness": "Sensibilisation culturelle",
    "Stay Meridian": "Séjour à Meridian",
    "Privacy Policy": "Politique de confidentialité",
    "Terms of Service": "Conditions d'utilisation",
    "Advertise": "Publicité",
    "All rights reserved by Meridian'26": "Tous droits réservés par Meridian'26",
    "All match, occupancy, incident, and transport data on this page is simulated for demonstration. A real deployment would apply the tournament's data protection policy to any personal or operational data it handles.": "Toutes les données de match, d'occupation, d'incident et de transport présentées sur cette page sont simulées à des fins de démonstration. Un déploiement réel appliquerait la politique de protection des données du tournoi à toute donnée personnelle ou opérationnelle traitée."
  },
  Hindi: {
    "Meridian": "मेरिडियन",
    "Worldcup": "वर्ल्ड कप",
    "The FIFA World Cup 2026 comes to Meridian Field. One GenAI reasoning layer guides 60,000 fans in seven languages and hands ops the answer before the bottleneck happens.":
      "फीफा वर्ल्ड कप 2026 मेरिडियन फील्ड में आ रहा है। एक GenAI रीज़निंग लेयर सात भाषाओं में 60,000 प्रशंसकों का मार्गदर्शन करती है और भीड़भाड़ होने से पहले ही ऑप्स टीम को जवाब दे देती है।",
    "Live": "लाइव",
    "Score board": "स्कोरबोर्ड",
    "Upcoming": "आगामी",
    "Matches": "मैच",
    "FIFA'26": "फीफा'26",
    "Point Table": "पॉइंट टेबल",
    "Groups": "ग्रुप",
    "Match Fixtures": "मैच फिक्स्चर",
    "Finished": "समाप्त",
    "Match Report ▸": "मैच रिपोर्ट ▸",
    "Meridian Field": "मेरिडियन फील्ड",
    "Harbor Stadium": "हार्बर स्टेडियम",
    "Summit Park": "समिट पार्क",
    "More": "और",
    "See more matches": "और मैच देखें",
    "Discover": "खोजें",
    "Stadiums": "स्टेडियम",
    "Gate A · North Plaza": "गेट A · नॉर्थ प्लाज़ा",
    "Gate B · East Concourse": "गेट B · ईस्ट कॉनकोर्स",
    "Gate C · South Plaza": "गेट C · साउथ प्लाज़ा",
    "Gate D · West Concourse": "गेट D · वेस्ट कॉनकोर्स",
    "Venues": "स्थल",
    "Live pulse": "लाइव पल्स",
    "Tickets": "टिकट",
    "Fan zone": "फैन ज़ोन",
    "Ops center": "ऑप्स सेंटर",
    "News": "समाचार",
    "Volunteer With Us": "हमारे साथ स्वयंसेवा करें",
    "Simple language": "सरल भाषा",
    "High contrast": "हाई कॉन्ट्रास्ट",
    "Skip to content": "सामग्री पर जाएँ",
    "Step-free and nearest to accessible parking — the calm way in from the North plaza transit hub.": "सीढ़ी-रहित और सुगम्य पार्किंग के सबसे नज़दीक — नॉर्थ प्लाज़ा ट्रांज़िट हब से आराम से अंदर आने का रास्ता।",
    "The family and sensory-friendly lane, beside the East concourse sensory room.": "फैमिली और सेंसरी-फ्रेंडली लेन, ईस्ट कॉनकोर्स के सेंसरी रूम के बगल में।",
    "Primary gate for Sections 100–120 — the busiest door on match day. Watch the live badge.": "सेक्शन 100–120 के लिए मुख्य गेट — मैच के दिन सबसे व्यस्त द्वार। लाइव बैज पर नज़र रखें।",
    "Stairs only — wheelchair users are routed to Gate C. The assistant reroutes automatically.": "केवल सीढ़ियाँ — व्हीलचेयर इस्तेमाल करने वालों को गेट C की ओर भेजा जाता है। असिस्टेंट अपने आप रास्ता बदल देता है।",
    "Explore More": "और खोजें",
    "Pulse": "पल्स",
    "Eight zones around the bowl, coloured by live occupancy and refreshed every six seconds. The same numbers feed the fan assistant, so it routes people away from trouble before they walk into it.": "बाउल के चारों ओर आठ ज़ोन, जो लाइव भीड़ के हिसाब से रंगीन हैं और हर छह सेकंड में अपडेट होते हैं। यही आंकड़े फैन असिस्टेंट को मिलते हैं, ताकि वह लोगों को परेशानी में फंसने से पहले ही दूसरे रास्ते पर भेज सके।",
    "Crowd Intelligence Agent": "क्राउड इंटेलिजेंस एजेंट",
    "Iconic": "आइकॉनिक",
    "Players": "खिलाड़ी",
    "Previous players": "पिछले खिलाड़ी",
    "Next players": "अगले खिलाड़ी",
    "Group": "ग्रुप",
    "and": "और",
    "Knockout": "नॉकआउट",
    "Team": "टीम",
    "Pld": "खेले",
    "Pts": "अंक",
    "Top 2 advance to the Round of 16": "शीर्ष 2 टीमें राउंड ऑफ 16 में पहुंचेंगी",
    "Group A": "ग्रुप A",
    "Group B": "ग्रुप B",
    "Group C": "ग्रुप C",
    "Group D": "ग्रुप D",
    "Get": "पाएं",
    "Ticket sales happen on the official portal, not here. Buy there, then register your seat below so a volunteer can find and help you quickly if you ever need it.": "टिकट की बिक्री ऑफिशियल पोर्टल पर होती है, यहां नहीं। वहां से खरीदें, फिर नीचे अपनी सीट रजिस्टर करें ताकि ज़रूरत पड़ने पर कोई वॉलंटियर आपको जल्दी ढूंढकर मदद कर सके।",
    "Buy on the official ticket portal": "ऑफिशियल टिकट पोर्टल पर खरीदें",
    "This app doesn't sell tickets — that already exists and is handled by the tournament's official system. Use the link below.": "यह ऐप टिकट नहीं बेचता — यह काम पहले से टूर्नामेंट के ऑफिशियल सिस्टम द्वारा किया जाता है। नीचे दिए गए लिंक का इस्तेमाल करें।",
    "Official ticket portal ↗": "ऑफिशियल टिकट पोर्टल ↗",
    "Placeholder link — opens the real ticket site once configured.": "प्लेसहोल्डर लिंक — कॉन्फ़िगर होने के बाद असली टिकट साइट खोलेगा।",
    "Register your ticket details": "अपनी टिकट डिटेल्स रजिस्टर करें",
    "Optional. Save your seat and a contact number so a verified volunteer can identify and assist you on match day — this is not a purchase, and no payment details are collected.": "वैकल्पिक। अपनी सीट और एक संपर्क नंबर सेव करें ताकि मैच के दिन कोई वेरिफाइड वॉलंटियर आपको पहचानकर मदद कर सके — यह कोई खरीद नहीं है, और कोई भुगतान विवरण एकत्र नहीं किया जाता।",
    "Name": "नाम",
    "Contact phone": "संपर्क फोन नंबर",
    "Seat details": "सीट का विवरण",
    "Order / confirmation reference": "ऑर्डर / पुष्टिकरण संदर्भ",
    "Your name": "आपका नाम",
    "e.g. Guide fans to accessible seating": "जैसे, फैंस को सुगम्य सीटिंग तक मार्गदर्शन करना",
    "e.g. English, Hindi, Spanish": "जैसे, अंग्रेज़ी, हिंदी, स्पेनिश",
    "e.g. Hindi, Spanish": "जैसे, हिंदी, स्पेनिश",
    "Save my ticket details": "मेरी टिकट डिटेल्स सेव करें",
    "Updates": "अपडेट्स",
    "The FIFA World Cup 2026 comes to Meridian Field — and for the first time, one AI reasoning layer runs the fan experience and the ops room together.": "फीफा वर्ल्ड कप 2026 मेरिडियन फील्ड में आ रहा है — और पहली बार, एक ही AI रीज़निंग लेयर फैन एक्सपीरियंस और ऑप्स रूम, दोनों को एक साथ संचालित करती है।",
    "Fan Festival™ stages first full-scale test event": "फैन फेस्टिवल™ में हुआ पहला पूर्ण पैमाने का टेस्ट इवेंट",
    "Sixty thousand simulated fans, seven languages, one assistant. The dress rehearsal pushed the routing engine through a full match-day surge.": "साठ हज़ार सिम्युलेटेड फैंस, सात भाषाएं, एक असिस्टेंट। इस ड्रेस रिहर्सल ने रूटिंग इंजन को पूरे मैच-डे उछाल से गुज़ारा।",
    "Meridian to host trophy tour's closing leg": "मेरिडियन में होगा ट्रॉफी टूर का समापन चरण",
    "The famous prize has undertaken a global tour in recent months, visiting every qualified nation before settling at Meridian Field.": "यह मशहूर ट्रॉफी हाल के महीनों में विश्व भ्रमण पर रही है, मेरिडियन फील्ड में आने से पहले हर क्वालीफाई देश का दौरा कर चुकी है।",
    "Gate C — a tribute to the stadium's south side": "गेट C — स्टेडियम के साउथ साइड को एक श्रद्धांजलि",
    "Long before kickoff, the south plaza was the city's meeting point. Now its gate carries the heaviest flow — and the smartest routing.": "किकऑफ से बहुत पहले, साउथ प्लाज़ा शहर का मिलन स्थल हुआ करता था। अब इसका गेट सबसे ज़्यादा भीड़ संभालता है — और सबसे स्मार्ट रूटिंग के साथ।",
    "Read More ▸": "और पढ़ें ▸",
    "History in the making": "इतिहास रचा जा रहा है",
    "The missed penalty that changed a final": "वह चूका हुआ पेनल्टी जिसने फाइनल बदल दिया",
    "In 1994, a World Cup final came down to a penalty shootout for the first time — and one skied kick handed the trophy to Brazil. Moments like that are why every second of crowd flow matters.": "1994 में, पहली बार वर्ल्ड कप फाइनल पेनल्टी शूटआउट पर आकर टिका — और एक ऊंची उड़ी हुई किक ने ट्रॉफी ब्राज़ील को सौंप दी। ऐसे ही पलों की वजह से भीड़ के प्रवाह का हर सेकंड मायने रखता है।",
    "Fan": "फैन",
    "Companion": "कम्पैनियन",
    "Ask anything about the venue in your own language. It knows where the crowds are right now — and it will route you around them.": "वेन्यू के बारे में अपनी भाषा में कुछ भी पूछें। इसे पता है कि अभी भीड़ कहां है — और यह आपको उनसे बचाकर रास्ता दिखाएगा।",
    "Fan Concierge Agent": "फैन कंसीयज एजेंट",
    "I'm currently near": "मैं अभी इसके पास हूं",
    "♿ Accessible route to my seat": "♿ मेरी सीट तक सुगम्य रास्ता",
    "💧 Nearest water station": "💧 सबसे नज़दीकी वॉटर स्टेशन",
    "🚌 Next shuttle downtown": "🚌 डाउनटाउन के लिए अगली शटल",
    "🌱 Sustainability tip": "🌱 सस्टेनेबिलिटी टिप",
    "Ask about routes, transport, food, accessibility…": "रास्तों, ट्रांसपोर्ट, खाने या सुगम्यता के बारे में पूछें…",
    "Voice input": "वॉइस इनपुट",
    "Read replies aloud": "जवाब ज़ोर से पढ़ें",
    "Send": "भेजें",
    "Navigation Agent": "नेविगेशन एजेंट",
    "Route finder": "रूट फाइंडर",
    "A* routing over the venue map, weighted live by crowd, accessibility and safety — pick a priority and it finds the path, not just an answer.": "वेन्यू मैप पर A* रूटिंग, जो लाइव भीड़, सुगम्यता और सुरक्षा के हिसाब से भारित होती है — एक प्राथमिकता चुनें और यह सिर्फ जवाब नहीं, रास्ता ढूंढ देगा।",
    "From": "कहां से",
    "To": "कहां तक",
    "Priority": "प्राथमिकता",
    "Find route": "रास्ता खोजें",
    "Accessibility Agent": "एक्सेसिबिलिटी एजेंट",
    "Accessible entry & seating": "सुगम्य प्रवेश और सीटिंग",
    "Every gate's step-free status, at a glance — and one tap into a wheelchair-accessible route.": "हर गेट की सीढ़ी-रहित स्थिति, एक नज़र में — और व्हीलचेयर-सुगम्य रास्ते के लिए बस एक टैप।",
    "Plan a wheelchair-accessible route": "व्हीलचेयर-सुगम्य रास्ता प्लान करें",
    "Vendor Intelligence Agent": "वेंडर इंटेलिजेंस एजेंट",
    "Food & drink wait times": "खाने-पीने की प्रतीक्षा अवधि",
    "Estimated concession line at each zone, from the same live occupancy the Live Pulse bowl shows.": "हर ज़ोन में अनुमानित कन्सेशन लाइन, उसी लाइव भीड़ डेटा से जो लाइव पल्स बाउल दिखाता है।",
    "Volunteer": "वॉलंटियर",
    "Hub": "हब",
    "Get your Verified Volunteer badge, then submit or accept tasks, get fast SOP guidance, and look up a fan's registered seat if they need help finding it.": "अपना वेरिफाइड वॉलंटियर बैज पाएं, फिर टास्क सबमिट या स्वीकार करें, तेज़ SOP गाइडेंस पाएं, और ज़रूरत पड़ने पर किसी फैन की रजिस्टर्ड सीट खोजें।",
    "Volunteer profile": "वॉलंटियर प्रोफ़ाइल",
    "Verify your identity once to submit or accept tasks below.": "नीचे टास्क सबमिट या स्वीकार करने के लिए एक बार अपनी पहचान वेरिफाई करें।",
    "Become a verified volunteer": "वेरिफाइड वॉलंटियर बनें",
    "Submit a task": "टास्क सबमिट करें",
    "Post a task for other verified volunteers to accept.": "दूसरे वेरिफाइड वॉलंटियर्स के स्वीकार करने के लिए एक टास्क पोस्ट करें।",
    "Zone": "ज़ोन",
    "Task": "टास्क",
    "Details": "विवरण",
    "Languages needed": "ज़रूरी भाषाएं",
    "What needs doing, and by when?": "क्या करना है, और कब तक?",
    "Submit task": "टास्क सबमिट करें",
    "Look up a fan's ticket": "किसी फैन की टिकट खोजें",
    "Verify your identity above to search fans who've registered their seat and contact details.": "जिन फैंस ने अपनी सीट और संपर्क विवरण रजिस्टर किया है, उन्हें खोजने के लिए ऊपर अपनी पहचान वेरिफाई करें।",
    "Search by name or order reference": "नाम या ऑर्डर संदर्भ से खोजें",
    "Search": "खोजें",
    "Open tasks": "खुले टास्क",
    "Accept a task to claim it — your name and languages attach to it for every volunteer to see, and the entry updates like a merged diff.": "किसी टास्क पर दावा करने के लिए उसे स्वीकार करें — आपका नाम और भाषाएं उससे जुड़ जाएंगी जिन्हें हर वॉलंटियर देख सकेगा, और एंट्री मर्ज्ड डिफ की तरह अपडेट होगी।",
    "Volunteer Assistant": "वॉलंटियर असिस्टेंट",
    "Volunteer SOP assistant": "वॉलंटियर SOP असिस्टेंट",
    "Fast triage from approved procedures — never invented protocol.": "स्वीकृत प्रक्रियाओं से तेज़ ट्राइएज — कभी गढ़ा हुआ प्रोटोकॉल नहीं।",
    "Lost child": "खोया हुआ बच्चा",
    "Medical emergency": "मेडिकल इमरजेंसी",
    "Severe weather": "गंभीर मौसम",
    "Evacuation": "निकासी",
    "Ask about a procedure…": "किसी प्रक्रिया के बारे में पूछें…",
    "Ask": "पूछें",
    "Close": "बंद करें",
    "Government ID + a selfie go to manual review before you get a Verified Volunteer badge. Prototype note: no file leaves this browser tab yet — see the code comments for the real upload/review pipeline this will call.": "वेरिफाइड वॉलंटियर बैज मिलने से पहले गवर्नमेंट ID और सेल्फी मैनुअल रिव्यू के लिए भेजी जाती हैं। प्रोटोटाइप नोट: अभी कोई फाइल इस ब्राउज़र टैब से बाहर नहीं जाती — असली अपलोड/रिव्यू पाइपलाइन के लिए कोड कमेंट्स देखें जिसे यह कॉल करेगा।",
    "Volunteer ID": "वॉलंटियर ID",
    "Languages you speak": "आप जो भाषाएं बोलते हैं",
    "Phone or radio channel": "फोन या रेडियो चैनल",
    "Identity documents": "पहचान दस्तावेज़",
    "Government ID (photo or scan)": "गवर्नमेंट ID (फोटो या स्कैन)",
    "Selfie": "सेल्फी",
    "Submit for review": "रिव्यू के लिए सबमिट करें",
    "Ops": "ऑप्स",
    "Command Center": "कमांड सेंटर",
    "The venue's control room — for stadium staff, not fans or volunteers. Log what's happening, message every fan at once, hand off to the next shift, and reach the volunteers on the ground.": "वेन्यू का कंट्रोल रूम — स्टेडियम स्टाफ के लिए, फैंस या वॉलंटियर्स के लिए नहीं। जो हो रहा है उसे लॉग करें, एक साथ हर फैन को मैसेज भेजें, अगली शिफ्ट को हैंडओवर दें, और ग्राउंड पर मौजूद वॉलंटियर्स तक पहुंचें।",
    "Security & Medical Agent": "सिक्योरिटी और मेडिकल एजेंट",
    "Incident intake": "इंसिडेंट इनटेक",
    "Describe what's happening and where. This suggests how serious it is and what to do — using AI, or simple keyword rules if AI can't be reached — and automatically raises the alert level if the same zone gets a second report within 10 minutes.": "बताएं क्या हो रहा है और कहां। यह सुझाता है कि यह कितना गंभीर है और क्या करना चाहिए — AI का उपयोग करके, या AI तक न पहुंच पाने पर सामान्य कीवर्ड नियमों से — और अगर उसी ज़ोन से 10 मिनट में दूसरी रिपोर्ट आती है तो अलर्ट लेवल अपने आप बढ़ा देता है।",
    "What's happening?": "क्या हो रहा है?",
    "Describe the incident…": "घटना का विवरण दें…",
    "Submit & triage with AI": "सबमिट करें और AI से ट्राइएज करें",
    "Operations Intelligence Agent": "ऑपरेशंस इंटेलिजेंस एजेंट",
    "Shift briefing": "शिफ्ट ब्रीफिंग",
    "In plain terms: one click writes a short handover note for the next team coming on shift — current crowd levels plus a summary of recent incidents, so nothing gets lost between shifts.": "सीधे शब्दों में: एक क्लिक अगली शिफ्ट में आने वाली टीम के लिए एक छोटा हैंडओवर नोट लिख देता है — मौजूदा भीड़ स्तर के साथ हाल की घटनाओं का सारांश, ताकि शिफ्ट के बीच कुछ भी छूटे नहीं।",
    "Generate shift briefing": "शिफ्ट ब्रीफिंग जनरेट करें",
    "Transportation Agent": "ट्रांसपोर्टेशन एजेंट",
    "Shuttle & transit watch": "शटल और ट्रांज़िट वॉच",
    "Watches the next shuttle departure against live gate occupancy and flags pickup-lane congestion before it forms.": "अगली शटल के प्रस्थान को लाइव गेट भीड़ के साथ देखता है और पिकअप-लेन जाम बनने से पहले ही उसे फ्लैग कर देता है।",
    "Next shuttle in": "अगली शटल",
    "min": "मिनट",
    "Crowd advisory broadcast": "क्राउड एडवाइज़री ब्रॉडकास्ट",
    "Write one alert and it appears on every fan's screen at once, automatically translated into all seven fan languages — like a PA announcement sent straight to phones.": "एक अलर्ट लिखें और यह तुरंत हर फैन की स्क्रीन पर दिख जाएगा, अपने आप सभी सात फैन भाषाओं में अनुवादित — जैसे सीधे फोन पर भेजी गई PA अनाउंसमेंट।",
    "Severity": "गंभीरता",
    "Advisory message": "एडवाइज़री संदेश",
    "e.g. Gate C is congested — use Gate B for faster entry.": "जैसे, गेट C में भीड़ है — तेज़ प्रवेश के लिए गेट B का इस्तेमाल करें।",
    "Draft & broadcast": "ड्राफ्ट करें और ब्रॉडकास्ट करें",
    "Emergency Coordinator": "इमरजेंसी कोऑर्डिनेटर",
    "Evacuation routing draft": "निकासी रूटिंग ड्राफ्ट",
    "Drafts a routing recommendation from live occupancy — pointing fans in any critical zone toward the venue's current lowest-occupancy exit. This is a draft only: it never broadcasts, and stands down to a supervisor and duty manager before any real evacuation call.": "लाइव भीड़ डेटा से रूटिंग सिफारिश का ड्राफ्ट तैयार करता है — किसी भी क्रिटिकल ज़ोन के फैंस को वेन्यू के मौजूदा सबसे कम भीड़ वाले एग्ज़िट की ओर भेजते हुए। यह सिर्फ एक ड्राफ्ट है: यह कभी ब्रॉडकास्ट नहीं होता, और किसी भी असली निकासी के फैसले से पहले सुपरवाइज़र और ड्यूटी मैनेजर की मंज़ूरी का इंतज़ार करता है।",
    "Draft evacuation routing": "निकासी रूटिंग का ड्राफ्ट तैयार करें",
    "Draft — awaiting sign-off": "ड्राफ्ट — मंज़ूरी का इंतज़ार",
    "Mark reviewed by supervisor": "सुपरवाइज़र द्वारा रिव्यू किया गया चिह्नित करें",
    "Volunteer directory": "वॉलंटियर डायरेक्टरी",
    "Everyone currently registered as a volunteer, with a badge showing whether they're verified yet and a number to reach them on.": "फिलहाल वॉलंटियर के रूप में रजिस्टर्ड सभी लोग, एक बैज के साथ जो दिखाता है कि वे वेरिफाइड हैं या नहीं, और उनसे संपर्क करने के लिए एक नंबर।",
    "Stadium": "स्टेडियम",
    "World cup": "वर्ल्ड कप",
    "Fan Guide": "फैन गाइड",
    "Adventure": "एडवेंचर",
    "Art & Culture": "कला और संस्कृति",
    "Cultural Awareness": "सांस्कृतिक जागरूकता",
    "Stay Meridian": "मेरिडियन में ठहरें",
    "Privacy Policy": "प्राइवेसी पॉलिसी",
    "Terms of Service": "सेवा की शर्तें",
    "Advertise": "विज्ञापन दें",
    "All rights reserved by Meridian'26": "सर्वाधिकार सुरक्षित मेरिडियन'26 द्वारा",
    "All match, occupancy, incident, and transport data on this page is simulated for demonstration. A real deployment would apply the tournament's data protection policy to any personal or operational data it handles.": "इस पेज पर मौजूद सभी मैच, भीड़, घटना और परिवहन डेटा प्रदर्शन के लिए सिम्युलेटेड है। किसी वास्तविक डिप्लॉयमेंट में संभाले जाने वाले किसी भी व्यक्तिगत या परिचालन डेटा पर टूर्नामेंट की डेटा सुरक्षा नीति लागू होगी।"
  },
  Japanese: {
    "Meridian": "メリディアン",
    "Worldcup": "ワールドカップ",
    "The FIFA World Cup 2026 comes to Meridian Field. One GenAI reasoning layer guides 60,000 fans in seven languages and hands ops the answer before the bottleneck happens.":
      "FIFAワールドカップ2026がメリディアン・フィールドにやってきます。1つのGenAI推論レイヤーが7つの言語で6万人のファンを案内し、混雑が起きる前に運営チームに答えを届けます。",
    "Live": "ライブ",
    "Score board": "スコアボード",
    "Upcoming": "開催予定",
    "Matches": "試合",
    "FIFA'26": "FIFA'26",
    "Point Table": "順位表",
    "Groups": "グループ",
    "Match Fixtures": "試合日程",
    "Finished": "終了",
    "Match Report ▸": "試合レポート ▸",
    "Meridian Field": "メリディアン・フィールド",
    "Harbor Stadium": "ハーバースタジアム",
    "Summit Park": "サミットパーク",
    "More": "もっと見る",
    "See more matches": "もっと試合を見る",
    "Discover": "発見",
    "Stadiums": "スタジアム",
    "Gate A · North Plaza": "ゲートA・ノースプラザ",
    "Gate B · East Concourse": "ゲートB・イーストコンコース",
    "Gate C · South Plaza": "ゲートC・サウスプラザ",
    "Gate D · West Concourse": "ゲートD・ウエストコンコース",
    "Venues": "会場",
    "Live pulse": "ライブパルス",
    "Tickets": "チケット",
    "Fan zone": "ファンゾーン",
    "Ops center": "運営センター",
    "News": "ニュース",
    "Volunteer With Us": "ボランティアに参加する",
    "Simple language": "やさしい言葉",
    "High contrast": "ハイコントラスト",
    "Skip to content": "コンテンツへスキップ",
    "Step-free and nearest to accessible parking — the calm way in from the North plaza transit hub.": "段差がなく、車椅子対応駐車場に最も近い入り口です。北広場交通ハブから、落ち着いて入場できるルートです。",
    "The family and sensory-friendly lane, beside the East concourse sensory room.": "ファミリーや感覚過敏の方に配慮したレーンで、東コンコースのセンサリールームのそばにあります。",
    "Primary gate for Sections 100–120 — the busiest door on match day. Watch the live badge.": "100〜120番セクションのメインゲートです。試合当日は最も混雑する入り口となるため、ライブバッジをご確認ください。",
    "Stairs only — wheelchair users are routed to Gate C. The assistant reroutes automatically.": "階段のみのため、車椅子をご利用の方はゲートCへ案内されます。アシスタントが自動的にルートを変更します。",
    "Explore More": "もっと見る",
    "Pulse": "パルス",
    "Eight zones around the bowl, coloured by live occupancy and refreshed every six seconds. The same numbers feed the fan assistant, so it routes people away from trouble before they walk into it.": "スタジアム全体を8つのゾーンに分け、リアルタイムの混雑状況に応じて色分けし、6秒ごとに更新します。同じデータはファンアシスタントにも反映され、トラブルに遭遇する前に迂回ルートを案内します。",
    "Crowd Intelligence Agent": "群衆インテリジェンス・エージェント",
    "Iconic": "アイコニック",
    "Players": "選手",
    "Previous players": "前の選手",
    "Next players": "次の選手",
    "Group": "グループ",
    "and": "と",
    "Knockout": "ノックアウト",
    "Team": "チーム",
    "Pld": "試合数",
    "Pts": "勝点",
    "Top 2 advance to the Round of 16": "上位2チームが決勝トーナメント1回戦へ進出",
    "Group A": "グループA",
    "Group B": "グループB",
    "Group C": "グループC",
    "Group D": "グループD",
    "Get": "入手",
    "Ticket sales happen on the official portal, not here. Buy there, then register your seat below so a volunteer can find and help you quickly if you ever need it.": "チケットの販売は公式ポータルで行われており、このアプリでは取り扱っておりません。公式サイトでご購入後、下記で座席情報をご登録いただくと、必要な際にボランティアが迅速に見つけてサポートできます。",
    "Buy on the official ticket portal": "公式チケットポータルで購入",
    "This app doesn't sell tickets — that already exists and is handled by the tournament's official system. Use the link below.": "このアプリではチケットを販売していません。チケット販売は大会の公式システムで行われています。以下のリンクをご利用ください。",
    "Official ticket portal ↗": "公式チケットポータル ↗",
    "Placeholder link — opens the real ticket site once configured.": "プレースホルダーリンクです。設定が完了すると実際のチケットサイトが開きます。",
    "Register your ticket details": "チケット情報を登録",
    "Optional. Save your seat and a contact number so a verified volunteer can identify and assist you on match day — this is not a purchase, and no payment details are collected.": "任意項目です。座席情報と連絡先電話番号を保存しておくと、試合当日に認証済みボランティアが本人確認とサポートを行えます。これは購入ではなく、お支払い情報の収集も行いません。",
    "Name": "お名前",
    "Contact phone": "連絡先電話番号",
    "Seat details": "座席情報",
    "Order / confirmation reference": "注文/確認番号",
    "Your name": "お名前",
    "e.g. Guide fans to accessible seating": "例:車椅子対応席へのご案内",
    "e.g. English, Hindi, Spanish": "例:英語、ヒンディー語、スペイン語",
    "e.g. Hindi, Spanish": "例:ヒンディー語、スペイン語",
    "Save my ticket details": "チケット情報を保存",
    "Updates": "最新情報",
    "The FIFA World Cup 2026 comes to Meridian Field — and for the first time, one AI reasoning layer runs the fan experience and the ops room together.": "FIFAワールドカップ2026がメリディアン・フィールドにやってきます。今大会では初めて、単一のAI推論レイヤーがファン体験と運営ルームの両方を支えます。",
    "Fan Festival™ stages first full-scale test event": "ファン・フェスティバル™、初の大規模テストイベントを開催",
    "Sixty thousand simulated fans, seven languages, one assistant. The dress rehearsal pushed the routing engine through a full match-day surge.": "6万人のシミュレーテッドファン、7言語、1つのアシスタント。このリハーサルでは、試合当日並みの混雑をルーティングエンジンで再現しました。",
    "Meridian to host trophy tour's closing leg": "メリディアン、トロフィーツアーの最終ステージを開催",
    "The famous prize has undertaken a global tour in recent months, visiting every qualified nation before settling at Meridian Field.": "この栄誉あるトロフィーはここ数か月、世界各地を巡回し、出場全国を訪問した後、メリディアン・フィールドに到着しました。",
    "Gate C — a tribute to the stadium's south side": "ゲートC ― スタジアム南側への敬意を込めて",
    "Long before kickoff, the south plaza was the city's meeting point. Now its gate carries the heaviest flow — and the smartest routing.": "キックオフのずっと前から、南広場は街の待ち合わせ場所として親しまれてきました。今ではこのゲートが最も多くの人の流れを支え、最も賢いルーティングを実現しています。",
    "Read More ▸": "続きを読む ▸",
    "History in the making": "歴史が生まれる瞬間",
    "The missed penalty that changed a final": "決勝を変えた、あの外れたPK",
    "In 1994, a World Cup final came down to a penalty shootout for the first time — and one skied kick handed the trophy to Brazil. Moments like that are why every second of crowd flow matters.": "1994年、ワールドカップ決勝が史上初めてPK戦にもつれ込み、一つの大きく外れたキックがブラジルにトロフィーをもたらしました。こうした瞬間があるからこそ、群衆の流れの一秒一秒が重要なのです。",
    "Fan": "ファン",
    "Companion": "コンパニオン",
    "Ask anything about the venue in your own language. It knows where the crowds are right now — and it will route you around them.": "会場について、母国語で何でも質問できます。今どこが混雑しているかを把握し、混雑を避けるルートをご案内します。",
    "Fan Concierge Agent": "ファン・コンシェルジュ・エージェント",
    "I'm currently near": "現在地周辺にいます",
    "♿ Accessible route to my seat": "♿ 座席までのバリアフリールート",
    "💧 Nearest water station": "💧 最寄りの給水所",
    "🚌 Next shuttle downtown": "🚌 次の市街地行きシャトル",
    "🌱 Sustainability tip": "🌱 サステナビリティのヒント",
    "Ask about routes, transport, food, accessibility…": "ルート、交通手段、飲食、バリアフリーについて質問…",
    "Voice input": "音声入力",
    "Read replies aloud": "返信を読み上げる",
    "Send": "送信",
    "Navigation Agent": "ナビゲーション・エージェント",
    "Route finder": "ルート検索",
    "A* routing over the venue map, weighted live by crowd, accessibility and safety — pick a priority and it finds the path, not just an answer.": "会場マップ上でA*ルーティングを使用し、混雑状況・バリアフリー・安全性をリアルタイムで加味します。優先項目を選ぶだけで、単なる回答ではなく実際の経路を導き出します。",
    "From": "出発地",
    "To": "目的地",
    "Priority": "優先項目",
    "Find route": "ルートを検索",
    "Accessibility Agent": "アクセシビリティ・エージェント",
    "Accessible entry & seating": "バリアフリーな入場・座席",
    "Every gate's step-free status, at a glance — and one tap into a wheelchair-accessible route.": "各ゲートの段差状況が一目でわかり、ワンタップで車椅子対応ルートに切り替えられます。",
    "Plan a wheelchair-accessible route": "車椅子対応ルートを計画",
    "Vendor Intelligence Agent": "ベンダー・インテリジェンス・エージェント",
    "Food & drink wait times": "飲食物の待ち時間",
    "Estimated concession line at each zone, from the same live occupancy the Live Pulse bowl shows.": "ライブパルスが示すのと同じリアルタイムの混雑データから算出した、各ゾーンの売店の推定待ち時間です。",
    "Volunteer": "ボランティア",
    "Hub": "ハブ",
    "Get your Verified Volunteer badge, then submit or accept tasks, get fast SOP guidance, and look up a fan's registered seat if they need help finding it.": "認証済みボランティアバッジを取得すると、タスクの投稿・引き受け、SOPの迅速な確認、そして困っているファンの登録座席の検索が行えます。",
    "Volunteer profile": "ボランティアプロフィール",
    "Verify your identity once to submit or accept tasks below.": "本人確認を一度行うと、以下でタスクの投稿・引き受けができます。",
    "Become a verified volunteer": "認証済みボランティアになる",
    "Submit a task": "タスクを投稿",
    "Post a task for other verified volunteers to accept.": "他の認証済みボランティアが引き受けられるよう、タスクを投稿します。",
    "Zone": "ゾーン",
    "Task": "タスク",
    "Details": "詳細",
    "Languages needed": "必要な言語",
    "What needs doing, and by when?": "何を、いつまでに対応する必要がありますか?",
    "Submit task": "タスクを投稿",
    "Look up a fan's ticket": "ファンのチケットを検索",
    "Verify your identity above to search fans who've registered their seat and contact details.": "上記で本人確認を行うと、座席と連絡先を登録済みのファンを検索できます。",
    "Search by name or order reference": "名前または注文番号で検索",
    "Search": "検索",
    "Open tasks": "未対応のタスク",
    "Accept a task to claim it — your name and languages attach to it for every volunteer to see, and the entry updates like a merged diff.": "タスクを引き受けると、あなたの名前と対応言語が表示され、他のボランティア全員に共有されます。エントリーはリアルタイムで更新されます。",
    "Volunteer Assistant": "ボランティア・アシスタント",
    "Volunteer SOP assistant": "ボランティアSOPアシスタント",
    "Fast triage from approved procedures — never invented protocol.": "承認済みの手順に基づく迅速なトリアージ ― 独自に作られた手順は使用しません。",
    "Lost child": "迷子",
    "Medical emergency": "医療緊急事態",
    "Severe weather": "悪天候",
    "Evacuation": "避難",
    "Ask about a procedure…": "手順について質問…",
    "Ask": "質問する",
    "Close": "閉じる",
    "Government ID + a selfie go to manual review before you get a Verified Volunteer badge. Prototype note: no file leaves this browser tab yet — see the code comments for the real upload/review pipeline this will call.": "認証済みボランティアバッジの取得には、政府発行IDと自撮り写真の目視審査が必要です。プロトタイプ注記:現時点ではファイルがこのブラウザタブから送信されることはありません。実際のアップロード・審査プロセスについてはコードコメントをご覧ください。",
    "Volunteer ID": "ボランティアID",
    "Languages you speak": "話せる言語",
    "Phone or radio channel": "電話番号または無線チャンネル",
    "Identity documents": "本人確認書類",
    "Government ID (photo or scan)": "政府発行ID(写真またはスキャン)",
    "Selfie": "自撮り写真",
    "Submit for review": "審査に提出",
    "Ops": "オペレーション",
    "Command Center": "コマンドセンター",
    "The venue's control room — for stadium staff, not fans or volunteers. Log what's happening, message every fan at once, hand off to the next shift, and reach the volunteers on the ground.": "会場のコントロールルームです。ファンやボランティアではなく、スタジアムスタッフ向けの機能です。状況を記録し、全ファンに一斉メッセージを送信し、次のシフトへ引き継ぎ、現場のボランティアと連絡を取ることができます。",
    "Security & Medical Agent": "セキュリティ&メディカル・エージェント",
    "Incident intake": "インシデント受付",
    "Describe what's happening and where. This suggests how serious it is and what to do — using AI, or simple keyword rules if AI can't be reached — and automatically raises the alert level if the same zone gets a second report within 10 minutes.": "何が、どこで起きているかを記載してください。AI(またはAIに接続できない場合は簡易的なキーワードルール)が深刻度と対応方法を提案し、同一ゾーンで10分以内に2件目の報告があった場合は自動的に警戒レベルを引き上げます。",
    "What's happening?": "何が起きていますか?",
    "Describe the incident…": "インシデントの詳細を記載…",
    "Submit & triage with AI": "AIで送信・トリアージ",
    "Operations Intelligence Agent": "オペレーション・インテリジェンス・エージェント",
    "Shift briefing": "シフト引き継ぎ",
    "In plain terms: one click writes a short handover note for the next team coming on shift — current crowd levels plus a summary of recent incidents, so nothing gets lost between shifts.": "簡単に言うと、ワンクリックで次のシフトチーム向けの引き継ぎメモを作成します。現在の混雑状況と直近のインシデントの要約が含まれ、シフト間の情報漏れを防ぎます。",
    "Generate shift briefing": "シフト引き継ぎメモを作成",
    "Transportation Agent": "交通エージェント",
    "Shuttle & transit watch": "シャトル・交通監視",
    "Watches the next shuttle departure against live gate occupancy and flags pickup-lane congestion before it forms.": "次のシャトル出発時刻とゲートのリアルタイム混雑状況を照らし合わせ、乗車レーンの混雑が発生する前に警告します。",
    "Next shuttle in": "次のシャトルまで",
    "min": "分",
    "Crowd advisory broadcast": "混雑状況アナウンス配信",
    "Write one alert and it appears on every fan's screen at once, automatically translated into all seven fan languages — like a PA announcement sent straight to phones.": "アラートを1件作成するだけで、全ファンの画面に一斉表示されます。対応7言語すべてに自動翻訳され、館内放送をそのままスマートフォンに届けるような形で配信されます。",
    "Severity": "重大度",
    "Advisory message": "アナウンス内容",
    "e.g. Gate C is congested — use Gate B for faster entry.": "例:ゲートCが混雑しています ― 入場を早めるにはゲートBをご利用ください。",
    "Draft & broadcast": "作成して配信",
    "Emergency Coordinator": "緊急対応コーディネーター",
    "Evacuation routing draft": "避難ルートの下書き",
    "Drafts a routing recommendation from live occupancy — pointing fans in any critical zone toward the venue's current lowest-occupancy exit. This is a draft only: it never broadcasts, and stands down to a supervisor and duty manager before any real evacuation call.": "リアルタイムの混雑状況をもとに避難ルート案を作成し、危険区域にいるファンを現在最も空いている出口へ誘導します。これはあくまで下書きであり、自動配信されることはなく、実際の避難判断の前には必ずスーパーバイザーおよび当直マネージャーの承認が必要です。",
    "Draft evacuation routing": "避難ルート案を作成",
    "Draft — awaiting sign-off": "下書き ― 承認待ち",
    "Mark reviewed by supervisor": "スーパーバイザー確認済みにする",
    "Volunteer directory": "ボランティア名簿",
    "Everyone currently registered as a volunteer, with a badge showing whether they're verified yet and a number to reach them on.": "現在ボランティアとして登録されている全員を表示し、認証済みかどうかを示すバッジと連絡先番号を確認できます。",
    "Stadium": "スタジアム",
    "World cup": "ワールドカップ",
    "Fan Guide": "ファンガイド",
    "Adventure": "アドベンチャー",
    "Art & Culture": "アート&カルチャー",
    "Cultural Awareness": "文化理解",
    "Stay Meridian": "ステイ・メリディアン",
    "Privacy Policy": "プライバシーポリシー",
    "Terms of Service": "利用規約",
    "Advertise": "広告掲載",
    "All rights reserved by Meridian'26": "著作権はすべてMeridian'26に帰属します",
    "All match, occupancy, incident, and transport data on this page is simulated for demonstration. A real deployment would apply the tournament's data protection policy to any personal or operational data it handles.": "このページに表示される試合、混雑状況、インシデント、交通に関するデータはすべてデモンストレーション用のシミュレーションです。実際の運用では、取り扱う個人データおよび運用データに大会のデータ保護方針が適用されます。"
  },
  Arabic: {
    "Meridian": "ميريديان",
    "Worldcup": "كأس العالم",
    "The FIFA World Cup 2026 comes to Meridian Field. One GenAI reasoning layer guides 60,000 fans in seven languages and hands ops the answer before the bottleneck happens.":
      "تصل بطولة كأس العالم لكرة القدم FIFA 2026 إلى ميريديان فيلد. تقود طبقة تفكير واحدة مدعومة بالذكاء الاصطناعي التوليدي 60,000 مشجع بسبع لغات، وتمنح فريق التشغيل الإجابة قبل حدوث الازدحام.",
    "Live": "مباشر",
    "Score board": "لوحة النتائج",
    "Upcoming": "القادمة",
    "Matches": "المباريات",
    "FIFA'26": "فيفا'26",
    "Point Table": "جدول الترتيب",
    "Groups": "المجموعات",
    "Match Fixtures": "مواعيد المباريات",
    "Finished": "المنتهية",
    "Match Report ▸": "تقرير المباراة ▸",
    "Meridian Field": "ميريديان فيلد",
    "Harbor Stadium": "استاد هاربر",
    "Summit Park": "حديقة سوميت",
    "More": "المزيد",
    "See more matches": "عرض المزيد من المباريات",
    "Discover": "اكتشف",
    "Stadiums": "الملاعب",
    "Gate A · North Plaza": "البوابة A · الساحة الشمالية",
    "Gate B · East Concourse": "البوابة B · الممر الشرقي",
    "Gate C · South Plaza": "البوابة C · الساحة الجنوبية",
    "Gate D · West Concourse": "البوابة D · الممر الغربي",
    "Venues": "الأماكن",
    "Live pulse": "النبض المباشر",
    "Tickets": "التذاكر",
    "Fan zone": "منطقة الجماهير",
    "Ops center": "مركز العمليات",
    "News": "الأخبار",
    "Volunteer With Us": "تطوع معنا",
    "Simple language": "لغة بسيطة",
    "High contrast": "تباين عالٍ",
    "Skip to content": "تخطَّ إلى المحتوى",
    "Step-free and nearest to accessible parking — the calm way in from the North plaza transit hub.": "بدون درجات وأقرب إلى موقف السيارات المخصص لذوي الاحتياجات — الطريق الهادئ من محور النقل في الساحة الشمالية.",
    "The family and sensory-friendly lane, beside the East concourse sensory room.": "الممر المخصص للعائلات وذوي الحساسية الحسية، بجانب غرفة الحس في الرواق الشرقي.",
    "Primary gate for Sections 100–120 — the busiest door on match day. Watch the live badge.": "البوابة الرئيسية للأقسام 100–120 — الباب الأكثر ازدحامًا في يوم المباراة. راقب شارة الحالة المباشرة.",
    "Stairs only — wheelchair users are routed to Gate C. The assistant reroutes automatically.": "سلالم فقط — يتم توجيه مستخدمي الكراسي المتحركة إلى البوابة C. يقوم المساعد بإعادة التوجيه تلقائيًا.",
    "Explore More": "اكتشف المزيد",
    "Pulse": "النبض",
    "Eight zones around the bowl, coloured by live occupancy and refreshed every six seconds. The same numbers feed the fan assistant, so it routes people away from trouble before they walk into it.": "ثماني مناطق حول الملعب، ملوّنة حسب معدل الإشغال المباشر ويتم تحديثها كل ست ثوانٍ. تُغذّي هذه الأرقام نفسها مساعد المشجعين، بحيث يوجّه الأشخاص بعيدًا عن الازدحام قبل أن يصلوا إليه.",
    "Crowd Intelligence Agent": "وكيل ذكاء الحشود",
    "Iconic": "أيقوني",
    "Players": "اللاعبون",
    "Previous players": "اللاعبون السابقون",
    "Next players": "اللاعبون التاليون",
    "Group": "المجموعات",
    "and": "و",
    "Knockout": "الأدوار الإقصائية",
    "Team": "الفريق",
    "Pld": "لعب",
    "Pts": "نقاط",
    "Top 2 advance to the Round of 16": "يتأهل أفضل فريقين إلى دور الستة عشر",
    "Group A": "المجموعة أ",
    "Group B": "المجموعة ب",
    "Group C": "المجموعة ج",
    "Group D": "المجموعة د",
    "Get": "احصل",
    "Ticket sales happen on the official portal, not here. Buy there, then register your seat below so a volunteer can find and help you quickly if you ever need it.": "تتم مبيعات التذاكر عبر البوابة الرسمية، وليس هنا. اشترِ تذكرتك هناك، ثم سجّل مقعدك أدناه حتى يتمكن أحد المتطوعين من إيجادك ومساعدتك بسرعة إذا احتجت إلى ذلك.",
    "Buy on the official ticket portal": "اشترِ عبر بوابة التذاكر الرسمية",
    "This app doesn't sell tickets — that already exists and is handled by the tournament's official system. Use the link below.": "لا يبيع هذا التطبيق تذاكر — فهذا الأمر متوفر بالفعل ويُدار عبر النظام الرسمي للبطولة. استخدم الرابط أدناه.",
    "Official ticket portal ↗": "بوابة التذاكر الرسمية ↗",
    "Placeholder link — opens the real ticket site once configured.": "رابط مؤقت — سيفتح موقع التذاكر الفعلي بمجرد إعداده.",
    "Register your ticket details": "سجّل بيانات تذكرتك",
    "Optional. Save your seat and a contact number so a verified volunteer can identify and assist you on match day — this is not a purchase, and no payment details are collected.": "اختياري. احفظ بيانات مقعدك ورقم تواصل حتى يتمكن متطوع موثّق من التعرف عليك ومساعدتك في يوم المباراة — هذا ليس عملية شراء، ولا يتم جمع أي بيانات دفع.",
    "Name": "الاسم",
    "Contact phone": "رقم التواصل",
    "Seat details": "بيانات المقعد",
    "Order / confirmation reference": "رقم الطلب / التأكيد",
    "Your name": "اسمك",
    "e.g. Guide fans to accessible seating": "مثال: إرشاد المشجعين إلى المقاعد المخصصة لذوي الاحتياجات",
    "e.g. English, Hindi, Spanish": "مثال: الإنجليزية، الهندية، الإسبانية",
    "e.g. Hindi, Spanish": "مثال: الهندية، الإسبانية",
    "Save my ticket details": "احفظ بيانات تذكرتي",
    "Updates": "التحديثات",
    "The FIFA World Cup 2026 comes to Meridian Field — and for the first time, one AI reasoning layer runs the fan experience and the ops room together.": "تصل كأس العالم FIFA 2026 إلى ميريديان فيلد — ولأول مرة، تُدير طبقة واحدة من الذكاء الاصطناعي تجربة المشجعين وغرفة العمليات معًا.",
    "Fan Festival™ stages first full-scale test event": "مهرجان المشجعين™ يقيم أول فعالية تجريبية بحجم كامل",
    "Sixty thousand simulated fans, seven languages, one assistant. The dress rehearsal pushed the routing engine through a full match-day surge.": "ستون ألف مشجع افتراضي، وسبع لغات، ومساعد واحد. دفعت البروفة الأخيرة محرك التوجيه إلى اختبار تدفق كامل ليوم مباراة حقيقي.",
    "Meridian to host trophy tour's closing leg": "ميريديان تستضيف المرحلة الختامية لجولة الكأس",
    "The famous prize has undertaken a global tour in recent months, visiting every qualified nation before settling at Meridian Field.": "قامت الجائزة الشهيرة بجولة عالمية خلال الأشهر الأخيرة، زارت خلالها كل دولة مؤهلة قبل أن تستقر في ميريديان فيلد.",
    "Gate C — a tribute to the stadium's south side": "البوابة C — تحية لجهة الملعب الجنوبية",
    "Long before kickoff, the south plaza was the city's meeting point. Now its gate carries the heaviest flow — and the smartest routing.": "قبل صافرة البداية بوقت طويل، كانت الساحة الجنوبية نقطة التقاء المدينة. أما اليوم فبوابتها تستقبل أكبر تدفق للجمهور — وأذكى نظام توجيه.",
    "Read More ▸": "اقرأ المزيد ▸",
    "History in the making": "تاريخ يُكتب الآن",
    "The missed penalty that changed a final": "الركلة الضائعة التي غيّرت مسار نهائي",
    "In 1994, a World Cup final came down to a penalty shootout for the first time — and one skied kick handed the trophy to Brazil. Moments like that are why every second of crowd flow matters.": "في عام 1994، حُسم نهائي كأس العالم لأول مرة بركلات الترجيح — وركلة واحدة طاشت عاليًا منحت الكأس للبرازيل. لحظات كهذه هي سبب أهمية كل ثانية في تدفق الجمهور.",
    "Fan": "المشجع",
    "Companion": "الرفيق",
    "Ask anything about the venue in your own language. It knows where the crowds are right now — and it will route you around them.": "اسأل عن أي شيء يخص الملعب بلغتك الخاصة. فهو يعرف أماكن الازدحام الآن — وسيوجّهك حولها.",
    "Fan Concierge Agent": "وكيل خدمة المشجعين",
    "I'm currently near": "أنا حاليًا بالقرب من",
    "♿ Accessible route to my seat": "♿ مسار ميسّر إلى مقعدي",
    "💧 Nearest water station": "💧 أقرب محطة مياه",
    "🚌 Next shuttle downtown": "🚌 الحافلة التالية إلى وسط المدينة",
    "🌱 Sustainability tip": "🌱 نصيحة للاستدامة",
    "Ask about routes, transport, food, accessibility…": "اسأل عن المسارات، والنقل، والطعام، وإمكانية الوصول…",
    "Voice input": "إدخال صوتي",
    "Read replies aloud": "قراءة الردود بصوت عالٍ",
    "Send": "إرسال",
    "Navigation Agent": "وكيل الملاحة",
    "Route finder": "مكتشف المسارات",
    "A* routing over the venue map, weighted live by crowd, accessibility and safety — pick a priority and it finds the path, not just an answer.": "توجيه بخوارزمية A* عبر خريطة الملعب، مرجّح لحظيًا حسب الازدحام وإمكانية الوصول والسلامة — اختر أولوية وسيجد لك المسار، لا مجرد إجابة.",
    "From": "من",
    "To": "إلى",
    "Priority": "الأولوية",
    "Find route": "ابحث عن مسار",
    "Accessibility Agent": "وكيل إمكانية الوصول",
    "Accessible entry & seating": "مداخل ومقاعد ميسّرة",
    "Every gate's step-free status, at a glance — and one tap into a wheelchair-accessible route.": "حالة كل بوابة من حيث خلوها من الدرجات، بلمحة واحدة — ولمسة واحدة للحصول على مسار مناسب للكراسي المتحركة.",
    "Plan a wheelchair-accessible route": "خطط مسارًا مناسبًا للكراسي المتحركة",
    "Vendor Intelligence Agent": "وكيل ذكاء الموردين",
    "Food & drink wait times": "أوقات انتظار الطعام والشراب",
    "Estimated concession line at each zone, from the same live occupancy the Live Pulse bowl shows.": "تقدير طول الطابور عند أكشاك الطعام في كل منطقة، استنادًا إلى نفس بيانات الإشغال المباشر التي تعرضها خريطة النبض المباشر.",
    "Volunteer": "المتطوعون",
    "Hub": "مركز",
    "Get your Verified Volunteer badge, then submit or accept tasks, get fast SOP guidance, and look up a fan's registered seat if they need help finding it.": "احصل على شارة المتطوع الموثّق، ثم قدّم مهام أو اقبلها، واحصل على إرشادات إجراءات سريعة، وابحث عن مقعد أحد المشجعين المسجّل إذا احتاج مساعدة في إيجاده.",
    "Volunteer profile": "الملف الشخصي للمتطوع",
    "Verify your identity once to submit or accept tasks below.": "تحقق من هويتك مرة واحدة لتتمكن من تقديم المهام أو قبولها أدناه.",
    "Become a verified volunteer": "كن متطوعًا موثّقًا",
    "Submit a task": "قدّم مهمة",
    "Post a task for other verified volunteers to accept.": "انشر مهمة ليقبلها متطوعون موثّقون آخرون.",
    "Zone": "المنطقة",
    "Task": "المهمة",
    "Details": "التفاصيل",
    "Languages needed": "اللغات المطلوبة",
    "What needs doing, and by when?": "ما الذي يجب إنجازه، وبحلول متى؟",
    "Submit task": "إرسال المهمة",
    "Look up a fan's ticket": "ابحث عن تذكرة مشجع",
    "Verify your identity above to search fans who've registered their seat and contact details.": "تحقق من هويتك أعلاه للبحث عن المشجعين الذين سجّلوا بيانات مقاعدهم وتواصلهم.",
    "Search by name or order reference": "ابحث بالاسم أو رقم الطلب",
    "Search": "بحث",
    "Open tasks": "المهام المفتوحة",
    "Accept a task to claim it — your name and languages attach to it for every volunteer to see, and the entry updates like a merged diff.": "اقبل مهمة لتُسندها إليك — سيتم إرفاق اسمك ولغاتك بها ليراها جميع المتطوعين، ويتحدث السجل مثل تعديل مُدمَج.",
    "Volunteer Assistant": "مساعد المتطوعين",
    "Volunteer SOP assistant": "مساعد إجراءات المتطوعين",
    "Fast triage from approved procedures — never invented protocol.": "فرز سريع استنادًا إلى إجراءات معتمدة — لا بروتوكولات مُختلقة أبدًا.",
    "Lost child": "طفل مفقود",
    "Medical emergency": "حالة طوارئ طبية",
    "Severe weather": "طقس قاسٍ",
    "Evacuation": "الإخلاء",
    "Ask about a procedure…": "اسأل عن إجراء…",
    "Ask": "اسأل",
    "Close": "إغلاق",
    "Government ID + a selfie go to manual review before you get a Verified Volunteer badge. Prototype note: no file leaves this browser tab yet — see the code comments for the real upload/review pipeline this will call.": "تخضع الهوية الحكومية + صورة شخصية لمراجعة يدوية قبل حصولك على شارة المتطوع الموثّق. ملاحظة النموذج الأولي: لا يغادر أي ملف علامة تبويب المتصفح هذه بعد — راجع تعليقات الكود للاطلاع على آلية الرفع والمراجعة الفعلية التي سيتم استدعاؤها.",
    "Volunteer ID": "هوية المتطوع",
    "Languages you speak": "اللغات التي تتحدثها",
    "Phone or radio channel": "رقم الهاتف أو قناة اللاسلكي",
    "Identity documents": "وثائق الهوية",
    "Government ID (photo or scan)": "الهوية الحكومية (صورة أو مسح ضوئي)",
    "Selfie": "صورة شخصية",
    "Submit for review": "إرسال للمراجعة",
    "Ops": "العمليات",
    "Command Center": "مركز القيادة",
    "The venue's control room — for stadium staff, not fans or volunteers. Log what's happening, message every fan at once, hand off to the next shift, and reach the volunteers on the ground.": "غرفة التحكم بالملعب — مخصصة لموظفي الملعب، وليس للمشجعين أو المتطوعين. سجّل ما يحدث، وأرسل رسالة لجميع المشجعين دفعة واحدة، وسلّم المناوبة للفريق التالي، وتواصل مع المتطوعين في الميدان.",
    "Security & Medical Agent": "وكيل الأمن والطوارئ الطبية",
    "Incident intake": "استقبال الحوادث",
    "Describe what's happening and where. This suggests how serious it is and what to do — using AI, or simple keyword rules if AI can't be reached — and automatically raises the alert level if the same zone gets a second report within 10 minutes.": "صف ما يحدث ومكانه. سيقترح النظام مدى خطورة الأمر وما يجب فعله — باستخدام الذكاء الاصطناعي، أو قواعد كلمات مفتاحية بسيطة إذا تعذّر الوصول إليه — ويرفع مستوى التنبيه تلقائيًا إذا ورد بلاغ ثانٍ من نفس المنطقة خلال 10 دقائق.",
    "What's happening?": "ما الذي يحدث؟",
    "Describe the incident…": "صِف الحادثة…",
    "Submit & triage with AI": "إرسال وتحليل بالذكاء الاصطناعي",
    "Operations Intelligence Agent": "وكيل ذكاء العمليات",
    "Shift briefing": "إحاطة المناوبة",
    "In plain terms: one click writes a short handover note for the next team coming on shift — current crowd levels plus a summary of recent incidents, so nothing gets lost between shifts.": "بعبارة مبسّطة: نقرة واحدة تكتب ملاحظة تسليم موجزة للفريق القادم في المناوبة التالية — تشمل مستويات الازدحام الحالية وملخصًا للحوادث الأخيرة، حتى لا يضيع شيء بين المناوبات.",
    "Generate shift briefing": "إنشاء إحاطة المناوبة",
    "Transportation Agent": "وكيل النقل",
    "Shuttle & transit watch": "مراقبة الحافلات والنقل",
    "Watches the next shuttle departure against live gate occupancy and flags pickup-lane congestion before it forms.": "يراقب موعد انطلاق الحافلة التالية مقارنة بإشغال البوابات المباشر، وينبّه إلى ازدحام ممر الانتظار قبل أن يتشكل.",
    "Next shuttle in": "الحافلة التالية خلال",
    "min": "دقيقة",
    "Crowd advisory broadcast": "بث تنبيه للحشود",
    "Write one alert and it appears on every fan's screen at once, automatically translated into all seven fan languages — like a PA announcement sent straight to phones.": "اكتب تنبيهًا واحدًا ليظهر على شاشة كل مشجع في الوقت نفسه، مترجمًا تلقائيًا إلى جميع اللغات السبع — تمامًا كإعلان صوتي يُرسل مباشرة إلى الهواتف.",
    "Severity": "الخطورة",
    "Advisory message": "رسالة التنبيه",
    "e.g. Gate C is congested — use Gate B for faster entry.": "مثال: البوابة C مزدحمة — استخدم البوابة B للدخول بشكل أسرع.",
    "Draft & broadcast": "صياغة وبث",
    "Emergency Coordinator": "منسّق الطوارئ",
    "Evacuation routing draft": "مسودة مسار الإخلاء",
    "Drafts a routing recommendation from live occupancy — pointing fans in any critical zone toward the venue's current lowest-occupancy exit. This is a draft only: it never broadcasts, and stands down to a supervisor and duty manager before any real evacuation call.": "يصيغ توصية بمسار استنادًا إلى الإشغال المباشر — موجّهًا المشجعين في أي منطقة حرجة نحو المخرج الأقل إشغالًا حاليًا. هذه مسودة فقط: لا يتم بثّها أبدًا، وتخضع لموافقة المشرف ومدير المناوبة قبل أي قرار إخلاء فعلي.",
    "Draft evacuation routing": "صياغة مسار الإخلاء",
    "Draft — awaiting sign-off": "مسودة — بانتظار الاعتماد",
    "Mark reviewed by supervisor": "وسم كمُراجَع من قبل المشرف",
    "Volunteer directory": "دليل المتطوعين",
    "Everyone currently registered as a volunteer, with a badge showing whether they're verified yet and a number to reach them on.": "جميع المسجَّلين حاليًا كمتطوعين، مع شارة توضح ما إذا تم توثيقهم بعد، ورقم للتواصل معهم.",
    "Stadium": "الملعب",
    "World cup": "كأس العالم",
    "Fan Guide": "دليل المشجع",
    "Adventure": "مغامرة",
    "Art & Culture": "الفن والثقافة",
    "Cultural Awareness": "الوعي الثقافي",
    "Stay Meridian": "الإقامة في ميريديان",
    "Privacy Policy": "سياسة الخصوصية",
    "Terms of Service": "شروط الخدمة",
    "Advertise": "الإعلان معنا",
    "All rights reserved by Meridian'26": "جميع الحقوق محفوظة لـ Meridian'26",
    "All match, occupancy, incident, and transport data on this page is simulated for demonstration. A real deployment would apply the tournament's data protection policy to any personal or operational data it handles.": "جميع بيانات المباريات والإشغال والحوادث والنقل في هذه الصفحة هي بيانات افتراضية لأغراض العرض التوضيحي. سيطبّق أي نشر فعلي سياسة حماية البيانات الخاصة بالبطولة على أي بيانات شخصية أو تشغيلية يتعامل معها."
  }
};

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
/* The graph is static — build the node index and (bidirectional) adjacency
   once at module load instead of on every findRoute() call, which runs on
   every 6-second occupancy tick for every mounted consumer. */
const NODES_BY_ID = {};
ROUTE_NODES.forEach(function (n) { NODES_BY_ID[n.id] = n; });
const ADJACENCY = {};
ROUTE_NODES.forEach(function (n) { ADJACENCY[n.id] = []; });
ROUTE_EDGES.forEach(function (e) {
  ADJACENCY[e.from].push(e);
  ADJACENCY[e.to].push({
    id: e.id, from: e.to, to: e.from, distance: e.distance, timeSec: e.timeSec,
    wheelchair: e.wheelchair, stairs: e.stairs, lift: e.lift, crowdBias: e.crowdBias,
    lighting: e.lighting, hazard: e.hazard, width: e.width
  });
});

function findRoute(startId, endId, mode, occupancyByZone) {
  const empty = { reachable: false, mode: mode, path: [], steps: [], totalDistance: 0, totalTimeSec: 0 };
  const nodesById = NODES_BY_ID;
  if (!nodesById[startId] || !nodesById[endId]) return empty;

  if (startId === endId) {
    return { reachable: true, mode: mode, path: [startId], steps: [], totalDistance: 0, totalTimeSec: 0 };
  }

  const adjacency = ADJACENCY;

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

/**
 * Estimated concession/food-line wait in minutes for a zone at a given
 * occupancy percentage. Deterministic tiering built on occupancyStatus()
 * so it stays consistent with the same thresholds used everywhere else
 * (low/normal/elevated/critical), rather than inventing a parallel scale.
 */
function estimateConcessionWaitMinutes(percent) {
  const status = occupancyStatus(percent);
  if (status.level === "critical") return 15;
  if (status.level === "elevated") return 9;
  if (status.level === "normal") return 5;
  return 2;
}

/**
 * Deterministic transport-congestion risk from the next shuttle departure
 * and the average occupancy across gate zones. High risk only when both
 * a short shuttle window AND heavy gate occupancy coincide (a near-term
 * departure with a light crowd is not a risk; a busy crowd with 20 minutes
 * of runway is not either).
 */
function predictTransportRisk(shuttleMins, avgGateOccupancy) {
  const mins = typeof shuttleMins === "number" && !Number.isNaN(shuttleMins) ? shuttleMins : 15;
  const occ = typeof avgGateOccupancy === "number" && !Number.isNaN(avgGateOccupancy) ? avgGateOccupancy : 0;
  if (mins <= 4 && occ >= 65) {
    return { level: "critical", message: "Shuttle boarding in " + mins + " min with gates near capacity — expect pickup-lane crowding." };
  }
  if (mins <= 4 || occ >= 65) {
    return { level: "elevated", message: "Watch the pickup lane — " + (mins <= 4 ? "shuttle boarding soon." : "gate occupancy is high.") };
  }
  return { level: "normal", message: "Transport flow is steady." };
}

/**
 * Deterministic evacuation-routing draft from live zone occupancy: flags
 * every zone at critical occupancy and points it toward the zone with the
 * lowest current occupancy (the safest direction of travel right now).
 * Mirrors the findRoute()/describeRoute() philosophy — the app computes
 * the plan; an AI call (kept outside this pure function) may only phrase
 * it in plain language afterward. Never marks anything as broadcast —
 * callers must treat the return value as a draft pending human sign-off.
 */
function draftEvacuationPlan(occupancyByZone, zones) {
  if (!occupancyByZone || !Array.isArray(zones) || zones.length === 0) {
    return { generated: false, criticalZones: [], recommendedExit: null, lines: ["Not enough zone data to draft a plan."] };
  }
  const withPct = zones.map(function (z) {
    return { id: z.id, name: z.name, pct: typeof occupancyByZone[z.id] === "number" ? occupancyByZone[z.id] : 0 };
  });
  const sortedByPct = withPct.slice().sort(function (a, b) { return a.pct - b.pct; });
  const recommendedExit = sortedByPct[0];
  const criticalZones = withPct.filter(function (z) { return occupancyStatus(z.pct).level === "critical"; });
  const lines = criticalZones.length === 0
    ? ["No zones are at critical occupancy right now. No evacuation routing is needed."]
    : criticalZones.map(function (z) {
        return z.name + " is at " + z.pct + "% — direct fans away from " + z.name + " toward " + recommendedExit.name + " (" + recommendedExit.pct + "%), the lowest-occupancy zone right now.";
      });
  return { generated: true, criticalZones: criticalZones, recommendedExit: recommendedExit, lines: lines };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    STADIUM_KB: STADIUM_KB,
    ZONES: ZONES,
    SOP_KB: SOP_KB,
    LANG_CODES: LANG_CODES,
    FALLBACK_I18N: FALLBACK_I18N,
    PAGE_I18N_STATIC: PAGE_I18N_STATIC,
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
    describeRoute: describeRoute,
    estimateConcessionWaitMinutes: estimateConcessionWaitMinutes,
    predictTransportRisk: predictTransportRisk,
    draftEvacuationPlan: draftEvacuationPlan
  };
}

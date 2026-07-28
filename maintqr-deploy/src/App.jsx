import React, { useState, useMemo, useRef } from "react";
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, AreaChart, Area
} from "recharts";
import { Plus, Trash2, Gauge as GaugeIcon, Activity, ClipboardList, Layers, LayoutDashboard, ClipboardPaste, FileSpreadsheet, ChevronDown, ChevronUp, CheckCircle2, Maximize2, Download, X } from "lucide-react";

/* ============================================================
   DATA HISTÓRICA REAL (extraída de las fórmulas del Excel)
   RESUMEN.1: 27 meses (Ene-24 → Mar-26) son valores pegados
   (histórico congelado). Solo la última columna del Excel está
   enlazada en vivo a CÁLCULO. Aquí replicamos exactamente ese
   comportamiento: histórico fijo + mes que tú pegas, en vivo.
   ============================================================ */
const HIST_LABELS = ["Ene-24","Feb-24","Mar-24","Abr-24","May-24","Jun-24","Jul-24","Ago-24","Set-24","Oct-24","Nov-24","Dic-24","Ene-25","Feb-25","Mar-25","Abr-25","May-25","Jun-25","Jul-25","Ago-25","Set-25","Oct-25","Nov-25","Dic-25","Ene-26","Feb-26","Mar-26"];
const HIST_DISP_SISTEMA = [90.6,96.3,100,80.5,100,96.4,81.1,97.4,95.7,80.0,100,98.1,92.7,100,98.4,93.9,100,94.9,83.7,100,100,100,81.8,100,87.0,100,100];
const HIST_CUMPL = [94.3,95.4,99.3,97.9,95.5,98.0,98.7,96.8,95.9,96.3,95.8,95.8,98.1,97.0,98.0,96.6,92.8,97.1,92.8,98.0,96.9,97.6,97.8,96.9,97.3,92.2,90.8];
const HIST_BACKLOG = [1138,174,278,212,477,433,335,563,509,747,816,663,1767,3250,1963,2415,2184,1858,1695,1668,2438,2503,2566,2819,2774,2615,2546];
const HIST_MTBF = [744,683.8,742.2,175.1,118.4,239.7,744,744,371.9,371.8,720,744,739.5,667.8,367.9,677.3,638.1,685.3,741.6,743.8,345.4,367.9,360.0,145.3,140.8,334.1,92.3];

// RESUMEN.1 filas 7-10 — Disponibilidad Bomba real, mensual (Ene-24 → Mar-26)
const HIST_DISP_BOMBA = {
  416: [0.991,0.979,0.9888,0.8949,0.9504,0.7895,0.9953,0.9722,0.9918,0.995,0.9865,0.988,0.9911,0.9352,0.9692,0.9756,0.9905,0.9915,0.9849,0.9696,0.8769,0.9629,0.9679,0.9763,0.946,0.9517,0.8746],
  417: [0.9891,0.994,0.9793,0.9112,0.9096,0.9716,0.9852,0.9636,0.9715,0.9788,0.7119,0.9905,0.992,0.9855,0.9654,0.9773,0.9735,0.9884,0.9919,0.9727,0.98,0.9814,0.9163,0.9747,0.9515,0.8846,0.9688],
  418: [0.9876,0.9543,0.9946,0.9379,0.9744,0.9589,0.9819,0.9754,0.6936,0.9749,0.9673,0.969,0.9831,0.9776,0.9907,0.9739,0.595,0.9897,0.9912,0.9818,0.9745,0.9759,0.9766,0.9688,0.9242,0.9551,0.9803],
  419: [0.9906,0.9748,0.8383,0.9782,0.721,0.9855,0.956,0.9795,0.9828,0.9767,0.9857,0.908,0.9889,0.9706,0.9551,0.9742,0.98,0.9804,0.987,0.9728,0.9862,0.9906,0.9528,0.9401,0.7334,0.9205,0.9614],
};
// hoja PROYECTADO — meta/presupuesto de mantenimiento por mes calendario (Ene→Dic), se repite cada año
const MES_ORDEN = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Setiembre","Octubre","Noviembre","Diciembre"];
const PROYECTADO_META = {
  416: [0.9435,0.9405,0.8925,0.9444,0.957,0.9556,0.957,0.957,0.7556,0.9462,0.9556,0.957],
  417: [0.957,0.9405,0.957,0.9556,0.8925,0.9556,0.957,0.9462,0.9556,0.7527,0.9556,0.957],
  418: [0.7634,0.9405,0.957,0.8889,0.957,0.9556,0.8925,0.9462,0.9556,0.9444,0.9556,0.957],
  419: [0.8925,0.9405,0.957,0.9556,0.957,0.7556,0.957,0.957,0.9556,0.9462,0.9556,0.8925],
};
const MES_ABBR = ["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Set","Oct","Nov","Dic"];

// Regresión lineal por mínimos cuadrados — misma lógica que la "Línea de tendencia lineal + Pronóstico" de Excel
function linearRegression(values) {
  const pts = values.map((y,x)=>({x,y})).filter(p=>p.y!=null && !isNaN(p.y));
  const n = pts.length;
  if (n < 2) return { slope:0, intercept: pts[0]?.y||0, stderr:0, predict:()=>pts[0]?.y||0 };
  const sx = sum(pts.map(p=>p.x)), sy = sum(pts.map(p=>p.y));
  const sxy = sum(pts.map(p=>p.x*p.y)), sx2 = sum(pts.map(p=>p.x*p.x));
  const denom = (n*sx2 - sx*sx) || 1e-9;
  const slope = (n*sxy - sx*sy) / denom;
  const intercept = (sy - slope*sx) / n;
  const residuals = pts.map(p => p.y - (slope*p.x + intercept));
  const sse = sum(residuals.map(r=>r*r));
  const stderr = Math.sqrt(sse / Math.max(n-2, 1));
  return { slope, intercept, stderr, predict: (x) => slope*x + intercept };
}

// CÁLCULO.2 — Disponibilidad Mecánica real Ene/Feb/Mar-2026 por bomba (base para el acumulado YTD)
const YTD_BASELINE = {
  "2026-01": { horas: 744, disp: { 416:0.94605, 417:0.95148, 418:0.92415, 419:0.73341 } },
  "2026-02": { horas: 672, disp: { 416:0.95171, 417:0.88457, 418:0.95506, 419:0.92046 } },
  "2026-03": { horas: 744, disp: { 416:0.87456, 417:0.96875, 418:0.98035, 419:0.96141 } },
};
const MESES_2026 = { "Enero":744, "Febrero":672, "Marzo":744, "Abril":720, "Mayo":744, "Junio":720, "Julio":744, "Agosto":744, "Setiembre":720, "Octubre":744, "Noviembre":720, "Diciembre":744 };
const MES_TO_KEY = { "Enero":"2026-01","Febrero":"2026-02","Marzo":"2026-03","Abril":"2026-04","Mayo":"2026-05","Junio":"2026-06","Julio":"2026-07","Agosto":"2026-08","Setiembre":"2026-09","Octubre":"2026-10","Noviembre":"2026-11","Diciembre":"2026-12" };

const PUMPS = ["416","417","418","419"];
// "Pro" = elemento especial en DATA EVENTOS que representa el Sistema/Mineroducto completo
// (no una bomba individual). CÁLCULO!fila 11 lo calcula aparte, y de ahí sale la
// "Disponibilidad Sistema" real de RESUMEN.1 (=CÁLCULO!$L$11), NO un promedio de las 4 bombas.
const ELEMENTOS = ["416","417","418","419","Pro"];
const PUMP_TAG = { 416:"360-PPP-416", 417:"360-PPP-417", 418:"360-PPP-418", 419:"360-PPP-419", Pro:"Sistema (Pro)" };
const COLORS = { amber:"#FF6600", cyan:"#04cec9", purple:"#8134AF", pink:"#E1306C", gold:"#FCAF45", green:"#16a34a", red:"#dc2626", violet:"#028B87", grid:"#eeecea" };
const PUMP_COLOR = { 416:COLORS.amber, 417:COLORS.cyan, 418:COLORS.purple, 419:COLORS.pink, Pro:"#5c5958" };
const CLASE_COLOR = { MP:COLORS.cyan, PP:COLORS.purple, CP:COLORS.amber, CNP:COLORS.pink, EME:"#5c5958" };

let uid = 1000;
const nid = () => uid++;
const sum = (arr) => arr.reduce((a,b)=>a+(Number(b)||0),0);
const pct1 = (v) => (v*100).toFixed(1)+"%";
const num1 = (v) => (Math.round(v*10)/10).toLocaleString("es-PE");
const norm = (s) => String(s==null?"":s).trim().toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");

/* ================= PARSER DE TEXTO PEGADO DESDE EXCEL ================= */
function splitPasted(text) {
  if (!text || !text.trim()) return [];
  return text.replace(/\r\n/g,"\n").replace(/\r/g,"\n").split("\n").filter(l=>l.trim().length>0).map(l=>l.split("\t"));
}
function maybeStripHeader(rows, expectedFirstHeader) {
  if (rows.length === 0) return rows;
  return norm(rows[0][0]) === norm(expectedFirstHeader) ? rows.slice(1) : rows;
}
function toNum(v) { if (v==null) return NaN; const n = parseFloat(String(v).trim().replace(",",".")); return n; }
function parseExcelDate(v) {
  if (!v) return null;
  v = String(v).trim();
  if (/^\d+(\.\d+)?$/.test(v)) { const serial = parseFloat(v); return new Date(Math.round((serial-25569)*86400*1000)); }
  let m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return new Date(+m[3], +m[2]-1, +m[1], +(m[4]||0), +(m[5]||0), +(m[6]||0));
  m = v.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return new Date(+m[1], +m[2]-1, +m[3], +(m[4]||0), +(m[5]||0), +(m[6]||0));
  const d = new Date(v); return isNaN(d.getTime()) ? null : d;
}

// DATA EVENTOS: Elemento, ID, ID_Evento, Inicio, Fin, Duración (Horas), Tipo, Disciplina, Motivo, Comentario
function parseEventos(text) {
  const rows = maybeStripHeader(splitPasted(text), "Elemento");
  return rows.map(c => {
    const bomba = (c[0]||"").trim();
    if (!ELEMENTOS.includes(bomba)) return null;
    let horas = toNum(c[5]);
    if (isNaN(horas)) {
      const di = parseExcelDate(c[3]), df = parseExcelDate(c[4]);
      horas = (di && df) ? Math.round(((df-di)/3600000)*100)/100 : 0;
    }
    return { id: nid(), bomba, tipo: (c[6]||"PGR").trim().toUpperCase(), disciplina: (c[7]||"MEC").trim().toUpperCase(), horas, motivo: (c[8]||c[9]||"").trim() };
  }).filter(Boolean);
}

// DATA PROG: Pto.tbjo.responsable, Pto.tbjo.operación, Ubicación técnica, Denominación..., Orden, Texto breve, Texto breve operación, Revisión, Duración normal, Trabajo, HH - Realizado, CLASE DE OT, ESTADO OT, %
function parsePrograma(text) {
  const rows = maybeStripHeader(splitPasted(text), "Pto.tbjo.responsable");
  return rows.map(c => {
    const clase = (c[11]||"").trim().toUpperCase();
    if (!clase) return null;
    const trabajo = toNum(c[9]), durNormal = toNum(c[8]), hhReal = toNum(c[10]);
    return {
      id: nid(), clase,
      estado: (c[12]||"NO EJECUTADO").trim().toUpperCase(),
      semana: (c[7]||"").trim() || "S/N",
      hhProg: !isNaN(trabajo) ? trabajo : (!isNaN(durNormal) ? durNormal : 0),
      hhReal: !isNaN(hhReal) ? hhReal : 0,
      especialidad: (c[0]||"").trim(),
      texto: (c[5]||"").trim(),
    };
  }).filter(Boolean);
}

// WO ABRIL-26: Pto.tbjo.responsable, Ubicación técnica, X''', Clase de orden, Orden, Equipo, SEMANA, EJECUCION, CARGADO EN SP ANTAMINA, Denominación..., Texto breve, Fecha inicio extrema, Fecha fin extrema, Status del sistema, Plan mant.preventivo, Status del sistema, Plan mant.preventivo, Grupo hojas ruta, Gr.planif..., Fe.liberación real, Fecha modific...
function parseWO(text) {
  const rows = maybeStripHeader(splitPasted(text), "Pto.tbjo.responsable");
  return rows.map(c => {
    const orden = (c[4]||"").trim();
    if (!orden) return null;
    return {
      id: nid(), responsable: (c[0]||"").trim(), ubicacion: (c[1]||"").trim(),
      claseOrden: (c[3]||"").trim(), orden, equipo: (c[5]||"").trim(),
      semana: (c[6]||"").trim(), ejecucion: (c[7]||"").trim(),
      texto: (c[10]||c[9]||"").trim(), status: (c[13]||"").trim(),
    };
  }).filter(Boolean);
}

const EJEMPLO_EVENTOS = "416\t1\tEv416_26-035\t2026-04-01\t2026-04-08 19:22\t187.38\tPGR\tMEC\tInspección semestral\tOverhaul general de la bomba\n416\t1\tEv416_26-037\t2026-04-21 09:15\t2026-04-21 11:33\t2.29\tNPGR\tMEC\tRodamientos\tFuga de aceite lado motor\nPro\t1\tEv_Pro_26-010\t2026-04-22 05:06\t2026-04-24 18:52\t61.77\tPGR\tOPE\tParada de Planta\tSemestral VS1 (evento a nivel de Sistema)";
const EJEMPLO_PROGRAMA = "MINMEC\tMINA\tPPP417\tPPP417\tOT8137\tCambio de piston #2\tCambio de piston #2\tS14\t3\t6\t5.4\tCNP\tEN PROCESO\t0.9\nMINMEC\tMINA\tA-02-07-01\tEstacion PS1\t2000177335\t1W-PM Inspeccion\tInspeccion\tS14\t16\t32\t32\tMP\tEJECUTADO\t1";
const EJEMPLO_WO = "MINMEC\tA-02-07-01\tPipeline General\tPM02\t2000177353\tPPP416\tS14\tPROGRAMADO\tPENDIENTE\tEstacion PS1\t1W-AR Trabajos de izaje\t01/04/2026\t04/01/2026\tABIE\t6000281";

/* ================= UI helpers ================= */
function Card({ label, value, sub, color="text-stone-700", badge, badgeColor }) {
  return (
    <div className="bg-white border border-stone-200 shadow-sm hover:shadow-md transition-shadow rounded-lg p-4 pt-[14px] relative overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-[3px]" style={{background:"linear-gradient(90deg, #FCAF45, #FF6600, #E1306C, #8134AF, #04cec9)"}} />
      {badge && <span className={`absolute top-4 right-3 text-[10px] font-mono px-2 py-0.5 rounded-full border ${badgeColor}`}>{badge}</span>}
      <div className="text-[11px] uppercase tracking-wide text-stone-500 mb-2">{label}</div>
      <div className={`font-mono font-bold text-2xl ${color}`}>{value}</div>
      {sub && <div className="text-[11px] text-stone-400 font-mono mt-1">{sub}</div>}
    </div>
  );
}
function TabButton({ active, onClick, icon:Icon, children }) {
  return (
    <button onClick={onClick} className={`relative flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-wide whitespace-nowrap transition-colors ${active ? "text-stone-800" : "text-stone-400 hover:text-stone-700"}`}>
      <Icon size={13} style={active ? {color:"#FF6600"} : {}} /> {children}
      <span className="absolute left-0 right-0 -bottom-[1px] h-[2px] rounded-full transition-opacity"
        style={active ? {background:"linear-gradient(90deg, #FF6600, #E1306C)", opacity:1} : {opacity:0}} />
    </button>
  );
}
// Recorre el árbol de hijos y agranda la altura de cualquier ResponsiveContainer de recharts
function enlargeCharts(node, scale = 1.9) {
  if (Array.isArray(node)) return node.map((n) => enlargeCharts(n, scale));
  if (!React.isValidElement(node)) return node;
  if (node.type === ResponsiveContainer) {
    const h = node.props.height;
    return React.cloneElement(node, { height: typeof h === "number" ? Math.round(h * scale) : h });
  }
  if (node.props && node.props.children) {
    return React.cloneElement(node, {}, enlargeCharts(node.props.children, scale));
  }
  return node;
}

// Serializa el primer <svg> encontrado dentro del contenedor y lo exporta como PNG (solo APIs nativas del navegador)
function downloadPanelAsPng(containerEl, filename) {
  const svg = containerEl?.querySelector("svg");
  if (!svg) return;
  const clone = svg.cloneNode(true);
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const bbox = svg.getBoundingClientRect();
  const width = svg.getAttribute("width") || bbox.width || 600;
  const height = svg.getAttribute("height") || bbox.height || 400;
  clone.setAttribute("width", width);
  clone.setAttribute("height", height);
  const svgData = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  const img = new Image();
  img.onload = () => {
    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = Number(width) * scale;
    canvas.height = Number(height) * scale;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0);
    URL.revokeObjectURL(url);
    canvas.toBlob((blob) => {
      const link = document.createElement("a");
      link.download = `${filename}.png`;
      link.href = URL.createObjectURL(blob);
      link.click();
    });
  };
  img.src = url;
}

function ChartPanel({ title, hint, children, noTools=false }) {
  const [expanded, setExpanded] = useState(false);
  const panelRef = useRef(null);
  const modalRef = useRef(null);
  const fileName = String(title || "grafico").toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 60);

  return (
    <div className="bg-white border border-stone-200 shadow-sm hover:shadow-md transition-shadow rounded-lg p-4">
      <div className="flex items-start justify-between gap-2 mb-0.5">
        <h3 className="text-sm font-semibold uppercase tracking-wide">{title}</h3>
        {!noTools && (
          <div className="flex items-center gap-1 flex-shrink-0">
            <button title="Descargar imagen" onClick={() => downloadPanelAsPng(panelRef.current, fileName)}
              className="p-1 rounded text-stone-400 hover:text-teal-600 hover:bg-stone-100 transition-colors">
              <Download size={13} />
            </button>
            <button title="Ampliar" onClick={() => setExpanded(true)}
              className="p-1 rounded text-stone-400 hover:text-orange-600 hover:bg-stone-100 transition-colors">
              <Maximize2 size={13} />
            </button>
          </div>
        )}
      </div>
      {hint && <p className="text-[11px] text-stone-400 font-mono mb-2">{hint}</p>}
      <div ref={panelRef}>{children}</div>

      {expanded && (
        <div className="fixed inset-0 z-50 bg-stone-900/50 flex items-center justify-center p-4 sm:p-8" onClick={() => setExpanded(false)}>
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl max-h-[92vh] overflow-auto p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <h3 className="text-base font-bold text-stone-800">{title}</h3>
                {hint && <p className="text-[11px] text-stone-400 font-mono mt-0.5">{hint}</p>}
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                <button onClick={() => downloadPanelAsPng(modalRef.current, fileName)}
                  className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-md border border-stone-300 text-stone-600 hover:text-teal-600 hover:border-teal-400 transition-colors">
                  <Download size={13} /> PNG
                </button>
                <button onClick={() => setExpanded(false)} className="p-1.5 rounded-md text-stone-400 hover:text-stone-700 hover:bg-stone-100">
                  <X size={16} />
                </button>
              </div>
            </div>
            <div ref={modalRef}>{enlargeCharts(children)}</div>
          </div>
        </div>
      )}
    </div>
  );
}
// Medidor semicircular — réplica de los gauges de doughnut (charts 21-26) de INDICADORES
function Gauge({ value, target=0.955, label, size=150 }) {
  const pct = Math.max(0, Math.min(1, value));
  const r = size/2 - 16;
  const cx = size/2, cy = size/2 - 6;
  const circumference = Math.PI * r;
  const color = pct>=target ? COLORS.green : pct>=target-0.05 ? COLORS.amber : COLORS.red;
  const tAngleRad = Math.PI - target*Math.PI;
  const tx1 = cx + (r-8)*Math.cos(tAngleRad), ty1 = cy - (r-8)*Math.sin(tAngleRad);
  const tx2 = cx + (r+8)*Math.cos(tAngleRad), ty2 = cy - (r+8)*Math.sin(tAngleRad);
  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size/2+30} viewBox={`0 0 ${size} ${size/2+30}`}>
        <path d={`M ${cx-r},${cy} A ${r},${r} 0 0 1 ${cx+r},${cy}`} fill="none" stroke="#e7e5e4" strokeWidth="12" strokeLinecap="round" />
        <path d={`M ${cx-r},${cy} A ${r},${r} 0 0 1 ${cx+r},${cy}`} fill="none" stroke={color} strokeWidth="12" strokeLinecap="round"
          strokeDasharray={`${circumference*pct} ${circumference}`} />
        <line x1={tx1} y1={ty1} x2={tx2} y2={ty2} stroke="#5c5958" strokeWidth="2" />
        <text x={cx} y={cy-6} textAnchor="middle" fontSize="22" fontWeight="700" fontFamily="monospace" fill={color}>{(pct*100).toFixed(1)}%</text>
      </svg>
      <div className="text-[11px] text-stone-500 text-center -mt-2 leading-tight">{label}</div>
    </div>
  );
}
function PasteBox({ label, sheetLabel, placeholder, value, onChange, onLoadExample, count }) {
  return (
    <div className="bg-white border border-stone-200 shadow-sm hover:shadow-md transition-shadow rounded-lg p-4">
      <div className="flex items-center justify-between mb-1">
        <h3 className="text-sm font-semibold uppercase tracking-wide">{label}</h3>
        {count > 0 && <span className="flex items-center gap-1 text-[11px] text-green-600 font-mono"><CheckCircle2 size={13}/> {count} filas</span>}
      </div>
      <p className="text-[11px] text-stone-400 font-mono mb-2">Pega aquí las columnas de la pestaña <b>{sheetLabel}</b> (con o sin encabezado)</p>
      <textarea
        value={value}
        onChange={(e)=>onChange(e.target.value)}
        placeholder={placeholder}
        rows={6}
        className="w-full bg-stone-50 border border-stone-300 rounded px-3 py-2 text-[11px] font-mono text-stone-700 focus:outline-none focus:border-orange-400"
      />
      <button onClick={onLoadExample} className="mt-2 text-[11px] text-stone-400 hover:text-orange-600 underline">cargar ejemplo</button>
    </div>
  );
}

export default function MaintenanceDashboard() {
  const [tab, setTab] = useState("carga");
  const [mesActual, setMesActual] = useState("Abril");
  const [periodHoras, setPeriodHoras] = useState(MESES_2026["Abril"]);

  const [eventosRaw, setEventosRaw] = useState("");
  const [programaRaw, setProgramaRaw] = useState("");
  const [woRaw, setWoRaw] = useState("");

  const [events, setEvents] = useState([]);
  const [programaItems, setProgramaItems] = useState([]);
  const [ordenesWO, setOrdenesWO] = useState([]);
  const [showAllEvents, setShowAllEvents] = useState(false);
  const [woSearch, setWoSearch] = useState("");

  /* ---------------- Conexión con el backend (guardado real) ---------------- */
  const [apiUrl, setApiUrl] = useState("http://127.0.0.1:8000");
  const [estacionCodigo, setEstacionCodigo] = useState("PS1");
  const [loginUser, setLoginUser] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [sesion, setSesion] = useState(null); // { access, usuario:{username,rol,...} }
  const [loginError, setLoginError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [resultadoGuardado, setResultadoGuardado] = useState(null);

  const iniciarSesion = async () => {
    setLoginError("");
    try {
      const res = await fetch(`${apiUrl}/api/auth/token/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: loginUser, password: loginPass }),
      });
      if (!res.ok) throw new Error("Usuario o contraseña incorrectos.");
      const data = await res.json();
      setSesion({ access: data.access, usuario: data.usuario });
    } catch (e) {
      setLoginError(e.message || "No se pudo conectar con el servidor.");
    }
  };
  const cerrarSesion = () => { setSesion(null); setResultadoGuardado(null); };

  const guardarEnServidor = async () => {
    if (!sesion) return;
    setGuardando(true);
    setResultadoGuardado(null);
    const headers = { "Content-Type": "application/json", Authorization: `Bearer ${sesion.access}` };
    const limpiar = (arr) => arr.map(({ id, ...resto }) => resto);
    try {
      const [rEventos, rPrograma, rWO] = await Promise.all([
        events.length
          ? fetch(`${apiUrl}/api/eventos/carga-masiva/${estacionCodigo}/`, { method: "POST", headers, body: JSON.stringify(limpiar(events)) })
          : Promise.resolve(null),
        programaItems.length
          ? fetch(`${apiUrl}/api/programa/carga-masiva/${estacionCodigo}/`, { method: "POST", headers, body: JSON.stringify(limpiar(programaItems)) })
          : Promise.resolve(null),
        ordenesWO.length
          ? fetch(`${apiUrl}/api/wo/carga-masiva/${estacionCodigo}/`, { method: "POST", headers, body: JSON.stringify(limpiar(ordenesWO)) })
          : Promise.resolve(null),
      ]);
      const leer = async (r) => (r ? await r.json() : null);
      const [dEventos, dPrograma, dWO] = await Promise.all([leer(rEventos), leer(rPrograma), leer(rWO)]);
      setResultadoGuardado({
        ok: true,
        eventos: dEventos?.creados ?? 0,
        programa: dPrograma?.creados ?? 0,
        wo: dWO?.creados ?? 0,
      });
    } catch (e) {
      setResultadoGuardado({ ok: false, error: e.message || "No se pudo guardar." });
    } finally {
      setGuardando(false);
    }
  };

  const aplicarEventos = () => setEvents(parseEventos(eventosRaw));
  const aplicarPrograma = () => setProgramaItems(parsePrograma(programaRaw));
  const aplicarWO = () => setOrdenesWO(parseWO(woRaw));
  const aplicarTodo = () => { aplicarEventos(); aplicarPrograma(); aplicarWO(); setTab("resumen1"); };

  /* ---------------- CÁLCULO — idéntico a las fórmulas SUMIFS de la hoja CÁLCULO (filas 7-11) ---------------- */
  // calcEntity replica C7:N7 (bombas) y C11:N11 ("Pro" = Sistema/Mineroducto).
  // Nota: la fila 11 ("Pro") usa una fórmula de Utilización distinta a las bombas:
  // N11 = (C11-E11-G11)/C11  en vez de  N7 = (C7-E7)/C7
  const calcEntity = (elemento, esSistema=false) => {
    const evs = events.filter((e) => e.bomba === elemento);
    const horasExt = sum(evs.filter((e) => e.disciplina === "EXT").map((e) => e.horas));
    const tiempoDisponible = Math.max(periodHoras - horasExt, 1);
    const paradasOperacion = sum(evs.filter((e) => e.disciplina === "OPE").map((e) => e.horas));
    const paradasProgramadas = sum(evs.filter((e) => e.tipo === "PGR" && e.disciplina !== "OPE").map((e) => e.horas));
    const paradasFalla = sum(evs.filter((e) => e.tipo === "NPGR" && e.disciplina !== "OPE").map((e) => e.horas));
    const nFallas = evs.filter((e) => e.tipo === "NPGR" && e.disciplina !== "OPE").length;
    const mtbf = nFallas > 0 ? (tiempoDisponible - paradasFalla) / nFallas : tiempoDisponible;
    const mttr = nFallas > 0 ? paradasFalla / nFallas : 0;
    const dispTotal = (tiempoDisponible - (paradasOperacion + paradasProgramadas + paradasFalla)) / tiempoDisponible;
    const dispMecanica = (tiempoDisponible - paradasProgramadas - paradasFalla) / tiempoDisponible;
    const dispFalla = (tiempoDisponible - paradasFalla) / tiempoDisponible;
    const utilizacion = esSistema
      ? (tiempoDisponible - paradasOperacion - paradasFalla) / tiempoDisponible
      : (tiempoDisponible - paradasOperacion) / tiempoDisponible;
    const confiabilidad = mtbf > 0 ? Math.exp(-tiempoDisponible / mtbf) : 0;
    return { bomba: elemento, tiempoDisponible, paradasOperacion, paradasProgramadas, paradasFalla, nFallas, mtbf, mttr, dispTotal, dispMecanica, dispFalla, utilizacion, confiabilidad };
  };

  const pumpResults = useMemo(() => PUMPS.map((bomba) => calcEntity(bomba, false)), [events, periodHoras]);
  // Sistema/Mineroducto ("Pro") — de aquí sale la Disponibilidad Sistema real (RESUMEN.1 = CÁLCULO!$L$11)
  const sistema = useMemo(() => calcEntity("Pro", true), [events, periodHoras]);

  const dispSistemaActual = sistema.dispMecanica;
  const mtbfPromedio = useMemo(() => sum(pumpResults.map(p=>p.mtbf)) / pumpResults.length, [pumpResults]);
  const mttrPromedio = useMemo(() => sum(pumpResults.map(p=>p.mttr)) / pumpResults.length, [pumpResults]);

  /* ---------------- CUMPLIMIENTO DE PROGRAMA (desde DATA PROG) ---------------- */
  const CLASES = ["MP","PP","CP","CNP","EME"];
  const programaSummary = useMemo(() => {
    const s = {}; CLASES.forEach(c => s[c] = { programadas:0, ejecutadas:0, hhProg:0, hhReal:0 });
    programaItems.forEach(it => {
      const c = CLASES.includes(it.clase) ? it.clase : "CP";
      s[c].programadas += 1;
      if (it.estado === "EJECUTADO" || it.estado === "EN PROCESO") s[c].ejecutadas += 1;
      s[c].hhProg += it.hhProg || 0;
      s[c].hhReal += it.hhReal || 0;
    });
    return s;
  }, [programaItems]);

  const totalProgramadas = sum(["MP","PP","CP","EME"].map(c => programaSummary[c].programadas));
  const totalEjecutadas = sum(["MP","PP","CP","EME"].map(c => programaSummary[c].ejecutadas));
  const noEjecutadas = Math.max(totalProgramadas - totalEjecutadas, 0);
  const cumplimiento = totalProgramadas > 0 ? totalEjecutadas / totalProgramadas : 0;
  const hhProgramada = sum(["MP","PP","CP"].map(c => programaSummary[c].hhProg));

  const semanasDisponibles = useMemo(() => Array.from(new Set(programaItems.map(i => i.semana))).sort(), [programaItems]);
  const semanalData = useMemo(() => semanasDisponibles.map(sem => {
    const row = { semana: sem };
    CLASES.forEach(c => { row[c] = programaItems.filter(i => i.semana === sem && i.clase === c).length; });
    return row;
  }), [semanasDisponibles, programaItems]);

  /* ---------------- CÁLCULO.2 — Disponibilidad Mecánica Acumulada del Año (YTD) ---------------- */
  const ytdPorBomba = useMemo(() => {
    const mesActualKey = MES_TO_KEY[mesActual];
    const mesesBase = Object.keys(YTD_BASELINE).filter(k => k !== mesActualKey);
    return PUMPS.map(bomba => {
      let numerador = 0, denominador = 0;
      mesesBase.forEach(k => {
        const { horas, disp } = YTD_BASELINE[k];
        numerador += disp[bomba] * horas;
        denominador += horas;
      });
      const live = pumpResults.find(p => p.bomba === bomba);
      numerador += live.dispMecanica * periodHoras;
      denominador += periodHoras;
      return { bomba, mesesIncluidos: [...mesesBase, mesActualKey].sort(), ytd: denominador > 0 ? numerador / denominador : 0 };
    });
  }, [mesActual, periodHoras, pumpResults]);

  const ytdChartData = ytdPorBomba.map(p => ({ bomba: PUMP_TAG[p.bomba], ytd: Math.round(p.ytd*1000)/10, fill: PUMP_COLOR[p.bomba] }));

  const acumuladoMensual = useMemo(() => {
    const mesActualKey = MES_TO_KEY[mesActual];
    const meses = Object.keys(MES_TO_KEY).filter(m => {
      const k = MES_TO_KEY[m];
      return YTD_BASELINE[k] || k === mesActualKey;
    }).filter(m => Object.keys(MES_TO_KEY).indexOf(m) <= Object.keys(MES_TO_KEY).indexOf(mesActual));
    return meses.map(m => {
      const k = MES_TO_KEY[m];
      if (k === mesActualKey) {
        const row = { mes: m + " (en vivo)" };
        PUMPS.forEach(b => { const p = pumpResults.find(x=>x.bomba===b); row[b] = Math.round(p.dispMecanica*1000)/10; });
        return row;
      }
      const row = { mes: m };
      PUMPS.forEach(b => { row[b] = Math.round((YTD_BASELINE[k]?.disp[b]||0)*1000)/10; });
      return row;
    });
  }, [mesActual, pumpResults]);

  /* ---------------- WO (informativo) ---------------- */
  const woFiltered = useMemo(() => {
    if (!woSearch.trim()) return ordenesWO;
    const q = norm(woSearch);
    return ordenesWO.filter(o => norm(o.texto).includes(q) || norm(o.orden).includes(q) || norm(o.responsable).includes(q));
  }, [ordenesWO, woSearch]);
  const woPorEstado = useMemo(() => {
    const m = {}; ordenesWO.forEach(o => { const k = o.ejecucion || "SIN DATO"; m[k]=(m[k]||0)+1; });
    return Object.entries(m).map(([name,value])=>({name,value}));
  }, [ordenesWO]);
  const woPorSemana = useMemo(() => {
    const m = {}; ordenesWO.forEach(o => { const k = o.semana || "S/N"; m[k]=(m[k]||0)+1; });
    return Object.entries(m).sort((a,b)=>a[0].localeCompare(b[0])).map(([name,value])=>({name,value}));
  }, [ordenesWO]);

  /* ---------------- SERIES RESUMEN.1 ---------------- */
  const liveLabel = `${mesActual}-26 (en vivo)`;
  const dispSistemaSeries = HIST_LABELS.map((m,i)=>({ mes:m, valor:HIST_DISP_SISTEMA[i], meta:95 })).concat([{ mes:liveLabel, valor: Math.round(dispSistemaActual*1000)/10, meta:95 }]);
  const cumplSeries = HIST_LABELS.map((m,i)=>({ mes:m, valor:HIST_CUMPL[i], meta:90 })).concat([{ mes:liveLabel, valor: Math.round(cumplimiento*1000)/10, meta:90 }]);
  const backlogSeries = HIST_BACKLOG.map((v,i)=>({ mes:HIST_LABELS[i], valor:v }));
  const mtbfSeries = HIST_MTBF.map((v,i)=>({ mes:HIST_LABELS[i], valor:v })).concat([{ mes:liveLabel, valor: Math.round(mtbfPromedio*10)/10 }]);

  /* ---------------- DISPONIBILIDAD DE BOMBA — Real, Acumulado, Proyectada + Tendencia/Pronóstico ---------------- */
  // Réplica de los charts 6-9 de RESUMEN.1 (3 series: real, acumulado YTD de CÁLCULO.2, proyectada de PROYECTADO)
  // + una 4ta serie NUEVA: tendencia lineal (mínimos cuadrados, últimos 9 meses) con pronóstico de 3 meses adelante,
  // igual que la función "Línea de tendencia > Lineal > Pronóstico" de Excel.
  const FORECAST_MESES = 3;
  const VENTANA_REGRESION = 9;
  const pumpForecastSeries = useMemo(() => {
    const idxMesActual = MES_ORDEN.indexOf(mesActual);
    const out = {};
    PUMPS.forEach(bomba => {
      const hist = HIST_DISP_BOMBA[bomba];
      const live = pumpResults.find(p => p.bomba === bomba).dispMecanica;
      const serieCompleta = [...hist, live]; // 28 puntos: Ene-24 → mes en vivo
      const nPts = serieCompleta.length;
      const ventana = serieCompleta.slice(-VENTANA_REGRESION);
      const offsetVentana = nPts - ventana.length;
      const reg = linearRegression(ventana);

      const ytd = ytdPorBomba.find(p => p.bomba === bomba)?.ytd || 0;

      const rows = [];
      for (let i = 0; i < nPts; i++) {
        const mesLabel = i < hist.length ? HIST_LABELS[i] : liveLabel;
        const metaIdx = i < hist.length ? MES_ABBR.indexOf(HIST_LABELS[i].split("-")[0]) : idxMesActual;
        const row = {
          mes: mesLabel,
          real: Math.round(serieCompleta[i]*1000)/10,
          proyectada: Math.round((PROYECTADO_META[bomba][metaIdx]||0.955)*1000)/10,
          acumuladoYTD: Math.round(ytd*1000)/10,
        };
        if (i >= offsetVentana) row.tendencia = Math.round(reg.predict(i-offsetVentana)*1000)/10;
        rows.push(row);
      }
      for (let k = 1; k <= FORECAST_MESES; k++) {
        const val = Math.max(0, Math.min(1.03, reg.predict((nPts-offsetVentana-1)+k)));
        const banda = 1.96 * reg.stderr * 100;
        const metaIdx = (idxMesActual + k) % 12;
        const yearSuffix = idxMesActual + k < 12 ? "26" : "27";
        rows.push({
          mes: `${MES_ABBR[metaIdx]}-${yearSuffix} (pronóstico)`,
          tendencia: Math.round(val*1000)/10,
          bandaSup: Math.round(Math.min(103, val*100+banda)*10)/10,
          bandaInf: Math.round(Math.max(0, val*100-banda)*10)/10,
          proyectada: Math.round((PROYECTADO_META[bomba][metaIdx]||0.955)*1000)/10,
        });
      }
      out[bomba] = { rows: rows.slice(-15), pendiente: reg.slope*100, r2: reg };
    });
    return out;
  }, [pumpResults, mesActual, ytdPorBomba]);

  const dispBarData = pumpResults.map(p => ({ bomba: PUMP_TAG[p.bomba], disp: Math.round(p.dispMecanica*1000)/10, fill: PUMP_COLOR[p.bomba] }));
  const mtbfBarData = pumpResults.map(p => ({ bomba: PUMP_TAG[p.bomba], mtbf: Math.round(p.mtbf*10)/10, fill: PUMP_COLOR[p.bomba] }));
  const mttrBarData = pumpResults.map(p => ({ bomba: PUMP_TAG[p.bomba], mttr: Math.round(p.mttr*100)/100, fill: PUMP_COLOR[p.bomba] }));
  const confBarData = pumpResults.map(p => ({ bomba: PUMP_TAG[p.bomba], conf: Math.round(p.confiabilidad*1000)/10, fill: PUMP_COLOR[p.bomba] }));
  const programaPie = CLASES.filter(c=>c!=="EME"||programaSummary.EME.programadas>0).map(c => ({ name:c, value: programaSummary[c].programadas, fill: CLASE_COLOR[c] }));
  const hhBarData = [
    { tipo:"Preventivas", hh: programaSummary.MP.hhProg, fill: COLORS.green },
    { tipo:"Proactivas", hh: programaSummary.PP.hhProg, fill: COLORS.cyan },
    { tipo:"Correctivas Prog.", hh: programaSummary.CP.hhProg, fill: COLORS.amber },
    { tipo:"Correctivas No Prog.", hh: Math.round(programaSummary.CNP.hhProg*100)/100, fill: COLORS.red },
  ];
  // Waterfall de disponibilidad (INDICADORES: Operación / Mtto Prog / Fallas / Disp. Mecánica) — 100% apilado
  const waterfallData = pumpResults.map(p => ({
    bomba: PUMP_TAG[p.bomba],
    "Disp. Mecánica": Math.round(p.dispMecanica*1000)/10,
    "Paradas Operación": Math.round((p.paradasOperacion/periodHoras)*1000)/10,
    "Paradas Mtto Prog.": Math.round((p.paradasProgramadas/periodHoras)*1000)/10,
    "Paradas Falla": Math.round((p.paradasFalla/periodHoras)*1000)/10,
  }));
  const PIE_COLORS = [COLORS.amber, COLORS.cyan, COLORS.purple, COLORS.pink, COLORS.gold, COLORS.violet];

  // "Horas de Parada" — réplica exacta de los charts 27-30 de INDICADORES (CÁLCULO!E7:G7 por bomba, en horas)
  const horasParadaData = pumpResults.map(p => ({
    bomba: PUMP_TAG[p.bomba],
    "Operación": Math.round(p.paradasOperacion*100)/100,
    "Mtto Prog": Math.round(p.paradasProgramadas*100)/100,
    "Fallas": Math.round(p.paradasFalla*100)/100,
  }));
  // "Cumplimiento de la Programación" — réplica exacta del chart31 (CÁLCULO!N15 vs N16)
  const cumplimientoPie = [
    { name: "CUMPLIMIENTO PROGRAMA", value: Math.round(cumplimiento*1000)/10, fill: "#00b050" },
    { name: "PENDIENTE", value: Math.round((1-cumplimiento)*1000)/10, fill: COLORS.red },
  ];
  // "OT Totales por Semana" — réplica del chart34 (INDICADORES!L44:O44)
  const totalSemanalData = semanalData.map(row => ({ semana: row.semana, total: CLASES.reduce((a,c)=>a+(row[c]||0),0) }));

  const updateEvent = (id, field, value) => setEvents(evs => evs.map(e => e.id===id ? { ...e, [field]: field==="horas" ? Number(value) : value } : e));
  const removeEvent = (id) => setEvents(evs => evs.filter(e => e.id!==id));
  const addEvent = () => setEvents(evs => [...evs, { id: nid(), bomba:"416", tipo:"PGR", disciplina:"MEC", horas:0, motivo:"" }]);

  const statusOf = (d) => d>=0.955 ? "ok" : d>=0.90 ? "warn" : "bad";
  const statusClasses = { ok:"border-green-300 text-green-600", warn:"border-orange-300 text-orange-600", bad:"border-red-300 text-red-600" };
  const eventsToShow = showAllEvents ? events : events.slice(0, 25);

  return (
    <div className="min-h-screen bg-stone-50 text-stone-700 font-sans">
      <div className="sticky top-0 z-20 bg-white/90 border-b border-stone-200 backdrop-blur">
        <div className="max-w-6xl mx-auto px-5 pt-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg flex items-center justify-center font-bold text-white text-[9px] tracking-tight shadow-sm flex-shrink-0"
              style={{background:"linear-gradient(135deg, #FCAF45 0%, #FF6600 30%, #E1306C 65%, #8134AF 100%)"}}>QR</div>
            <div>
              <h1 className="text-sm font-extrabold uppercase tracking-wide leading-none"
                style={{background:"linear-gradient(90deg, #FF6600, #E1306C 55%, #8134AF)", WebkitBackgroundClip:"text", backgroundClip:"text", color:"transparent"}}>
                MaintQr System
              </h1>
              <p className="text-[10px] text-stone-400 leading-tight hidden sm:block">Estación de Bombeo PS1 · copia y pega desde Excel, sin archivos ni base de datos</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="text-[10px] font-mono border border-stone-300 rounded px-2 py-1 text-stone-500">
              MES
              <select value={mesActual} onChange={(e)=>{ setMesActual(e.target.value); setPeriodHoras(MESES_2026[e.target.value]); }} className="ml-1 bg-stone-50 border border-stone-300 rounded px-1 text-orange-600 font-bold">
                {Object.keys(MESES_2026).map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div className="text-[10px] font-mono border border-stone-300 rounded px-2 py-1 text-stone-500">
              HORAS
              <input type="number" value={periodHoras} onChange={(e)=>setPeriodHoras(Number(e.target.value)||1)} className="ml-1 w-12 bg-stone-50 border border-stone-300 rounded px-1 text-teal-600 font-bold" />
            </div>
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-5 pt-1.5 pb-1.5 grid grid-cols-2 md:grid-cols-5 gap-1.5">
          <div className={`bg-white border shadow-sm rounded-md px-2 py-1 flex items-center gap-1.5 ${statusClasses[statusOf(sistema.dispMecanica)]}`}>
            <span className="w-1.5 h-1.5 rounded-full bg-current flex-shrink-0"></span>
            <div className="leading-tight">
              <div className="text-[9px] font-mono text-stone-400">Sistema (Pro)</div>
              <div className="font-mono font-bold text-xs">{pct1(sistema.dispMecanica)}</div>
            </div>
          </div>
          {pumpResults.map(p => (
            <div key={p.bomba} className={`bg-white border shadow-sm rounded-md px-2 py-1 flex items-center gap-1.5 ${statusClasses[statusOf(p.dispMecanica)]}`}>
              <span className="w-1.5 h-1.5 rounded-full bg-current flex-shrink-0"></span>
              <div className="leading-tight">
                <div className="text-[9px] font-mono text-stone-400">{PUMP_TAG[p.bomba]}</div>
                <div className="font-mono font-bold text-xs">{pct1(p.dispMecanica)}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="max-w-6xl mx-auto px-5 flex gap-1 overflow-x-auto">
          <TabButton active={tab==="carga"} onClick={()=>setTab("carga")} icon={ClipboardPaste}>Cargar Datos</TabButton>
          <TabButton active={tab==="resumen1"} onClick={()=>setTab("resumen1")} icon={LayoutDashboard}>RESUMEN.1</TabButton>
          <TabButton active={tab==="calculo"} onClick={()=>setTab("calculo")} icon={Activity}>CÁLCULO</TabButton>
          <TabButton active={tab==="calculo2"} onClick={()=>setTab("calculo2")} icon={GaugeIcon}>CÁLCULO.2</TabButton>
          <TabButton active={tab==="indicadores"} onClick={()=>setTab("indicadores")} icon={ClipboardList}>INDICADORES</TabButton>
          <TabButton active={tab==="wo"} onClick={()=>setTab("wo")} icon={FileSpreadsheet}>WO (SAP)</TabButton>
        </div>
      </div>

      <div className="max-w-6xl mx-auto p-5">

        {/* ===================== CARGA DE DATOS (paste) ===================== */}
        {tab === "carga" && (
          <div className="space-y-4">
            <div className="text-xs text-stone-600 bg-stone-100 border border-dashed border-stone-300 rounded-md p-3">
              En Excel, selecciona el rango de columnas (con o sin encabezado) de cada pestaña, cópialo (Ctrl+C) y pégalo (Ctrl+V) en el cuadro correspondiente. "Procesar" calcula los dashboards al instante; "Guardar en el servidor" además lo deja guardado para todo tu equipo.
            </div>

            <div className="bg-white border border-stone-200 shadow-sm rounded-lg p-4">
              <h3 className="text-sm font-semibold uppercase tracking-wide mb-2">Conexión con el servidor</h3>
              {!sesion ? (
                <div className="space-y-2">
                  <div className="grid md:grid-cols-2 gap-2">
                    <label className="text-xs text-stone-500">URL del backend
                      <input type="text" value={apiUrl} onChange={e=>setApiUrl(e.target.value)} placeholder="https://tu-backend.onrender.com"
                        className="mt-1 w-full bg-stone-50 border border-stone-300 rounded px-2 py-1.5 text-sm" />
                    </label>
                    <label className="text-xs text-stone-500">Código de estación
                      <input type="text" value={estacionCodigo} onChange={e=>setEstacionCodigo(e.target.value)}
                        className="mt-1 w-full bg-stone-50 border border-stone-300 rounded px-2 py-1.5 text-sm" />
                    </label>
                  </div>
                  <div className="grid md:grid-cols-2 gap-2">
                    <input type="text" placeholder="Usuario" value={loginUser} onChange={e=>setLoginUser(e.target.value)}
                      className="bg-stone-50 border border-stone-300 rounded px-2 py-1.5 text-sm" />
                    <input type="password" placeholder="Contraseña" value={loginPass} onChange={e=>setLoginPass(e.target.value)}
                      className="bg-stone-50 border border-stone-300 rounded px-2 py-1.5 text-sm" />
                  </div>
                  {loginError && <div className="text-xs text-red-600">{loginError}</div>}
                  <button onClick={iniciarSesion} className="text-xs font-semibold text-white rounded-md px-4 py-2"
                    style={{background:"#04cec9"}}>
                    Iniciar sesión
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="text-sm text-stone-700">
                    Conectado como <b>{sesion.usuario.username}</b> <span className="text-xs text-stone-400">({sesion.usuario.rol})</span> · Estación <b>{estacionCodigo}</b>
                  </div>
                  <button onClick={cerrarSesion} className="text-xs text-stone-500 hover:text-red-600 underline">Cerrar sesión</button>
                </div>
              )}
            </div>

            <PasteBox label="DATA EVENTOS" sheetLabel="DATA EVENTOS" count={events.length}
              placeholder={"Elemento\tID\tID_Evento\tInicio\tFin\tDuración (Horas)\tTipo\tDisciplina\tMotivo\tComentario"}
              value={eventosRaw} onChange={setEventosRaw} onLoadExample={()=>setEventosRaw(EJEMPLO_EVENTOS)} />

            <PasteBox label="DATA PROG" sheetLabel="DATA PROG" count={programaItems.length}
              placeholder={"Pto.tbjo.responsable\tPto.tbjo.operación\tUbicación técnica\tDenominación...\tOrden\tTexto breve\tTexto breve operación\tRevisión\tDuración normal\tTrabajo\tHH - Realizado\tCLASE DE OT\tESTADO OT\t%"}
              value={programaRaw} onChange={setProgramaRaw} onLoadExample={()=>setProgramaRaw(EJEMPLO_PROGRAMA)} />

            <PasteBox label="WO ABRIL-26 (SAP)" sheetLabel="WO ABRIL-26" count={ordenesWO.length}
              placeholder={"Pto.tbjo.responsable\tUbicación técnica\tX'''\tClase de orden\tOrden\tEquipo\tSEMANA\tEJECUCION\t..."}
              value={woRaw} onChange={setWoRaw} onLoadExample={()=>setWoRaw(EJEMPLO_WO)} />

            <button onClick={aplicarTodo} className="w-full text-white font-bold text-sm uppercase tracking-wide rounded-lg py-3 shadow-sm hover:shadow-md transition-shadow"
              style={{background:"linear-gradient(90deg, #FCAF45, #FF6600 35%, #E1306C 75%, #8134AF)"}}>
              Procesar y generar dashboards
            </button>

            {sesion && (
              <div>
                <button onClick={guardarEnServidor} disabled={guardando || (!events.length && !programaItems.length && !ordenesWO.length)}
                  className="w-full text-white font-bold text-sm uppercase tracking-wide rounded-lg py-3 shadow-sm hover:shadow-md transition-shadow disabled:opacity-50"
                  style={{background:"#04cec9"}}>
                  {guardando ? "Guardando..." : "Guardar en el servidor"}
                </button>
                {resultadoGuardado && (
                  resultadoGuardado.ok ? (
                    <div className="text-xs text-teal-700 bg-teal-50 border border-teal-200 rounded-md p-2 mt-2">
                      Guardado: {resultadoGuardado.eventos} eventos · {resultadoGuardado.programa} órdenes de programa · {resultadoGuardado.wo} órdenes SAP.
                    </div>
                  ) : (
                    <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-md p-2 mt-2">
                      Error al guardar: {resultadoGuardado.error}
                    </div>
                  )
                )}
              </div>
            )}
          </div>
        )}

        {/* ===================== RESUMEN.1 ===================== */}
        {tab === "resumen1" && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <Card label="Disponibilidad Sistema" value={pct1(dispSistemaActual)} sub="Meta: 95.0%" color="text-orange-600"
                badge={dispSistemaActual>=0.95?"OK":"BAJO META"} badgeColor={dispSistemaActual>=0.95?"border-green-300 text-green-600":"border-orange-300 text-orange-600"} />
              <Card label="Cumplimiento Programa" value={pct1(cumplimiento)} sub={`Meta: 90.0% · ${totalEjecutadas}/${totalProgramadas} OT`} color="text-green-600"
                badge={cumplimiento>=0.9?"OK":"BAJO META"} badgeColor={cumplimiento>=0.9?"border-green-300 text-green-600":"border-red-300 text-red-600"} />
              <Card label="MTBF Promedio Flota" value={`${num1(mtbfPromedio)} h`} sub="Meta: 180 h" color="text-teal-600" />
              <Card label="MTTR Promedio Flota" value={`${num1(mttrPromedio)} h`} sub="Meta: 8 h" color="text-teal-800" />
              <Card label="Mant. Correctivo" value={pct1((sum(pumpResults.map(p=>p.paradasProgramadas+p.paradasFalla)))/(periodHoras*4))} sub="Prog. + No Prog." color="text-red-600" />
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <ChartPanel title="Disponibilidad del Sistema vs. Meta" hint="Histórico Ene-24→Mar-26 (valores congelados) + mes en vivo">
                <ResponsiveContainer width="100%" height={240}>
                  <LineChart data={dispSistemaSeries}>
                    <CartesianGrid stroke={COLORS.grid} vertical={false} />
                    <XAxis dataKey="mes" tick={{fontSize:9, fill:"#78716c"}} interval={2} />
                    <YAxis tick={{fontSize:10, fill:"#78716c"}} unit="%" domain={[70,105]} />
                    <Tooltip contentStyle={{background:"#ffffff", border:"1px solid #e7e5e4", fontSize:12}} />
                    <Legend wrapperStyle={{fontSize:11}} />
                    <Line type="monotone" dataKey="valor" name="Disp. Sistema" stroke={COLORS.cyan} strokeWidth={1.5} dot={false} />
                    <Line type="monotone" dataKey="meta" name="Meta" stroke={COLORS.amber} strokeDasharray="5 4" dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </ChartPanel>
              <ChartPanel title="Cumplimiento de Programa vs. Meta (90%)" hint="Histórico + mes en vivo">
                <ResponsiveContainer width="100%" height={240}>
                  <LineChart data={cumplSeries}>
                    <CartesianGrid stroke={COLORS.grid} vertical={false} />
                    <XAxis dataKey="mes" tick={{fontSize:9, fill:"#78716c"}} interval={2} />
                    <YAxis tick={{fontSize:10, fill:"#78716c"}} unit="%" domain={[80,105]} />
                    <Tooltip contentStyle={{background:"#ffffff", border:"1px solid #e7e5e4", fontSize:12}} />
                    <Legend wrapperStyle={{fontSize:11}} />
                    <Line type="monotone" dataKey="valor" name="Cumplimiento" stroke={COLORS.green} strokeWidth={1.5} dot={false} />
                    <Line type="monotone" dataKey="meta" name="Meta" stroke={COLORS.amber} strokeDasharray="5 4" dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </ChartPanel>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <ChartPanel title="Backlog Histórico (h)" hint="Último valor conocido: Mar-26. Sin fuente BACKLOG en esta carga">
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={backlogSeries}>
                    <CartesianGrid stroke={COLORS.grid} vertical={false} />
                    <XAxis dataKey="mes" tick={{fontSize:9, fill:"#78716c"}} interval={2} />
                    <YAxis tick={{fontSize:10, fill:"#78716c"}} />
                    <Tooltip contentStyle={{background:"#ffffff", border:"1px solid #e7e5e4", fontSize:12}} />
                    <Area type="monotone" dataKey="valor" name="Backlog (h)" stroke={COLORS.red} fill={COLORS.red} fillOpacity={0.15} strokeWidth={1.5} />
                  </AreaChart>
                </ResponsiveContainer>
              </ChartPanel>
              <ChartPanel title="MTBF Promedio Flota" hint="Histórico + mes en vivo">
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={mtbfSeries}>
                    <CartesianGrid stroke={COLORS.grid} vertical={false} />
                    <XAxis dataKey="mes" tick={{fontSize:9, fill:"#78716c"}} interval={2} />
                    <YAxis tick={{fontSize:10, fill:"#78716c"}} />
                    <Tooltip contentStyle={{background:"#ffffff", border:"1px solid #e7e5e4", fontSize:12}} />
                    <Line type="monotone" dataKey="valor" name="MTBF (h)" stroke={COLORS.cyan} strokeWidth={1.5} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </ChartPanel>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              {PUMPS.map(bomba => {
                const { rows, pendiente } = pumpForecastSeries[bomba];
                return (
                  <ChartPanel key={bomba} title={`Disponibilidad Bomba ${PUMP_TAG[bomba]}`}
                    hint={`Real · Acumulado YTD · Proyectada (meta) · Tendencia y pronóstico (${pendiente>=0?"+":""}${pendiente.toFixed(2)} pp/mes)`}>
                    <ResponsiveContainer width="100%" height={260}>
                      <LineChart data={rows}>
                        <CartesianGrid stroke={COLORS.grid} vertical={false} />
                        <XAxis dataKey="mes" tick={{fontSize:8, fill:"#78716c"}} interval={1} angle={-25} textAnchor="end" height={50} />
                        <YAxis tick={{fontSize:10, fill:"#78716c"}} unit="%" domain={[50,105]} />
                        <Tooltip contentStyle={{background:"#ffffff", border:"1px solid #e7e5e4", fontSize:12}} />
                        <Legend wrapperStyle={{fontSize:9}} />
                        <Line type="monotone" dataKey="real" name="Disponibilidad Bomba (real)" stroke={PUMP_COLOR[bomba]} strokeWidth={2} dot={{r:2}} connectNulls={false} />
                        <Line type="monotone" dataKey="acumuladoYTD" name="Disp. Mecánica - Acumulado" stroke={COLORS.violet} strokeWidth={1.5} dot={false} strokeDasharray="2 2" />
                        <Line type="monotone" dataKey="proyectada" name="Disponibilidad Proyectada (meta)" stroke="#a8a29e" strokeWidth={1.3} dot={false} strokeDasharray="4 3" />
                        <Line type="monotone" dataKey="tendencia" name="Tendencia + Pronóstico" stroke={COLORS.amber} strokeWidth={2} dot={false} strokeDasharray="6 3" connectNulls />
                        <Line type="monotone" dataKey="bandaSup" name="Banda superior (95%)" stroke={COLORS.amber} strokeOpacity={0.35} strokeWidth={1} dot={false} connectNulls />
                        <Line type="monotone" dataKey="bandaInf" name="Banda inferior (95%)" stroke={COLORS.amber} strokeOpacity={0.35} strokeWidth={1} dot={false} connectNulls />
                      </LineChart>
                    </ResponsiveContainer>
                  </ChartPanel>
                );
              })}
            </div>
          </div>
        )}

        {/* ===================== CÁLCULO ===================== */}
        {tab === "calculo" && (
          <div className="space-y-6">
            <ChartPanel title={`Registro de Eventos cargado (${events.length})`} hint="Fuente: DATA EVENTOS — corrige filas puntuales si algo no coincide" noTools>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead><tr className="text-stone-500 uppercase text-[10px] border-b border-stone-200">
                    <th className="text-left py-2 px-2">Bomba</th><th className="text-left py-2 px-2">Tipo</th><th className="text-left py-2 px-2">Disciplina</th><th className="text-left py-2 px-2">Horas</th><th className="text-left py-2 px-2">Motivo</th><th></th>
                  </tr></thead>
                  <tbody>
                    {eventsToShow.map(e => (
                      <tr key={e.id} className="border-b border-stone-100 hover:bg-stone-50">
                        <td className="p-1.5">
                          <select value={e.bomba} onChange={ev=>updateEvent(e.id,"bomba",ev.target.value)} className="bg-stone-50 border border-stone-300 rounded px-1.5 py-1 font-mono">
                            {ELEMENTOS.map(p=><option key={p} value={p}>{PUMP_TAG[p]}</option>)}
                          </select>
                        </td>
                        <td className="p-1.5">
                          <select value={e.tipo} onChange={ev=>updateEvent(e.id,"tipo",ev.target.value)} className="bg-stone-50 border border-stone-300 rounded px-1.5 py-1 font-mono">
                            <option value="PGR">PGR</option><option value="NPGR">NPGR</option>
                          </select>
                        </td>
                        <td className="p-1.5">
                          <select value={e.disciplina} onChange={ev=>updateEvent(e.id,"disciplina",ev.target.value)} className="bg-stone-50 border border-stone-300 rounded px-1.5 py-1 font-mono">
                            <option value="MEC">MEC</option><option value="INS">INS</option><option value="ELE">ELE</option><option value="OPE">OPE</option><option value="EXT">EXT</option>
                          </select>
                        </td>
                        <td className="p-1.5"><input type="number" step="0.01" value={e.horas} onChange={ev=>updateEvent(e.id,"horas",ev.target.value)} className="w-20 bg-stone-50 border border-stone-300 rounded px-1.5 py-1 font-mono text-teal-600" /></td>
                        <td className="p-1.5"><input type="text" value={e.motivo} onChange={ev=>updateEvent(e.id,"motivo",ev.target.value)} className="w-full min-w-[180px] bg-stone-50 border border-stone-300 rounded px-1.5 py-1" /></td>
                        <td className="p-1.5"><button onClick={()=>removeEvent(e.id)} className="text-red-600 hover:text-red-500"><Trash2 size={14}/></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center gap-3 mt-3">
                <button onClick={addEvent} className="flex items-center gap-1 text-xs text-orange-600 border border-orange-300 hover:bg-orange-50 rounded px-3 py-1.5"><Plus size={14}/> Agregar evento</button>
                {events.length > 25 && <button onClick={()=>setShowAllEvents(s=>!s)} className="flex items-center gap-1 text-xs text-stone-500 hover:text-stone-700">{showAllEvents ? <ChevronUp size={14}/> : <ChevronDown size={14}/>} {showAllEvents ? "Ver menos" : `Ver todos (${events.length})`}</button>}
              </div>
            </ChartPanel>

            <div className="grid md:grid-cols-2 gap-4">
              <ChartPanel title="Disponibilidad Mecánica vs. Meta (95.5%)">
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={dispBarData}>
                    <CartesianGrid stroke={COLORS.grid} vertical={false} />
                    <XAxis dataKey="bomba" tick={{fontSize:10, fill:"#78716c"}} />
                    <YAxis tick={{fontSize:10, fill:"#78716c"}} unit="%" domain={[0,100]} />
                    <Tooltip contentStyle={{background:"#ffffff", border:"1px solid #e7e5e4", fontSize:12}} />
                    <Bar dataKey="disp" name="Disp. Mecánica" radius={[4,4,0,0]} maxBarSize={38}>{dispBarData.map((d,i)=><Cell key={i} fill={d.fill} />)}</Bar>
                  </BarChart>
                </ResponsiveContainer>
              </ChartPanel>
              <ChartPanel title="Detalle por Bomba (CÁLCULO)" noTools>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead><tr className="text-stone-500 uppercase text-[10px] border-b border-stone-200"><th className="text-left py-2">Bomba</th><th>Disp. Total</th><th>Disp. Mec.</th><th>Utilización</th><th>N° Fallas</th></tr></thead>
                    <tbody>
                      <tr className="border-b border-stone-100 font-mono text-center text-stone-600">
                        <td className="text-left py-2">Sistema (Pro)</td><td>{pct1(sistema.dispTotal)}</td><td>{pct1(sistema.dispMecanica)}</td><td>{pct1(sistema.utilizacion)}</td><td>{sistema.nFallas}</td>
                      </tr>
                      {pumpResults.map(p=>(
                        <tr key={p.bomba} className="border-b border-stone-100 font-mono text-center">
                          <td className="text-left py-2">{PUMP_TAG[p.bomba]}</td><td>{pct1(p.dispTotal)}</td><td>{pct1(p.dispMecanica)}</td><td>{pct1(p.utilizacion)}</td><td>{p.nFallas}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </ChartPanel>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <ChartPanel title="MTBF por Bomba vs. Meta (180 h)">
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={mtbfBarData}>
                    <CartesianGrid stroke={COLORS.grid} vertical={false} />
                    <XAxis dataKey="bomba" tick={{fontSize:10, fill:"#78716c"}} />
                    <YAxis tick={{fontSize:10, fill:"#78716c"}} />
                    <Tooltip contentStyle={{background:"#ffffff", border:"1px solid #e7e5e4", fontSize:12}} />
                    <Bar dataKey="mtbf" name="MTBF (h)" radius={[4,4,0,0]} maxBarSize={38}>{mtbfBarData.map((d,i)=><Cell key={i} fill={d.fill} />)}</Bar>
                  </BarChart>
                </ResponsiveContainer>
              </ChartPanel>
              <ChartPanel title="MTTR por Bomba vs. Meta (8 h)">
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={mttrBarData}>
                    <CartesianGrid stroke={COLORS.grid} vertical={false} />
                    <XAxis dataKey="bomba" tick={{fontSize:10, fill:"#78716c"}} />
                    <YAxis tick={{fontSize:10, fill:"#78716c"}} />
                    <Tooltip contentStyle={{background:"#ffffff", border:"1px solid #e7e5e4", fontSize:12}} />
                    <Bar dataKey="mttr" name="MTTR (h)" radius={[4,4,0,0]} maxBarSize={38}>{mttrBarData.map((d,i)=><Cell key={i} fill={d.fill} />)}</Bar>
                  </BarChart>
                </ResponsiveContainer>
              </ChartPanel>
            </div>

            <ChartPanel title="Confiabilidad R(t) por Bomba" hint="R = e^(−Horas del periodo / MTBF)">
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={confBarData}>
                  <CartesianGrid stroke={COLORS.grid} vertical={false} />
                  <XAxis dataKey="bomba" tick={{fontSize:10, fill:"#78716c"}} />
                  <YAxis tick={{fontSize:10, fill:"#78716c"}} unit="%" />
                  <Tooltip contentStyle={{background:"#ffffff", border:"1px solid #e7e5e4", fontSize:12}} />
                  <Bar dataKey="conf" name="Confiabilidad" radius={[4,4,0,0]} maxBarSize={38}>{confBarData.map((d,i)=><Cell key={i} fill={d.fill} />)}</Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartPanel>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Card label="Total Programadas" value={totalProgramadas} color="text-stone-700" />
              <Card label="Ejecutadas" value={totalEjecutadas} color="text-green-600" />
              <Card label="No Ejecutadas" value={noEjecutadas} color="text-red-600" />
              <Card label="Cumplimiento Programa" value={pct1(cumplimiento)} sub="Meta: 90.0%" color="text-orange-600"
                badge={cumplimiento>=0.9?"OK":"BAJO META"} badgeColor={cumplimiento>=0.9?"border-green-300 text-green-600":"border-red-300 text-red-600"} />
            </div>
          </div>
        )}

        {/* ===================== CÁLCULO.2 (YTD) ===================== */}
        {tab === "calculo2" && (
          <div className="space-y-6">
            <ChartPanel title="Disponibilidad Mecánica Acumulada (YTD 2026)" hint={`Meses incluidos: ${ytdPorBomba[0]?.mesesIncluidos.join(", ")}`}>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={ytdChartData}>
                  <CartesianGrid stroke={COLORS.grid} vertical={false} />
                  <XAxis dataKey="bomba" tick={{fontSize:10, fill:"#78716c"}} />
                  <YAxis tick={{fontSize:10, fill:"#78716c"}} unit="%" domain={[0,100]} />
                  <Tooltip contentStyle={{background:"#ffffff", border:"1px solid #e7e5e4", fontSize:12}} />
                  <Bar dataKey="ytd" name="Disp. Mecánica Acumulada" radius={[4,4,0,0]} maxBarSize={38}>{ytdChartData.map((d,i)=><Cell key={i} fill={d.fill} />)}</Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartPanel>

            <ChartPanel title="Disponibilidad Mecánica Mensual por Bomba" hint="Ene-26 → mes en vivo">
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={acumuladoMensual}>
                  <CartesianGrid stroke={COLORS.grid} vertical={false} />
                  <XAxis dataKey="mes" tick={{fontSize:9, fill:"#78716c"}} />
                  <YAxis tick={{fontSize:10, fill:"#78716c"}} unit="%" domain={[60,100]} />
                  <Tooltip contentStyle={{background:"#ffffff", border:"1px solid #e7e5e4", fontSize:12}} />
                  <Legend wrapperStyle={{fontSize:11}} />
                  {PUMPS.map(b => <Line key={b} type="monotone" dataKey={b} name={PUMP_TAG[b]} stroke={PUMP_COLOR[b]} strokeWidth={1.5} dot={{r:3}} />)}
                </LineChart>
              </ResponsiveContainer>
            </ChartPanel>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {ytdPorBomba.map(p => (
                <Card key={p.bomba} label={PUMP_TAG[p.bomba]} value={pct1(p.ytd)} sub="Acumulado YTD 2026" color="text-stone-700"
                  badge={p.ytd>=0.955?"OK":"BAJO META"} badgeColor={p.ytd>=0.955?"border-green-300 text-green-600":"border-orange-300 text-orange-600"} />
              ))}
            </div>
          </div>
        )}

        {/* ===================== INDICADORES ===================== */}
        {tab === "indicadores" && (
          <div className="space-y-6">
            <ChartPanel title="Velocímetros de Disponibilidad" hint="Réplica de los 6 gauges de INDICADORES (celdas B52:G58) — meta 95.5%">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                <Gauge value={sistema.dispMecanica} label="Disp. Mecánica Mineroducto" />
                <Gauge value={sistema.dispTotal} label="Utilización Mineroducto (*)" />
                {pumpResults.map(p => <Gauge key={p.bomba} value={p.dispMecanica} label={`Disp. Mecánica ${PUMP_TAG[p.bomba]}`} />)}
              </div>
              <p className="text-[10px] text-stone-400 mt-2">(*) En el Excel original, la celda "Utilización Mineroducto" toma el valor de Disponibilidad Total del Sistema (CÁLCULO!K11) — así está definida la plantilla original, aunque el nombre sugiera otra cosa.</p>
            </ChartPanel>

            <div className="grid md:grid-cols-2 gap-4">
              <ChartPanel title="Cumplimiento de la Programación" hint="CÁLCULO!N15 vs N16 — réplica exacta del gráfico original">
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie data={cumplimientoPie} dataKey="value" nameKey="name" innerRadius={50} outerRadius={90} paddingAngle={2}>
                      {cumplimientoPie.map((d,i)=><Cell key={i} fill={d.fill} />)}
                    </Pie>
                    <Tooltip contentStyle={{background:"#ffffff", border:"1px solid #e7e5e4", fontSize:12}} />
                    <Legend wrapperStyle={{fontSize:10}} />
                  </PieChart>
                </ResponsiveContainer>
              </ChartPanel>
              <ChartPanel title="Horas de Parada por Bomba" hint="CÁLCULO!E7:G10 en horas — réplica de los charts 27-30">
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={horasParadaData}>
                    <CartesianGrid stroke={COLORS.grid} vertical={false} />
                    <XAxis dataKey="bomba" tick={{fontSize:9, fill:"#78716c"}} />
                    <YAxis tick={{fontSize:10, fill:"#78716c"}} />
                    <Tooltip contentStyle={{background:"#ffffff", border:"1px solid #e7e5e4", fontSize:12}} />
                    <Legend wrapperStyle={{fontSize:10}} />
                    <Bar dataKey="Operación" fill={COLORS.violet} radius={[3,3,0,0]} maxBarSize={16} />
                    <Bar dataKey="Mtto Prog" fill={COLORS.amber} radius={[3,3,0,0]} maxBarSize={16} />
                    <Bar dataKey="Fallas" fill={COLORS.red} radius={[3,3,0,0]} maxBarSize={16} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartPanel>
            </div>

            <ChartPanel title="Órdenes por Semana y Tipo de OT" hint={`INDICADORES!K38:Q44 — Semanas detectadas: ${semanasDisponibles.join(", ") || "—"}`}>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={semanalData}>
                  <CartesianGrid stroke={COLORS.grid} vertical={false} />
                  <XAxis dataKey="semana" tick={{fontSize:10, fill:"#78716c"}} />
                  <YAxis tick={{fontSize:10, fill:"#78716c"}} />
                  <Tooltip contentStyle={{background:"#ffffff", border:"1px solid #e7e5e4", fontSize:12}} />
                  <Legend wrapperStyle={{fontSize:11}} />
                  {CLASES.map(c => <Bar key={c} dataKey={c} stackId="s" fill={CLASE_COLOR[c]} maxBarSize={34} />)}
                </BarChart>
              </ResponsiveContainer>
            </ChartPanel>

            <div className="grid md:grid-cols-2 gap-4">
              <ChartPanel title="OT Totales por Semana" hint="INDICADORES!L44:O44">
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={totalSemanalData}>
                    <CartesianGrid stroke={COLORS.grid} vertical={false} />
                    <XAxis dataKey="semana" tick={{fontSize:10, fill:"#78716c"}} />
                    <YAxis tick={{fontSize:10, fill:"#78716c"}} />
                    <Tooltip contentStyle={{background:"#ffffff", border:"1px solid #e7e5e4", fontSize:12}} />
                    <Bar dataKey="total" name="OT totales" fill={COLORS.cyan} radius={[4,4,0,0]} maxBarSize={34} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartPanel>
              <ChartPanel title="Distribución de Actividades (CLASE DE OT)" hint="INDICADORES!K39:Q43">
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie data={programaPie} dataKey="value" nameKey="name" innerRadius={45} outerRadius={80} paddingAngle={2}>
                      {programaPie.map((d,i)=><Cell key={i} fill={d.fill} />)}
                    </Pie>
                    <Tooltip contentStyle={{background:"#ffffff", border:"1px solid #e7e5e4", fontSize:12}} />
                    <Legend wrapperStyle={{fontSize:10}} />
                  </PieChart>
                </ResponsiveContainer>
              </ChartPanel>
            </div>

            <ChartPanel title={`Horas-Hombre por Tipo (${hhProgramada.toFixed(0)} HH)`}>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={hhBarData} layout="vertical">
                  <CartesianGrid stroke={COLORS.grid} horizontal={false} />
                  <XAxis type="number" tick={{fontSize:10, fill:"#78716c"}} />
                  <YAxis type="category" dataKey="tipo" tick={{fontSize:10, fill:"#78716c"}} width={140} />
                  <Tooltip contentStyle={{background:"#ffffff", border:"1px solid #e7e5e4", fontSize:12}} />
                  <Bar dataKey="hh" radius={[0,4,4,0]} maxBarSize={20}>{hhBarData.map((d,i)=><Cell key={i} fill={d.fill} />)}</Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartPanel>

            <ChartPanel title="Composición % de la Disponibilidad por Bomba" hint="Disp. Mecánica + Paradas Operación + Mtto Prog. + Falla = 100% (vista porcentual complementaria, basada en A64:A66)">
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={waterfallData} layout="vertical">
                  <CartesianGrid stroke={COLORS.grid} horizontal={false} />
                  <XAxis type="number" tick={{fontSize:10, fill:"#78716c"}} unit="%" domain={[0,100]} />
                  <YAxis type="category" dataKey="bomba" tick={{fontSize:10, fill:"#78716c"}} width={100} />
                  <Tooltip contentStyle={{background:"#ffffff", border:"1px solid #e7e5e4", fontSize:12}} />
                  <Legend wrapperStyle={{fontSize:10}} />
                  <Bar dataKey="Disp. Mecánica" stackId="w" fill={COLORS.green} maxBarSize={22} />
                  <Bar dataKey="Paradas Operación" stackId="w" fill={COLORS.violet} maxBarSize={22} />
                  <Bar dataKey="Paradas Mtto Prog." stackId="w" fill={COLORS.amber} maxBarSize={22} />
                  <Bar dataKey="Paradas Falla" stackId="w" fill={COLORS.red} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </ChartPanel>
          </div>
        )}

        {/* ===================== WO (SAP) — informativo ===================== */}
        {tab === "wo" && (
          <div className="space-y-6">
            {ordenesWO.length === 0 ? (
              <ChartPanel title="Sin datos de WO cargados" noTools>
                <p className="text-sm text-stone-500">Pega tu WO ABRIL-26 en la pestaña <b>Cargar Datos</b>.</p>
              </ChartPanel>
            ) : (
              <>
                <div className="grid md:grid-cols-2 gap-4">
                  <ChartPanel title="Órdenes por Estado de Ejecución">
                    <ResponsiveContainer width="100%" height={220}>
                      <PieChart>
                        <Pie data={woPorEstado} dataKey="value" nameKey="name" innerRadius={40} outerRadius={80} paddingAngle={2}>
                          {woPorEstado.map((d,i)=><Cell key={i} fill={PIE_COLORS[i%PIE_COLORS.length]} />)}
                        </Pie>
                        <Tooltip contentStyle={{background:"#ffffff", border:"1px solid #e7e5e4", fontSize:12}} />
                        <Legend wrapperStyle={{fontSize:10}} />
                      </PieChart>
                    </ResponsiveContainer>
                  </ChartPanel>
                  <ChartPanel title="Órdenes por Semana">
                    <ResponsiveContainer width="100%" height={220}>
                      <BarChart data={woPorSemana}>
                        <CartesianGrid stroke={COLORS.grid} vertical={false} />
                        <XAxis dataKey="name" tick={{fontSize:10, fill:"#78716c"}} />
                        <YAxis tick={{fontSize:10, fill:"#78716c"}} />
                        <Tooltip contentStyle={{background:"#ffffff", border:"1px solid #e7e5e4", fontSize:12}} />
                        <Bar dataKey="value" fill={COLORS.cyan} radius={[4,4,0,0]} maxBarSize={34} />
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartPanel>
                </div>
                <ChartPanel title={`Tabla de Órdenes (${woFiltered.length} de ${ordenesWO.length})`} noTools>
                  <input type="text" placeholder="Buscar por orden, responsable o texto..." value={woSearch} onChange={e=>setWoSearch(e.target.value)} className="w-full bg-stone-50 border border-stone-300 rounded px-3 py-2 text-xs mb-3" />
                  <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                    <table className="w-full text-xs">
                      <thead className="sticky top-0 bg-stone-100"><tr className="text-stone-500 uppercase text-[10px] border-b border-stone-200">
                        <th className="text-left py-2 px-2">Orden</th><th className="text-left py-2 px-2">Responsable</th><th className="text-left py-2 px-2">Clase</th><th className="text-left py-2 px-2">Semana</th><th className="text-left py-2 px-2">Ejecución</th><th className="text-left py-2 px-2">Texto</th>
                      </tr></thead>
                      <tbody>
                        {woFiltered.slice(0,200).map(o => (
                          <tr key={o.id} className="border-b border-stone-100 hover:bg-stone-50">
                            <td className="p-1.5 font-mono">{o.orden}</td><td className="p-1.5">{o.responsable}</td><td className="p-1.5 font-mono">{o.claseOrden}</td>
                            <td className="p-1.5 font-mono">{o.semana}</td><td className="p-1.5">{o.ejecucion}</td><td className="p-1.5">{o.texto}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </ChartPanel>
              </>
            )}
          </div>
        )}

      </div>
    </div>
  );
}

// Crisp Sketch Charts · 只读组件版
const SVG_NS = "http://www.w3.org/2000/svg";
let chartUidCounter = 0;

function nextUid() {
  chartUidCounter += 1;
  return "cs" + Date.now().toString(36) + "_" + chartUidCounter;
}

function svgEl(tag, attrs, parent) {
  const el = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) el.setAttribute(k, String(v));
    }
  }
  if (parent) parent.appendChild(el);
  return el;
}

function splitKeyValue(line) {
  const idxEn = line.indexOf(":");
  const idxCn = line.indexOf("：");
  let idx = -1;
  if (idxEn >= 0 && idxCn >= 0) idx = Math.min(idxEn, idxCn);
  else idx = Math.max(idxEn, idxCn);
  if (idx <= 0) return null;
  return [line.slice(0, idx).trim(), line.slice(idx + 1).trim()];
}

function isHexColor(token) {
  return typeof token === "string" && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(token.trim());
}

function expandHexColor(hex) {
  const s = String(hex || "").trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  if (/^#[0-9a-f]{3}$/.test(s)) return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  return "";
}

function normalizeColor(token, fallbackIdx, allowEmpty) {
  const palette = ["blue", "mint", "coral", "lilac", "wheat"];
  if (!token) return palette[fallbackIdx % palette.length];
  const raw = String(token).trim();
  if (isHexColor(raw)) return expandHexColor(raw);
  const t = raw.toLowerCase();
  if (t === "default") return palette[fallbackIdx % palette.length] || "blue";
  if (["blue", "蓝", "钢蓝", "雾蓝"].includes(t)) return "blue";
  if (["mint", "green", "绿", "松绿", "薄荷"].includes(t)) return "mint";
  if (["coral", "red", "红", "珊瑚"].includes(t)) return "coral";
  if (["lilac", "purple", "紫", "藤紫"].includes(t)) return "lilac";
  if (["wheat", "amber", "yellow", "黄", "麦黄"].includes(t)) return "wheat";
  if (allowEmpty && ["empty", "gray", "grey", "空", "灰", "留白"].includes(t)) return "empty";
  return null;
}

function colorTokenToCss(name) {
  if (isHexColor(name)) return expandHexColor(name);
  switch (name) {
    case "coral": return "var(--cs-coral, #c46e66)";
    case "mint":  return "var(--cs-mint, #428270)";
    case "lilac": return "var(--cs-lilac, #7268a8)";
    case "wheat":
    case "amber": return "var(--cs-amber, #b38336)";
    case "empty":
    case "gray":  return "var(--text-faint, #94a3b8)";
    default:      return "var(--interactive-accent, #527eae)";
  }
}

const TIMELINE_ICONS = [
  { id: "done",   label: "完成",   color: "mint",  svg: `<circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.9"/><path d="M8.5 12.3l2.4 2.4 4.8-5.1" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>` },
  { id: "active", label: "进行",   color: "blue",  svg: `<circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.85"/><path d="M12 7.5v4.8l3.2 1.8" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` },
  { id: "coral",  label: "重点",   color: "coral", svg: `<path d="M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5v16l-6-3.6-6 3.6v-16z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>` },
  { id: "next",   label: "计划",   color: "gray",  svg: `<circle cx="12" cy="12" r="8.5" fill="currentColor" fill-opacity="0.10" stroke="currentColor" stroke-width="1.8" stroke-dasharray="3.5 3"/><circle cx="12" cy="12" r="2.3" fill="currentColor"/>` },
  { id: "idea",   label: "灵感",   color: "wheat", svg: `<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.7.5 1.1 1.2 1.2 2.1h4.6c.1-.9.5-1.6 1.2-2.1A6 6 0 0 0 12 3z" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/>` },
  { id: "rocket", label: "发布",   color: "blue",  svg: `<path d="M19.5 4.5c-4.8.4-8.5 2.5-11 6.2l3.8 3.8c3.7-2.5 5.8-6.2 6.2-11z" fill="currentColor" fill-opacity="0.17" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round"/><path d="M8.5 10.7L5 11.5l2.2 2.2M13.3 15.5l-.8 3.5-2.2-2.2M14.5 9.5h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>` },
  { id: "book",   label: "阅读",   color: "mint",  svg: `<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v17H6.5A2.5 2.5 0 0 0 4 21.5v-16zm16 0A2.5 2.5 0 0 0 17.5 3H12v17h5.5a2.5 2.5 0 0 1 2.5 1.5v-16z" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>` },
  { id: "code",   label: "代码",   color: "lilac", svg: `<rect x="3.5" y="4.5" width="17" height="15" rx="3" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.65"/><path d="M9 9.5L6.5 12 9 14.5M15 9.5l2.5 2.5-2.5 2.5M12.8 8.8l-1.6 6.4" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/>` },
  { id: "star",   label: "星标",   color: "wheat", svg: `<path d="M12 3.5l2.6 5.4 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.7l6-.8z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>` },
  { id: "warn",   label: "警告",   color: "coral", svg: `<path d="M12 3.8L20.8 19.5H3.2L12 3.8z" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round"/><path d="M12 9.5v4.3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="16.7" r="1.05" fill="currentColor"/>` },
  { id: "lock",   label: "锁定",   color: "lilac", svg: `<rect x="5" y="11" width="14" height="9.5" rx="2.5" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.85"/><path d="M8.5 11V7.8a3.5 3.5 0 0 1 7 0V11" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>` },
  { id: "heart",  label: "喜爱",   color: "coral", svg: `<path d="M12 20s-7.5-4.7-7.5-10.2A4.5 4.5 0 0 1 12 6.6a4.5 4.5 0 0 1 7.5 3.2C19.5 15.3 12 20 12 20z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round"/>` },
  { id: "clock",  label: "定时",   color: "blue",  svg: `<circle cx="12" cy="13" r="7.5" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.85"/><path d="M9.5 3h5M12 9.5V13l2.4 1.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>` },
  { id: "flag",   label: "里程碑", color: "mint",  svg: `<path d="M6 20V4.5h11.5L15 9.2l2.5 4.8H6" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/>` },
  { id: "link",   label: "连接",   color: "blue",  svg: `<path d="M10 14a4 4 0 0 0 5.7 0l2.8-2.8a4 4 0 0 0-5.7-5.7l-1.5 1.5M14 10a4 4 0 0 0-5.7 0l-2.8 2.8a4 4 0 0 0 5.7 5.7l1.5-1.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>` },
  { id: "pause",  label: "暂停",   color: "gray",  svg: `<circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.85"/><path d="M9.8 8.8v6.4M14.2 8.8v6.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>` }
];
const TIMELINE_ICON_MAP = Object.fromEntries(TIMELINE_ICONS.map((ic) => [ic.id, ic]));

function buildTimelineIconSvg(iconId) {
  const ic = TIMELINE_ICON_MAP[iconId] || TIMELINE_ICON_MAP.active;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none">${ic.svg}</svg>`;
}

function parseNumericValue(raw) {
  const cleaned = String(raw).replace(/,/g, "");
  const m = cleaned.match(/-?\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : NaN;
}

function estimateTextWidth(str, fontSize) {
  let w = 0;
  for (const ch of String(str)) {
    w += /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(ch)
      ? fontSize * 1.02
      : fontSize * 0.6;
  }
  return w;
}

function addWobbleFilter(defs, id, scale, seed) {
  const f = svgEl(
    "filter",
    { id, x: "-8%", y: "-8%", width: "116%", height: "116%" },
    defs
  );
  svgEl(
    "feTurbulence",
    { type: "fractalNoise", baseFrequency: "0.036", numOctaves: "2", seed: String(seed || 7), result: "noise" },
    f
  );
  svgEl(
    "feDisplacementMap",
    { in: "SourceGraphic", in2: "noise", scale: String(scale || 1.8), xChannelSelector: "R", yChannelSelector: "G" },
    f
  );
}

function addDotsPattern(defs, id) {
  const pat = svgEl("pattern", { id, width: "18", height: "18", patternUnits: "userSpaceOnUse" }, defs);
  svgEl("circle", { class: "sk-dot", cx: "2", cy: "2", r: "0.9" }, pat);
}
function renderSketchBar(source, container) {
  const lines = source
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#") && !l.startsWith("//"));

  let title = "";
  let subtitle = "";
  let prefix = "";
  let unit = "";
  const items = [];
  const defaultColors = ["coral", "blue", "mint", "lilac", "wheat"];

  for (const line of lines) {
    const kv = splitKeyValue(line);
    if (!kv) continue;
    const [key, val] = kv;
    const lower = key.toLowerCase();

    if (lower === "title" || key === "标题") { title = val; continue; }
    if (lower === "subtitle" || lower === "sub" || key === "副标题") { subtitle = val; continue; }
    if (lower === "prefix" || key === "前缀") { prefix = val; continue; }
    if (lower === "unit" || lower === "suffix" || key === "单位") { unit = val; continue; }

    let valPart = val;
    let note = "";
    let highlight = false;
    const starIdx = val.indexOf("*");
    if (starIdx >= 0) {
      highlight = true;
      valPart = val.slice(0, starIdx).trim();
      note = val.slice(starIdx + 1).trim();
    }
    const tokens = valPart.split(/\s+/).filter(Boolean);
    const num = parseNumericValue(tokens[0]);
    if (Number.isNaN(num)) continue;
    const parsedColor = normalizeColor(tokens[1], items.length, false);
    const color = parsedColor || (highlight ? "coral" : defaultColors[items.length % defaultColors.length]);
    items.push({ label: key, value: Math.max(0, num), display: tokens[0], color, highlight, note });
  }

  if (items.length === 0) {
    container.createDiv({ cls: "cs-chart-error", text: "sketch-bar 格式示例：提升定价: +11.1% coral * 拉新的 3.4 倍" });
    return;
  }

  const uid = nextUid();
  const wrapper = container.createDiv({ cls: "sketch-inkplot" });
  if (title || subtitle) {
    const head = wrapper.createDiv({ cls: "sketch-inkplot-head" });
    head.createSpan({ cls: "sketch-inkplot-title", text: title });
    if (subtitle) head.createSpan({ cls: "sketch-inkplot-sub", text: subtitle });
  }

  const W = 540, H = 184, axisX = 44, axisY = 176;
  const maxV = Math.max(...items.map((it) => it.value), 1);
  const maxBarH = 124;
  const plotLeft = 60, plotRight = 496;
  const slotW = (plotRight - plotLeft) / items.length;
  const barW = Math.min(50, Math.max(24, slotW * 0.54));

  const plot = wrapper.createDiv({cls:"kb-plot"});
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}` }, plot);
  // HTML captions can wrap at the actual column width without shrinking the type.
  const labels = plot.createDiv({cls:"kb-labels"});
  labels.style.marginInline = `${100*plotLeft/W}% ${100*(W-plotRight)/W}%`;
  const defs = svgEl("defs", null, svg);
  const filterId = `cs-barf-${uid}`, dotsId = `cs-bard-${uid}`, hatchId = `cs-barh-${uid}`;
  addWobbleFilter(defs, filterId, 1.65, 11);
  addDotsPattern(defs, dotsId);

  const hatch = svgEl("pattern", { id: hatchId, width: "7", height: "7", patternUnits: "userSpaceOnUse", patternTransform: "rotate(42)" }, defs);
  svgEl("line", { x1: "0", y1: "0", x2: "0", y2: "7", stroke: "var(--cs-inkplot-curve, #2d5a4e)", "stroke-opacity": "0.14", "stroke-width": "1.2" }, hatch);

  const safeGradKey = (c) => String(c || "blue").replace(/[^a-z0-9]/gi, "h");
  const colorsUsed = Array.from(new Set(["coral", "blue", "mint", "lilac", "wheat", ...items.map((it) => it.color)]));
  colorsUsed.forEach((c) => {
    const g = svgEl("linearGradient", { id: `cs-bw-${safeGradKey(c)}-${uid}`, x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    svgEl("stop", { offset: "0%", style: `stop-color:${colorTokenToCss(c)};stop-opacity:0.32` }, g);
    svgEl("stop", { offset: "100%", style: `stop-color:${colorTokenToCss(c)};stop-opacity:0.09` }, g);
  });

  svgEl("rect", { x: "38", y: "14", width: "474", height: "164", rx: "6", fill: `url(#${dotsId})`, opacity: "0.72" }, svg);

  const axisG = svgEl("g", { filter: `url(#${filterId})`, class: "sk-axis", "stroke-width": "1.4", fill: "none", "stroke-linecap": "round" }, svg);
  svgEl("path", { d: `M${axisX} ${axisY} L${axisX} 20 M${axisX - 4} 26 L${axisX} 19 L${axisX + 4} 26` }, axisG);
  svgEl("path", { d: `M${axisX} ${axisY} L504 ${axisY} M498 ${axisY - 4} L505 ${axisY} L498 ${axisY + 4}` }, axisG);

  const barCoords = items.map((it, idx) => {
    const cx = plotLeft + slotW * (idx + 0.5);
    const h = (it.value / maxV) * maxBarH;
    const x = cx - barW / 2;
    const y = axisY - h;
    return { ...it, cx, x, y, h };
  });

  barCoords.forEach((b) => {
    const colG = svgEl("g", { class: "kb-col" }, svg);
    const barG = svgEl("g", { class: "kb-bar", filter: `url(#${filterId})` }, colG);
    const strokeCss = colorTokenToCss(b.color);
    svgEl("rect", { x: b.x.toFixed(1), y: b.y.toFixed(1), width: barW.toFixed(1), height: b.h.toFixed(1), rx: "5", fill: `url(#cs-bw-${safeGradKey(b.color)}-${uid})` }, barG);
    if (b.highlight) {
      svgEl("rect", { x: b.x.toFixed(1), y: b.y.toFixed(1), width: barW.toFixed(1), height: b.h.toFixed(1), rx: "5", fill: `url(#${hatchId})` }, barG);
    }
    const r = Math.min(4, b.h);
    const pathD = `M${b.x.toFixed(1)} ${axisY} L${b.x.toFixed(1)} ${(b.y + r).toFixed(1)} Q${b.x.toFixed(1)} ${b.y.toFixed(1)} ${(b.x + r).toFixed(1)} ${b.y.toFixed(1)} L${(b.x + barW - r).toFixed(1)} ${b.y.toFixed(1)} Q${(b.x + barW).toFixed(1)} ${b.y.toFixed(1)} ${(b.x + barW).toFixed(1)} ${(b.y + r).toFixed(1)} L${(b.x + barW).toFixed(1)} ${axisY}`;
    svgEl("path", { d: pathD, fill: "none", stroke: strokeCss, "stroke-width": b.highlight ? "2" : "1.85" }, barG);

    const valStr = `${prefix}${b.display}${unit && !b.display.endsWith(unit) ? unit : ""}`;
    const vTxt = svgEl("text", { class: "kb-val", x: b.cx.toFixed(1), y: (b.y - 8).toFixed(1), "text-anchor": "middle", "font-size": b.highlight ? "11.5" : "11", "font-weight": b.highlight ? "700" : "640", fill: strokeCss }, colG);
    vTxt.textContent = valStr;

    labels.createSpan({cls:b.highlight ? "sk-label-hi" : "sk-label",text:b.label});
  });

  // 批注弯箭头
  barCoords.forEach((b) => {
    if (!b.highlight || !b.note) return;
    const accG = svgEl("g", { filter: `url(#${filterId})`, class: "sk-accent", fill: "none", "stroke-linecap": "round" }, svg);
    const boxW = Math.min(220, Math.max(92, Math.ceil(estimateTextWidth(b.note, 11.5) + 22)));
    const boxH = 24;
    const placeRight = b.cx < 270;
    let boxX = placeRight ? b.x + barW + 56 : b.x - boxW - 56;
    boxX = Math.max(54, Math.min(502 - boxW, boxX));
    const boxY = Math.max(18, Math.min(72, b.y - 26));

    if (placeRight) {
      const sx = boxX - 6, sy = boxY + boxH / 2, ex = b.x + barW + 8, ey = b.y + 4;
      svgEl("path", { d: `M${sx.toFixed(1)} ${sy.toFixed(1)} Q${((sx + ex) / 2).toFixed(1)} ${(Math.min(sy, ey) - 10).toFixed(1)}, ${ex.toFixed(1)} ${ey.toFixed(1)}`, "stroke-width": "1.4" }, accG);
      svgEl("path", { d: `M${(ex + 6).toFixed(1)} ${(ey + 1).toFixed(1)} L${(ex - 1).toFixed(1)} ${(ey + 1).toFixed(1)} L${(ex + 2).toFixed(1)} ${(ey - 6).toFixed(1)}`, "stroke-width": "1.4", "stroke-linejoin": "round" }, accG);
    } else {
      const sx = boxX + boxW + 6, sy = boxY + boxH / 2, ex = b.x - 8, ey = b.y + 4;
      svgEl("path", { d: `M${sx.toFixed(1)} ${sy.toFixed(1)} Q${((sx + ex) / 2).toFixed(1)} ${(Math.min(sy, ey) - 10).toFixed(1)}, ${ex.toFixed(1)} ${ey.toFixed(1)}`, "stroke-width": "1.4" }, accG);
      svgEl("path", { d: `M${(ex - 6).toFixed(1)} ${(ey + 1).toFixed(1)} L${(ex + 1).toFixed(1)} ${(ey + 1).toFixed(1)} L${(ex - 2).toFixed(1)} ${(ey - 6).toFixed(1)}`, "stroke-width": "1.4", "stroke-linejoin": "round" }, accG);
    }
    svgEl("rect", { class: "sk-callout-box", x: boxX.toFixed(1), y: boxY.toFixed(1), width: boxW, height: boxH, rx: "6", "stroke-width": "1" }, svg);
    const txt = svgEl("text", { class: "sk-callout-text", x: (boxX + boxW / 2).toFixed(1), y: (boxY + 16).toFixed(1), "text-anchor": "middle", "font-size": "11.5" }, svg);
    txt.textContent = b.note;
  });
}
function parseTimelineHeadToken(raw) {
  const toks = String(raw || "").trim().split(/\s+/).filter(Boolean);
  const idRaw = (toks[0] || "done").toLowerCase();
  const icon = TIMELINE_ICON_MAP[idRaw] ? idRaw : "done";
  const color = toks[1] ? (normalizeColor(toks[1], 0, false) || "") : "";
  return { icon, color };
}

function renderTimeline(source, container) {
  const lines = source.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  const steps = [];
  for (const line of lines) {
    const clean = line.replace(/^[-*+]\s+/, "");
    const parts = clean.split("|").map((s) => s.trim());
    if (parts.length >= 3) {
      const { icon, color } = parseTimelineHeadToken(parts[0]);
      steps.push({ status: icon, color, time: parts[1], body: parts.slice(2).join(" | ") });
    } else if (parts.length === 2) {
      steps.push({ status: "done", color: "", time: parts[0], body: parts[1] });
    } else if (clean) {
      steps.push({ status: "active", color: "", time: `阶段 ${steps.length + 1}`, body: clean });
    }
  }
  if (steps.length === 0) {
    container.createDiv({ cls: "cs-chart-error", text: "sketch-timeline 示例：rocket | v1.0 | 正式上线发布" });
    return;
  }
  const wrap = container.createDiv({ cls: "sketch-timeline" });
  steps.forEach((s) => {
    const ic = TIMELINE_ICON_MAP[s.status] || TIMELINE_ICON_MAP.active;
    const item = wrap.createDiv({ cls: `sketch-step has-custom-icon is-${ic.id}` });
    const stepColorCss = s.color ? colorTokenToCss(s.color) : colorTokenToCss(ic.color);
    item.style.setProperty("--step-color", stepColorCss);
    const iconEl = item.createSpan({ cls: "sketch-step-icon" });
    iconEl.innerHTML = buildTimelineIconSvg(ic.id);
    if (s.time) item.createDiv({ cls: "sketch-step-time", text: s.time });
    if (s.body) item.createDiv({ text: s.body });
  });
}
const el=id=>document.getElementById(id)
Object.assign(HTMLElement.prototype,{
  createEl(name,opt={}){const n=document.createElement(name);n.className=typeof opt==='string'?opt:opt.cls||'';if(opt.text!=null)n.textContent=opt.text;for(const [k,v] of Object.entries(opt.attr||{}))n.setAttribute(k,v);this.append(n);return n},
  setText(text){this.textContent=text},appendText(text){this.append(text)},addClass(...names){this.classList.add(...names)},
  createSpan(opt){return this.createEl('span',opt)},createDiv(opt){return this.createEl('div',opt)},empty(){this.replaceChildren()}
})

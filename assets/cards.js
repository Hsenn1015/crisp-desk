// Adapted from Crisp Sketch Charts 4.10.1. No vault or network access.
function applyCustomColor(el, color) {
  if (!el || !isHexColor(color)) return false;
  const hex = expandHexColor(color);
  el.classList.add("has-custom-color");
  el.style.setProperty("--cs-custom-color", hex);
  return true;
}

function renderTicket(source, container) {
  const lines = source
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#") && !l.startsWith("//"));

  let style = "poster"; // poster(文创画报) | pass(艺术展登机牌) | cinema(影院胶片) | receipt(书店小票)
  let tag = "READING PASS · 书影票根";
  let date = "";
  let title = "";
  let desc = "";
  let image = "";
  let meta = [];
  let no = "";
  let stamp = "";
  let color = "blue";

  for (const line of lines) {
    const kv = splitKeyValue(line);
    if (!kv) {
      if (!title) title = line;
      else desc = desc ? `${desc} ${line}` : line;
      continue;
    }
    const [key, val] = kv;
    const lower = key.toLowerCase();
    if (lower === "style" || key === "风格" || key === "样式") {
      const s = val.toLowerCase();
      if (["poster", "pass", "cinema", "receipt"].includes(s)) style = s;
      continue;
    }
    if (lower === "image" || lower === "img" || lower === "cover" || key === "图片" || key === "封面") {
      image = val.replace(/^!?\[\[|\]\]$/g, "").trim();
      continue;
    }
    if (lower === "tag" || key === "标签" || key === "类型") { tag = val; continue; }
    if (lower === "date" || key === "日期") { date = val; continue; }
    if (lower === "title" || key === "标题") { title = val; continue; }
    if (lower === "desc" || lower === "note" || lower === "summary" || key === "摘要" || key === "内容") { desc = val; continue; }
    if (lower === "no" || lower === "id" || key === "编号") { no = val; continue; }
    if (lower === "stamp" || key === "印章") { stamp = val; continue; }
    if (lower === "color" || key === "颜色") { color = normalizeColor(val, 0, false) || "blue"; continue; }
    if (lower === "meta" || key === "信息") {
      val.split("|").map((s) => s.trim()).filter(Boolean).forEach((seg) => {
        const pair = splitKeyValue(seg);
        if (pair) meta.push({ k: pair[0], v: pair[1] });
        else meta.push({ k: "", v: seg });
      });
      continue;
    }
    meta.push({ k: key, v: val });
  }

  if (!title && !desc) {
    container.createDiv({ cls: "cs-chart-error", text: "sketch-ticket 格式示例：title: 《思考，快与慢》" });
    return;
  }

  const numOnly = no.replace(/^NO\.?\s*/i, "").trim() || no;
  const mkBarcode = (parent, count) => {
    const bc = parent.createDiv({ cls: "sketch-ticket-barcode" });
    const pattern = [2, 1, 1, 3, 1, 2, 1, 1, 2, 3, 1, 1, 2, 1, 2, 1, 3, 1, 1, 2, 1, 2];
    pattern.slice(0, count || 18).forEach((w) => {
      const bar = document.createElement("i");
      bar.style.width = `${w}px`;
      bc.appendChild(bar);
    });
    return bc;
  };

  // ---------- 风格 4：TK7 书店锯齿小票（receipt） ----------
  if (style === "receipt") {
    const wrap = container.createDiv({ cls: `sketch-ticket is-st-receipt${isHexColor(color) ? "" : ` is-${color}`}` });
    if (isHexColor(color)) applyCustomColor(wrap, color);
    wrap.createDiv({ cls: "tk-rec-zig-t" });
    const body = wrap.createDiv({ cls: "tk-rec-body" });

    const hd = body.createDiv({ cls: "tk-rec-head" });
    hd.createDiv({ cls: "tk-rec-tag", text: tag || "CRISP SKETCH ARCHIVE" });
    if (title) hd.createDiv({ cls: "tk-rec-title", text: title });

    if (desc) body.createDiv({ cls: "tk-rec-desc", text: desc });

    const kvList = body.createDiv({ cls: "tk-rec-rows" });
    const addRow = (k, v, cls) => {
      if (!v) return;
      const r = kvList.createDiv({ cls: "tk-rec-row" });
      r.createSpan({ cls: "tk-rec-k", text: k });
      r.createSpan({ cls: "tk-rec-dots" });
      r.createSpan({ cls: `tk-rec-v${cls ? " " + cls : ""}`, text: v });
    };
    meta.forEach((m, i) => {
      const isStar = /^[★☆\s]+$/.test(m.v);
      const fallbackKey = isStar ? "RATING" : i === 0 ? "AUTHOR" : i === 1 ? "STATUS" : "NOTE";
      addRow(m.k || fallbackKey, m.v, isStar ? "tk-stars" : i === 1 ? "is-accent" : "");
    });
    if (stamp) addRow("STAMP", stamp, "is-accent");
    addRow("SERIAL", [no, date].filter(Boolean).join(" · "), "");

    const ft = body.createDiv({ cls: "tk-rec-foot" });
    mkBarcode(ft, 20);
    ft.createDiv({ cls: "tk-rec-thanks", text: "THANK YOU FOR READING ★" });

    wrap.createDiv({ cls: "tk-rec-zig-b" });
    return;
  }

  // ---------- 风格 3：TK5 影院烫金胶片票（cinema） ----------
  if (style === "cinema") {
    const card = container.createDiv({ cls: `sketch-ticket is-st-cinema${isHexColor(color) ? "" : ` is-${color}`}` });
    if (isHexColor(color)) applyCustomColor(card, color);

    const sp = card.createDiv({ cls: "tk-cin-sprocket" });
    for (let i = 0; i < 6; i++) sp.appendChild(document.createElement("i"));

    const main = card.createDiv({ cls: "tk-cin-main" });
    const top = main.createDiv({ cls: "tk-cin-top" });
    top.createSpan({ cls: "tk-cin-tag", text: `★ ${tag}` });
    if (date) top.createSpan({ cls: "tk-cin-date", text: date });

    const mid = main.createDiv();
    if (title) mid.createDiv({ cls: "tk-cin-title", text: title });
    if (desc) mid.createDiv({ cls: "tk-cin-desc", text: desc });

    if (meta.length > 0) {
      const mRow = main.createDiv({ cls: "tk-cin-meta" });
      const leftText = meta.filter((m) => !/^[★☆\s]+$/.test(m.v)).map((m) => (m.k ? `${m.k}·${m.v}` : m.v)).join(" · ");
      const stars = meta.find((m) => /^[★☆\s]+$/.test(m.v));
      if (leftText) mRow.createSpan({ text: leftText });
      if (stars) mRow.createSpan({ cls: "tk-stars", text: stars.v });
    }

    const stub = card.createDiv({ cls: "tk-cin-stub" });
    stub.createSpan({ cls: "tk-cin-pre", text: "PREMIERE" });
    const cMid = stub.createDiv({ cls: "tk-cin-mid" });
    cMid.createDiv({ cls: "tk-cin-num", text: numOnly });
    if (stamp) cMid.createSpan({ cls: "tk-cin-stamp", text: stamp });
    mkBarcode(stub, 14);
    return;
  }

  // ---------- 风格 2：TK2 艺术展登机牌（pass） ----------
  if (style === "pass") {
    const card = container.createDiv({ cls: `sketch-ticket is-st-pass${isHexColor(color) ? "" : ` is-${color}`}` });
    if (isHexColor(color)) applyCustomColor(card, color);

    const main = card.createDiv({ cls: "tk-pass-main" });
    const head = main.createDiv({ cls: "tk-pass-head" });
    head.createSpan({ cls: "tk-pass-tag", text: tag });
    if (date) head.createSpan({ cls: "tk-pass-date", text: date });

    const body = main.createDiv({ cls: "tk-pass-body" });
    const txtBox = body.createDiv();
    if (title) txtBox.createDiv({ cls: "tk-pass-title", text: title });
    if (desc) txtBox.createDiv({ cls: "tk-pass-desc", text: desc });

    if (meta.length > 0) {
      const mGrid = body.createDiv({ cls: "tk-pass-meta" });
      const defaultKeys = ["AUTHOR", "STATUS", "RATING", "NOTE"];
      meta.slice(0, 4).forEach((m, i) => {
        const cell = mGrid.createDiv({ cls: "tk-pass-cell" });
        cell.createDiv({ cls: "tk-pass-mk", text: m.k || defaultKeys[i] || "INFO" });
        const isStar = /^[★☆\s]+$/.test(m.v);
        cell.createDiv({ cls: `tk-pass-mv${isStar ? " tk-stars" : ""}`, text: m.v });
      });
    }

    const stub = card.createDiv({ cls: "tk-pass-stub" });
    stub.createDiv({ cls: "tk-pass-cut-t" });
    stub.createDiv({ cls: "tk-pass-cut-b" });
    stub.createDiv({ cls: "tk-pass-shead", text: "ADMIT ONE" });
    const sm = stub.createDiv({ cls: "tk-pass-smid" });
    sm.createDiv({ cls: "tk-pass-slbl", text: "SERIAL NO." });
    sm.createDiv({ cls: "tk-pass-snum", text: numOnly });
    if (stamp) sm.createSpan({ cls: "tk-pass-sstamp", text: stamp });
    mkBarcode(stub, 16);
    return;
  }

  // ---------- 风格 1（默认）：TK1 文创画报纸质票根（poster · 支持封面图或淡彩插画 + 竖排大号序号） ----------
  const card = container.createDiv({ cls: `sketch-ticket is-st-poster${isHexColor(color) ? "" : ` is-${color}`}` });
  if (isHexColor(color)) applyCustomColor(card, color);

  const main = card.createDiv({ cls: "sketch-ticket-main" });
  main.createDiv({ cls: "sketch-ticket-notch-l" });

  const art = main.createDiv({ cls: "tk-poster-art" });
  const resolvedCover = image ? deskImage(image) : "";
  if (resolvedCover) {
    const imgEl = art.createEl("img", { cls: "tk-poster-img", attr: { src: resolvedCover, alt: title || "" } });
    imgEl.draggable = false;
  } else {
    art.innerHTML = `<svg class="tk-poster-svg" viewBox="0 0 380 72" preserveAspectRatio="none" aria-hidden="true"><path d="M0 54 Q72 26 148 44 T302 30 T380 42 L380 72 L0 72 Z" fill="currentColor" fill-opacity="0.16"/><path d="M0 63 Q110 42 224 56 T380 46 L380 72 L0 72 Z" fill="#428270" fill-opacity="0.14"/><circle cx="324" cy="24" r="14" fill="#d99a7e" fill-opacity="0.48"/><path d="M54 24 Q64 16 76 24 Q86 18 94 25" stroke="#ffffff" stroke-width="2" stroke-opacity="0.72" fill="none" stroke-linecap="round"/></svg>`;
  }
  art.createSpan({ cls: "tk-poster-tag", text: tag });
  if (date) art.createSpan({ cls: "tk-poster-date", text: date });

  const body = main.createDiv({ cls: "tk-poster-body" });
  const textGrp = body.createDiv();
  if (title) textGrp.createDiv({ cls: "sketch-ticket-title", text: title });
  if (desc) textGrp.createDiv({ cls: "sketch-ticket-desc", text: desc });

  if (meta.length > 0) {
    const mRow = body.createDiv({ cls: "sketch-ticket-meta" });
    const normalMeta = meta.filter((m) => !/^[★☆\s]+$/.test(m.v));
    const starMeta = meta.find((m) => /^[★☆\s]+$/.test(m.v));
    const leftBox = mRow.createDiv({ cls: "tk-meta-left" });
    normalMeta.forEach((m) => {
      const span = leftBox.createSpan();
      if (m.k) span.appendText(`${m.k}：`);
      span.createEl("strong", { text: m.v });
    });
    if (starMeta) mRow.createSpan({ cls: "tk-stars", text: starMeta.v });
  }

  const stub = card.createDiv({ cls: "sketch-ticket-stub" });
  stub.createSpan({ cls: "sketch-ticket-eyelet" });

  const stubTop = stub.createDiv({ cls: "tk-poster-stop" });
  stubTop.createDiv({ cls: "tk-poster-bignum", text: numOnly });
  const stubSide = stubTop.createDiv({ cls: "tk-poster-sside" });
  if (stamp) {
    const seal = stubSide.createDiv({ cls: "sketch-ticket-seal" });
    seal.createSpan({ text: stamp });
  }
  if (date) stubSide.createDiv({ cls: "sketch-ticket-stub-date", text: date });
  const ornament = stubSide.createDiv({ cls: "sketch-ticket-ornament" });
  ornament.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="7.5" stroke="currentColor" stroke-width="1.1" stroke-opacity="0.45"/><path d="M12 2.5L13.7 10.3L21.5 12L13.7 13.7L12 21.5L10.3 13.7L2.5 12L10.3 10.3Z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round"/></svg>`;

  mkBarcode(stub, 18);
}

function renderBoard(source, container) {
  const lines = source
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#") && !l.startsWith("//"));

  let cols = 3;
  let boardTitle = "";
  const notes = [];
  const palette = ["wheat", "mint", "lilac", "blue", "coral"];

  for (const line of lines) {
    const kv = splitKeyValue(line);
    if (kv && !line.includes("|") && (kv[0].toLowerCase() === "cols" || kv[0] === "列数")) {
      const n = parseInt(kv[1], 10);
      if (!Number.isNaN(n) && n >= 1 && n <= 4) cols = n;
      continue;
    }
    if (kv && !line.includes("|") && (kv[0].toLowerCase() === "title" || kv[0] === "标题")) {
      boardTitle = kv[1];
      continue;
    }

    const clean = line.replace(/^[-*+]\s+/, "");
    if (clean.includes("|")) {
      const segs = clean.split("|").map((s) => s.trim()).filter(Boolean);
      if (segs.length >= 3) {
        const c = normalizeColor(segs[1], notes.length, false) || palette[notes.length % palette.length];
        notes.push({ title: segs[0], color: c, body: segs.slice(2).join(" | ") });
      } else if (segs.length === 2) {
        notes.push({ title: segs[0], color: palette[notes.length % palette.length], body: segs[1] });
      }
    } else if (kv) {
      notes.push({ title: kv[0], color: palette[notes.length % palette.length], body: kv[1] });
    } else {
      notes.push({ title: `✦ 便签 #0${notes.length + 1}`, color: palette[notes.length % palette.length], body: clean });
    }
  }

  if (notes.length === 0) {
    container.createDiv({ cls: "cs-chart-error", text: "sketch-board 示例：- ✦ 灵感 #01 | wheat | 写下你的想法" });
    return;
  }

  const wrap = container.createDiv({ cls: "sketch-board-wrap" });
  if (boardTitle) wrap.createDiv({ cls: "sketch-board-title", text: boardTitle });
  const board = wrap.createDiv({ cls: "sketch-board" });
  board.style.setProperty("--cols", String(Math.min(cols, notes.length)));
  const rots = ["-1.5deg", "1.3deg", "-0.9deg", "1.1deg", "-1.2deg", "0.8deg"];
  const tapeRots = ["2deg", "-2.5deg", "1.5deg", "-1.8deg", "2.2deg", "-1.2deg"];

  notes.forEach((n, idx) => {
    const card = board.createDiv({ cls: `sketch-pin-note${isHexColor(n.color) ? "" : ` c-${n.color}`}` });
    if (isHexColor(n.color)) applyCustomColor(card, n.color);
    card.style.setProperty("--rot", rots[idx % rots.length]);
    card.style.setProperty("--tape-rot", tapeRots[idx % tapeRots.length]);
    if (n.title) card.createDiv({ cls: "sketch-pin-title", text: n.title });
    if (n.body) card.createDiv({ cls: "sketch-pin-body", text: n.body });
  });
}

function renderKeys(source, container) {
  const lines = source
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#") && !l.startsWith("//"));

  let title = "";
  const rows = [];
  const palette = ["blue", "mint", "coral", "lilac", "wheat"];

  for (const line of lines) {
    const kv = splitKeyValue(line);
    if (kv && !line.includes("|") && (kv[0].toLowerCase() === "title" || kv[0] === "标题")) {
      title = kv[1];
      continue;
    }

    const parts = line.split("|").map((s) => s.trim());
    if (parts.length < 2) continue;
    const keys = parts[0].split("+").map((k) => k.trim()).filter(Boolean);
    const desc = parts[1];
    let color = palette[rows.length % palette.length];
    let badge = "";
    if (parts[2]) {
      const maybeColor = normalizeColor(parts[2], rows.length, false);
      if (maybeColor) {
        color = maybeColor;
        badge = parts[3] || "";
      } else {
        badge = parts[2];
      }
    }
    rows.push({ keys, desc, color, badge });
  }

  if (rows.length === 0) {
    container.createDiv({ cls: "cs-chart-error", text: "sketch-keys 示例：⌘ Cmd + P | 打开命令面板 | blue | 常用" });
    return;
  }

  const wrap = container.createDiv({ cls: "sketch-keys" });
  if (title) wrap.createDiv({ cls: "sketch-keys-title", text: title });

  rows.forEach((r) => {
    const row = wrap.createDiv({ cls: "sketch-keys-row" });
    const combo = row.createDiv({ cls: "sketch-keys-combo" });
    const capEls = [];
    r.keys.forEach((k, idx) => {
      if (idx > 0) combo.createSpan({ cls: "sketch-keys-plus", text: "+" });
      const cap = combo.createSpan({ cls: `sketch-cap${idx === 0 ? (isHexColor(r.color) ? "" : ` is-${r.color}`) : ""}`, text: k });
      if (idx === 0 && isHexColor(r.color)) applyCustomColor(cap, r.color);
      capEls.push(cap);
    });
    row.createSpan({ cls: "sketch-keys-desc", text: r.desc });
    if (r.badge) {
      const bEl = row.createSpan({ cls: `sketch-keys-badge${isHexColor(r.color) ? "" : ` is-${r.color}`}`, text: r.badge });
    if (isHexColor(r.color)) applyCustomColor(bEl, r.color);
    }

    // 点击整行时依次真实按压这一组键帽
    row.addEventListener("click", () => {
      capEls.forEach((cap, idx) => {
        setTimeout(() => {
          cap.classList.add("is-down");
          setTimeout(() => cap.classList.remove("is-down"), 140);
        }, idx * 70);
      });
    });
  });
}

function renderVinyl(source, container) {
  const lines = source
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#") && !l.startsWith("//"));

  let side = "SIDE A";
  let cover = "精选收录";
  let ep = "";
  let title = "";
  let status = "";
  let quote = "";
  let meta = "";
  let color = "blue";

  for (const line of lines) {
    const kv = splitKeyValue(line);
    if (!kv) {
      if (!title) title = line;
      else quote = quote ? `${quote} ${line}` : line;
      continue;
    }
    const [key, val] = kv;
    const lower = key.toLowerCase();
    if (lower === "side" || key === "面") { side = val; continue; }
    if (lower === "cover" || key === "封面") { cover = val; continue; }
    if (lower === "ep" || lower === "no" || key === "期号") { ep = val; continue; }
    if (lower === "title" || key === "标题") { title = val; continue; }
    if (lower === "status" || key === "状态") { status = val; continue; }
    if (lower === "quote" || lower === "desc" || key === "金句" || key === "摘要") { quote = val; continue; }
    if (lower === "meta" || key === "信息") { meta = val; continue; }
    if (lower === "color" || key === "颜色") { color = normalizeColor(val, 0, false) || "blue"; continue; }
  }

  if (!title && !quote) {
    container.createDiv({ cls: "cs-chart-error", text: "sketch-vinyl 格式示例：title: 反脆弱与杠铃策略" });
    return;
  }

  const card = container.createDiv({ cls: `sketch-vinyl${isHexColor(color) ? "" : ` is-${color}`}` });
  if (isHexColor(color)) applyCustomColor(card, color);
  const sw = card.createDiv({ cls: "sketch-vinyl-sleeve-wrap" });

  // 真实感实体黑胶唱片（微沟纹 + 扇形反光 + 彩色纸质中标 + 居中轴孔）
  const disc = sw.createDiv({ cls: "sketch-vinyl-disc" });
  const labelRing = disc.createDiv({ cls: "sketch-vinyl-disc-label" });
  labelRing.createSpan({ cls: "sketch-vinyl-disc-hole" });

  // 哑光厚卡纸 LP 专辑封套（左侧压痕书脊 + 细纹光影 + 编辑排版）
  const sleeve = sw.createDiv({ cls: "sketch-vinyl-sleeve" });
  sleeve.createDiv({ cls: "sketch-vinyl-spine" });
  const sleeveTop = sleeve.createDiv({ cls: "sketch-vinyl-sleeve-top" });
  sleeveTop.createSpan({ cls: "sketch-vinyl-side", text: side });
  sleeveTop.createSpan({ cls: "sketch-vinyl-ep", text: ep });
  sleeve.createDiv({ cls: "sketch-vinyl-art" });
  sleeve.createDiv({ cls: "sketch-vinyl-cover", text: cover });

  const info = card.createDiv({ cls: "sketch-vinyl-info" });
  const head = info.createDiv({ cls: "sketch-vinyl-head" });
  if (title) head.createSpan({ cls: "sketch-vinyl-title", text: title });
  if (status) head.createSpan({ cls: "sketch-vinyl-status", text: status });
  if (quote) info.createDiv({ cls: "sketch-vinyl-quote", text: `“${quote.replace(/^[“”""]+|[“”""]+$/g, "")}”` });

  const foot = info.createDiv({ cls: "sketch-vinyl-foot" });
  foot.createSpan({ text: meta });
  const idleHint = matchMedia("(hover:hover) and (pointer:fine)").matches ? "悬停或点击抽出唱片 ↻" : "点击抽出唱片 ↻";
  const hint = foot.createSpan({ cls: "sketch-vinyl-hint", text: idleHint });

  card.setAttribute("aria-pressed", "false");
  card.addEventListener("click", () => {
    const playing = card.classList.toggle("is-playing");
    card.setAttribute("aria-pressed", playing);
    hint.textContent = playing ? "点击收回唱片" : idleHint;
  });
}

function renderEnvelope(source, container) {
  const rawLines = source.split(/\r?\n/);
  const ENV_STYLES = ["wax", "airmail", "kraft", "midnight", "vellum", "japanese", "botanical"];
  let style = "wax"; // wax | airmail | kraft | midnight | vellum | japanese | botanical
  let to = "";
  let from = "";
  let date = "";
  let tag = "PRIVATE ARCHIVE";
  let seal = "启";
  let title = "";
  let color = "coral";
  let openInit = false;
  const bodyLines = [];
  let inBody = false;

  for (const raw of rawLines) {
    const line = raw.trim();
    if (!inBody && (line === "---" || line === "===")) {
      inBody = true;
      continue;
    }
    if (inBody) {
      bodyLines.push(raw.replace(/\s+$/, ""));
      continue;
    }
    if (!line || line.startsWith("#") || line.startsWith("//")) continue;
    const kv = splitKeyValue(line);
    if (!kv) {
      bodyLines.push(line);
      continue;
    }
    const [key, val] = kv;
    const lo = key.toLowerCase();
    if (lo === "style" || key === "风格" || key === "样式") {
      const s = val.toLowerCase();
      if (ENV_STYLES.includes(s)) style = s;
    } else if (lo === "to" || key === "收件人" || key === "致") to = val;
    else if (lo === "from" || key === "寄件人" || key === "落款") from = val;
    else if (lo === "date" || key === "日期") date = val;
    else if (lo === "tag" || key === "标签" || key === "邮戳") tag = val;
    else if (lo === "seal" || key === "火漆" || key === "印字") seal = val.slice(0, 2) || "启";
    else if (lo === "title" || lo === "subject" || key === "主题" || key === "标题") title = val;
    else if (lo === "body" || lo === "content" || lo === "letter" || key === "正文" || key === "信件") bodyLines.push(val);
    else if (lo === "open" || key === "展开") openInit = ["true", "1", "yes", "是"].includes(val.toLowerCase());
    else if (lo === "color" || key === "颜色") color = normalizeColor(val, 2, false) || "coral";
    else bodyLines.push(line);
  }

  const bodyText = bodyLines.join("\n").trim();
  if (!bodyText) {
    container.createDiv({ cls: "cs-chart-error", text: "sketch-envelope 格式示例：to: 2027 年的自己 / --- / 信件正文" });
    return;
  }

  const uid = nextUid();
  const wrap = container.createDiv({
    cls: `sketch-envelope is-st-${style}${isHexColor(color) ? "" : ` is-${color}`}${openInit ? " is-open" : ""}`
  });
  if (isHexColor(color)) applyCustomColor(wrap, color);

  // ---- 1) 信封头部实体舞台（信封背面 + 可展开信纸 + 三角折页 + 火漆/绕绳扣） ----
  const stage = wrap.createDiv({ cls: "cs-env-stage" });

  // 顶部翻开封盖（3D 掀开）
  const flapWrap = stage.createDiv({ cls: "cs-env-flap" });
  const flapSvg = svgEl("svg", { viewBox: "0 0 520 148", preserveAspectRatio: "none", class: "cs-env-flap-svg" }, flapWrap);
  svgEl("path", {
    d: style === "kraft"
      ? "M2 4 Q2 0 12 0 L508 0 Q518 0 518 4 L496 106 Q492 122 474 122 L46 122 Q28 122 24 106 Z"
      : "M2 5 Q2 0 12 0 L508 0 Q518 0 518 5 L260 138 Z",
    class: "cs-env-flap-fill"
  }, flapSvg);
  svgEl("path", {
    d: style === "kraft"
      ? "M26 104 L494 104"
      : "M22 6 L260 128 L498 6",
    fill: "none",
    class: "cs-env-flap-stitch"
  }, flapSvg);

  // 内衬纹理底板（掀开盖子时露出）
  const pocket = stage.createDiv({ cls: "cs-env-pocket" });
  pocket.createDiv({ cls: "cs-env-liner" });

  // 磨砂硫酸纸款：隐约透出信封内部折卡与干花枝剪影
  if (style === "vellum") {
    const ghost = pocket.createDiv({ cls: "cs-env-vellum-ghost" });
    const gCard = ghost.createDiv({ cls: "cs-env-ghost-card" });
    gCard.createDiv({ cls: "cs-env-ghost-line is-w1" });
    gCard.createDiv({ cls: "cs-env-ghost-line is-w2" });
    gCard.createDiv({ cls: "cs-env-ghost-line is-w3" });
    const gSvg = svgEl("svg", { viewBox: "0 0 130 150", class: "cs-env-ghost-leaf" }, ghost);
    svgEl("path", { d: "M24 136 C46 96 74 58 106 18", fill: "none", stroke: "currentColor", "stroke-width": "1.5", "stroke-linecap": "round" }, gSvg);
    [
      [42, 108, -118, 1.0], [52, 92, -30, 0.95], [64, 76, -112, 1.05],
      [74, 60, -24, 0.9], [86, 44, -104, 0.85], [96, 30, -34, 0.72]
    ].forEach(([x, y, ang, sc]) => {
      svgEl("path", {
        d: "M0 0 C5 -4.5 14 -5.5 22 -0.5 C14 5 5 4.8 0 0 Z",
        transform: `translate(${x} ${y}) rotate(${ang}) scale(${sc})`,
        fill: "currentColor", opacity: "0.42"
      }, gSvg);
    });
  }

  // 和风和纸款：右侧贯穿红金水引丝带 + 朱红方印
  if (style === "japanese") {
    const band = pocket.createDiv({ cls: "cs-env-mizuhiki-band" });
    band.createSpan({ cls: "cs-env-mz-line is-red" });
    band.createSpan({ cls: "cs-env-mz-line is-gold" });
    band.createSpan({ cls: "cs-env-mz-line is-red" });
  }

  // 暗夜烫金款：精致内框金箔线 + 四角星芒
  if (style === "midnight") {
    pocket.createDiv({ cls: "cs-env-gold-frame" });
  }

  // 航空款右上角锯齿邮票与波浪邮戳
  if (style === "airmail") {
    const stampBox = pocket.createDiv({ cls: "cs-env-postage" });
    const stampSvg = svgEl("svg", { viewBox: "0 0 118 52", class: "cs-env-postage-svg" }, stampBox);
    // 波浪邮戳线
    for (let i = 0; i < 3; i++) {
      const y = 16 + i * 9;
      svgEl("path", { d: `M4 ${y} Q16 ${y - 4} 28 ${y} T52 ${y} T72 ${y}`, fill: "none", stroke: "currentColor", "stroke-width": "1.1", opacity: "0.45" }, stampSvg);
    }
    svgEl("rect", { x: "74", y: "4", width: "40", height: "44", rx: "2", fill: "var(--env-paper-1)", stroke: "currentColor", "stroke-width": "1.2", "stroke-dasharray": "3 2" }, stampSvg);
    svgEl("rect", { x: "79", y: "9", width: "30", height: "34", fill: "currentColor", "fill-opacity": "0.10", stroke: "currentColor", "stroke-width": "0.8" }, stampSvg);
    svgEl("path", { d: "M84 34 L91 22 L97 29 L101 24 L106 34 Z", fill: "currentColor", opacity: "0.48" }, stampSvg);
    svgEl("circle", { cx: "101", cy: "16", r: "3", fill: "currentColor", opacity: "0.55" }, stampSvg);
  }

  // 植物压花款：压在火漆印章下方的手绘压制干叶枝（自然柳叶/橄榄枝 + 细叶脉 + 干果花苞）
  if (style === "botanical") {
    const sprig = stage.createDiv({ cls: "cs-env-botanical-sprig" });
    const bSvg = svgEl("svg", { viewBox: "0 0 260 130", class: "cs-env-sprig-svg" }, sprig);
    // 主枝（自然弯曲、基部微粗、末梢纤细）+ 两侧轻盈分杈
    svgEl("path", { d: "M24 106 C76 89 144 64 226 24", fill: "none", stroke: "#586853", "stroke-width": "1.55", "stroke-linecap": "round" }, bSvg);
    svgEl("path", { d: "M108 75 C88 58 72 42 60 22", fill: "none", stroke: "#667861", "stroke-width": "1.1", "stroke-linecap": "round" }, bSvg);
    svgEl("path", { d: "M154 57 C178 62 198 70 218 82", fill: "none", stroke: "#667861", "stroke-width": "1.0", "stroke-linecap": "round" }, bSvg);

    const drawLeaf = (x, y, ang, sc, fill, stroke, op) => {
      const g = svgEl("g", { transform: `translate(${x} ${y}) rotate(${ang}) scale(${sc})` }, bSvg);
      // 细叶柄
      svgEl("path", { d: "M-4 0.5 Q-1 0.2 1 0", fill: "none", stroke, "stroke-width": "0.9", "stroke-linecap": "round" }, g);
      // 自然尖头披针叶片（非椭圆！）
      svgEl("path", {
        d: "M0 0 C6 -6.2 17 -6.8 27 -0.6 C18 6.4 7 6.2 0 0 Z",
        fill, "fill-opacity": String(op), stroke, "stroke-width": "0.85", "stroke-linejoin": "round"
      }, g);
      // 中央细叶脉
      svgEl("path", { d: "M2 0 Q12 -0.9 23 -0.5", fill: "none", stroke, "stroke-width": "0.55", opacity: "0.55" }, g);
    };

    // 主枝自然错落叶片
    [
      [48, 97, -56, 0.96, "#657d67", "#485d4b", 0.78],
      [62, 92, 18, 0.92, "#748b75", "#4f6452", 0.72],
      [82, 84, -62, 1.05, "#59725c", "#405443", 0.80],
      [96, 79, 14, 0.88, "#7f947e", "#546956", 0.70],
      [152, 58, -58, 1.02, "#627a64", "#465b49", 0.82],
      [166, 52, 12, 0.94, "#748c75", "#4e6451", 0.74],
      [184, 43, -52, 0.88, "#6a836c", "#4b604e", 0.76],
      [198, 37, 8, 0.80, "#7c947d", "#546b57", 0.72],
      [212, 30, -44, 0.70, "#6d856f", "#4d6250", 0.76],
      [224, 24, -22, 0.62, "#7c957e", "#556b58", 0.78]
    ].forEach((a) => drawLeaf(...a));

    // 左上侧分杈嫩叶
    [
      [88, 57, -148, 0.78, "#728a73", "#4e6351", 0.74],
      [79, 47, -72, 0.74, "#637b65", "#475c4a", 0.76],
      [69, 35, -144, 0.68, "#7d947e", "#556a58", 0.72],
      [60, 22, -112, 0.58, "#6c846e", "#4d6150", 0.78]
    ].forEach((a) => drawLeaf(...a));

    // 右下侧轻盈分杈与干花苞
    [
      [180, 65, -24, 0.72, "#768d77", "#506553", 0.72],
      [196, 72, 46, 0.68, "#68806a", "#4a5f4d", 0.74],
      [212, 79, 14, 0.56, "#7e957f", "#566c59", 0.76]
    ].forEach((a) => drawLeaf(...a));

    // 几颗纤细干花籽点缀（植物标本呼吸感）
    [
      [54, 44, 2.2], [74, 22, 1.9], [164, 34, 2.1], [202, 54, 2.0], [231, 32, 1.8]
    ].forEach(([cx, cy, r]) => {
      svgEl("circle", { cx: String(cx), cy: String(cy), r: String(r), fill: "#b8a378", stroke: "#7a6a4b", "stroke-width": "0.65", opacity: "0.86" }, bSvg);
    });
  }

  // 信封正面左右底折页 SVG
  const frontSvg = svgEl("svg", { viewBox: "0 0 520 220", preserveAspectRatio: "none", class: "cs-env-front-svg" }, pocket);
  svgEl("path", { d: "M0 8 L260 128 L0 214 Z", class: "cs-env-fold-l" }, frontSvg);
  svgEl("path", { d: "M520 8 L260 128 L520 214 Z", class: "cs-env-fold-r" }, frontSvg);
  svgEl("path", { d: "M0 214 Q0 220 12 220 L508 220 Q520 220 520 214 L260 108 Z", class: "cs-env-fold-b" }, frontSvg);

  // 封面收寄信息排印（闭合时清晰可读）
  const coverMeta = pocket.createDiv({ cls: "cs-env-cover-meta" });
  const cTop = coverMeta.createDiv({ cls: "cs-env-cover-top" });
  cTop.createSpan({ cls: "cs-env-cover-tag", text: tag });
  if (date) cTop.createSpan({ cls: "cs-env-cover-date", text: date });

  const cBot = coverMeta.createDiv({ cls: "cs-env-cover-bot" });
  const addr = cBot.createDiv({ cls: "cs-env-cover-addr" });
  if (style === "japanese") {
    const jRow = addr.createDiv({ cls: "cs-env-jp-row" });
    jRow.createSpan({ cls: "cs-env-hanko", text: seal.slice(0, 1) || "印" });
    const jTxt = jRow.createDiv();
    if (to) jTxt.createDiv({ cls: "cs-env-cover-to", text: `致 · ${to}` });
    if (title) jTxt.createDiv({ cls: "cs-env-cover-subj", text: title });
  } else {
    if (to) addr.createDiv({ cls: "cs-env-cover-to", text: `TO · ${to}` });
    if (title) addr.createDiv({ cls: "cs-env-cover-subj", text: title });
  }
  const hintFor = (open) => {
    if (style === "kraft") return open ? "已解绳 · 点此绕回" : "点击解开绕绳档案袋";
    if (style === "vellum") return open ? "已揭胶带 · 点此贴回" : "点击揭开和纸胶带";
    if (style === "japanese") return open ? "已解水引 · 点此系回" : "点击轻解水引结";
    return open ? "已拆启 · 点此封缄" : "点击火漆拆启信笺";
  };
  const toggleHint = cBot.createSpan({ cls: "cs-env-hint", text: hintFor(openInit) });

  // 中央封口机关：kraft(绕绳) / vellum(和纸胶带) / japanese(水引梅结) / wax·airmail·midnight·botanical(立体火漆)
  const sealBtn = stage.createEl("button", { cls: "cs-env-seal-btn", attr: { type: "button", title: "点击拆启 / 封缄信封" } });
  if (style === "kraft") {
    const kSvg = svgEl("svg", { viewBox: "0 0 64 96", class: "cs-env-kraft-svg" }, sealBtn);
    svgEl("path", { d: "M32 22 C44 36 20 56 32 74 C44 60 20 38 32 22", fill: "none", stroke: "#7a5b35", "stroke-width": "2.2", "stroke-linecap": "round" }, kSvg);
    svgEl("path", { d: "M32 22 C24 34 40 54 32 74", fill: "none", stroke: "#b89563", "stroke-width": "1.2", "stroke-dasharray": "3 2" }, kSvg);
    [22, 74].forEach((cy) => {
      svgEl("circle", { cx: "32", cy: String(cy), r: "13", fill: "#c7a372", stroke: "#8a683b", "stroke-width": "1.5" }, kSvg);
      svgEl("circle", { cx: "32", cy: String(cy), r: "8.5", fill: "none", stroke: "#efe0c4", "stroke-width": "0.9", opacity: "0.7" }, kSvg);
      svgEl("circle", { cx: "32", cy: String(cy), r: "3.2", fill: "#6e502a" }, kSvg);
    });
  } else if (style === "vellum") {
    const tape = sealBtn.createDiv({ cls: "cs-env-tape-seal" });
    tape.createSpan({ cls: "cs-env-tape-txt", text: seal || "封" });
  } else if (style === "japanese") {
    const mSvg = svgEl("svg", { viewBox: "0 0 88 88", class: "cs-env-mizuhiki-svg" }, sealBtn);
    // 传统水引淡路梅结（红金双股编织环）
    const petals = [0, 72, 144, 216, 288];
    petals.forEach((deg) => {
      svgEl("ellipse", {
        cx: "44", cy: "26", rx: "10.5", ry: "14",
        transform: `rotate(${deg} 44 44)`,
        fill: "none", stroke: "#b84038", "stroke-width": "3.2"
      }, mSvg);
      svgEl("ellipse", {
        cx: "44", cy: "26", rx: "7.5", ry: "10.8",
        transform: `rotate(${deg} 44 44)`,
        fill: "none", stroke: "#cfa358", "stroke-width": "1.4"
      }, mSvg);
    });
    svgEl("circle", { cx: "44", cy: "44", r: "8.5", fill: "#faf6ed", stroke: "#b84038", "stroke-width": "2" }, mSvg);
    svgEl("circle", { cx: "44", cy: "44", r: "4.5", fill: "#cfa358" }, mSvg);
  } else {
    // 真实手倒压模哑光火漆（不规则溢出熔蜡边缘 + 凸起外唇 + 下凹压印平底 + 浮雕压字，杜绝塑料球反光）
    const wSvg = svgEl("svg", { viewBox: "0 0 96 96", class: "cs-env-wax-svg" }, sealBtn);
    const defs = svgEl("defs", {}, wSvg);

    // 1) 外圈熔蜡平缓斜向哑光渐变（非球体反光！）
    const bodyGrad = svgEl("linearGradient", { id: `csWaxB_${uid}`, x1: "14%", y1: "10%", x2: "86%", y2: "90%" }, defs);
    svgEl("stop", { offset: "0%", "stop-color": "var(--env-wax-rim)" }, bodyGrad);
    svgEl("stop", { offset: "48%", "stop-color": "var(--env-wax-mid)" }, bodyGrad);
    svgEl("stop", { offset: "100%", "stop-color": "var(--env-wax-lo)" }, bodyGrad);

    // 2) 中央压凹平底的「反向光照」渐变（左上暗、右下略亮，真实呈现铜章压入后的凹陷立体感）
    const wellGrad = svgEl("linearGradient", { id: `csWaxW_${uid}`, x1: "16%", y1: "14%", x2: "86%", y2: "88%" }, defs);
    svgEl("stop", { offset: "0%", "stop-color": "var(--env-wax-well-dark)" }, wellGrad);
    svgEl("stop", { offset: "58%", "stop-color": "var(--env-wax-mid)" }, wellGrad);
    svgEl("stop", { offset: "100%", "stop-color": "var(--env-wax-well-lite)" }, wellGrad);

    // 3) 极细微哑光蜡面颗粒滤镜
    const flt = svgEl("filter", { id: `csWaxTex_${uid}`, x: "-5%", y: "-5%", width: "110%", height: "110%" }, defs);
    svgEl("feTurbulence", { type: "fractalNoise", baseFrequency: "0.75", numOctaves: "2", result: "n" }, flt);
    svgEl("feColorMatrix", { type: "saturate", values: "0", in: "n", result: "g" }, flt);
    const feCT = svgEl("feComponentTransfer", { in: "g", result: "a" }, flt);
    svgEl("feFuncA", { type: "linear", slope: "0.065" }, feCT);
    svgEl("feComposite", { in: "a", in2: "SourceAlpha", operator: "in", result: "m" }, flt);
    svgEl("feBlend", { in: "SourceGraphic", in2: "m", mode: "overlay" }, flt);

    // 不规则手倒溢出熔蜡外轮廓（带非对称自然溢边波浪）
    const puddleD = "M47 7 C55 6 62 11 70 13 C79 16 86 24 87 34 C88 42 92 50 88 60 C84 70 76 77 67 83 C58 88 50 91 40 89 C30 87 21 84 15 76 C9 69 7 59 8 49 C9 39 6 30 12 21 C18 13 28 10 36 8 C40 7 43 7 47 7 Z";
    const sealRot = style === "airmail" ? 28 : style === "botanical" ? -18 : style === "midnight" ? 64 : -6;
    const waxG = svgEl("g", { transform: `rotate(${sealRot} 48 48)`, filter: `url(#csWaxTex_${uid})` }, wSvg);

    // 底层贴纸接触暗边（模拟厚蜡块厚度）
    svgEl("path", { d: puddleD, transform: "translate(0.9 1.6)", fill: "var(--env-wax-edge)", opacity: "0.72" }, waxG);
    // 主熔蜡溢边体
    svgEl("path", { d: puddleD, fill: `url(#csWaxB_${uid})` }, waxG);

    // 溢边外唇柔和哑光高光弧（仅在左上沿极克制地勾勒厚度，绝不拉成塑料球）
    svgEl("path", {
      d: "M16 32 C17 19 30 12 46 11 C57 10 66 14 73 19",
      fill: "none", stroke: "rgba(255,245,235,0.22)", "stroke-width": "2.4", "stroke-linecap": "round"
    }, waxG);
    svgEl("path", {
      d: "M82 58 C78 72 65 82 48 84 C36 85 26 82 19 75",
      fill: "none", stroke: "rgba(20,6,4,0.26)", "stroke-width": "2.2", "stroke-linecap": "round"
    }, waxG);

    // 压模挤出的外圈凸脊（圆章边缘被挤起的一圈厚蜡唇）
    svgEl("circle", { cx: "48", cy: "48", r: "30.5", fill: "none", stroke: "rgba(255,244,234,0.16)", "stroke-width": "3.6" }, waxG);
    svgEl("circle", { cx: "48", cy: "48", r: "29.5", fill: "none", stroke: "rgba(24,8,5,0.28)", "stroke-width": "1.6", transform: "translate(0.8 1.0)" }, waxG);

    // 铜章压下去的平坦凹槽底面（反向光照 + 内壁投影）
    svgEl("circle", { cx: "48", cy: "48", r: "26.5", fill: `url(#csWaxW_${uid})` }, waxG);
    svgEl("path", {
      d: "M26 60 A26 26 0 0 1 63 27",
      fill: "none", stroke: "rgba(18,5,3,0.40)", "stroke-width": "2.2", "stroke-linecap": "round"
    }, waxG);
    svgEl("path", {
      d: "M69 36 A26 26 0 0 1 34 70",
      fill: "none", stroke: "rgba(255,244,232,0.22)", "stroke-width": "1.6", "stroke-linecap": "round"
    }, waxG);

    // 内凹章面浮雕细环（上下错位双线呈现真浮雕凹凸）
    svgEl("circle", { cx: "48.6", cy: "48.8", r: "21.2", fill: "none", stroke: "rgba(18,5,3,0.34)", "stroke-width": "1.1" }, waxG);
    svgEl("circle", { cx: "47.6", cy: "47.6", r: "21.2", fill: "none", stroke: "rgba(255,245,235,0.22)", "stroke-width": "1.0" }, waxG);

    // 居中正向浮雕印字（不随外轮廓旋转，三层压印浮雕：底影 + 上沿受光 + 同色哑光蜡面/微擦金粉）
    const fontSize = seal.length > 1 ? "15" : "21";
    const mkStampText = (dx, dy, fill, op) => {
      const t = svgEl("text", {
        x: String(48 + dx), y: String(55.5 + dy),
        "text-anchor": "middle",
        "font-family": "\"Songti SC\", \"Noto Serif SC\", Georgia, serif",
        "font-size": fontSize,
        "font-weight": "700",
        fill,
        opacity: op != null ? String(op) : undefined
      }, wSvg);
      t.textContent = seal;
    };
    mkStampText(0.9, 1.2, "rgba(16, 4, 2, 0.44)");
    mkStampText(-0.6, -0.6, "rgba(255, 246, 236, 0.34)");
    mkStampText(0, 0, "var(--env-wax-ink)");
  }

  // ---- 2) 可平滑展开的横线档案信笺（永不截断多段长文） ----
  const drawer = wrap.createDiv({ cls: "cs-env-letter-drawer" });
  const drawerInner = drawer.createDiv({ cls: "cs-env-letter-inner" });
  const sheet = drawerInner.createDiv({ cls: "cs-env-sheet" });

  const sHead = sheet.createDiv({ cls: "cs-env-sheet-head" });
  sHead.createSpan({ cls: "cs-env-sheet-to", text: to ? `致 ${to}` : (title || "一封手写信笺") });
  if (date || tag) sHead.createSpan({ cls: "cs-env-sheet-meta", text: [tag, date].filter(Boolean).join(" · ") });

  if (title && to) {
    sheet.createDiv({ cls: "cs-env-sheet-title", text: title });
  }

  const sBody = sheet.createDiv({ cls: "cs-env-sheet-body" });
  const paragraphs = bodyText.split(/\n\s*\n/);
  paragraphs.forEach((p) => {
    const pEl = sBody.createEl("p");
    p.split(/\n/).forEach((seg, idx) => {
      if (idx > 0) pEl.createEl("br");
      pEl.appendChild(document.createTextNode(seg));
    });
  });

  const sFoot = sheet.createDiv({ cls: "cs-env-sheet-foot" });
  sFoot.createSpan({ cls: "cs-env-sheet-from", text: from ? `—— ${from}` : "" });
  const closeBtn = sFoot.createEl("button", { cls: "cs-env-close-btn", text: "收起并封缄 ↻", attr: { type: "button" } });

  const setOpen = (next) => {
    wrap.classList.toggle("is-open", next);
    sealBtn.setAttribute("aria-expanded", next);
    sealBtn.tabIndex = next ? -1 : 0;
    drawer.inert = !next;
    toggleHint.textContent = hintFor(next);
  };
  setOpen(openInit);

  stage.addEventListener("click", (e) => {
    e.stopPropagation();
    setOpen(!wrap.classList.contains("is-open"));
  });
  closeBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    setOpen(false);
  });
}

function playSoftChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [523.25, 659.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.14 + 0.9);
      osc.connect(gain);
      gain.connect(ctx.destination);
      if (idx === 1) osc.onended = () => ctx.close();
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.95);
    });
  } catch (_) {}
}

function renderTimer(source, container) {
  const lines = source.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#") && !l.startsWith("//"));
  let style = "braun"; // braun | obsidian
  let title = "深度专注时段";
  let subtitle = "";
  let minutes = 25;
  let presets = [25, 15, 5];
  let rounds = 4;
  let done = 0;
  let color = "coral";

  for (const line of lines) {
    const kv = splitKeyValue(line);
    if (!kv) {
      if (title === "深度专注时段") title = line;
      continue;
    }
    const [key, val] = kv;
    const lo = key.toLowerCase();
    if (lo === "style" || key === "风格" || key === "样式") {
      if (["braun", "obsidian"].includes(val.toLowerCase())) style = val.toLowerCase();
    } else if (lo === "title" || lo === "task" || key === "任务" || key === "标题") title = val;
    else if (lo === "subtitle" || lo === "note" || key === "备注" || key === "副标题") subtitle = val;
    else if (lo === "minutes" || lo === "min" || key === "时长" || key === "分钟") {
      const n = parseInt(val, 10);
      if (n >= 1 && n <= 60) minutes = n;
    } else if (lo === "presets" || key === "档位") {
      const arr = val.split(/[,，/\s]+/).map((n) => parseInt(n, 10)).filter((n) => n >= 1 && n <= 60);
      if (arr.length > 0) presets = arr.slice(0, 4);
    } else if (lo === "rounds" || lo === "goal" || key === "轮次" || key === "目标") {
      const n = parseInt(val, 10);
      if (n >= 1 && n <= 12) rounds = n;
    } else if (lo === "done" || key === "已完成") {
      const n = parseInt(val, 10);
      if (n >= 0) done = n;
    } else if (lo === "color" || key === "颜色") color = normalizeColor(val, 2, false) || "coral";
  }

  done = Math.max(0, Math.min(rounds, done));
  const uid = nextUid();
  const card = container.createDiv({ cls: `sketch-timer is-st-${style}${isHexColor(color) ? "" : ` is-${color}`}` });
  if (isHexColor(color)) applyCustomColor(card, color);

  // 左侧：60 格机械实体表盘
  const dialWrap = card.createDiv({ cls: "cs-tm-dial-wrap" });
  const svg = svgEl("svg", { viewBox: "0 0 200 200", class: "cs-tm-dial-svg" }, dialWrap);
  const defs = svgEl("defs", {}, svg);
  const bz = svgEl("linearGradient", { id: `csTmBz_${uid}`, x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
  svgEl("stop", { offset: "0%", "stop-color": "var(--tm-bezel-1)" }, bz);
  svgEl("stop", { offset: "100%", "stop-color": "var(--tm-bezel-2)" }, bz);

  svgEl("circle", { cx: "100", cy: "100", r: "95", fill: `url(#csTmBz_${uid})`, stroke: "var(--tm-bezel-stroke)", "stroke-width": "1.6" }, svg);
  svgEl("circle", { cx: "100", cy: "100", r: "85", fill: "var(--tm-face)", stroke: "var(--tm-face-stroke)", "stroke-width": "1" }, svg);

  // 动态 Time Timer 余量扇形
  const wedge = svgEl("path", { d: "", class: "cs-tm-wedge" }, svg);

  // 60 格精密刻度线 + 4 向读数
  const ticksG = svgEl("g", {}, svg);
  for (let i = 0; i < 60; i++) {
    const a = (i * 6 - 90) * (Math.PI / 180);
    const major = i % 5 === 0;
    const r1 = major ? 69 : 74.5;
    const r2 = 81;
    svgEl("line", {
      x1: (100 + Math.cos(a) * r1).toFixed(2),
      y1: (100 + Math.sin(a) * r1).toFixed(2),
      x2: (100 + Math.cos(a) * r2).toFixed(2),
      y2: (100 + Math.sin(a) * r2).toFixed(2),
      class: major ? "cs-tm-tick-major" : "cs-tm-tick-minor",
      "stroke-linecap": "round"
    }, ticksG);
    if (i % 15 === 0) {
      const tx = svgEl("text", {
        x: (100 + Math.cos(a) * 56.5).toFixed(2),
        y: (100 + Math.sin(a) * 56.5 + 3.5).toFixed(2),
        "text-anchor": "middle",
        class: "cs-tm-dial-num"
      }, ticksG);
      tx.textContent = i === 0 ? "60" : String(i);
    }
  }

  // 机械指针（含配重尾针）
  const handG = svgEl("g", { class: "cs-tm-hand" }, svg);
  svgEl("line", { x1: "100", y1: "114", x2: "100", y2: "28", class: "cs-tm-hand-line", "stroke-linecap": "round" }, handG);
  // 中心车床黄铜轴帽
  svgEl("circle", { cx: "100", cy: "100", r: "7.2", fill: "#c6a05d", stroke: "#7f5f2b", "stroke-width": "1.2" }, svg);
  svgEl("circle", { cx: "100", cy: "100", r: "2.4", fill: "var(--tm-face)" }, svg);

  // 右侧：机械控制台
  const panel = card.createDiv({ cls: "cs-tm-panel" });
  const topMeta = panel.createDiv({ cls: "cs-tm-top" });
  topMeta.createSpan({ cls: "cs-tm-brand", text: "CS · CHRONO 60" });
  const ledRow = topMeta.createDiv({ cls: "cs-tm-led-row" });
  const ledDot = ledRow.createSpan({ cls: "cs-tm-led-dot" });
  const ledTxt = ledRow.createSpan({ cls: "cs-tm-led-txt", text: "STANDBY" });
  let soundOn = true;
  const sndBtn = ledRow.createEl("button", { cls: "cs-tm-sound-btn", text: "铃声:开", attr: { type: "button", title: "到点轻铃开关" } });
  sndBtn.addEventListener("click", () => {
    soundOn = !soundOn;
    sndBtn.textContent = soundOn ? "铃声:开" : "铃声:关";
    sndBtn.classList.toggle("is-muted", !soundOn);
  });

  const readout = panel.createDiv({ cls: "cs-tm-clock", text: `${String(minutes).padStart(2, "0")}:00` });
  panel.createDiv({ cls: "cs-tm-title", text: title });
  if (subtitle) panel.createDiv({ cls: "cs-tm-sub", text: subtitle });

  // 档位拨片
  const presetBar = panel.createDiv({ cls: "cs-tm-presets" });
  const presetBtns = [];
  let totalSec = minutes * 60;
  let leftSec = totalSec;
  let timerId = null;

  const buildWedge = (sec) => {
    const frac = Math.max(0, Math.min(1, sec / 3600));
    if (frac <= 0.0005) return "";
    const deg = Math.min(359.6, frac * 360);
    const rad = (deg - 90) * (Math.PI / 180);
    const x = 100 + Math.cos(rad) * 76;
    const y = 100 + Math.sin(rad) * 76;
    const large = deg > 180 ? 1 : 0;
    return `M100 100 L100 24 A76 76 0 ${large} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z`;
  };

  // 轮次点阵
  const roundsRow = panel.createDiv({ cls: "cs-tm-rounds" });
  const pipsWrap = roundsRow.createDiv({ cls: "cs-tm-pips" });
  const roundStat = roundsRow.createSpan({ cls: "cs-tm-round-stat" });
  const renderPips = () => {
    pipsWrap.empty();
    for (let i = 1; i <= rounds; i++) {
      const pip = pipsWrap.createEl("button", {
        cls: `cs-tm-pip${i <= done ? " is-done" : ""}`,
        attr: { type: "button", title: `第 ${i} 轮（点击切换）` }
      });
      pip.addEventListener("click", () => {
        done = i === done ? i - 1 : i;
        renderPips();
      });
    }
    roundStat.textContent = `${done} / ${rounds} 轮`;
  };
  renderPips();

  // 操作按钮
  const actions = panel.createDiv({ cls: "cs-tm-actions" });
  const startBtn = actions.createEl("button", { cls: "cs-tm-start-btn", text: "▶ 开始专注", attr: { type: "button" } });
  const resetBtn = actions.createEl("button", { cls: "cs-tm-reset-btn", text: "重置", attr: { type: "button" } });

  const renderState = () => {
    const m = String(Math.floor(leftSec / 60)).padStart(2, "0");
    const s = String(leftSec % 60).padStart(2, "0");
    readout.textContent = `${m}:${s}`;
    wedge.setAttribute("d", buildWedge(leftSec));
    const deg = (leftSec / 3600) * 360;
    handG.style.transform = `rotate(${deg.toFixed(2)}deg)`;
    card.classList.toggle("is-running", Boolean(timerId));
    ledDot.classList.toggle("is-on", Boolean(timerId));
    ledTxt.textContent = timerId ? "RUNNING" : leftSec === 0 ? "FINISHED" : "STANDBY";
    startBtn.textContent = timerId ? "⏸ 暂停" : leftSec === 0 ? "↻ 再来一轮" : "▶ 开始专注";
  };

  const stopTimer = () => {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  };

  presets.forEach((mVal) => {
    const b = presetBar.createEl("button", {
      cls: `cs-tm-preset${mVal === minutes ? " is-on" : ""}`,
      text: `${mVal}m`,
      attr: { type: "button" }
    });
    b.addEventListener("click", () => {
      stopTimer();
      minutes = mVal;
      totalSec = mVal * 60;
      leftSec = totalSec;
      presetBtns.forEach((x) => x.classList.toggle("is-on", x === b));
      renderState();
    });
    presetBtns.push(b);
  });

  startBtn.addEventListener("click", () => {
    if (timerId) {
      stopTimer();
      renderState();
      return;
    }
    if (leftSec <= 0) leftSec = totalSec;
    const endTime = Date.now() + leftSec * 1000;
    timerId = setInterval(() => {
      if (!card.isConnected || !card.ownerDocument.defaultView) {
        stopTimer();
        return;
      }
      if (leftSec > 0) {
        leftSec = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
        renderState();
        if (leftSec === 0) {
          stopTimer();
          if (done < rounds) { done += 1; renderPips(); }
          if (soundOn) playSoftChime();
          renderState();
        }
      }
    }, 1000);
    renderState();
  });

  resetBtn.addEventListener("click", () => {
    stopTimer();
    leftSec = totalSec;
    renderState();
  });

  renderState();
}

function parsePolaroidData(source) {
  const lines = String(source || "").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  let style = "washi", tape = "", expanded = false;
  let singleImg = "", singleText = "", singleCap = "", singleDate = "";
  const items = [];

  for (const line of lines) {
    if (/^[-*+]\s+/.test(line)) {
      const parts = line.replace(/^[-*+]\s+/, "").split("|").map((s) => s.trim());
      const img = (parts[0] || "").replace(/^!?\[\[|\]\]$/g, "").trim();
      const cap = parts[1] || "";
      const dt = parts[2] || "";
      const txt = parts[3] || cap || "拍立得";
      items.push({ image: img, caption: cap, date: dt, text: txt });
      continue;
    }
    const kv = splitKeyValue(line);
    if (!kv) { singleText = line; continue; }
    const [k, v] = kv, lo = k.toLowerCase();
    if (lo === "image" || lo === "img" || k === "图片") singleImg = v.replace(/^!?\[\[|\]\]$/g, "").trim();
    else if (lo === "text" || lo === "title" || k === "文字" || k === "标题") singleText = v;
    else if (lo === "caption" || lo === "cap" || k === "图注" || k === "说明") singleCap = v;
    else if (lo === "date" || lo === "tag" || k === "日期" || k === "编号") singleDate = v;
    else if (lo === "style" || lo === "frame" || k === "风格" || k === "画框") style = ["washi", "film", "gallery"].includes(v.toLowerCase()) ? v.toLowerCase() : "washi";
    else if (lo === "tape" || lo === "color" || k === "胶带" || k === "颜色") tape = normalizeColor(v, 0, false) || "";
    else if (lo === "expanded" || lo === "open" || k === "展开") expanded = ["true", "1", "yes", "是"].includes(v.toLowerCase());
  }

  if (items.length === 0) {
    items.push({
      image: singleImg,
      text: singleText || singleCap || "拍立得",
      caption: singleCap,
      date: singleDate
    });
  }
  return { style, tape, expanded, items };
}

function openPolaroidLightbox(src, caption, date) {
  if (!src || !document.body) return;
  const ov = document.createElement("dialog");
  ov.className = "cs-lightbox-overlay";
  ov.setAttribute("aria-label", caption || "照片预览");
  const box = document.createElement("div");
  box.className = "cs-lightbox-box";
  const img = document.createElement("img");
  img.src = src;
  img.alt = caption || "";
  box.appendChild(img);
  if (caption || date) {
    const meta = document.createElement("div");
    meta.className = "cs-lightbox-meta";
    meta.textContent = [caption, date].filter(Boolean).join(" · ");
    box.appendChild(meta);
  }
  ov.appendChild(box);
  ov.addEventListener("click", () => ov.close());
  ov.addEventListener("close", () => ov.remove());
  document.body.appendChild(ov);
  ov.showModal();
}

function buildSinglePolaroidCard(parent, item, style, tape, idx) {
  const frameCls = style === "film" ? " is-film" : style === "gallery" ? " is-gallery" : "";
  const card = parent.createDiv({ cls: `sketch-polaroid${frameCls}` });
  if (tape) card.style.setProperty("--tape-color", colorTokenToCss(tape));

  const resolvedSrc = deskImage(item.image);
  const photoWrap = style === "gallery" ? card.createDiv({ cls: "cs-polaroid-mat" }) : card;
  if (resolvedSrc) {
    const imgEl = photoWrap.createEl("img", { attr: { src: resolvedSrc, alt: item.caption || item.text || "" } });
    imgEl.draggable = false;
  } else {
    const ph = photoWrap.createDiv({ cls: `cs-polaroid-placeholder cs-pol-tone-${(idx || 0) % 4}` });
    ph.innerHTML = `<svg class="cs-polaroid-art" viewBox="0 0 240 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 90 Q58 54 118 76 T240 62 L240 120 L0 120 Z" fill="currentColor" fill-opacity="0.16"/><path d="M0 104 Q75 78 152 94 T240 84 L240 120 L0 120 Z" fill="currentColor" fill-opacity="0.10"/><circle cx="188" cy="34" r="16" fill="#e5b8a8" fill-opacity="0.58"/></svg>`;
    ph.createSpan({ cls: "cs-polaroid-ph-text", text: item.text || item.caption || item.image || "✦ 拍立得相框" });
  }
  if (item.caption || item.date) {
    const foot = card.createDiv({ cls: "sketch-polaroid-foot" });
    foot.createSpan({ cls: "sketch-polaroid-cap", text: item.caption || "" });
    if (item.date) foot.createSpan({ cls: "sketch-polaroid-date", text: item.date });
  }
  return { card, resolvedSrc };
}

function renderPolaroid(source, container) {
  const data = parsePolaroidData(source);
  const { style, tape, items } = data;

  // 单张模式：直接渲染单张相框，支持点击放大看大图
  if (items.length <= 1) {
    const { card, resolvedSrc } = buildSinglePolaroidCard(container, items[0], style, tape, 0);
    if (resolvedSrc) {
      card.style.cursor = "zoom-in";
      card.addEventListener("click", (e) => {
            openPolaroidLightbox(resolvedSrc, items[0].caption, items[0].date);
      });
    }
    return;
  }

  // 多张堆叠模式：默认物理拍立得堆叠，支持一键切下一张 & 一键展开平铺 & 点击查看大图
  let isExpanded = Boolean(data.expanded);
  let topIdx = 0;

  const stage = container.createDiv({ cls: `cs-polaroid-stack-wrap${isExpanded ? " is-expanded" : ""}` });
  const ctrl = stage.createDiv({ cls: "cs-pol-stack-ctrl" });
  const countTag = ctrl.createSpan({ cls: "cs-pol-count-tag" });
  const nextBtn = ctrl.createEl("button", { cls: "cs-pol-ctrl-btn", text: "翻一张", attr: { type: "button" } });
  const toggleBtn = ctrl.createEl("button", { cls: "cs-pol-ctrl-btn is-primary", attr: { type: "button" } });

  const deck = stage.createDiv({ cls: "cs-polaroid-deck" });

  const renderDeck = () => {
    deck.empty();
    stage.classList.toggle("is-expanded", isExpanded);
    toggleBtn.textContent = isExpanded ? "收起堆叠" : `展开 ${items.length} 张`;
    nextBtn.style.display = isExpanded ? "none" : "";
    countTag.textContent = isExpanded ? `全部 ${items.length} 张` : `${topIdx + 1} / ${items.length}`;

    if (isExpanded) {
      items.forEach((it, idx) => {
        const { card, resolvedSrc } = buildSinglePolaroidCard(deck, it, style, tape, idx);
        card.classList.add("is-spread-item");
        card.style.setProperty("--spread-rot", `${idx % 2 === 0 ? -1.4 : 1.3}deg`);
        if (resolvedSrc) {
          card.style.cursor = "zoom-in";
          card.addEventListener("click", (e) => {
                    openPolaroidLightbox(resolvedSrc, it.caption, it.date);
          });
        }
      });
      return;
    }

    // 堆叠视图：按从后往前顺序渲染最多 4 层物理投影卡片，当前 topIdx 在最顶层
    const order = [];
    for (let offset = Math.min(items.length - 1, 3); offset >= 0; offset--) {
      order.push({ itemIdx: (topIdx + offset) % items.length, depth: offset });
    }
    const poses = [
      { rot: -1.8, dx: 0, dy: 0 },
      { rot: 3.4, dx: 11, dy: 6 },
      { rot: -4.8, dx: -9, dy: 11 },
      { rot: 5.2, dx: 15, dy: 14 }
    ];
    order.forEach(({ itemIdx, depth }) => {
      const it = items[itemIdx];
      const { card } = buildSinglePolaroidCard(deck, it, style, tape, itemIdx);
      const pose = poses[depth] || poses[3];
      card.classList.add("is-stacked-item");
      if (depth === 0) card.classList.add("is-top-card");
      card.style.setProperty("--stack-rot", `${pose.rot}deg`);
      card.style.setProperty("--stack-dx", `${pose.dx}px`);
      card.style.setProperty("--stack-dy", `${pose.dy}px`);
      card.style.zIndex = String(10 - depth);
      card.title = "点击展开全部照片";
      card.addEventListener("click", (e) => {
        if (e.target.closest(".cs-card-bar, .cs-pol-stack-ctrl")) return;
        isExpanded = true;
        renderDeck();
      });
    });
  };

  nextBtn.addEventListener("click", (e) => {
    e.preventDefault(); e.stopPropagation();
    topIdx = (topIdx + 1) % items.length;
    renderDeck();
  });
  toggleBtn.addEventListener("click", (e) => {
    e.preventDefault(); e.stopPropagation();
    isExpanded = !isExpanded;
    renderDeck();
  });

  renderDeck();
}

function renderFlip(source, container) {
  const lines = source.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  let frontLabel = "QUESTION", front = "", backLabel = "ANSWER", back = "", frontColor = "", backColor = "";
  for (const line of lines) {
    const kv = splitKeyValue(line);
    if (!kv) continue;
    const [k, v] = kv, lo = k.toLowerCase();
    if (lo === "front-label" || k === "正面标签") frontLabel = v;
    else if (lo === "front" || lo === "q" || k === "正面" || k === "问题") front = v;
    else if (lo === "back-label" || k === "背面标签") backLabel = v;
    else if (lo === "back" || lo === "a" || k === "背面" || k === "答案") back = v;
    else if (lo === "front-color" || k === "正面配色") frontColor = normalizeColor(v, 0, false) || "";
    else if (lo === "back-color" || k === "背面配色") backColor = normalizeColor(v, 1, false) || "";
  }
  if (!front || !back) return false;
  const wrap = container.createDiv({ cls: "sketch-flip" });
  if (frontColor) wrap.style.setProperty("--flip-front-color", colorTokenToCss(frontColor));
  if (backColor) wrap.style.setProperty("--flip-back-color", colorTokenToCss(backColor));
  wrap.addEventListener("click", (e) => {
    wrap.classList.toggle("is-flipped");
  });
  const inner = wrap.createDiv({ cls: "sketch-flip-inner" });
  const f = inner.createDiv({ cls: "sketch-flip-front" });
  f.createDiv({ cls: "sketch-flip-label", text: frontLabel });
  f.createDiv().createEl("strong", { text: front });
  const b = inner.createDiv({ cls: "sketch-flip-back" });
  b.createDiv({ cls: "sketch-flip-label", text: backLabel });
  b.createDiv({ text: back });
}

function renderExcerpt(source, container) {
  const lines = source.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  let text = "", author = "";
  for (const line of lines) {
    const kv = splitKeyValue(line);
    if (!kv) { text = text ? `${text} ${line}` : line; continue; }
    const [k, v] = kv, lo = k.toLowerCase();
    if (lo === "text" || lo === "quote" || k === "金句" || k === "正文") text = v;
    else if (lo === "author" || lo === "source" || k === "出处" || k === "作者") author = v;
    else text = text ? `${text} ${line}` : line;
  }
  const wrap = container.createDiv({ cls: "sketch-excerpt" });
  wrap.createDiv({ cls: "sketch-excerpt-text", text: text || "在这里摘录一句打动你的金句。" });
  if (author) wrap.createDiv({ cls: "sketch-excerpt-author", text: author.startsWith("—") ? author : `—— ${author}` });
}

function renderDogear(source, container) {
  const lines = source.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  let title = "✦ 折角灵感纸", body = "";
  for (const line of lines) {
    const kv = splitKeyValue(line);
    if (!kv) { body = body ? `${body}\n${line}` : line; continue; }
    const [k, v] = kv, lo = k.toLowerCase();
    if (lo === "title" || k === "标题") title = v;
    else if (lo === "body" || lo === "text" || k === "正文" || k === "内容") body = v;
    else body = body ? `${body}\n${line}` : line;
  }
  const wrap = container.createDiv({ cls: "sketch-dogear" });
  if (title) wrap.createEl("strong", { text: title });
  if (body) wrap.createDiv({ text: body });
}

function renderChat(source, container) {
  const lines = source.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  const msgs = [];
  for (const line of lines) {
    const clean = line.replace(/^[-*+]\s+/, "");
    const parts = clean.split("|").map((s) => s.trim());
    if (parts.length >= 3) {
      const side = /^r|右/i.test(parts[0]) ? "r" : "l";
      msgs.push({ side, speaker: parts[1], text: parts.slice(2).join(" | ") });
    } else if (parts.length === 2) {
      const side = /^r|右/i.test(parts[0]) ? "r" : "l";
      msgs.push({ side, speaker: "", text: parts[1] });
    } else {
      const kv = splitKeyValue(clean);
      const side = msgs.length % 2 === 0 ? "l" : "r";
      if (kv) msgs.push({ side, speaker: kv[0], text: kv[1] });
      else msgs.push({ side, speaker: "", text: clean });
    }
  }
  if (msgs.length === 0) {
    container.createDiv({ cls: "cs-chart-error", text: "sketch-chat 示例：L | 追问 | 涨价后客户变少怎么办？" });
    return;
  }
  const wrap = container.createDiv({ cls: "sketch-chat" });
  msgs.forEach((m) => {
    const b = wrap.createDiv({ cls: m.side === "r" ? "sketch-msg-r" : "sketch-msg-l" });
    if (m.speaker) b.createEl("strong", { text: `${m.speaker}：` });
    b.appendText(m.text);
  });
}

function renderSticky(source, container) {
  const lines = source.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  let title = "随手便签", badge = "", color = "amber", bodyLines = [];
  for (const line of lines) {
    const kv = splitKeyValue(line);
    if (kv) {
      const [k, v] = kv, lo = k.toLowerCase();
      if (lo === "title" || k === "标题") { title = v; continue; }
      if (lo === "badge" || lo === "tag" || k === "徽章" || k === "标签") { badge = v; continue; }
      if (lo === "color" || k === "颜色") { color = v.toLowerCase(); continue; }
      if (lo === "body" || lo === "text" || k === "正文" || k === "内容") { bodyLines.push(v); continue; }
    }
    bodyLines.push(line);
  }
  const colorCls = ["blue", "mint", "coral", "lilac"].includes(color) ? ` is-${color}` : "";
  const badgeCls = color === "mint" ? " is-mint" : color === "coral" ? " is-coral" : color === "lilac" ? " is-lilac" : color === "blue" ? "" : " is-amber";
  const box = container.createDiv({ cls: `sketch-sticky${colorCls}` });
  if (isHexColor(color)) applyCustomColor(box, color);
  const head = box.createDiv({ attr: { style: "display:flex;align-items:center;gap:8px;margin-bottom:5px;" } });
  if (title) head.createEl("strong", { text: title });
  if (badge) {
    const bEl = head.createSpan({ cls: `sketch-badge${badgeCls}`, text: badge });
    if (isHexColor(color)) applyCustomColor(bEl, color);
  }
  if (bodyLines.length > 0) box.createEl("p", { text: bodyLines.join("\n"), attr: { style: "margin:0;" } });
}

function renderStampGroup(source, container) {
  const lines = source.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  const items = [];
  for (const line of lines) {
    const p = line.replace(/^[-*+]\s+/, "").split("|").map((s) => s.trim());
    if (p[0]) {
      const c = normalizeColor(p[1], 1, false) || "mint";
      items.push({ text: p[0], color: c });
    }
  }
  const row = container.createDiv({ cls: "cs-stamp-row" });
  (items.length ? items : [{ text: "✓ 已内化", color: "mint" }]).forEach((it) => {
    const cls = it.color === "coral" ? "sketch-stamp is-coral" : it.color === "blue" ? "sketch-stamp is-blue" : "sketch-stamp";
    const sp = row.createSpan({ cls, text: it.text });
    if (isHexColor(it.color) || it.color === "lilac" || it.color === "wheat") {
      applyCustomColor(sp, isHexColor(it.color) ? it.color : (it.color === "lilac" ? "#7268a8" : "#b38336"));
    }
  });
}

function renderBadgeGroup(source, container) {
  const lines = source.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  const items = [];
  for (const line of lines) {
    const p = line.replace(/^[-*+]\s+/, "").split("|").map((s) => s.trim());
    if (p[0]) {
      const raw = (p[1] || "blue").trim();
      const c = isHexColor(raw) ? expandHexColor(raw) : (["blue", "mint", "coral", "amber", "wheat", "lilac"].includes(raw.toLowerCase()) ? (raw.toLowerCase() === "wheat" ? "amber" : raw.toLowerCase()) : "blue");
      items.push({ text: p[0], color: c });
    }
  }
  const row = container.createDiv({ cls: "cs-badge-row" });
  (items.length ? items : [{ text: "默认钢蓝", color: "blue" }]).forEach((it) => {
    const cls = isHexColor(it.color) || it.color === "blue" ? "sketch-badge" : `sketch-badge is-${it.color}`;
    const sp = row.createSpan({ cls, text: it.text });
    if (isHexColor(it.color)) applyCustomColor(sp, it.color);
  });
}

// Offline attachments can display embedded photos without loading remote URLs or vault files.
function deskImage(src) {
  return /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/]+={0,2}$/i.test(src) ? src : ''
}

function renderSafeHtml(source,box) {
  const allowed=/^(div|span|p|small|strong|b|em|i|s|u|mark|sub|sup|pre|code|kbd|blockquote|h[2-6]|br|hr|ul|ol|li|table|thead|tbody|tr|th|td|details|summary)$/
  const template=document.createElement('template')
  template.innerHTML=source
  const fragment=template.content
  if (!fragment.firstElementChild) return false
  for (const node of fragment.querySelectorAll('*')) {
    if (!allowed.test(node.localName) || (node.attributes.length &&
        !(node.localName==='details' && node.attributes.length===1 && node.hasAttribute('open')))) return false
  }
  box.createDiv({cls:'cs-html-card'}).append(fragment)
  return true
}

const PORTABLE_CARDS = {
  'sketch-ticket':renderTicket, 'sketch-board':renderBoard, 'sketch-keys':renderKeys,
  'sketch-vinyl':renderVinyl, 'sketch-envelope':renderEnvelope, 'sketch-timer':renderTimer,
  'sketch-polaroid':renderPolaroid, 'sketch-flip':renderFlip, 'sketch-excerpt':renderExcerpt,
  'sketch-dogear':renderDogear, 'sketch-chat':renderChat, 'sketch-sticky':renderSticky,
  'sketch-stamp':renderStampGroup, 'sketch-badges':renderBadgeGroup, 'sketch-html':renderSafeHtml
}
function renderPortableCard(name,source,box) {
  if (!Object.hasOwn(PORTABLE_CARDS,name)) return false
  box.classList.add('desk-card')
  if (PORTABLE_CARDS[name](source,box)===false) return false
  for (const control of box.querySelectorAll('.sketch-flip,.sketch-vinyl,.sketch-keys-row')) {
    control.tabIndex=0
    control.setAttribute('role','button')
    control.onkeydown=e=>{
      if (e.key==='Enter'||e.key===' ') { e.preventDefault(); control.click() }
    }
  }
  return true
}

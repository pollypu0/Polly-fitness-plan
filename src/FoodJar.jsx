import { useEffect, useMemo, useRef, useState } from "react";
import Matter from "matter-js";

/* ============================================================
   饮食记录 + 食物罐子 + 整齐排列
   拍照的食物：按 Gemini 给的轮廓从照片里剪下来，加白边，做成贴纸，
   存到 MemFire 私有存储（只存剪下来的小块，不存整张照片）。
   打字记的食物：用 3D 小图标，也描一圈白边。
   贴纸掉进宽口玻璃罐，大小跟热量走，装到虚线就是当天目标。
   ============================================================ */

const C = {
  card: "#FFFFFF",
  accent: "#933B5B",
  accentLight: "#EBCFDA",
  accentSoft: "#F8EBF0",
  green: "#6F8F86",
  blue: "#7E9F97",
  blueLight: "#E3ECE8",
  purple: "#B5728A",
  text: "#3B2A31",
  textSec: "#76636A",
  textLight: "#A8989C",
  border: "#EADFD2",
  divider: "#F1E9DD",
};
const FONT_TITLE = "'Playfair Display', Georgia, serif";
const FONT_BODY = "'DM Sans', 'Noto Sans SC', sans-serif";

export const BMR = 1310;
const PROTEIN_TARGET = 110;
const FAT_TARGET = 45;

const SLOTS = [
  { key: "breakfast", label: "早餐" },
  { key: "lunch", label: "午餐" },
  { key: "snack", label: "加餐" },
  { key: "dinner", label: "晚餐" },
];

function slotForTime(hhmm) {
  const [h, m] = (hhmm || "12:00").split(":").map(Number);
  const t = h * 60 + m;
  if (t >= 5 * 60 && t < 10 * 60 + 30) return "breakfast";
  if (t >= 10 * 60 + 30 && t < 14 * 60 + 30) return "lunch";
  if (t >= 17 * 60 && t < 21 * 60) return "dinner";
  return "snack";
}
function nowHHMM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
function uid() {
  return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
}
const r1 = (n) => Math.round((Number(n) || 0) * 10) / 10;

export function foodTotals(foods) {
  return (foods || []).reduce(
    (s, f) => ({
      kcal: s.kcal + (Number(f.kcal) || 0),
      protein: s.protein + (Number(f.protein) || 0),
      carbs: s.carbs + (Number(f.carbs) || 0),
      fat: s.fat + (Number(f.fat) || 0),
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 }
  );
}

/* ---------------- 图片工具 ---------------- */

function loadImage(src, cross) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (cross) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("图片加载失败"));
    img.src = src;
  });
}

// 照片压到 1024px 以内的 JPEG
async function compressImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const max = 1024;
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const w = Math.round(img.width * scale);
    const h = Math.round(img.height * scale);
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    cv.getContext("2d").drawImage(img, 0, 0, w, h);
    return cv.toDataURL("image/jpeg", 0.85);
  } catch {
    throw new Error("这张图片打不开，换一张试试");
  } finally {
    URL.revokeObjectURL(url);
  }
}

// 3D 小图标：描一圈白边后缓存
const emojiCache = new Map();
function emojiSticker(key) {
  const k = key || "other";
  if (emojiCache.has(k)) return emojiCache.get(k);
  const entry = { canvas: null };
  emojiCache.set(k, entry);
  const build = (img) => {
    const S = 160;
    const pad = 12;
    const base = document.createElement("canvas");
    base.width = base.height = S + pad * 2;
    const bctx = base.getContext("2d");
    for (let a = 0; a < 360; a += 30) {
      const rad = (a * Math.PI) / 180;
      bctx.drawImage(img, pad + Math.cos(rad) * 7, pad + Math.sin(rad) * 7, S, S);
    }
    bctx.globalCompositeOperation = "source-in";
    bctx.fillStyle = "#fff";
    bctx.fillRect(0, 0, base.width, base.height);
    bctx.globalCompositeOperation = "source-over";
    bctx.drawImage(img, pad, pad, S, S);
    entry.canvas = base;
  };
  loadImage(`/stickers/${k}.png`)
    .then(build)
    .catch(() => {
      if (k !== "other") loadImage("/stickers/other.png").then(build).catch(() => {});
    });
  return entry;
}

// 存储里的贴纸：签名链接和图片缓存
const urlCache = new Map(); // path -> { url, exp }
const photoImgCache = new Map(); // path -> HTMLImageElement
async function resolveStickerUrls(store, paths) {
  const now = Date.now();
  const need = [...new Set(paths)].filter((p) => p && !(urlCache.get(p) && urlCache.get(p).exp > now));
  if (need.length && store) {
    try {
      const res = await store.urls(need);
      (res || []).forEach((r) => {
        if (r && r.signedUrl) urlCache.set(r.path, { url: r.signedUrl, exp: now + 6 * 24 * 3600 * 1000 });
      });
    } catch {
      /* 取不到就先用小图标 */
    }
  }
  return paths.map((p) => (urlCache.get(p) ? urlCache.get(p).url : null));
}
function stickerImage(path) {
  if (!path) return null;
  if (photoImgCache.has(path)) return photoImgCache.get(path);
  const hit = urlCache.get(path);
  if (!hit) return null;
  const img = new Image();
  img.src = hit.url;
  photoImgCache.set(path, img);
  return img;
}
function useStickerUrls(store, foods) {
  const [, setTick] = useState(0);
  const key = (foods || []).map((f) => f.img || "").join("|");
  useEffect(() => {
    const paths = (foods || []).map((f) => f.img).filter(Boolean);
    if (!paths.length) return;
    let alive = true;
    resolveStickerUrls(store, paths).then(() => {
      if (!alive) return;
      paths.forEach((p) => {
        const img = stickerImage(p);
        if (img && !img.complete) img.onload = () => alive && setTick((t) => t + 1);
      });
      setTick((t) => t + 1);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, store]);
}

/* ---------------- 按轮廓剪贴纸 ---------------- */

function polyArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}
function smoothPath(ctx, pts) {
  const n = pts.length;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    if (i === 0) ctx.moveTo(p1[0], p1[1]);
    ctx.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6,
      p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6,
      p2[1] - (p3[1] - p1[1]) / 6,
      p2[0],
      p2[1]
    );
  }
  ctx.closePath();
}
function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}
function canvasToBlob(cv) {
  return new Promise((resolve) => {
    cv.toBlob(
      (b) => {
        if (b && b.type === "image/webp") resolve(b);
        else cv.toBlob((p) => resolve(p), "image/png");
      },
      "image/webp",
      0.86
    );
  });
}

// 把轮廓整理得规整一点：均匀取点，凹进去的地方往外补一半，再磨圆
function resamplePoly(pts, n) {
  const m = pts.length;
  const seg = [];
  let total = 0;
  for (let i = 0; i < m; i++) {
    const a = pts[i], b = pts[(i + 1) % m];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    seg.push(d);
    total += d;
  }
  if (total === 0) return pts;
  const out = [];
  let i = 0, acc = 0;
  for (let k = 0; k < n; k++) {
    const t = (k / n) * total;
    while (acc + seg[i] < t && i < m - 1) { acc += seg[i]; i++; }
    const a = pts[i], b = pts[(i + 1) % m];
    const f = seg[i] ? (t - acc) / seg[i] : 0;
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return out;
}
function convexHull(pts) {
  const p = pts.map((q) => q.slice()).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}
function nearestOnPoly(poly, q) {
  let best = poly[0], bd = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L)) : 0;
    const c = [a[0] + dx * t, a[1] + dy * t];
    const d = (c[0] - q[0]) ** 2 + (c[1] - q[1]) ** 2;
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}
function regularizePoly(pts) {
  let p = resamplePoly(pts, 48);
  const hull = convexHull(p);
  if (hull.length >= 3) p = p.map((q) => { const c = nearestOnPoly(hull, q); return [q[0] + (c[0] - q[0]) * 0.5, q[1] + (c[1] - q[1]) * 0.5]; });
  for (let it = 0; it < 2; it++) {
    const n = p.length;
    p = p.map((q, i) => { const a = p[(i - 1 + n) % n], b = p[(i + 1) % n]; return [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4]; });
  }
  return p;
}

// 返回 { blob, url, w, h }；没有位置信息时返回 null
async function cutSticker(photo, item) {
  const W = photo.width;
  const H = photo.height;
  let pts = null;
  if (item.outline && item.outline.length >= 6) {
    pts = item.outline.map(([y, x]) => [(x / 1000) * W, (y / 1000) * H]);
  }
  let box = item.box ? [(item.box[1] / 1000) * W, (item.box[0] / 1000) * H, (item.box[3] / 1000) * W, (item.box[2] / 1000) * H] : null;
  if (pts) {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const pb = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const pbArea = (pb[2] - pb[0]) * (pb[3] - pb[1]);
    // 轮廓太小或太怪就不用，改用方框
    if (pbArea < 400 || polyArea(pts) < pbArea * 0.35) pts = null;
    else {
      pts = regularizePoly(pts);
      const rx = pts.map((p) => p[0]);
      const ry = pts.map((p) => p[1]);
      box = [Math.min(...rx), Math.min(...ry), Math.max(...rx), Math.max(...ry)];
    }
  }
  if (!box) return null;
  const bw = box[2] - box[0];
  const bh = box[3] - box[1];
  if (bw < 16 || bh < 16) return null;
  const maxSide = 300;
  const s = Math.min(1.6, maxSide / Math.max(bw, bh));
  const border = Math.max(6, Math.round(Math.max(bw, bh) * s * 0.045));
  const cw = Math.round(bw * s + border * 2 + 2);
  const ch = Math.round(bh * s + border * 2 + 2);
  const cv = document.createElement("canvas");
  cv.width = cw;
  cv.height = ch;
  const ctx = cv.getContext("2d");
  ctx.translate(border + 1 - box[0] * s, border + 1 - box[1] * s);
  ctx.scale(s, s);
  const path = () => (pts ? smoothPath(ctx, pts) : roundRectPath(ctx, box[0], box[1], bw, bh, Math.min(bw, bh) * 0.14));
  ctx.lineJoin = "round";
  // 极淡的外边，白底上也看得见
  path();
  ctx.strokeStyle = "rgba(120,100,80,0.10)";
  ctx.lineWidth = (border * 2 + 2) / s;
  ctx.stroke();
  // 白边
  path();
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = (border * 2) / s;
  ctx.stroke();
  // 食物本身
  ctx.save();
  path();
  ctx.clip();
  ctx.drawImage(photo, 0, 0);
  ctx.restore();
  const blob = await canvasToBlob(cv);
  return { blob, url: URL.createObjectURL(blob), w: cw, h: ch };
}

/* ============================================================
   宽口玻璃罐（Matter.js 物理掉落）
   坐标按 360 宽的小样设计，再按实际宽度缩放
   ============================================================ */

function jarGeom(W, extra = 0) {
  const k = W / 360;
  const Y = (y) => (y - 66) * k;
  const ex = extra * k;
  return {
    k,
    H: Math.round(494 * k + ex),
    rim: { x: 52 * k, y: Y(136), w: 256 * k, h: 40 * k },
    neckL: 64 * k,
    neckR: 296 * k,
    neckY: Y(176),
    bodyL: 42 * k,
    bodyR: 318 * k,
    shoulderY: Y(222),
    bottom: Y(528) + ex,
    corner: 50 * k,
    lineY: Y(300),
    groundY: Y(470) + ex,
  };
}

function jarOutline(ctx, g) {
  ctx.beginPath();
  ctx.moveTo(g.neckL, g.neckY);
  ctx.quadraticCurveTo(g.bodyL, g.neckY + 12 * g.k, g.bodyL, g.shoulderY);
  ctx.lineTo(g.bodyL, g.bottom - g.corner);
  ctx.quadraticCurveTo(g.bodyL, g.bottom, g.bodyL + g.corner, g.bottom);
  ctx.lineTo(g.bodyR - g.corner, g.bottom);
  ctx.quadraticCurveTo(g.bodyR, g.bottom, g.bodyR, g.bottom - g.corner);
  ctx.lineTo(g.bodyR, g.shoulderY);
  ctx.quadraticCurveTo(g.bodyR, g.neckY + 12 * g.k, g.neckR, g.neckY);
  ctx.closePath();
}

function buildBackground(W, H, g, dpr) {
  const cv = document.createElement("canvas");
  cv.width = W * dpr;
  cv.height = H * dpr;
  const ctx = cv.getContext("2d");
  ctx.scale(dpr, dpr);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#FAF5EC");
  bg.addColorStop(0.55, "#F6F1E6");
  bg.addColorStop(1, "#E8EEE9");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const sun = ctx.createRadialGradient(W * 0.78, 0, 0, W * 0.78, 0, W * 0.9);
  sun.addColorStop(0, "rgba(255,240,175,0.85)");
  sun.addColorStop(1, "rgba(255,240,175,0)");
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, H);
  // 斜射的光
  ctx.fillStyle = "rgba(255,251,234,0.32)";
  ctx.beginPath();
  ctx.moveTo(W * 0.7, 0);
  ctx.lineTo(W * 0.84, 0);
  ctx.lineTo(W * 0.3, H);
  ctx.lineTo(W * 0.1, H);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,251,234,0.22)";
  ctx.beginPath();
  ctx.moveTo(W * 0.92, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W * 0.64, H);
  ctx.lineTo(W * 0.5, H);
  ctx.closePath();
  ctx.fill();
  // 虚化光斑
  const bokeh = (x, y, r, col) => {
    const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, col);
    gr.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  bokeh(W * 0.1, H * 0.08, 40 * g.k, "rgba(240,205,218,0.55)");
  bokeh(W * 0.9, H * 0.05, 32 * g.k, "rgba(240,228,200,0.6)");
  bokeh(W * 0.86, H * 0.5, 28 * g.k, "rgba(205,222,214,0.6)");
  bokeh(W * 0.06, H * 0.55, 30 * g.k, "rgba(247,228,180,0.55)");
  // 草地
  const gr = ctx.createLinearGradient(0, g.groundY, 0, H);
  gr.addColorStop(0, "rgba(227,214,191,0)");
  gr.addColorStop(0.35, "#E3D6BF");
  gr.addColorStop(1, "#D6C7AA");
  ctx.fillStyle = gr;
  ctx.fillRect(0, g.groundY, W, H - g.groundY);
  // 罐子的影子
  const sh = ctx.createRadialGradient(W / 2, g.bottom + 6 * g.k, 0, W / 2, g.bottom + 6 * g.k, 150 * g.k);
  sh.addColorStop(0, "rgba(120,105,80,0.32)");
  sh.addColorStop(1, "rgba(120,105,80,0)");
  ctx.save();
  ctx.translate(0, g.bottom + 6 * g.k);
  ctx.scale(1, 0.12);
  ctx.translate(0, -(g.bottom + 6 * g.k));
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.arc(W / 2, g.bottom + 6 * g.k, 150 * g.k, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // 罐子里面淡淡的底色
  jarOutline(ctx, g);
  ctx.fillStyle = "rgba(244,248,238,0.4)";
  ctx.fill();
  return cv;
}

function drawGlass(ctx, W, g) {
  const k = g.k;
  // 玻璃壁
  jarOutline(ctx, g);
  const gf = ctx.createLinearGradient(g.bodyL, 0, g.bodyR, 0);
  gf.addColorStop(0, "rgba(226,236,231,0.45)");
  gf.addColorStop(0.08, "rgba(255,255,255,0.10)");
  gf.addColorStop(0.5, "rgba(255,255,255,0.02)");
  gf.addColorStop(0.92, "rgba(255,255,255,0.10)");
  gf.addColorStop(1, "rgba(220,232,226,0.48)");
  ctx.fillStyle = gf;
  ctx.fill();
  ctx.strokeStyle = "rgba(160,182,172,0.95)";
  ctx.lineWidth = 2.4 * k;
  ctx.stroke();
  // 高光
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineCap = "round";
  ctx.lineWidth = 9 * k;
  ctx.beginPath();
  ctx.moveTo(g.bodyL + 19 * k, g.shoulderY + 18 * k);
  ctx.lineTo(g.bodyL + 19 * k, g.shoulderY + 220 * k);
  ctx.stroke();
  ctx.lineWidth = 3.5 * k;
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.moveTo(g.bodyL + 32 * k, g.shoulderY + 30 * k);
  ctx.lineTo(g.bodyL + 32 * k, g.shoulderY + 140 * k);
  ctx.stroke();
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 6 * k;
  ctx.beginPath();
  ctx.moveTo(g.bodyR - 20 * k, g.shoulderY + 24 * k);
  ctx.lineTo(g.bodyR - 20 * k, g.shoulderY + 200 * k);
  ctx.stroke();
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 4 * k;
  ctx.beginPath();
  ctx.moveTo(g.bodyL + 8 * k, g.bottom - 40 * k);
  ctx.quadraticCurveTo(g.bodyL + 10 * k, g.bottom - 7 * k, g.bodyL + 50 * k, g.bottom - 7 * k);
  ctx.lineTo(g.bodyR - 50 * k, g.bottom - 7 * k);
  ctx.quadraticCurveTo(g.bodyR - 10 * k, g.bottom - 7 * k, g.bodyR - 8 * k, g.bottom - 40 * k);
  ctx.stroke();
  ctx.globalAlpha = 1;
  // 目标线和小牌子
  ctx.save();
  ctx.setLineDash([5 * k, 5 * k]);
  ctx.strokeStyle = "rgba(201,154,85,0.8)";
  ctx.lineWidth = 1.6 * k;
  ctx.beginPath();
  ctx.moveTo(g.bodyL + 4 * k, g.lineY);
  ctx.lineTo(g.bodyR - 4 * k, g.lineY);
  ctx.stroke();
  ctx.restore();
  const tw = 62 * k;
  const th = 24 * k;
  const tx = g.bodyR - tw - 6 * k;
  roundRectPath(ctx, tx, g.lineY - th / 2, tw, th, th / 2);
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.fill();
  ctx.strokeStyle = "#E3CFA6";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = "#B07A3A";
  ctx.font = `700 ${11 * k}px ${FONT_BODY}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(g.label || "今日目标", tx + tw / 2, g.lineY + 0.5);
  // 厚玻璃瓶口
  const r = g.rim;
  roundRectPath(ctx, r.x, r.y, r.w, r.h, 12 * k);
  const rg = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
  rg.addColorStop(0, "#FFFFFF");
  rg.addColorStop(0.45, "#EEF3F0");
  rg.addColorStop(0.6, "#D9E4DE");
  rg.addColorStop(1, "#F6F9F7");
  ctx.fillStyle = rg;
  ctx.globalAlpha = 0.92;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = "rgba(165,186,176,0.95)";
  ctx.lineWidth = 2 * k;
  ctx.stroke();
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 4 * k;
  ctx.beginPath();
  ctx.moveTo(r.x + 16 * k, r.y + 10 * k);
  ctx.lineTo(r.x + r.w - 16 * k, r.y + 10 * k);
  ctx.stroke();
  ctx.lineWidth = 2.5 * k;
  ctx.globalAlpha = 0.8;
  [[18, 68], [98, 118], [178, 233]].forEach(([a, b]) => {
    ctx.beginPath();
    ctx.moveTo(r.x + a * k, r.y + 30 * k);
    ctx.lineTo(r.x + b * k, r.y + 30 * k);
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
}

export function FoodJar({ foods, target, store, tall = false, label = "今日目标" }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const worldRef = useRef(null);
  const [width, setWidth] = useState(0);
  const [tip, setTip] = useState(null);
  const total = Math.round(foodTotals(foods).kcal);
  useStickerUrls(store, foods);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => {
      const w = Math.min(400, Math.round(el.clientWidth));
      setWidth((prev) => (Math.abs(prev - w) > 4 ? w : prev));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !width) return undefined;
    const W = width;
    const g = jarGeom(W, tall ? 330 : 0);
    g.label = label;
    const H = g.H;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    const ctx = canvas.getContext("2d");
    const bg = buildBackground(W, H, g, dpr);

    const engine = Matter.Engine.create({ enableSleeping: true });
    engine.gravity.y = 1.1;
    const opt = { isStatic: true, friction: 0.25, restitution: 0.15 };
    const T = 60;
    const seg = (x1, y1, x2, y2) => {
      const len = Math.hypot(x2 - x1, y2 - y1);
      return Matter.Bodies.rectangle((x1 + x2) / 2, (y1 + y2) / 2, len, 10, { ...opt, angle: Math.atan2(y2 - y1, x2 - x1) });
    };
    const inset = 3 * g.k;
    Matter.Composite.add(engine.world, [
      Matter.Bodies.rectangle(W / 2, g.bottom - inset + T / 2, W, T, opt),
      Matter.Bodies.rectangle(g.bodyL + inset - T / 2, (g.shoulderY + g.bottom) / 2, T, g.bottom - g.shoulderY, opt),
      Matter.Bodies.rectangle(g.bodyR - inset + T / 2, (g.shoulderY + g.bottom) / 2, T, g.bottom - g.shoulderY, opt),
      seg(g.neckL + inset, g.neckY, g.bodyL + inset, g.shoulderY),
      seg(g.neckR - inset, g.neckY, g.bodyR - inset, g.shoulderY),
      Matter.Bodies.rectangle(g.neckL + inset - T / 2, g.neckY / 2 - 150, T, g.neckY + 300, opt),
      Matter.Bodies.rectangle(g.neckR - inset + T / 2, g.neckY / 2 - 150, T, g.neckY + 300, opt),
      seg(g.bodyL + inset, g.bottom - g.corner * 0.55, g.bodyL + g.corner * 0.55, g.bottom - inset),
      seg(g.bodyR - inset, g.bottom - g.corner * 0.55, g.bodyR - g.corner * 0.55, g.bottom - inset),
    ]);

    const areaLine = (g.bodyR - g.bodyL) * (g.bottom - g.lineY);
    const sizeFor = (f) => {
      const kc = Math.max(0, Number(f.kcal) || 0);
      const A = Math.max(900 * g.k * g.k, (kc / (target || 1500)) * areaLine * 1.3);
      const maxW = (g.neckR - g.neckL) * 0.66;
      if (f.img && f.iw && f.ih) {
        const a = f.iw / f.ih;
        let w = Math.sqrt(A * a);
        let h = Math.sqrt(A / a);
        const sc = Math.min(1, maxW / w, maxW / h);
        w *= sc;
        h *= sc;
        return { w, h, rect: true };
      }
      const d = Math.min(maxW, Math.sqrt(A));
      return { w: d, h: d, rect: false };
    };

    const state = { engine, g, bodies: new Map(), sizeFor };
    worldRef.current = state;

    let raf = 0;
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(32, now - last);
      last = now;
      Matter.Engine.update(engine, dt);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(bg, 0, 0, W, H);
      state.bodies.forEach((b) => {
        const { w, h } = b.plugin.size;
        const f = b.plugin.food;
        let src = null;
        if (f.img) {
          const im = stickerImage(f.img);
          if (im && im.complete && im.naturalWidth) src = im;
        }
        if (!src) {
          const e = emojiSticker(f.sticker);
          src = e.canvas;
        }
        ctx.save();
        ctx.translate(b.position.x, b.position.y);
        ctx.rotate(b.angle);
        ctx.shadowColor = "rgba(90,80,40,0.25)";
        ctx.shadowBlur = 6;
        ctx.shadowOffsetY = 3;
        if (src) {
          if (f.img && src.naturalWidth) ctx.drawImage(src, -w / 2, -h / 2, w, h);
          else {
            const d = Math.min(w, h);
            ctx.drawImage(src, -d / 2, -d / 2, d, d);
          }
        } else {
          ctx.fillStyle = "#fff";
          ctx.beginPath();
          ctx.arc(0, 0, Math.min(w, h) / 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      });
      drawGlass(ctx, W, g);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      Matter.Engine.clear(engine);
      worldRef.current = null;
    };
  }, [width, target, tall, label]);

  // 食物变化：新的掉下来，删掉的拿走，改了的换大小
  useEffect(() => {
    const st = worldRef.current;
    if (!st) return;
    const { engine, g, bodies, sizeFor } = st;
    const ids = new Set((foods || []).map((f) => f.id));
    bodies.forEach((b, id) => {
      if (!ids.has(id)) {
        Matter.Composite.remove(engine.world, b);
        bodies.delete(id);
      }
    });
    const fresh = bodies.size === 0;
    let delay = 0;
    (foods || []).forEach((f) => {
      const size = sizeFor(f);
      const old = bodies.get(f.id);
      if (old && Math.abs(old.plugin.size.w - size.w) < 0.6 && old.plugin.size.rect === size.rect) {
        old.plugin.food = f;
        return;
      }
      if (old) {
        Matter.Composite.remove(engine.world, old);
        bodies.delete(f.id);
      }
      const spawn = () => {
        if (worldRef.current !== st) return;
        const span = g.neckR - g.neckL - size.w;
        const x = g.neckL + size.w / 2 + Math.random() * Math.max(1, span);
        const y = -size.h - Math.random() * 30;
        const common = { restitution: 0.3, friction: 0.12, frictionAir: 0.014, density: 0.0012, angle: (Math.random() - 0.5) * 0.9 };
        const b = size.rect
          ? Matter.Bodies.rectangle(x, y, size.w * 0.9, size.h * 0.9, { ...common, chamfer: { radius: Math.min(size.w, size.h) * 0.3 } })
          : Matter.Bodies.circle(x, y, size.w * 0.42, common);
        Matter.Body.setAngularVelocity(b, (Math.random() - 0.5) * 0.2);
        b.plugin = { size, food: f };
        bodies.set(f.id, b);
        Matter.Composite.add(engine.world, b);
      };
      if (fresh) {
        setTimeout(spawn, delay);
        delay += tall ? 70 : 120;
      } else spawn();
    });
  }, [foods, width, target, tall, label]);

  const shake = () => {
    const st = worldRef.current;
    if (!st) return;
    st.bodies.forEach((b) => {
      Matter.Sleeping.set(b, false);
      Matter.Body.setVelocity(b, { x: (Math.random() - 0.5) * 8, y: -6 - Math.random() * 7 });
      Matter.Body.setAngularVelocity(b, (Math.random() - 0.5) * 0.35);
    });
  };

  const onTap = (e) => {
    const st = worldRef.current;
    const canvas = canvasRef.current;
    if (!st || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const p = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    const hit = Matter.Query.point(Array.from(st.bodies.values()), p)[0];
    if (!hit) {
      setTip(null);
      return;
    }
    setTip({ x: hit.position.x, y: hit.position.y - hit.plugin.size.h / 2, f: hit.plugin.food });
    Matter.Sleeping.set(hit, false);
    Matter.Body.setVelocity(hit, { x: (Math.random() - 0.5) * 3, y: -5 });
  };

  useEffect(() => {
    if (!tip) return undefined;
    const t = setTimeout(() => setTip(null), tip.f.parts ? 4500 : 2600);
    return () => clearTimeout(t);
  }, [tip]);

  return (
    <div ref={wrapRef} style={{ position: "relative", width: "100%", display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ position: "relative", width: width || "100%", borderRadius: 18, overflow: "hidden" }}>
        <canvas
          ref={canvasRef}
          onClick={onTap}
          aria-label={`食物罐子，今天已吃约 ${total} 大卡，目标 ${target} 大卡`}
          style={{ display: "block", cursor: "pointer", touchAction: "pan-y" }}
        />
        {tip && (
          <div
            style={{
              position: "absolute",
              left: Math.max(8, Math.min((width || 300) - 158, tip.x - 75)),
              top: Math.max(4, tip.y - 62 - (tip.f.parts ? Math.min(6, tip.f.parts.length) * 17 : 0)),
              width: 150,
              background: "rgba(45,42,38,0.9)",
              color: "#fff",
              borderRadius: 12,
              padding: "8px 10px",
              fontSize: 12,
              lineHeight: 1.45,
              pointerEvents: "none",
              boxShadow: "0 4px 14px rgba(0,0,0,0.18)",
            }}
          >
            <div style={{ fontWeight: 700, fontSize: 13 }}>
              {tip.f.dayLabel ? `${tip.f.dayLabel} · ` : ""}
              {tip.f.name}
            </div>
            <div>
              {tip.f.grams && !tip.f.parts ? `${tip.f.grams}g · ` : ""}
              {Math.round(tip.f.kcal)} 大卡
            </div>
            {tip.f.parts &&
              tip.f.parts.slice(0, 6).map((x, k) => (
                <div key={k} style={{ fontSize: 11, opacity: 0.85, display: "flex", justifyContent: "space-between", gap: 6 }}>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.name}</span>
                  <span>{Math.round(x.kcal)}</span>
                </div>
              ))}
          </div>
        )}
        <button
          onClick={shake}
          style={{
            position: "absolute",
            left: 10,
            top: 10,
            border: "1px solid rgba(255,255,255,0.8)",
            background: "rgba(255,255,255,0.75)",
            borderRadius: 20,
            padding: "6px 11px",
            fontSize: 12,
            fontWeight: 700,
            color: C.textSec,
            cursor: "pointer",
            fontFamily: FONT_BODY,
          }}
        >
          摇一摇
        </button>
      </div>
    </div>
  );
}

/* ---------------- 整齐排列 ---------------- */
function StickerThumb({ food, size }) {
  const ref = useRef(null);
  const [, setTick] = useState(0);
  const img = food.img ? stickerImage(food.img) : null;
  useEffect(() => {
    if (img && !img.complete) {
      img.addEventListener("load", () => setTick((t) => t + 1), { once: true });
    }
  }, [img]);
  useEffect(() => {
    if (img && img.complete && img.naturalWidth) return undefined;
    const e = emojiSticker(food.sticker);
    let raf = 0;
    const paint = () => {
      const cv = ref.current;
      if (!cv) return;
      if (!e.canvas) {
        raf = requestAnimationFrame(paint);
        return;
      }
      const ctx = cv.getContext("2d");
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(e.canvas, 0, 0, cv.width, cv.height);
    };
    paint();
    return () => cancelAnimationFrame(raf);
  }, [img, food.sticker, img && img.complete]);
  if (img && img.complete && img.naturalWidth) {
    return <img src={img.src} alt="" style={{ maxWidth: size, maxHeight: size, objectFit: "contain", filter: "drop-shadow(0 3px 5px rgba(90,80,40,0.22))" }} />;
  }
  return <canvas ref={ref} width={184} height={184} style={{ width: size * 0.82, height: size * 0.82, filter: "drop-shadow(0 3px 5px rgba(90,80,40,0.22))" }} />;
}

export function FoodGrid({ foods, store }) {
  useStickerUrls(store, foods);
  const list = foods || [];
  if (!list.length) {
    return <div style={{ textAlign: "center", color: C.textLight, fontSize: 13, padding: "40px 0" }}>还没吃东西</div>;
  }
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
      {list.map((f) => (
        <div key={f.id} style={{ background: "#FAF5EE", borderRadius: 16, padding: "14px 10px 12px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
          <div style={{ height: 120, display: "flex", alignItems: "center", justifyContent: "center", width: "100%" }}>
            <StickerThumb food={f} size={120} />
          </div>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: C.text, marginTop: 8, lineHeight: 1.35 }}>{f.name}</div>
          <div style={{ fontSize: 12, color: C.textLight, marginTop: 2 }}>{Math.round(f.kcal)} kcal</div>
          {f.parts && (
            <div style={{ fontSize: 11, color: C.textSec, marginTop: 4, lineHeight: 1.45 }}>
              {f.parts.map((x) => `${x.name} ${Math.round(x.kcal)}`).join(" · ")}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/* ============================================================
   饮食记录主体
   ============================================================ */
export function FoodLog({ foods, onChange, target, carbTarget, getToken, store, isPastDay }) {
  const list = foods || [];
  const tot = foodTotals(list);
  const [view, setView] = useState(() => {
    try {
      return localStorage.getItem("food-view") || "jar";
    } catch {
      return "jar";
    }
  });
  const [mode, setMode] = useState(null); // null | "photo" | "text"
  const [photo, setPhoto] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [busyStart, setBusyStart] = useState(0);
  const [, setSec] = useState(0);
  useEffect(() => {
    if (!busy) return undefined;
    const t = setInterval(() => setSec((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [busy]);
  const busyLabel = busy ? `${busy} ${Math.max(0, Math.round((Date.now() - busyStart) / 1000))} 秒` : "";
  const [err, setErr] = useState("");
  const [draft, setDraft] = useState(null);
  const [editId, setEditId] = useState(null);
  const fileRef = useRef(null);
  useStickerUrls(store, list);

  const switchView = (v) => {
    setView(v);
    try {
      localStorage.setItem("food-view", v);
    } catch {
      /* 无所谓 */
    }
  };

  const remaining = Math.round(target - tot.kcal);
  const hour = new Date().getHours();
  const showLow = list.length > 0 && tot.kcal < BMR && (isPastDay || hour >= 20);

  const reset = () => {
    if (draft) {
      draft.items.forEach((it) => it.cut && URL.revokeObjectURL(it.cut.url));
      if (draft.mealCut) URL.revokeObjectURL(draft.mealCut.url);
    }
    setMode(null);
    setPhoto(null);
    setNote("");
    setDraft(null);
    setErr("");
    setBusy("");
    if (fileRef.current) fileRef.current.value = "";
  };

  const pickPhoto = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setErr("");
    try {
      const data = await compressImage(file);
      setPhoto(data);
      setMode("photo");
      setDraft(null);
    } catch (ex) {
      setErr(ex.message);
    }
  };

  const analyze = async () => {
    setBusyStart(Date.now());
    setBusy("正在认食物…");
    setErr("");
    try {
      const token = await getToken();
      const r = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ image: mode === "photo" ? photo : "", note }),
      });
      let j = {};
      try {
        j = await r.json();
      } catch {
        j = {};
      }
      if (!r.ok) throw new Error(j.error || `识别失败（${r.status}）`);
      if (!j.items || !j.items.length) throw new Error("没认出食物，换个角度拍，或者加一句备注再试");
      let items = j.items.map((it) => ({ ...it, base: { ...it }, cut: null }));
      const meal = j.meal || null;
      let mealCut = null;
      if (mode === "photo" && photo) {
        setBusy("正在剪贴纸…");
        const img = await loadImage(photo);
        if (items.length > 1) {
          let mb = meal && meal.box;
          if (!mb) {
            const bs = items.map((it) => it.box).filter(Boolean);
            if (bs.length) mb = [Math.min(...bs.map((b) => b[0])), Math.min(...bs.map((b) => b[1])), Math.max(...bs.map((b) => b[2])), Math.max(...bs.map((b) => b[3]))];
          }
          try {
            mealCut = mb ? await cutSticker(img, { box: mb, outline: meal && meal.outline }) : null;
          } catch {
            mealCut = null;
          }
        }
        items = await Promise.all(
          items.map(async (it) => {
            try {
              return { ...it, cut: await cutSticker(img, it) };
            } catch {
              return it;
            }
          })
        );
      }
      const mealName = (meal && meal.name) || items.map((it) => it.name).join("、").slice(0, 30);
      setDraft({ items, note: j.note || "", fallback: !!j.fallback, merge: items.length > 1, mealName, mealCut });
    } catch (ex) {
      setErr(ex.message || "识别失败，稍后再试");
    } finally {
      setBusy("");
    }
  };

  const editDraft = (i, field, value) => {
    setDraft((d) => {
      const items = d.items.slice();
      const it = { ...items[i] };
      if (field === "grams") {
        const g = Math.max(0, Number(value) || 0);
        const ratio = it.base.grams ? g / it.base.grams : 1;
        it.grams = g;
        it.kcal = Math.round(it.base.kcal * ratio);
        it.protein = r1(it.base.protein * ratio);
        it.carbs = r1(it.base.carbs * ratio);
        it.fat = r1(it.base.fat * ratio);
      } else if (field === "kcal") {
        it.kcal = Math.max(0, Math.round(Number(value) || 0));
      } else {
        it[field] = value;
      }
      items[i] = it;
      return { ...d, items };
    });
  };
  const dropDraft = (i) =>
    setDraft((d) => {
      const it = d.items[i];
      if (it && it.cut) URL.revokeObjectURL(it.cut.url);
      return { ...d, items: d.items.filter((_, k) => k !== i) };
    });

  const confirm = async () => {
    setBusyStart(Date.now());
    setBusy("正在放进罐子…");
    const t = nowHHMM();
    const ready = draft.items.filter((it) => String(it.name || "").trim());
    const uploadCut = async (food, cut) => {
      if (!cut || !store) return;
      try {
        const ext = cut.blob.type === "image/webp" ? "webp" : "png";
        const path = await store.upload(`${food.id}.${ext}`, cut.blob);
        if (path) {
          urlCache.set(path, { url: cut.url, exp: Date.now() + 30 * 60 * 1000 });
          Object.assign(food, { img: path, iw: cut.w, ih: cut.h });
        }
      } catch {
        /* 上传失败就用小图标 */
      }
    };
    if (draft.merge && ready.length > 1) {
      const parts = ready.map((it) => ({
        name: String(it.name).trim().slice(0, 30),
        grams: r1(it.grams),
        kcal: Math.round(Number(it.kcal) || 0),
        protein: r1(it.protein),
        carbs: r1(it.carbs),
        fat: r1(it.fat),
      }));
      const sum = (k) => parts.reduce((a, x) => a + (Number(x[k]) || 0), 0);
      const biggest = ready.slice().sort((a, b) => (Number(b.kcal) || 0) - (Number(a.kcal) || 0))[0];
      const meal = {
        id: uid(),
        t,
        slot: slotForTime(t),
        name: String(draft.mealName || "").trim().slice(0, 30) || parts.map((x) => x.name).join("、").slice(0, 30),
        grams: r1(sum("grams")),
        kcal: Math.round(sum("kcal")),
        protein: r1(sum("protein")),
        carbs: r1(sum("carbs")),
        fat: r1(sum("fat")),
        sticker: (biggest && biggest.sticker) || "other",
        parts,
      };
      await uploadCut(meal, draft.mealCut);
      ready.forEach((it) => it.cut && URL.revokeObjectURL(it.cut.url));
      onChange([...list, meal]);
      setMode(null);
      setPhoto(null);
      setNote("");
      setDraft(null);
      setErr("");
      setBusy("");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    if (draft.mealCut) URL.revokeObjectURL(draft.mealCut.url);
    const added = await Promise.all(
      ready.map(async (it) => {
        const id = uid();
        const food = {
          id,
          t,
          slot: slotForTime(t),
          name: String(it.name).trim().slice(0, 30),
          grams: r1(it.grams),
          kcal: Math.round(Number(it.kcal) || 0),
          protein: r1(it.protein),
          carbs: r1(it.carbs),
          fat: r1(it.fat),
          sticker: it.sticker || "other",
        };
        if (it.cut && store) {
          try {
            const ext = it.cut.blob.type === "image/webp" ? "webp" : "png";
            const path = await store.upload(`${id}.${ext}`, it.cut.blob);
            if (path) {
              urlCache.set(path, { url: it.cut.url, exp: Date.now() + 30 * 60 * 1000 });
              Object.assign(food, { img: path, iw: it.cut.w, ih: it.cut.h });
            }
          } catch {
            /* 上传失败就用小图标 */
          }
        }
        return food;
      })
    );
    onChange([...list, ...added]);
    setMode(null);
    setPhoto(null);
    setNote("");
    setDraft(null);
    setErr("");
    setBusy("");
    if (fileRef.current) fileRef.current.value = "";
  };

  const updateFood = (id, patch) => onChange(list.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  const removeFood = (id) => {
    const f = list.find((x) => x.id === id);
    if (f && f.img && store) store.remove([f.img]).catch(() => {});
    onChange(list.filter((x) => x.id !== id));
  };

  const grouped = useMemo(() => {
    const m = {};
    list.forEach((f) => {
      const s = f.slot || slotForTime(f.t);
      (m[s] = m[s] || []).push(f);
    });
    return m;
  }, [list]);

  const bar = (label, val, goal, color) => {
    const pct = Math.min(100, goal ? (val / goal) * 100 : 0);
    return (
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: C.textSec, marginBottom: 4 }}>
          <span>{label}</span>
          <span style={{ whiteSpace: "nowrap" }}>
            {Math.round(val)}/{goal}g
          </span>
        </div>
        <div style={{ height: 7, borderRadius: 9, background: C.divider, overflow: "hidden" }}>
          <div style={{ width: `${pct}%`, height: "100%", borderRadius: 9, background: color, transition: "width .4s" }} />
        </div>
      </div>
    );
  };

  const segBtn = (on) => ({
    border: "none",
    borderRadius: 10,
    padding: "8px 6px",
    fontSize: 13,
    fontWeight: 700,
    cursor: "pointer",
    fontFamily: FONT_BODY,
    background: on ? C.card : "transparent",
    color: on ? C.accent : C.textSec,
    boxShadow: on ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
  });
  const btn = (primary) => ({
    border: primary ? "none" : `1px solid ${C.border}`,
    background: primary ? C.accent : C.card,
    color: primary ? "#fff" : C.textSec,
    borderRadius: 14,
    padding: "12px 14px",
    fontSize: 14,
    fontWeight: 700,
    fontFamily: FONT_BODY,
    cursor: "pointer",
    minHeight: 46,
  });
  const seg = (on) => ({
    flex: 1,
    height: 34,
    border: "none",
    borderRadius: 10,
    fontSize: 13,
    fontWeight: 700,
    cursor: "pointer",
    fontFamily: FONT_BODY,
    background: on ? C.card : "transparent",
    color: on ? C.accent : C.textSec,
    boxShadow: on ? "0 1px 4px rgba(0,0,0,0.08)" : "none",
  });
  const inputStyle = {
    border: `1px solid ${C.border}`,
    borderRadius: 10,
    padding: "8px 10px",
    fontSize: 16,
    fontFamily: FONT_BODY,
    color: C.text,
    background: "#FFFDFB",
    width: "100%",
    boxSizing: "border-box",
    outline: "none",
  };

  return (
    <div>
      <div style={{ background: C.card, borderRadius: 20, padding: "18px 14px 12px", boxShadow: "0 1px 4px rgba(0,0,0,0.04)", marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, flexWrap: "wrap", padding: "0 2px" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
            <span style={{ fontFamily: FONT_TITLE, fontSize: 34, fontWeight: 800, color: C.text, lineHeight: 1 }}>{Math.round(tot.kcal)}</span>
            <span style={{ fontSize: 13, color: C.textSec }}>/ {target} 大卡</span>
          </div>
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              padding: "4px 10px",
              borderRadius: 20,
              background: remaining >= 0 ? C.accentSoft : "#FBE9E7",
              color: remaining >= 0 ? C.accent : "#C0503A",
              whiteSpace: "nowrap",
            }}
          >
            {remaining >= 0 ? `还能吃 ${remaining}` : `超出 ${-remaining}`}
          </span>
        </div>
        <div style={{ display: "flex", gap: 12, margin: "14px 2px 12px" }}>
          {bar("蛋白质", tot.protein, PROTEIN_TARGET, "#933B5B")}
          {bar("碳水", tot.carbs, carbTarget, "#B3A882")}
          {bar("脂肪", tot.fat, FAT_TARGET, "#8FB0A5")}
        </div>
        <div style={{ display: "flex", gap: 4, background: "#F4EEE6", borderRadius: 12, padding: 3, marginBottom: 10 }}>
          <button style={seg(view === "jar")} onClick={() => switchView("jar")}>
            罐子
          </button>
          <button style={seg(view === "grid")} onClick={() => switchView("grid")}>
            整齐排列
          </button>
        </div>
        {view === "jar" ? <FoodJar foods={list} target={target} store={store} /> : <FoodGrid foods={list} store={store} />}
        {view === "jar" && (
          <div style={{ fontSize: 11, color: C.textLight, textAlign: "center", marginTop: 6 }}>
            {list.length ? "点贴纸看详情 · 贴纸越大热量越高 · 装到虚线就是今天的目标" : "还没吃东西，罐子空空的"}
          </div>
        )}
        {showLow && (
          <div style={{ marginTop: 12, background: C.blueLight, color: C.blue, borderRadius: 12, padding: "10px 12px", fontSize: 12.5, lineHeight: 1.6, fontWeight: 600 }}>
            今天吃得比基础代谢 {BMR} 还少。吃太少容易掉肌肉、睡不好，记得补一点，优先补蛋白质和主食。
          </div>
        )}
      </div>

      {!mode && !draft && (
        <>
          <div style={{ display: "flex", gap: 10, marginBottom: 6 }}>
            <label style={{ ...btn(true), flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
              拍照记一笔
              <input ref={fileRef} type="file" accept="image/*" onChange={pickPhoto} style={{ display: "none" }} />
            </label>
            <button style={{ ...btn(false), flex: 1 }} onClick={() => { setMode("text"); setErr(""); }}>
              打字记一笔
            </button>
          </div>
          <div style={{ fontSize: 11, color: C.textLight, margin: "0 4px 16px", lineHeight: 1.5 }}>
            吃任何东西都可以记。包装食品直接拍营养成分表最准。整张照片不保存，只留剪下来的食物贴纸。
          </div>
          {err && <div style={{ color: "#C0503A", fontSize: 12.5, margin: "-8px 4px 14px" }}>{err}</div>}
        </>
      )}

      {mode && !draft && (
        <div style={{ background: C.card, borderRadius: 16, padding: 14, boxShadow: "0 1px 4px rgba(0,0,0,0.04)", marginBottom: 16 }}>
          {mode === "photo" && photo && (
            <img src={photo} alt="待识别的食物照片" style={{ width: "100%", maxHeight: 240, objectFit: "cover", borderRadius: 12, display: "block", marginBottom: 10 }} />
          )}
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={mode === "text" ? 3 : 2}
            placeholder={mode === "text" ? "写下吃了什么和大概多少，比如：茶餐厅白切鸡饭，饭吃了一半" : "可选：写名字、重量或吃了多少会更准，比如 无糖豆浆、米饭150g、菠萝包只吃了一半"}
            style={{ ...inputStyle, resize: "vertical", lineHeight: 1.5 }}
          />
          {err && <div style={{ color: "#C0503A", fontSize: 12.5, marginTop: 8 }}>{err}</div>}
          <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
            <button style={{ ...btn(false), flex: 1 }} onClick={reset} disabled={!!busy}>
              取消
            </button>
            <button
              style={{ ...btn(true), flex: 2, opacity: busy || (mode === "text" && !note.trim()) ? 0.6 : 1 }}
              onClick={analyze}
              disabled={!!busy || (mode === "text" && !note.trim())}
            >
              {busyLabel || "开始识别"}
            </button>
          </div>
        </div>
      )}

      {draft && (
        <div style={{ background: C.card, borderRadius: 16, padding: 14, boxShadow: "0 1px 4px rgba(0,0,0,0.04)", marginBottom: 16, border: `2px solid ${C.accentLight}` }}>
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>认出了这些，不对可以直接改</div>
          <div style={{ fontSize: 11.5, color: C.textLight, marginBottom: 10 }}>改克数会自动换算热量</div>
          {draft.fallback && (
            <div style={{ fontSize: 12, color: C.blue, background: C.blueLight, borderRadius: 10, padding: "8px 10px", marginBottom: 10, lineHeight: 1.5 }}>
              今天主力模型的免费额度用完了，这次用的是备用模型，结果仅供参考。
            </div>
          )}
          {draft.items.length > 1 && (
            <div style={{ display: "flex", background: C.divider, borderRadius: 12, padding: 3, marginBottom: 10 }}>
              <button style={{ ...segBtn(draft.merge), flex: 1 }} onClick={() => setDraft((d) => ({ ...d, merge: true }))}>
                合成一餐
              </button>
              <button style={{ ...segBtn(!draft.merge), flex: 1 }} onClick={() => setDraft((d) => ({ ...d, merge: false }))}>
                分开记
              </button>
            </div>
          )}
          {draft.items.length > 1 && draft.merge && (
            <div style={{ display: "flex", alignItems: "center", gap: 10, background: C.accentSoft, borderRadius: 12, padding: 10, marginBottom: 8 }}>
              {draft.mealCut ? (
                <img src={draft.mealCut.url} alt="" style={{ width: 64, height: 64, objectFit: "contain", flexShrink: 0 }} />
              ) : null}
              <div style={{ flex: 1, minWidth: 0 }}>
                <input aria-label="这一餐的名字" value={draft.mealName} onChange={(e) => setDraft((d) => ({ ...d, mealName: e.target.value.slice(0, 30) }))} style={{ ...inputStyle, padding: "7px 8px" }} />
                <div style={{ fontSize: 12, color: C.textSec, marginTop: 6 }}>
                  一共 {Math.round(draft.items.reduce((a, it) => a + (Number(it.kcal) || 0), 0))} 大卡 · 记成一条、一张贴纸，下面是每样的明细
                </div>
              </div>
            </div>
          )}
          {draft.items.map((it, i) => (
            <div key={i} style={{ display: "grid", gridTemplateColumns: "52px minmax(0,1fr) 62px 62px 28px", gap: 6, alignItems: "center", padding: "8px 0", borderBottom: `1px solid ${C.divider}` }}>
              {it.cut ? (
                <img src={it.cut.url} alt="" style={{ width: 52, height: 52, objectFit: "contain" }} />
              ) : (
                <img src={`/stickers/${it.sticker || "other"}.png`} alt="" style={{ width: 40, height: 40, justifySelf: "center" }} />
              )}
              <input aria-label="名称" value={it.name} onChange={(e) => editDraft(i, "name", e.target.value)} style={{ ...inputStyle, padding: "7px 8px" }} />
              <label style={{ fontSize: 10, color: C.textLight }}>
                克
                <input aria-label="克数" type="number" inputMode="decimal" value={it.grams} onChange={(e) => editDraft(i, "grams", e.target.value)} style={{ ...inputStyle, padding: "6px" }} />
              </label>
              <label style={{ fontSize: 10, color: C.textLight }}>
                大卡
                <input aria-label="热量" type="number" inputMode="numeric" value={it.kcal} onChange={(e) => editDraft(i, "kcal", e.target.value)} style={{ ...inputStyle, padding: "6px" }} />
              </label>
              <button onClick={() => dropDraft(i)} aria-label="去掉这一项" style={{ border: "none", background: "none", color: C.textLight, fontSize: 18, cursor: "pointer" }}>
                ×
              </button>
            </div>
          ))}
          {draft.note && <div style={{ fontSize: 11.5, color: C.textSec, marginTop: 8, lineHeight: 1.5 }}>{draft.note}</div>}
          <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
            <button style={{ ...btn(false), flex: 1 }} onClick={reset} disabled={!!busy}>
              不要了
            </button>
            <button style={{ ...btn(true), flex: 2, opacity: draft.items.length && !busy ? 1 : 0.6 }} disabled={!draft.items.length || !!busy} onClick={confirm}>
              {busyLabel || "放进罐子"}
            </button>
          </div>
        </div>
      )}

      {list.length > 0 && (
        <div style={{ background: C.card, borderRadius: 16, padding: "6px 14px", boxShadow: "0 1px 4px rgba(0,0,0,0.04)", marginBottom: 18 }}>
          {SLOTS.filter((s) => grouped[s.key]).map((s) => {
            const items = grouped[s.key];
            const sub = Math.round(foodTotals(items).kcal);
            return (
              <div key={s.key} style={{ padding: "10px 0", borderBottom: `1px solid ${C.divider}` }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, fontWeight: 700, marginBottom: 6 }}>
                  <span>{s.label}</span>
                  <span style={{ color: C.textSec, fontWeight: 600 }}>{sub} 大卡</span>
                </div>
                {items.map((f) =>
                  editId === f.id ? (
                    <div key={f.id} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 64px 64px", gap: 6, padding: "6px 0" }}>
                      <input aria-label="名称" value={f.name} onChange={(e) => updateFood(f.id, { name: e.target.value.slice(0, 30) })} style={{ ...inputStyle, padding: "7px 8px" }} />
                      <input
                        aria-label="克数"
                        type="number"
                        inputMode="decimal"
                        value={f.grams}
                        onChange={(e) => {
                          const g = Math.max(0, Number(e.target.value) || 0);
                          const ratio = f.grams ? g / f.grams : 1;
                          updateFood(f.id, {
                            grams: g,
                            kcal: Math.round(f.kcal * ratio),
                            protein: r1(f.protein * ratio),
                            carbs: r1(f.carbs * ratio),
                            fat: r1(f.fat * ratio),
                            ...(f.parts
                              ? { parts: f.parts.map((x) => ({ ...x, grams: r1(x.grams * ratio), kcal: Math.round(x.kcal * ratio), protein: r1(x.protein * ratio), carbs: r1(x.carbs * ratio), fat: r1(x.fat * ratio) })) }
                              : {}),
                          });
                        }}
                        style={{ ...inputStyle, padding: "6px" }}
                      />
                      <input aria-label="热量" type="number" inputMode="numeric" value={f.kcal} onChange={(e) => updateFood(f.id, { kcal: Math.max(0, Math.round(Number(e.target.value) || 0)) })} style={{ ...inputStyle, padding: "6px" }} />
                      <button style={{ ...btn(false), gridColumn: "1 / -1", minHeight: 38, padding: "6px" }} onClick={() => setEditId(null)}>
                        改好了
                      </button>
                    </div>
                  ) : (
                    <div key={f.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "5px 0" }}>
                      <div style={{ width: 34, height: 34, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                        <StickerThumb food={f} size={34} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.name}</div>
                        <div style={{ fontSize: 11, color: C.textLight }}>
                          {f.t} · {f.parts ? `${f.parts.length} 样 · ` : f.grams ? `${f.grams}g · ` : ""}蛋白 {Math.round(f.protein)}g
                        </div>
                        {f.parts && (
                          <div style={{ fontSize: 11, color: C.textSec, lineHeight: 1.5, marginTop: 2 }}>
                            {f.parts.map((x) => `${x.name} ${Math.round(x.kcal)}`).join(" · ")}
                          </div>
                        )}
                      </div>
                      <span style={{ fontSize: 13, fontWeight: 700, whiteSpace: "nowrap" }}>{Math.round(f.kcal)}</span>
                      <button onClick={() => setEditId(f.id)} style={{ border: "none", background: "none", color: C.textSec, fontSize: 12, cursor: "pointer", padding: "8px 4px" }}>
                        改
                      </button>
                      <button onClick={() => removeFood(f.id)} style={{ border: "none", background: "none", color: C.textLight, fontSize: 12, cursor: "pointer", padding: "8px 4px" }}>
                        删
                      </button>
                    </div>
                  )
                )}
              </div>
            );
          })}
          <div style={{ fontSize: 11, color: C.textLight, padding: "8px 0" }}>AI 估算通常偏低，油多的菜实际可能更高。</div>
        </div>
      )}
    </div>
  );
}

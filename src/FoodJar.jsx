import { useEffect, useMemo, useRef, useState } from "react";
import Matter from "matter-js";

/* ============================================================
   饮食记录 + 食物罐子
   吃的每样东西拍照或打字，交给 /api/analyze 识别，
   结果变成贴纸掉进当天的玻璃罐里。贴纸大小跟热量走，
   罐子上的虚线是当天目标，装到线就是吃够了。
   照片不保存，只保存识别结果。
   ============================================================ */

const C = {
  card: "#FFFFFF",
  accent: "#E07A3A",
  accentLight: "#F5D5BF",
  accentSoft: "#FFF0E5",
  green: "#5A9E6F",
  greenSoft: "#F0F8F1",
  blue: "#5B8DB8",
  blueLight: "#E3EFF8",
  purple: "#8B7EC8",
  text: "#2D2A26",
  textSec: "#6B6560",
  textLight: "#9B9590",
  border: "#EDE6DD",
  divider: "#F0EAE2",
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

/* 贴纸图片缓存 */
const imgCache = new Map();
function stickerImg(key) {
  const k = key || "other";
  if (!imgCache.has(k)) {
    const img = new Image();
    img.src = `/stickers/${k}.png`;
    img.onerror = () => {
      if (k !== "other") img.src = "/stickers/other.png";
    };
    imgCache.set(k, img);
  }
  return imgCache.get(k);
}

/* 把照片压到 1024px 以内的 JPEG，省流量也更快 */
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const max = 1024;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const cv = document.createElement("canvas");
      cv.width = w;
      cv.height = h;
      cv.getContext("2d").drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(cv.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("这张图片打不开，换一张试试"));
    };
    img.src = url;
  });
}

/* ============================================================
   食物罐子：Matter.js 物理掉落
   ============================================================ */
export function FoodJar({ foods, target, height = 340 }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const worldRef = useRef(null);
  const [width, setWidth] = useState(0);
  const [tip, setTip] = useState(null);
  const total = Math.round(foodTotals(foods).kcal);

  // 跟着容器宽度走
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => {
      const w = Math.min(380, Math.round(el.clientWidth));
      setWidth((prev) => (Math.abs(prev - w) > 4 ? w : prev));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // 建世界：宽度或目标变了就重建
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !width) return undefined;
    const W = width;
    const H = height;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    const ctx = canvas.getContext("2d");

    const g = {
      x0: W * 0.15,
      x1: W * 0.85,
      top: H * 0.17,
      bot: H - 16,
      rad: Math.min(38, W * 0.1),
    };
    g.w = g.x1 - g.x0;
    g.lineY = g.bot - (g.bot - g.top) * 0.6;
    const areaLine = g.w * (g.bot - g.lineY);

    const engine = Matter.Engine.create({ enableSleeping: true });
    engine.gravity.y = 1.1;
    const wallOpt = { isStatic: true, friction: 0.2, restitution: 0.2 };
    const T = 60;
    const walls = [
      Matter.Bodies.rectangle(W / 2, g.bot + T / 2, W, T, wallOpt),
      Matter.Bodies.rectangle(g.x0 - T / 2, H / 2 - 200, T, H + 400, wallOpt),
      Matter.Bodies.rectangle(g.x1 + T / 2, H / 2 - 200, T, H + 400, wallOpt),
      Matter.Bodies.rectangle(g.x0 + g.rad * 0.3, g.bot - g.rad * 0.3, g.rad * 1.4, 14, { ...wallOpt, angle: Math.PI / 4 }),
      Matter.Bodies.rectangle(g.x1 - g.rad * 0.3, g.bot - g.rad * 0.3, g.rad * 1.4, 14, { ...wallOpt, angle: -Math.PI / 4 }),
    ];
    Matter.Composite.add(engine.world, walls);

    const radiusFor = (kcal) => {
      const k = Math.max(0, Number(kcal) || 0);
      const r = Math.sqrt(((k / (target || 1500)) * areaLine * 0.95) / Math.PI);
      return Math.max(13, Math.min(g.w * 0.3, r));
    };

    const state = { engine, g, bodies: new Map(), radiusFor, running: true };
    worldRef.current = state;

    let raf = 0;
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(32, now - last);
      last = now;
      Matter.Engine.update(engine, dt);
      draw(ctx, W, H, dpr, g, state);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      Matter.Engine.clear(engine);
      worldRef.current = null;
    };
  }, [width, height, target]);

  // 食物变化：新的掉下来，删掉的拿走，改了热量的换大小
  useEffect(() => {
    const st = worldRef.current;
    if (!st) return;
    const { engine, g, bodies, radiusFor } = st;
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
      const r = radiusFor(f.kcal);
      const old = bodies.get(f.id);
      if (old && Math.abs(old.plugin.r - r) < 0.5) {
        old.plugin.food = f;
        return;
      }
      if (old) {
        Matter.Composite.remove(engine.world, old);
        bodies.delete(f.id);
      }
      const spawn = () => {
        if (worldRef.current !== st) return;
        const x = g.x0 + r + Math.random() * Math.max(1, g.w - 2 * r);
        const b = Matter.Bodies.circle(x, -r - Math.random() * 30, r * 0.86, {
          restitution: 0.42,
          friction: 0.08,
          frictionAir: 0.012,
          density: 0.0012,
          angle: (Math.random() - 0.5) * 1.2,
        });
        Matter.Body.setAngularVelocity(b, (Math.random() - 0.5) * 0.25);
        b.plugin = { r, food: f };
        bodies.set(f.id, b);
        Matter.Composite.add(engine.world, b);
      };
      if (fresh) {
        setTimeout(spawn, delay);
        delay += 110;
      } else spawn();
    });
  }, [foods, width, height, target]);

  const shake = () => {
    const st = worldRef.current;
    if (!st) return;
    st.bodies.forEach((b) => {
      Matter.Sleeping.set(b, false);
      Matter.Body.setVelocity(b, { x: (Math.random() - 0.5) * 9, y: -6 - Math.random() * 8 });
      Matter.Body.setAngularVelocity(b, (Math.random() - 0.5) * 0.4);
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
    const f = hit.plugin.food;
    setTip({ x: hit.position.x, y: hit.position.y - hit.plugin.r, f });
    Matter.Sleeping.set(hit, false);
    Matter.Body.setVelocity(hit, { x: (Math.random() - 0.5) * 3, y: -5 });
  };

  useEffect(() => {
    if (!tip) return undefined;
    const t = setTimeout(() => setTip(null), 2600);
    return () => clearTimeout(t);
  }, [tip]);

  return (
    <div ref={wrapRef} style={{ position: "relative", width: "100%", display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ position: "relative", width: width || "100%", height }}>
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
              top: Math.max(4, tip.y - 62),
              width: 150,
              background: "rgba(45,42,38,0.92)",
              color: "#fff",
              borderRadius: 12,
              padding: "8px 10px",
              fontSize: 12,
              lineHeight: 1.45,
              pointerEvents: "none",
              boxShadow: "0 4px 14px rgba(0,0,0,0.18)",
            }}
          >
            <div style={{ fontWeight: 700, fontSize: 13 }}>{tip.f.name}</div>
            <div>
              {tip.f.grams ? `${tip.f.grams}g · ` : ""}
              {Math.round(tip.f.kcal)} 大卡
            </div>
          </div>
        )}
      </div>
      <button
        onClick={shake}
        style={{
          marginTop: 4,
          border: `1px solid ${C.border}`,
          background: "rgba(255,255,255,0.92)",
          borderRadius: 20,
          padding: "6px 10px",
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
  );
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function jarPath(ctx, g, pad = 0) {
  const { x0, x1, top, bot, rad } = g;
  const shoulder = 18;
  ctx.beginPath();
  ctx.moveTo(x0 + 14 - pad, top - shoulder);
  ctx.quadraticCurveTo(x0 - pad, top - shoulder + 2, x0 - pad, top + 6);
  ctx.lineTo(x0 - pad, bot - rad);
  ctx.quadraticCurveTo(x0 - pad, bot + pad, x0 + rad, bot + pad);
  ctx.lineTo(x1 - rad, bot + pad);
  ctx.quadraticCurveTo(x1 + pad, bot + pad, x1 + pad, bot - rad);
  ctx.lineTo(x1 + pad, top + 6);
  ctx.quadraticCurveTo(x1 + pad, top - shoulder + 2, x1 - 14 + pad, top - shoulder);
}

function draw(ctx, W, H, dpr, g, state) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  // 罐子后壁：淡淡的玻璃色
  jarPath(ctx, g);
  ctx.closePath();
  const back = ctx.createLinearGradient(g.x0, 0, g.x1, 0);
  back.addColorStop(0, "rgba(214,234,248,0.55)");
  back.addColorStop(0.5, "rgba(236,246,252,0.35)");
  back.addColorStop(1, "rgba(214,234,248,0.55)");
  ctx.fillStyle = back;
  ctx.fill();

  // 贴纸
  state.bodies.forEach((b) => {
    const r = b.plugin.r;
    const img = stickerImg(b.plugin.food.sticker);
    ctx.save();
    ctx.translate(b.position.x, b.position.y);
    ctx.rotate(b.angle);
    ctx.shadowColor = "rgba(0,0,0,0.12)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    if (img.complete && img.naturalWidth) {
      ctx.drawImage(img, -r, -r, r * 2, r * 2);
    } else {
      ctx.fillStyle = C.accentLight;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });

  // 目标线
  ctx.save();
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = "rgba(224,122,58,0.85)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(g.x0 + 4, g.lineY);
  ctx.lineTo(g.x1 - 4, g.lineY);
  ctx.stroke();
  ctx.restore();
  // 小旗子
  const fx = g.x1 + 6;
  ctx.fillStyle = C.accent;
  roundRectPath(ctx, fx, g.lineY - 11, Math.min(54, W - fx - 4), 22, 11);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = `700 11px ${FONT_BODY}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("目标", fx + Math.min(54, W - fx - 4) / 2, g.lineY + 1);

  // 玻璃轮廓和高光
  jarPath(ctx, g);
  ctx.strokeStyle = "rgba(122,160,190,0.75)";
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(g.x0 + 12, g.top + 22);
  ctx.lineTo(g.x0 + 12, g.top + (g.bot - g.top) * 0.45);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(g.x0 + 12, g.top + (g.bot - g.top) * 0.52);
  ctx.lineTo(g.x0 + 12, g.top + (g.bot - g.top) * 0.58);
  ctx.stroke();
  ctx.restore();

  // 盖子：奶油色加小格纹
  const lw = g.w * 0.86;
  const lx = W / 2 - lw / 2;
  const ly = g.top - 18 - 26;
  ctx.fillStyle = "#F7C9A9";
  roundRectPath(ctx, lx, ly, lw, 24, 10);
  ctx.fill();
  ctx.save();
  roundRectPath(ctx, lx, ly, lw, 24, 10);
  ctx.clip();
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  for (let x = lx - 24; x < lx + lw; x += 16) {
    ctx.fillRect(x, ly, 7, 24);
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(224,122,58,0.55)";
  ctx.lineWidth = 2;
  roundRectPath(ctx, lx, ly, lw, 24, 10);
  ctx.stroke();
}

/* ============================================================
   饮食记录主体
   ============================================================ */
export function FoodLog({ foods, onChange, target, carbTarget, getToken, isPastDay }) {
  const list = foods || [];
  const tot = foodTotals(list);
  const [mode, setMode] = useState(null); // null | "photo" | "text"
  const [photo, setPhoto] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [draft, setDraft] = useState(null); // 识别结果，确认前可改
  const [editId, setEditId] = useState(null);
  const fileRef = useRef(null);

  const remaining = Math.round(target - tot.kcal);
  const hour = new Date().getHours();
  const showLow = list.length > 0 && tot.kcal < BMR && (isPastDay || hour >= 20);

  const reset = () => {
    setMode(null);
    setPhoto(null);
    setNote("");
    setDraft(null);
    setErr("");
    setBusy(false);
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
    setBusy(true);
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
      setDraft({ items: j.items.map((it) => ({ ...it, base: { ...it } })), note: j.note || "" });
    } catch (ex) {
      setErr(ex.message || "识别失败，稍后再试");
    } finally {
      setBusy(false);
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
  const dropDraft = (i) => setDraft((d) => ({ ...d, items: d.items.filter((_, k) => k !== i) }));

  const confirm = () => {
    const t = nowHHMM();
    const added = draft.items
      .filter((it) => String(it.name || "").trim())
      .map((it) => ({
        id: uid(),
        t,
        slot: slotForTime(t),
        name: String(it.name).trim().slice(0, 30),
        grams: r1(it.grams),
        kcal: Math.round(Number(it.kcal) || 0),
        protein: r1(it.protein),
        carbs: r1(it.carbs),
        fat: r1(it.fat),
        sticker: it.sticker || "other",
      }));
    onChange([...list, ...added]);
    reset();
  };

  const updateFood = (id, patch) => onChange(list.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  const removeFood = (id) => onChange(list.filter((f) => f.id !== id));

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
      {/* 今日总量 + 罐子 */}
      <div style={{ background: C.card, borderRadius: 20, padding: "18px 16px 12px", boxShadow: "0 1px 4px rgba(0,0,0,0.04)", marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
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
        <div style={{ display: "flex", gap: 12, marginTop: 14 }}>
          {bar("蛋白质", tot.protein, PROTEIN_TARGET, C.accent)}
          {bar("碳水", tot.carbs, carbTarget, C.blue)}
          {bar("脂肪", tot.fat, FAT_TARGET, C.purple)}
        </div>
        <div style={{ marginTop: 10 }}>
          <FoodJar foods={list} target={target} />
        </div>
        <div style={{ fontSize: 11, color: C.textLight, textAlign: "center", marginTop: 2 }}>
          {list.length ? "点贴纸看详情 · 贴纸越大热量越高 · 装到虚线就是今天的目标" : "还没吃东西，罐子空空的"}
        </div>
        {showLow && (
          <div style={{ marginTop: 12, background: C.blueLight, color: C.blue, borderRadius: 12, padding: "10px 12px", fontSize: 12.5, lineHeight: 1.6, fontWeight: 600 }}>
            今天吃得比基础代谢 {BMR} 还少。吃太少容易掉肌肉、睡不好，记得补一点，优先补蛋白质和主食。
          </div>
        )}
      </div>

      {/* 记一笔 */}
      {!mode && !draft && (
        <div style={{ display: "flex", gap: 10, marginBottom: 6 }}>
          <label style={{ ...btn(true), flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
            拍照记一笔
            <input ref={fileRef} type="file" accept="image/*" onChange={pickPhoto} style={{ display: "none" }} />
          </label>
          <button style={{ ...btn(false), flex: 1 }} onClick={() => { setMode("text"); setErr(""); }}>
            打字记一笔
          </button>
        </div>
      )}
      {!mode && !draft && (
        <div style={{ fontSize: 11, color: C.textLight, margin: "0 4px 16px", lineHeight: 1.5 }}>
          吃任何东西都可以记。包装食品直接拍营养成分表最准。照片不会保存。
        </div>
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
            placeholder={mode === "text" ? "写下吃了什么和大概多少，比如：茶餐厅白切鸡饭，饭吃了一半" : "可选：写重量或做法会更准，比如 米饭150g、炒菜放了一勺油"}
            style={{ ...inputStyle, resize: "vertical", lineHeight: 1.5 }}
          />
          {err && <div style={{ color: "#C0503A", fontSize: 12.5, marginTop: 8 }}>{err}</div>}
          <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
            <button style={{ ...btn(false), flex: 1 }} onClick={reset} disabled={busy}>
              取消
            </button>
            <button
              style={{ ...btn(true), flex: 2, opacity: busy || (mode === "text" && !note.trim()) ? 0.6 : 1 }}
              onClick={analyze}
              disabled={busy || (mode === "text" && !note.trim())}
            >
              {busy ? "正在认食物…" : "开始识别"}
            </button>
          </div>
        </div>
      )}

      {draft && (
        <div style={{ background: C.card, borderRadius: 16, padding: 14, boxShadow: "0 1px 4px rgba(0,0,0,0.04)", marginBottom: 16, border: `2px solid ${C.accentLight}` }}>
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>认出了这些，不对可以直接改</div>
          <div style={{ fontSize: 11.5, color: C.textLight, marginBottom: 10 }}>改克数会自动换算热量</div>
          {draft.items.map((it, i) => (
            <div key={i} style={{ display: "grid", gridTemplateColumns: "40px minmax(0,1fr) 64px 64px 32px", gap: 6, alignItems: "center", padding: "8px 0", borderBottom: `1px solid ${C.divider}` }}>
              <img src={`/stickers/${it.sticker || "other"}.png`} alt="" style={{ width: 36, height: 36 }} />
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
            <button style={{ ...btn(false), flex: 1 }} onClick={reset}>
              不要了
            </button>
            <button style={{ ...btn(true), flex: 2, opacity: draft.items.length ? 1 : 0.6 }} disabled={!draft.items.length} onClick={confirm}>
              放进罐子
            </button>
          </div>
        </div>
      )}

      {/* 今天吃过的 */}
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
                      <img src={`/stickers/${f.sticker || "other"}.png`} alt="" style={{ width: 30, height: 30, flexShrink: 0 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.name}</div>
                        <div style={{ fontSize: 11, color: C.textLight }}>
                          {f.t} · {f.grams ? `${f.grams}g · ` : ""}蛋白 {Math.round(f.protein)}g
                        </div>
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

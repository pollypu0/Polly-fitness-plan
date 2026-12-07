// 分享数据的文字版：GET /api/share?t=口令&days=7 返回最近几天的纯文字小结，方便爸爸（或 AI）直接读。
// POST /api/share {t, day, text} 留言。数据都通过数据库函数按口令读写，这里不存任何密钥。

const SUPABASE_URL = "https://d7eb0h8g91hmdup7u4d0.baseapi.memfiredb.com";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImV4cCI6MzM1Mjg3MDcyNSwiaWF0IjoxNzc2MDcwNzI1LCJpc3MiOiJzdXBhYmFzZSJ9.POqHCgxmFPbP4epftN515TOYOpo_5_y35wAJLjAEbYw";

// 周一到周日：力量 力量 有氧 休息 力量 力量 休息
const TYPES = ["rest", "strength", "strength", "cardio", "rest", "strength", "strength"]; // 以 getUTCDay() 为下标，0=周日
const WEEKDAY = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const SLOT_LABEL = { breakfast: "早餐", lunch: "午餐", snack: "加餐", dinner: "晚餐" };

async function rpc(fn, body) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { ok: r.ok, data };
}

function hkToday() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}
function shiftDay(key, n) {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function slotOf(f) {
  if (f.slot) return f.slot;
  const [h, m] = String(f.t || "12:00").split(":").map(Number);
  const t = h * 60 + m;
  if (t >= 300 && t < 630) return "breakfast";
  if (t >= 630 && t < 870) return "lunch";
  if (t >= 1020 && t < 1260) return "dinner";
  return "snack";
}
const r0 = (n) => Math.round(Number(n) || 0);
function wOf(v) {
  return typeof v === "number" ? v : v && typeof v.w === "number" ? v.w : null;
}

function summarize(data, days) {
  const checkins = data.checkins || {};
  const weights = data.weights || {};
  const notes = Array.isArray(data.notes) ? data.notes : [];
  const today = hkToday();
  const out = [`宝宝的打卡（香港时间，今天 ${today}）`, ""];
  for (let i = 0; i < days; i++) {
    const key = shiftDay(today, -i);
    const type = TYPES[new Date(`${key}T00:00:00Z`).getUTCDay()];
    const rec = checkins[key] || {};
    const foods = (rec.foods || []).slice().sort((a, b) => String(a.t || "").localeCompare(String(b.t || "")));
    const sum = (k) => foods.reduce((s, f) => s + (Number(f[k]) || 0), 0);
    const kTarget = type === "rest" ? 1350 : 1500;
    const cTarget = type === "rest" ? 125 : 155;
    const water = type === "rest" ? 8 : 10;
    const train = type === "rest" ? "休息日" : rec.trainingDone ? "训练已完成" : "训练未打卡";
    out.push(`## ${key} ${WEEKDAY[new Date(`${key}T00:00:00Z`).getUTCDay()]} · ${train} · 喝水 ${rec.water || 0}/${water} 杯`);
    if (foods.length) {
      out.push(`热量 ${r0(sum("kcal"))}/${kTarget} 大卡，蛋白质 ${r0(sum("protein"))}/110g，碳水 ${r0(sum("carbs"))}/${cTarget}g，脂肪 ${r0(sum("fat"))}/45g`);
      for (const f of foods) {
        const parts = Array.isArray(f.parts) && f.parts.length > 1 ? `（${f.parts.map((p) => `${p.name} ${r0(p.kcal)}`).join("、")}）` : "";
        out.push(`- ${f.t || ""} ${SLOT_LABEL[slotOf(f)]} ${f.name} ${f.grams ? `${r0(f.grams)}g ` : ""}${r0(f.kcal)} 大卡，蛋白 ${r0(f.protein)}g${parts}`);
      }
    } else {
      out.push("没记吃的");
    }
    for (const n of notes.filter((x) => x.day === key)) out.push(`爸爸留言（${n.at}）：${n.text}`);
    out.push("");
  }
  const wk = Object.keys(weights).filter((k) => wOf(weights[k]) !== null).sort();
  if (wk.length) {
    const last = wk[wk.length - 1];
    const bf = weights[last] && typeof weights[last].bf === "number" ? `，体脂 ${weights[last].bf}%` : "";
    out.push(`最近体重：${last} ${wOf(weights[last])} kg${bf}`);
  }
  return out.join("\n");
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex");
  if (req.method === "POST") {
    let body = req.body;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch {
        body = {};
      }
    }
    const { t, day, text } = body || {};
    const r = await rpc("fitness_add_shared_note", { p_token: String(t || ""), p_day: String(day || hkToday()), p_text: String(text || "") });
    res.status(r.ok ? 200 : 400).json(r.ok ? { ok: true, note: r.data } : { ok: false, error: (r.data && r.data.message) || "失败" });
    return;
  }
  const t = String((req.query && req.query.t) || "");
  const days = Math.max(1, Math.min(31, parseInt((req.query && req.query.days) || "7", 10) || 7));
  const r = await rpc("fitness_get_shared", { p_token: t });
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  if (!r.ok) {
    res.status(502).send("暂时读不到数据，稍后再试。");
    return;
  }
  if (!r.data) {
    res.status(404).send("这个链接已经失效了。");
    return;
  }
  res.status(200).send(summarize(r.data, days));
}

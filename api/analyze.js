// 识图算热量接口：网页把照片（或文字）发到这里，这里转给 Gemini，返回每样食物的估算结果。
// Gemini 密钥只放在 Vercel 后台的环境变量 GEMINI_API_KEY 里，不会出现在网页代码中。

const SUPABASE_URL = "https://d7eb0h8g91hmdup7u4d0.baseapi.memfiredb.com";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImV4cCI6MzM1Mjg3MDcyNSwiaWF0IjoxNzc2MDcwNzI1LCJpc3MiOiJzdXBhYmFzZSJ9.POqHCgxmFPbP4epftN515TOYOpo_5_y35wAJLjAEbYw";

const STICKERS = [
  "rice", "noodles", "spaghetti", "bread", "croissant", "sandwich", "sweet_potato", "corn", "potato",
  "oats", "rice_ball", "dumpling", "bento", "curry", "sushi", "egg", "fried_egg", "chicken", "meat",
  "bacon", "fish", "shrimp", "tofu", "broccoli", "leafy", "salad", "carrot", "tomato", "cucumber",
  "mushroom", "eggplant", "banana", "apple", "orange", "grapes", "strawberry", "blueberries", "kiwi",
  "watermelon", "peach", "mango", "avocado", "milk", "soy_milk", "coffee", "tea", "bubble_tea", "drink",
  "nuts", "cheese", "soup", "hamburger", "pizza", "fries", "cookie", "cake", "chocolate", "candy",
  "ice_cream", "doughnut", "custard", "popcorn", "pancakes", "moon_cake", "other",
];

const PROMPT = `你是一名注册营养师，帮用户估算她这一口吃的东西的热量和营养。
用户在香港，常吃中式家常菜、茶餐厅、便利店食品。

要求：
1. 把照片里（或文字描述里）的每一份食物分开列出，用简体中文写名字。一碗面、一杯饮料、一个三明治各算一份；一盘里分得开的菜也可以分开。
2. 先估每份的可食用重量（克，熟重），再按常见营养数据库算热量和三大营养素。
3. 中式炒菜、茶餐厅菜要把看不见的烹调油算进去，宁可略高也不要低估。酱汁、勾芡、糖也要算。
4. 如果照片是包装食品的营养成分表，就严格按表上的数字和份量算。
5. 用户写的备注（重量、做法、吃了多少）优先于你从照片的判断。
6. sticker 从这个列表里选一个最像的：${STICKERS.join(", ")}。实在没有就用 other。
7. confidence 写 high、medium 或 low。
8. 如果有照片，给每一份食物标出它在照片里的位置，坐标都按 0 到 1000 归一化，先 y 后 x：
   box_2d 是 [ymin, xmin, ymax, xmax]；
   outline 是沿着这份食物外轮廓走一圈的点 [[y, x], ...]，12 到 20 个点，按顺序排列。
   食物装在碗、盘、杯子或包装里时，轮廓要把容器一起包进去，像把整份食物剪下来做成贴纸。
   没有照片时不要这两项。

只输出 JSON，格式：
{"items":[{"name":"番茄鸡蛋面","grams":450,"kcal":485,"protein":18,"carbs":70,"fat":14,"sticker":"noodles","confidence":"medium","box_2d":[120,80,520,560],"outline":[[130,300],[150,420],[300,550],[480,420],[500,300],[470,150],[300,90],[160,170]]}],"note":"一句话说明估算依据或不确定的地方"}`;

async function verifyUser(req) {
  const auth = req.headers["authorization"] || "";
  if (!auth.startsWith("Bearer ")) return false;
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: auth },
    });
    return r.ok;
  } catch {
    return false;
  }
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : 0;
}

function cleanBox(b) {
  if (!Array.isArray(b) || b.length !== 4) return null;
  const v = b.map(Number);
  if (v.some((n) => !Number.isFinite(n))) return null;
  const [y0, x0, y1, x1] = v.map((n) => Math.max(0, Math.min(1000, n)));
  if (y1 - y0 < 20 || x1 - x0 < 20) return null;
  return [y0, x0, y1, x1];
}
function cleanOutline(o) {
  if (!Array.isArray(o)) return null;
  const pts = o
    .filter((p) => Array.isArray(p) && p.length >= 2)
    .map((p) => [Number(p[0]), Number(p[1])])
    .filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .map((p) => [Math.max(0, Math.min(1000, p[0])), Math.max(0, Math.min(1000, p[1]))]);
  return pts.length >= 6 ? pts.slice(0, 80) : null;
}

function clean(data) {
  const items = Array.isArray(data && data.items) ? data.items : [];
  return {
    items: items.slice(0, 20).map((it) => ({
      name: String(it.name || "食物").slice(0, 30),
      grams: num(it.grams),
      kcal: Math.round(num(it.kcal)),
      protein: num(it.protein),
      carbs: num(it.carbs),
      fat: num(it.fat),
      sticker: STICKERS.includes(it.sticker) ? it.sticker : "other",
      confidence: ["high", "medium", "low"].includes(it.confidence) ? it.confidence : "medium",
      box: cleanBox(it.box_2d),
      outline: cleanOutline(it.outline),
    })),
    note: String((data && data.note) || "").slice(0, 200),
  };
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "只接受 POST" });
    return;
  }
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    res.status(500).json({ error: "还没在 Vercel 里设置 GEMINI_API_KEY" });
    return;
  }
  if (!(await verifyUser(req))) {
    res.status(401).json({ error: "请先登录" });
    return;
  }

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const note = String(body.note || "").slice(0, 300);
  const image = typeof body.image === "string" ? body.image : "";
  const m = image.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!m && !note.trim()) {
    res.status(400).json({ error: "没有收到照片或文字" });
    return;
  }

  const parts = [{ text: PROMPT }];
  if (m) parts.push({ inline_data: { mime_type: m[1], data: m[2] } });
  parts.push({ text: note.trim() ? `用户备注：${note}` : "用户没有写备注。" });

  // 免费额度每个模型分开算：Flash 各 20 次/天，Flash Lite 各 500 次/天。前面的用完自动换下一个。
  const MAIN = [process.env.GEMINI_MODEL, "gemini-3.8-flash", "gemini-3.6-flash", "gemini-3-flash-preview"].filter(Boolean);
  const LITE = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
  const models = [...new Set([...MAIN, ...LITE])];
  let lastErr = "";
  const started = Date.now();
  // 每个模型最多等一会儿，超时就换下一个（越往后越快）
  const call = async (model, withThinking, ms) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
      const generationConfig = { responseMimeType: "application/json" };
      if (withThinking) generationConfig.thinkingConfig = { thinkingLevel: "low" };
      return await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig }),
        signal: ctrl.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };
  for (const model of models) {
    const left = 280000 - (Date.now() - started);
    if (left < 8000) break;
    const ms = Math.min(LITE.includes(model) ? 60000 : 40000, left);
    try {
      let r = await call(model, true, ms);
      if (r.status === 400) {
        const t = await r.clone().text();
        if (/thinking/i.test(t)) r = await call(model, false, ms);
      }
      if (r.status === 404 || r.status === 429 || r.status === 503) {
        lastErr = r.status === 429 ? "quota" : `模型 ${model} 暂时不可用`;
        continue;
      }
      const j = await r.json();
      if (!r.ok) {
        lastErr = (j && j.error && j.error.message) || `Gemini 返回 ${r.status}`;
        continue;
      }
      const text = (j.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("");
      const s0 = text.indexOf("{");
      const e0 = text.lastIndexOf("}");
      const data = JSON.parse(text.slice(s0, e0 + 1));
      res.status(200).json({ ...clean(data), model, fallback: LITE.includes(model), ms: Date.now() - started });
      return;
    } catch (err) {
      lastErr = err && err.name === "AbortError" ? `模型 ${model} 太慢，已换下一个` : String(err && err.message ? err.message : err);
    }
  }
  res.status(502).json({ error: lastErr.includes("quota") || lastErr.includes("429") ? "今天的免费额度都用完了，香港时间下午 4 点左右会重置" : `识别失败：${lastErr}` });
}


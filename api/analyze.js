// 识图算热量接口：网页把照片（或文字）发到这里，这里转给 Gemini，返回每样食物的估算结果。
// Gemini 密钥只放在 Vercel 后台的环境变量 GEMINI_API_KEY 里，不会出现在网页代码中。

const SUPABASE_URL = "https://d8pfas8g91hmdup84jdg.baseapi.memfiredb.com";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImV4cCI6MzM1ODUyNDUyOSwiaWF0IjoxNzgxNzI0NTI5LCJpc3MiOiJzdXBhYmFzZSJ9.hpo_zkjHDBSEFfUOn8FmEWRoWTfnM8ZUl0r61lvjO2Y";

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
1. 把照片里（或文字描述里）的每一样食物分开列出，用简体中文写名字。
2. 先估每样的可食用重量（克，熟重），再按常见营养数据库算热量和三大营养素。
3. 中式炒菜、茶餐厅菜要把看不见的烹调油算进去，宁可略高也不要低估。酱汁、勾芡、糖也要算。
4. 如果照片是包装食品的营养成分表，就严格按表上的数字和份量算。
5. 用户写的备注（重量、做法、吃了多少）优先于你从照片的判断。
6. sticker 从这个列表里选一个最像的：${STICKERS.join(", ")}。实在没有就用 other。
7. confidence 写 high、medium 或 low。

只输出 JSON，格式：
{"items":[{"name":"米饭","grams":150,"kcal":174,"protein":3.9,"carbs":38,"fat":0.4,"sticker":"rice","confidence":"medium"}],"note":"一句话说明估算依据或不确定的地方"}`;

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

  const models = [process.env.GEMINI_MODEL, "gemini-3.6-flash", "gemini-3-flash-preview"].filter(Boolean);
  let lastErr = "";
  for (const model of models) {
    try {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({
            contents: [{ role: "user", parts }],
            generationConfig: { responseMimeType: "application/json" },
          }),
        }
      );
      if (r.status === 404) {
        lastErr = `模型 ${model} 不可用`;
        continue;
      }
      const j = await r.json();
      if (!r.ok) {
        lastErr = (j && j.error && j.error.message) || `Gemini 返回 ${r.status}`;
        if (r.status === 429) break;
        continue;
      }
      const text = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
      const s = text.indexOf("{");
      const e = text.lastIndexOf("}");
      const data = JSON.parse(text.slice(s, e + 1));
      res.status(200).json({ ...clean(data), model });
      return;
    } catch (err) {
      lastErr = String(err && err.message ? err.message : err);
    }
  }
  res.status(502).json({ error: lastErr.includes("quota") || lastErr.includes("429") ? "今天的免费额度用完了，明天再试" : `识别失败：${lastErr}` });
}


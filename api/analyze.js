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
1. 把照片里（或文字描述里）每一份入口的东西分开列出，用简体中文写名字。饮料也算，水、茶、黑咖啡、零卡汽水都要列，热量可以是 0。只要照片里有能吃或能喝的东西，items 就不能是空的。一碗面、一杯饮料、一个三明治各算一份；一盘里分得开的菜也可以分开。
2. 先估每份的可食用重量（克，熟重），再按常见营养数据库算热量和三大营养素。
3. 中式炒菜、茶餐厅菜要把看不见的烹调油算进去，宁可略高也不要低估。酱汁、勾芡、糖也要算。
4. 如果照片是包装食品或包装饮料，看得到营养成分表就严格按表上的数字和份量算；看不到表但认得出牌子和品名，就按这个产品常见的营养数据算，比如无糖茶、零卡汽水就是 0 或接近 0。
5. 用户写的文字说明优先于照片。食物是什么、品牌口味、重量、份数、吃了多少，都以用户写的为准，名字也用用户的叫法。用户写了几样，就按这几样分开列。照片只用来补用户没写到的东西，比如份量大小和位置。照片和文字对不上时按文字算，在 note 里提一句。
6. sticker 从这个列表里选一个最像的：${STICKERS.join(", ")}。实在没有就用 other。
7. confidence 写 high、medium 或 low。
8. 如果有照片，给每一份食物标出它在照片里的位置，坐标都按 0 到 1000 归一化，先 y 后 x：
   outline 是沿着这份食物外轮廓走一圈的点 [[y, x], ...]，12 到 24 个点，按顺序排列。
   食物装在碗、盘、杯子或包装里时，轮廓把容器一起包进去，像把整份食物剪下来做成贴纸。
   贴纸要形状简单、边缘圆润：只圈食物和容器的主体。杯子的把手、吸管、勺子、筷子、刀叉、手、包装袋撕开的边角和其他细长的突出部分都不要圈进去。带把手的杯子只圈杯身。
   box_2d 是 [ymin, xmin, ymax, xmax]，框住的范围和 outline 一样，也只框主体。
   没有照片时不要这两项。
9. 照片里有两份或以上食物时，再给一个 meal，代表这一整餐：
   meal.name 是这一餐的简短名字，比如"茶餐厅午餐"、"白切鸡饭套餐"，用户写了说明就照用户的叫法；
   meal.outline 把这一餐所有食物和碗盘一起圈成一张贴纸，像把整个托盘或这一桌饭剪下来，形状简单圆润，20 到 32 个点，先 y 后 x；
   meal.box_2d 框住同样的范围。把手、吸管、餐具、手照样不圈。
   没有照片、但写了两样以上时，meal 只给 name。只有一份食物时不要 meal。

只输出 JSON，格式：
{"items":[{"name":"番茄鸡蛋面","grams":450,"kcal":485,"protein":18,"carbs":70,"fat":14,"sticker":"noodles","confidence":"medium","box_2d":[120,80,520,560],"outline":[[130,300],[150,420],[300,550],[480,420],[500,300],[470,150],[300,90],[160,170]]}],"meal":{"name":"番茄鸡蛋面午餐","box_2d":[100,60,560,600],"outline":[[110,300],[140,460],[320,590],[540,430],[550,280],[480,120],[300,70],[150,150]]},"note":"一句话说明估算依据或不确定的地方"}`;

const WEEKLY_PROMPT = `你是用户的营养师兼健身教练，帮她看这一周的记录，写一段点评。
她在减脂：训练日目标 1500 大卡、休息日 1350 大卡，蛋白质每天 110g，基础代谢 1310 大卡。她以前很容易被体重数字搞得焦虑，所以体重只看三周平均的走向，不要拿一次称重下结论。
要求：
1. 用简体中文，口语，短句，像朋友聊天。3 到 5 句话。
2. 先说一件这周做得好的具体事情，再说最需要改的一到两件，每件给一个下周能直接照做的建议。
3. 有哪天吃得低于基础代谢，要提醒她别吃太少，不要夸她吃得少。
4. 记录少的天数不要乱猜，只说记录到的。
5. 不要用破折号，不要排比句，不要说教。
只输出 JSON：{"comment":"..."}`;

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
    meal:
      data && data.meal && typeof data.meal === "object"
        ? { name: String(data.meal.name || "").slice(0, 30), box: cleanBox(data.meal.box_2d), outline: cleanOutline(data.meal.outline) }
        : null,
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
  const weekly = typeof body.weekly === "string" ? body.weekly.slice(0, 4000) : "";
  const image = typeof body.image === "string" ? body.image : "";
  const m = image.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!weekly && !m && !note.trim()) {
    res.status(400).json({ error: "没有收到照片或文字" });
    return;
  }

  const parts = weekly ? [{ text: `${WEEKLY_PROMPT}\n\n这一周的记录：\n${weekly}` }] : [{ text: PROMPT }];
  if (!weekly && m) parts.push({ inline_data: { mime_type: m[1], data: m[2] } });
  if (!weekly) parts.push({ text: note.trim() ? `用户写的说明（以这个为准）：${note}` : "用户没有写文字说明。" });

  // 免费额度每个模型分开算：Flash 各 20 次/天，Flash Lite 各 500 次/天。前面的用完自动换下一个。
  const MAIN = [process.env.GEMINI_MODEL, "gemini-3.8-flash", "gemini-3.6-flash", "gemini-3-flash-preview"].filter(Boolean);
  const LITE = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
  const models = [...new Set([...MAIN, ...LITE])];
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
      if (r.status === 404 || r.status === 429 || r.status === 503) {
        lastErr = r.status === 429 ? "quota" : `模型 ${model} 暂时不可用`;
        continue;
      }
      const j = await r.json();
      if (!r.ok) {
        lastErr = (j && j.error && j.error.message) || `Gemini 返回 ${r.status}`;
        continue;
      }
      const text = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
      const s = text.indexOf("{");
      const e = text.lastIndexOf("}");
      const data = JSON.parse(text.slice(s, e + 1));
      if (weekly) {
        res.status(200).json({ comment: String((data && data.comment) || "").slice(0, 800), model });
        return;
      }
      res.status(200).json({ ...clean(data), model, fallback: LITE.includes(model) });
      return;
    } catch (err) {
      lastErr = String(err && err.message ? err.message : err);
    }
  }
  res.status(502).json({ error: lastErr.includes("quota") || lastErr.includes("429") ? "今天的免费额度都用完了，香港时间下午 4 点左右会重置" : `识别失败：${lastErr}` });
}


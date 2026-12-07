import { useState, useEffect, useCallback } from "react";
import {
  supabase,
  COLORS,
  fonts,
  dayColors,
  ymd,
  parseYmd,
  addDays,
  schedForDate,
  waterGoalFor,
  kcalTargetFor,
  carbTargetFor,
  wOf,
  bfOf,
} from "./FitnessPlan.jsx";
import { foodTotals, BMR } from "./FoodJar.jsx";

/* 分享页：爸爸打开 ?share=口令 的链接看到的页面。
   只读打卡、饮食、喝水、体重（不含经期），可以按天留言。 */

const PROTEIN_TARGET = 110;
const FAT_TARGET = 45;
const SLOTS = [
  { key: "breakfast", label: "早餐" },
  { key: "lunch", label: "午餐" },
  { key: "snack", label: "加餐" },
  { key: "dinner", label: "晚餐" },
];
const WEEKDAY = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const TYPE_LABEL = { strength: "力量日", cardio: "有氧日", rest: "休息日" };

function slotOf(f) {
  if (f.slot) return f.slot;
  const [h, m] = (f.t || "12:00").split(":").map(Number);
  const t = h * 60 + m;
  if (t >= 300 && t < 630) return "breakfast";
  if (t >= 630 && t < 870) return "lunch";
  if (t >= 1020 && t < 1260) return "dinner";
  return "snack";
}
function dayKcal(rec) {
  return rec && rec.foods && rec.foods.length ? Math.round(foodTotals(rec.foods).kcal) : null;
}
function shortDate(key) {
  const d = parseYmd(key);
  return `${d.getMonth() + 1}/${d.getDate()} ${WEEKDAY[d.getDay()]}`;
}

const card = {
  background: COLORS.card,
  borderRadius: 18,
  padding: "16px 16px",
  marginBottom: 14,
  boxShadow: "0 2px 10px rgba(0,0,0,0.04)",
};
const label = { fontSize: 11, letterSpacing: 2, fontWeight: 700, color: COLORS.accent, marginBottom: 10 };

function Bar({ name, value, target, color }) {
  const pct = target ? Math.min(100, (value / target) * 100) : 0;
  const over = value > target;
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display: "flex", fontSize: 12, color: COLORS.textSec, marginBottom: 3 }}>
        <span style={{ flex: 1 }}>{name}</span>
        <span style={{ fontWeight: 700, color: over ? "#C0625A" : COLORS.text }}>
          {Math.round(value)} / {target}
        </span>
      </div>
      <div style={{ height: 7, borderRadius: 4, background: COLORS.divider, overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", background: over ? "#C0625A" : color, borderRadius: 4 }} />
      </div>
    </div>
  );
}

export default function SharePage({ token }) {
  const today = ymd(new Date());
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [day, setDay] = useState(today);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [sendErr, setSendErr] = useState("");

  const load = useCallback(async () => {
    const { data: d, error } = await supabase.rpc("fitness_get_shared", { p_token: token });
    if (error) setErr("加载失败了，稍后刷新再试。");
    else if (!d) setErr("这个链接已经失效了。");
    else {
      setErr("");
      setData(d);
    }
  }, [token]);

  useEffect(() => {
    load();
    const onVis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [load]);

  const send = async () => {
    const t = text.trim();
    if (!t || sending) return;
    setSending(true);
    setSendErr("");
    const { error } = await supabase.rpc("fitness_add_shared_note", { p_token: token, p_day: day, p_text: t });
    if (error) setSendErr(error.message || "没发出去，再试一次。");
    else {
      setText("");
      await load();
    }
    setSending(false);
  };
  const removeNote = async (id) => {
    await supabase.rpc("fitness_delete_shared_note", { p_token: token, p_id: id });
    await load();
  };

  const shell = (children) => (
    <div style={{ minHeight: "100vh", background: COLORS.bg, fontFamily: fonts.body, color: COLORS.text }}>
      <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700;800&family=DM+Sans:wght@400;500;600;700&family=Noto+Sans+SC:wght@400;500;700&display=swap" rel="stylesheet" />
      <div style={{ maxWidth: 520, margin: "0 auto", padding: "34px 16px 40px" }}>{children}</div>
    </div>
  );

  if (err) return shell(<div style={{ textAlign: "center", padding: "80px 0", color: COLORS.textSec, fontSize: 14 }}>{err}</div>);
  if (!data) return shell(<div style={{ textAlign: "center", padding: "80px 0", color: COLORS.textLight, fontSize: 13 }}>加载中…</div>);

  const checkins = data.checkins || {};
  const weights = data.weights || {};
  const notes = Array.isArray(data.notes) ? data.notes : [];
  const rec = checkins[day] || {};
  const sched = schedForDate(day);
  const isRest = sched.type === "rest";
  const foods = (rec.foods || []).slice().sort((a, b) => String(a.t || "").localeCompare(String(b.t || "")));
  const tot = foodTotals(foods);
  const kTarget = kcalTargetFor(sched);
  const cTarget = carbTargetFor(sched);
  const waterGoal = waterGoalFor(day);
  const dayNotes = notes.filter((n) => n.day === day);
  const oldMeals = !foods.length && rec.meals ? ["breakfast", "lunch", "dinner"].filter((k) => rec.meals[k]) : [];
  const tone = dayColors[sched.type] || dayColors.rest;

  const weekKeys = Array.from({ length: 7 }, (_, i) => ymd(addDays(parseYmd(today), -6 + i)));
  const weightKeys = Object.keys(weights).filter((k) => wOf(weights[k]) !== null).sort();
  const lastW = weightKeys[weightKeys.length - 1];
  const prevW = weightKeys[weightKeys.length - 2];
  const wDiff = lastW && prevW ? Math.round((wOf(weights[lastW]) - wOf(weights[prevW])) * 10) / 10 : null;

  const navBtn = (disabled) => ({
    border: "none",
    background: COLORS.card,
    color: disabled ? COLORS.border : COLORS.textSec,
    width: 36,
    height: 36,
    borderRadius: "50%",
    fontSize: 18,
    cursor: disabled ? "default" : "pointer",
    boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
  });

  return shell(
    <>
      <div style={{ textAlign: "center", marginBottom: 20 }}>
        <div style={{ fontSize: 10, letterSpacing: 4, color: COLORS.accent, fontWeight: 700, marginBottom: 6 }}>SHARED WITH DADDY</div>
        <h1 style={{ fontFamily: fonts.title, fontSize: 28, fontWeight: 800, margin: 0 }}>宝宝的打卡</h1>
      </div>

      {/* 日期切换 */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
        <button style={navBtn(false)} onClick={() => setDay(ymd(addDays(parseYmd(day), -1)))} aria-label="前一天">‹</button>
        <div style={{ flex: 1, textAlign: "center" }}>
          <div style={{ fontSize: 17, fontWeight: 700 }}>{day === today ? "今天" : shortDate(day)}</div>
          <div style={{ fontSize: 12, color: COLORS.textSec }}>{day} · {sched.icon} {sched.title}</div>
        </div>
        <button style={navBtn(day >= today)} disabled={day >= today} onClick={() => setDay(ymd(addDays(parseYmd(day), 1)))} aria-label="后一天">›</button>
      </div>

      {/* 训练和喝水 */}
      <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
        <div style={{ ...card, flex: 1, marginBottom: 0, background: tone.bg }}>
          <div style={{ fontSize: 11, color: tone.accent, fontWeight: 700, marginBottom: 6 }}>{TYPE_LABEL[sched.type]}</div>
          <div style={{ fontSize: 16, fontWeight: 700 }}>{isRest ? "休息" : rec.trainingDone ? "✓ 练完了" : "还没打卡"}</div>
        </div>
        <div style={{ ...card, flex: 1, marginBottom: 0 }}>
          <div style={{ fontSize: 11, color: COLORS.green, fontWeight: 700, marginBottom: 6 }}>喝水</div>
          <div style={{ fontSize: 16, fontWeight: 700 }}>
            {rec.water || 0} <span style={{ fontSize: 12, color: COLORS.textSec, fontWeight: 500 }}>/ {waterGoal} 杯</span>
          </div>
        </div>
      </div>

      {/* 饮食 */}
      <div style={card}>
        <div style={label}>饮食</div>
        {foods.length ? (
          <>
            <Bar name="热量（大卡）" value={tot.kcal} target={kTarget} color={COLORS.accent} />
            <Bar name="蛋白质（g）" value={tot.protein} target={PROTEIN_TARGET} color="#B5728A" />
            <Bar name="碳水（g）" value={tot.carbs} target={cTarget} color="#C9A86A" />
            <Bar name="脂肪（g）" value={tot.fat} target={FAT_TARGET} color="#8FB0A5" />
            {tot.kcal < BMR && day < today && (
              <div style={{ fontSize: 12, color: "#C0625A", margin: "4px 0 6px" }}>这天吃得比基础代谢 {BMR} 还少。</div>
            )}
            {SLOTS.map((s) => {
              const list = foods.filter((f) => slotOf(f) === s.key);
              if (!list.length) return null;
              return (
                <div key={s.key} style={{ marginTop: 12 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: COLORS.textSec, marginBottom: 4 }}>
                    {s.label} · {Math.round(foodTotals(list).kcal)} 大卡
                  </div>
                  {list.map((f) => (
                    <div key={f.id} style={{ padding: "6px 0", borderTop: `1px solid ${COLORS.divider}` }}>
                      <div style={{ display: "flex", alignItems: "baseline", gap: 8, fontSize: 13.5 }}>
                        <span style={{ color: COLORS.textLight, fontSize: 11.5, width: 38 }}>{f.t || ""}</span>
                        <span style={{ flex: 1 }}>{f.name}</span>
                        <span style={{ fontWeight: 700 }}>{Math.round(f.kcal || 0)}</span>
                      </div>
                      <div style={{ fontSize: 11, color: COLORS.textLight, marginLeft: 46 }}>
                        {f.grams ? `${Math.round(f.grams)}g · ` : ""}蛋白 {Math.round(f.protein || 0)}g · 碳水 {Math.round(f.carbs || 0)}g · 脂肪 {Math.round(f.fat || 0)}g
                      </div>
                      {Array.isArray(f.parts) && f.parts.length > 1 && (
                        <div style={{ fontSize: 11, color: COLORS.textSec, marginLeft: 46, marginTop: 2 }}>
                          {f.parts.map((p) => `${p.name} ${Math.round(p.kcal || 0)}`).join(" · ")}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              );
            })}
          </>
        ) : oldMeals.length ? (
          <div style={{ fontSize: 13, color: COLORS.textSec }}>{oldMeals.map((k) => ({ breakfast: "早餐", lunch: "午餐", dinner: "晚餐" })[k]).join("、")} 已打卡（没有记热量）</div>
        ) : (
          <div style={{ fontSize: 13, color: COLORS.textLight }}>这天还没记吃的。</div>
        )}
      </div>

      {/* 留言 */}
      <div style={card}>
        <div style={label}>爸爸的留言 · {day === today ? "今天" : shortDate(day)}</div>
        {dayNotes.map((n) => (
          <div key={n.id} style={{ display: "flex", gap: 8, padding: "7px 0", borderTop: `1px solid ${COLORS.divider}` }}>
            <div style={{ flex: 1, fontSize: 13.5, lineHeight: 1.6 }}>
              {n.text}
              <div style={{ fontSize: 10.5, color: COLORS.textLight }}>{(n.at || "").replace("T", " ")}</div>
            </div>
            <button onClick={() => removeNote(n.id)} style={{ border: "none", background: "none", color: COLORS.textLight, fontSize: 12, cursor: "pointer" }}>删</button>
          </div>
        ))}
        <textarea
          aria-label="给宝宝留言"
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 500))}
          placeholder="给宝宝留句话，她打开 App 就能看到"
          rows={3}
          style={{ width: "100%", boxSizing: "border-box", marginTop: 8, border: `1px solid ${COLORS.border}`, borderRadius: 12, padding: "10px 12px", fontSize: 14, fontFamily: fonts.body, color: COLORS.text, background: COLORS.bg, resize: "vertical" }}
        />
        {sendErr && <div style={{ fontSize: 12, color: "#C0625A", marginTop: 4 }}>{sendErr}</div>}
        <button
          onClick={send}
          disabled={!text.trim() || sending}
          style={{ marginTop: 8, width: "100%", border: "none", borderRadius: 12, padding: "11px", fontSize: 14, fontWeight: 700, fontFamily: fonts.body, background: COLORS.accent, color: "#fff", opacity: !text.trim() || sending ? 0.5 : 1, cursor: "pointer" }}
        >
          {sending ? "发送中…" : "留言"}
        </button>
      </div>

      {/* 最近 7 天 */}
      <div style={card}>
        <div style={label}>最近 7 天</div>
        {weekKeys.map((k) => {
          const r = checkins[k] || {};
          const s = schedForDate(k);
          const kc = dayKcal(r);
          const target = kcalTargetFor(s);
          const train = s.type === "rest" ? "休" : r.trainingDone ? "✓" : "✗";
          return (
            <button
              key={k}
              onClick={() => setDay(k)}
              style={{ display: "flex", width: "100%", alignItems: "center", gap: 8, padding: "8px 6px", border: "none", borderTop: `1px solid ${COLORS.divider}`, background: k === day ? COLORS.accentSoft : "transparent", fontFamily: fonts.body, fontSize: 13, color: COLORS.text, cursor: "pointer", textAlign: "left", borderRadius: 8 }}
            >
              <span style={{ width: 74 }}>{shortDate(k)}</span>
              <span style={{ flex: 1, color: kc === null ? COLORS.textLight : kc > target ? "#C0625A" : COLORS.text }}>
                {kc === null ? "没记" : `${kc} / ${target}`}
              </span>
              <span style={{ width: 22, textAlign: "center", color: train === "✗" ? "#C0625A" : COLORS.textSec }}>{train}</span>
              <span style={{ width: 44, textAlign: "right", color: COLORS.textSec }}>💧{r.water || 0}</span>
            </button>
          );
        })}
      </div>

      {/* 体重 */}
      <div style={card}>
        <div style={label}>体重</div>
        {lastW ? (
          <div style={{ fontSize: 14 }}>
            <span style={{ fontSize: 22, fontWeight: 800, fontFamily: fonts.title }}>{wOf(weights[lastW])}</span> kg
            {bfOf(weights[lastW]) !== null && <span style={{ color: COLORS.textSec }}> · 体脂 {bfOf(weights[lastW])}%</span>}
            <div style={{ fontSize: 12, color: COLORS.textSec, marginTop: 4 }}>
              {lastW} 记录{wDiff !== null ? `，比上次 ${wDiff > 0 ? "+" : ""}${wDiff} kg` : ""}
            </div>
          </div>
        ) : (
          <div style={{ fontSize: 13, color: COLORS.textLight }}>还没有体重记录。</div>
        )}
      </div>

      <div style={{ fontSize: 11, color: COLORS.textLight, textAlign: "center", lineHeight: 1.6 }}>只有拿到这个链接的人能看到。经期记录不分享。</div>
    </>
  );
}

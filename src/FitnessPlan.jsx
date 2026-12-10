import { useState, useEffect, useMemo } from "react";
import { createClient } from "@supabase/supabase-js";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { FoodLog, FoodJar, foodTotals, BMR } from "./FoodJar.jsx";

export const COLORS = {
  bg: "#F8F3EA",
  card: "#FFFFFF",
  accent: "#933B5B",
  accentLight: "#EBCFDA",
  accentSoft: "#F8EBF0",
  green: "#6F8F86",
  greenLight: "#E2EAE5",
  greenSoft: "#EEF3EF",
  blue: "#7E9F97",
  blueLight: "#E3ECE8",
  purple: "#B5728A",
  purpleLight: "#F4E6EC",
  rest: "#9F9679",
  restLight: "#EEEBE0",
  text: "#3B2A31",
  textSec: "#76636A",
  textLight: "#A8989C",
  border: "#EADFD2",
  divider: "#F1E9DD",
};

const MENSTRUAL = {
  main: "#B5728A",
  deep: "#933B5B",
  soft: "#F5E6EC",
  pale: "#FBF3F6",
  ring: "#D9A9BB",
  border: "#EBCDD8",
};

export const fonts = {
  title: "'Playfair Display', Georgia, serif",
  body: "'DM Sans', 'Noto Sans SC', sans-serif",
};

export const dayColors = {
  strength: { bg: COLORS.accentSoft, accent: COLORS.accent, badge: COLORS.accentLight },
  cardio: { bg: COLORS.greenSoft, accent: COLORS.green, badge: COLORS.greenLight },
  rest: { bg: COLORS.restLight, accent: COLORS.rest, badge: "#E6E1D2" },
};

const weekSchedule = [
  { day: "周一", label: "MON", type: "strength", title: "臀腿 A + 爬坡", icon: "🍑" },
  { day: "周二", label: "TUE", type: "strength", title: "上肢 A（拉）+ 爬坡", icon: "💪" },
  { day: "周三", label: "WED", type: "cardio", title: "稳态爬坡", icon: "⛰️" },
  { day: "周四", label: "THU", type: "rest", title: "完全休息", icon: "😴" },
  { day: "周五", label: "FRI", type: "strength", title: "臀腿 B + 核心 + 爬坡", icon: "🍑" },
  { day: "周六", label: "SAT", type: "strength", title: "上肢 B（推拉）+ 递增爬坡", icon: "💪" },
  { day: "周日", label: "SUN", type: "rest", title: "完全休息", icon: "😴" },
];

// 燃脂心率：24 岁，最大心率约 191 到 196，取 65% 到 75%
const FAT_BURN_HR = "125 到 145 次/分";

const menstrualTips = {
  1: ["优先休息，给身体一点缓冲时间。", "温水少量多次，腹部注意保暖。", "如果疼痛或出血明显异常，及时就医。"],
  2: ["今天仍以恢复为主，不安排训练。", "可以适当补充富含铁和蛋白质的食物。", "困倦时早点休息，不必硬撑。"],
  3: ["继续观察身体感受，今天仍建议休息。", "保持补水，避免让自己过度疲劳。", "舒服的话可以做一点日常走动。"],
  later: ["先感受今天的精神和身体状态。", "需要休息就安心休息，不影响打卡。", "准备好恢复训练时，再选择“可以训练”。"],
};

const DIET_STANDARD = {
  train: { label: "训练日", days: "周一 二 三 五 六", kcal: 1500, protein: 110, carbs: 155, fat: 45 },
  rest: { label: "休息日", days: "周四 日", kcal: 1350, protein: 110, carbs: 125, fat: 45 },
  fiber: 25,
  rules: [
    { title: "吃饭时间", text: "起床先吃一小份再去练，比如一根香蕉加一杯豆浆，别完全空腹。练完回家吃早餐，这是练后的正餐。碳水的大头放在这顿和晚饭，12 点的便当正常吃。" },
    { title: "晚上要有碳水", text: "晚饭别完全不吃主食，碳水能帮助入睡。晚饭离睡觉留 2 到 3 小时。" },
    { title: "蛋白质分开吃", text: "110g 分到三餐和一次加餐里，每餐 25 到 35g，比一顿吃很多更好吸收。" },
    { title: "纤维和水", text: "每天纤维 25g：每餐一拳以上蔬菜，主食换一部分成燕麦、红薯、糙米。蛋白质吃得多更要多喝水。" },
    { title: "咖啡因", text: "咖啡、奶茶、预锻炼饮料都放在下午两点前。" },
    { title: "最低线", text: "一天不要低于 1310 大卡（基础代谢）。吃太少会掉肌肉、睡不好。" },
    { title: "鱼油", text: "照旧每天早餐 2 粒。" },
  ],
};

const trainingDetails = [
  {
    day: "周一",
    title: "臀腿 A",
    exercises: [
      { section: "力量 约 40 分钟" },
      { name: "宽站距腿推", sets: "4 × 12", cue: "⑧ 腿推机。脚放踏板偏上、比肩宽，脚尖微微外开，用脚跟发力推", alt: "腿推机坏着时：腿屈伸 4 × 12" },
      { name: "臀推机", sets: "4 × 12", cue: "⑫ 臀推机。腰带系在髋部，顶到大腿和身体成一条线，夹臀停 1 秒，肋骨别外翻" },
      { name: "腿弯举", sets: "4 × 12", cue: "腿屈伸/腿弯举二合一，用弯举那一边。勾到底停一下，慢慢放回去，别甩" },
      { name: "前倾髋外展 超级组", sets: "4 × (12+12)", cue: "⑩ 内收外展二合一，用 Abduction（外展）那一边。上身前倾，先慢 12 次再快 12 次" },
    ],
    cardio: { title: "爬坡 20 分钟", detail: "坡度 10 到 12，速度 4.0 到 4.5，稳着走" },
  },
  {
    day: "周二",
    title: "上肢 A（以拉为主）",
    exercises: [
      { section: "力量 约 35 分钟" },
      { name: "高位下拉", sets: "4 × 10-12", cue: "下拉机配宽杆。肩膀先往下沉，手肘往口袋方向拉，身体别后仰太多" },
      { name: "坐姿划船", sets: "4 × 10-12", cue: "下拉机的划船位，没有就用双拉力器坐着划。挺胸，手肘贴着身体往后拉，夹背停 1 秒" },
      { name: "面拉", sets: "3 × 15", cue: "双拉力器接绳子，滑轮调到脸的高度。绳子拉向额头，手肘比手腕高，最后手往外转" },
      { name: "反向飞鸟", sets: "3 × 15", cue: "蝴蝶机 Rear Delt 那一面，面朝机器坐。手臂微屈往两边打开，用上背发力，别耸肩" },
    ],
    cardio: { title: "爬坡 20 分钟", detail: "稳态：坡度 10 到 12，速度 4.2 到 4.5" },
  },
  {
    day: "周三",
    title: "稳态爬坡",
    exercises: [],
    cardio: { title: "爬坡 40 分钟", detail: "热身 5 分钟，燃脂 30 分钟（坡度 10 到 12，速度 4.2 到 4.5），冷身 5 分钟。累的时候换成在外面走够一万步，也算完成。" },
  },
  {
    day: "周五",
    title: "臀腿 B（偏臀）+ 核心",
    exercises: [
      { section: "力量 约 35 分钟" },
      { name: "腿推", sets: "3 × 12", cue: "⑧ 腿推机。双脚与肩同宽，膝盖别内扣，推到快伸直就停，膝盖不锁死", alt: "腿推机坏着时：腿屈伸 3 × 12" },
      { name: "单腿臀桥", sets: "3 × 每边 12", cue: "脚跟发力，顶起停 1 秒，骨盆别歪。太轻就在最高点停 3 秒" },
      { name: "腿弯举", sets: "3 × 12", cue: "腿屈伸/腿弯举二合一，用弯举那一边。慢慢放下，别甩" },
      { name: "髋外展机", sets: "3 × 15", cue: "⑩ 内收外展二合一，用外展那一边。上身微微前倾，感觉臀侧在用力" },
      { section: "核心 约 10 分钟" },
      { name: "腹部机卷腹", sets: "3 × 15", cue: "⑬ 腹背二合一，用 AB（腹部）那一边。用腹部把上身往下卷，别用手拉" },
      { name: "死虫", sets: "3 × 每边 10", cue: "下背始终贴地，对侧手脚慢慢伸" },
      { name: "平板支撑", sets: "3 × 30-45 秒", cue: "屁股别翘也别塌，正常呼吸" },
    ],
    cardio: { title: "爬坡间歇 20 分钟", detail: "速度 4.5 坡度 12 走 5 分钟，再坡度 15 速度 4.8 走 5 分钟，循环 2 轮" },
  },
  {
    day: "周六",
    title: "上肢 B（推拉都有）",
    exercises: [
      { section: "力量 约 35 分钟" },
      { name: "器械推肩", sets: "3 × 10-12", cue: "③ 推胸推肩二合一，用推肩的位置。背贴紧靠垫，核心收紧，别塌腰" },
      { name: "跪姿俯卧撑", sets: "3 × 8-12", cue: "身体一条直线，胸口贴近地面", alt: "也可以换成 ③ 的推胸，3 × 10-12" },
      { name: "拉力器单手划船", sets: "3 × 每边 10-12", cue: "双拉力器装单手把手，滑轮调到胸口高度。站稳，手肘往后拉，夹背停 1 秒" },
      { name: "窄握高位下拉", sets: "3 × 12", cue: "下拉机配窄握把手（旁边架子上有）。掌心相对，拉到胸口上方" },
      { name: "侧平举机", sets: "3 × 15", cue: "② 侧平举机。手肘微屈，抬到肩膀高度就停，重量轻一点" },
    ],
    cardio: { title: "递增爬坡 25 分钟", detail: "速度 4.2 到 4.8，坡度 8、10、12 每 5 分钟加一档，到顶回到 8 循环。不空腹做。" },
  },
];

const catColors = {
  碳水: { bg: "#FFF3E0", color: "#E07A3A" },
  蛋白质: { bg: "#FCE4EC", color: "#C0625A" },
  蔬菜: { bg: "#E8F5E9", color: "#5A9E6F" },
  水果: { bg: "#F3E5F5", color: "#8B7EC8" },
  脂肪: { bg: "#FFF8E1", color: "#C4A040" },
  补剂: { bg: "#E3EFF8", color: "#5B8DB8" },
  训练: { bg: COLORS.accentLight, color: COLORS.accent },
};

function CatBadge({ cat }) {
  const c = catColors[cat] || { bg: "#eee", color: "#888" };
  return (
    <span
      style={{
        fontSize: 10,
        fontWeight: 700,
        padding: "2px 8px",
        borderRadius: 4,
        background: c.bg,
        color: c.color,
        letterSpacing: 1,
        whiteSpace: "nowrap",
        fontFamily: fonts.body,
      }}
    >
      {cat}
    </span>
  );
}

function TypeBadge({ type }) {
  const labels = { strength: "力量", cardio: "有氧", rest: "休息" };
  const c = dayColors[type];
  return (
    <span
      style={{
        fontSize: 10,
        fontWeight: 700,
        padding: "3px 10px",
        borderRadius: 20,
        background: c.accent,
        color: "#fff",
        letterSpacing: 1,
      }}
    >
      {labels[type]}
    </span>
  );
}

function PlanScreen({ user, onSignOut }) {
  stickerStore.uid = user.id;
  const [activeTab, setActiveTab] = useState("checkin");
  const [checkins, setCheckins] = useState({});
  const [weights, setWeights] = useState({});
  const [menstrual, setMenstrual] = useState({ days: {}, restConfirmed: {} });
  const [loaded, setLoaded] = useState(false);
  const [share, setShare] = useState(null);
  const [daddyNotes, setDaddyNotes] = useState([]);
  const [weeklyNotes, setWeeklyNotes] = useState({});
  const [showShare, setShowShare] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [c, w, m, sh, dn, wn] = await Promise.all([
        loadKey(user.id, "checkins"),
        loadKey(user.id, "weights"),
        loadKey(user.id, "menstrual"),
        loadKey(user.id, "share"),
        loadKey(user.id, "daddy_notes"),
        loadKey(user.id, "weekly_notes"),
      ]);
      setWeeklyNotes(wn && typeof wn === "object" ? wn : {});
      if (!alive) return;
      setShare(sh && sh.token ? sh : null);
      setDaddyNotes(Array.isArray(dn) ? dn : []);
      setCheckins(c || {});
      setWeights(w || {});
      setMenstrual({
        days: m && m.days ? m.days : {},
        restConfirmed: m && m.restConfirmed ? m.restConfirmed : {},
      });
      setLoaded(true);
    })();
    return () => {
      alive = false;
    };
  }, [user.id]);

  const updateCheckins = (next) => {
    setCheckins(next);
    saveKey(user.id, "checkins", next);
  };
  const updateWeights = (next) => {
    setWeights(next);
    saveKey(user.id, "weights", next);
  };
  const updateMenstrual = (next) => {
    setMenstrual(next);
    saveKey(user.id, "menstrual", next);
  };
  const updateWeeklyNotes = (next) => {
    setWeeklyNotes(next);
    saveKey(user.id, "weekly_notes", next);
  };
  const updateShare = (next) => {
    setShare(next);
    saveKey(user.id, "share", next || { token: null });
  };

  // 爸爸的留言由分享页写进数据库，这里只读；切回 App 时重新拉一次
  useEffect(() => {
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      const dn = await loadKey(user.id, "daddy_notes");
      if (Array.isArray(dn)) setDaddyNotes(dn);
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [user.id]);


  const tabs = [
    { id: "checkin", label: "每日打卡" },
    { id: "week", label: "本周" },
    { id: "weight", label: "体重记录" },
    { id: "schedule", label: "周计划" },
    { id: "diet", label: "饮食标准" },
    { id: "training", label: "训练动作" },
    { id: "relax", label: "睡前放松" },
    { id: "notes", label: "注意事项" },
  ];

  return (
    <div style={{ minHeight: "100vh", background: COLORS.bg, fontFamily: fonts.body, color: COLORS.text }}>
      <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700;800&family=DM+Sans:wght@400;500;600;700&family=Noto+Sans+SC:wght@400;500;700&display=swap" rel="stylesheet" />

      {/* Header */}
      <div style={{ textAlign: "center", padding: "40px 20px 20px", position: "relative" }}>
        <div style={{ position: "absolute", top: 14, right: 16, display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 11, color: COLORS.textLight, maxWidth: 130, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user.email}</span>
          <button onClick={() => setShowShare(true)} style={{ fontSize: 11, fontWeight: 700, color: "#fff", background: COLORS.accent, border: "none", borderRadius: 20, padding: "5px 10px", cursor: "pointer", fontFamily: fonts.body, display: "none" }}>
            分享给爸爸
          </button>
          <button onClick={onSignOut} style={{ fontSize: 11, fontWeight: 600, color: COLORS.textSec, background: COLORS.card, border: `1px solid ${COLORS.border}`, borderRadius: 20, padding: "4px 10px", cursor: "pointer", fontFamily: fonts.body }}>
            退出
          </button>
        </div>
        <div style={{ fontSize: 10, letterSpacing: 4, color: COLORS.accent, fontWeight: 700, marginBottom: 8, textTransform: "uppercase" }}>
          CUSTOM FITNESS PLAN
        </div>
        <h1 style={{ fontFamily: fonts.title, fontSize: 32, fontWeight: 800, margin: "0 0 6px", color: COLORS.text, lineHeight: 1.2 }}>
          减脂塑形计划
        </h1>
        <p style={{ fontSize: 13, color: COLORS.textSec, margin: 0, lineHeight: 1.5 }}>
          力量 4 天 · 爬坡 6 次 · 休息 2 天
        </p>
        <p style={{ fontSize: 12, color: COLORS.textLight, margin: "4px 0 0" }}>
          8:00 开练 · 训练日 1500 · 休息日 1350 大卡 · 保护睡眠
        </p>
      </div>

      {showShare && (
        <SharePanel share={share} onShareChange={updateShare} notes={daddyNotes} onClose={() => setShowShare(false)} />
      )}

      {/* Tabs */}
      <div style={{ display: "flex", gap: 6, padding: "0 16px 16px", overflowX: "auto", scrollbarWidth: "none" }}>
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            style={{
              padding: "8px 16px",
              borderRadius: 24,
              border: "none",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
              whiteSpace: "nowrap",
              fontFamily: fonts.body,
              transition: "all 0.2s ease",
              background: activeTab === t.id ? COLORS.accent : COLORS.card,
              color: activeTab === t.id ? "#fff" : COLORS.textSec,
              boxShadow: activeTab === t.id ? "0 2px 12px rgba(147,59,91,0.28)" : "0 1px 3px rgba(0,0,0,0.06)",
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div style={{ padding: "0 16px 40px" }}>
        {activeTab === "checkin" &&
          (loaded ? (
            <CheckinView
              checkins={checkins}
              onChange={updateCheckins}
              menstrual={menstrual}
              onMenstrualChange={updateMenstrual}
              onOpenTraining={() => setActiveTab("training")}
              daddyNotes={daddyNotes}
            />
          ) : (
            <Loading />
          ))}
        {activeTab === "week" &&
          (loaded ? (
            <WeekView checkins={checkins} weights={weights} menstrual={menstrual} notes={weeklyNotes} onNotesChange={updateWeeklyNotes} />
          ) : (
            <Loading />
          ))}
        {activeTab === "weight" && (loaded ? <WeightView weights={weights} onChange={updateWeights} /> : <Loading />)}
        {activeTab === "schedule" && <ScheduleView />}
        {activeTab === "diet" && <DietStandardView />}
        {activeTab === "training" && <TrainingView />}
        {activeTab === "relax" && <RelaxView />}
        {activeTab === "notes" && <NotesView />}
      </div>
    </div>
  );
}

function ScheduleView() {
  return (
    <div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {weekSchedule.map((d, i) => {
          const c = dayColors[d.type];
          return (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                padding: "16px 18px",
                background: COLORS.card,
                borderRadius: 16,
                boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
                borderLeft: `4px solid ${c.accent}`,
              }}
            >
              <div style={{ textAlign: "center", minWidth: 44 }}>
                <div style={{ fontSize: 10, color: COLORS.textLight, fontWeight: 600, letterSpacing: 1 }}>{d.label}</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: COLORS.text }}>{d.day}</div>
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 600, color: COLORS.text }}>{d.icon} {d.title}</div>
                {d.type === "cardio" && (
                  <div style={{ fontSize: 12, color: COLORS.textSec, marginTop: 3 }}>40 分钟 · 心率 {FAT_BURN_HR} · 累了就走一万步</div>
                )}
                {d.type === "strength" && (
                  <div style={{ fontSize: 12, color: COLORS.textSec, marginTop: 3 }}>先力量，后爬坡 · 8:00 开始</div>
                )}
                {d.type === "rest" && (
                  <div style={{ fontSize: 12, color: COLORS.textSec, marginTop: 3 }}>{d.day === "周四" ? "完全不练 · 明早称重" : "不进健身房 · 日常走够一万步"}</div>
                )}
              </div>
              <TypeBadge type={d.type} />
            </div>
          );
        })}
      </div>

      {/* Summary cards */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 20 }}>
        {[
          { label: "训练时间", value: "8:00", sub: "早上人少，不用抢器械" },
          { label: "燃脂心率", value: "125-145", sub: "微喘能说短句" },
          { label: "每日热量", value: "1500 / 1350", sub: "训练日 / 休息日" },
          { label: "称重", value: "每周五", sub: "早上空腹，看三周平均" },
        ].map((s, i) => (
          <div
            key={i}
            style={{
              background: COLORS.card,
              borderRadius: 14,
              padding: "16px 14px",
              textAlign: "center",
              boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
            }}
          >
            <div style={{ fontSize: 11, color: COLORS.textLight, fontWeight: 600, letterSpacing: 1, marginBottom: 6 }}>{s.label}</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: COLORS.accent, fontFamily: fonts.title }}>{s.value}</div>
            <div style={{ fontSize: 11, color: COLORS.textSec, marginTop: 4 }}>{s.sub}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function DietStandardView() {
  const card = { background: COLORS.card, borderRadius: 16, padding: "16px 18px", boxShadow: "0 1px 4px rgba(0,0,0,0.04)" };
  const todayType = schedForDate(ymd(new Date())).type === "rest" ? "rest" : "train";
  const box = (k) => {
    const d = DIET_STANDARD[k];
    const on = k === todayType;
    const row = (label, g, color) => (
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "6px 0", borderTop: `1px solid ${COLORS.divider}` }}>
        <span style={{ color: COLORS.textSec }}>{label}</span>
        <span style={{ fontWeight: 700, color }}>{g}g</span>
      </div>
    );
    return (
      <div key={k} style={{ ...card, flex: 1, minWidth: 0, border: on ? `2px solid ${COLORS.accent}` : "2px solid transparent" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 13, fontWeight: 700 }}>{d.label}</span>
          {on && <span style={{ fontSize: 10.5, fontWeight: 700, color: COLORS.accent, background: COLORS.accentSoft, padding: "2px 8px", borderRadius: 20 }}>今天</span>}
        </div>
        <div style={{ fontSize: 11, color: COLORS.textLight, marginTop: 2 }}>{d.days}</div>
        <div style={{ fontFamily: fonts.title, fontSize: 30, fontWeight: 800, color: COLORS.accent, margin: "8px 0 6px" }}>
          {d.kcal}
          <span style={{ fontSize: 12, fontWeight: 600, color: COLORS.textLight, marginLeft: 4 }}>大卡</span>
        </div>
        {row("蛋白质", d.protein, "#C0625A")}
        {row("碳水", d.carbs, COLORS.blue)}
        {row("脂肪", d.fat, "#C4A040")}
      </div>
    );
  };
  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ fontFamily: fonts.title, fontSize: 22, fontWeight: 700, margin: "0 0 4px" }}>饮食标准</h2>
        <p style={{ fontSize: 12, color: COLORS.textSec, margin: 0 }}>维持体重约 1900 到 2000 大卡 · 每天少吃 500 左右 · 一周约减 0.4 到 0.5kg</p>
      </div>
      <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
        {box("train")}
        {box("rest")}
      </div>
      <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
        <div style={{ ...card, flex: 1, textAlign: "center" }}>
          <div style={{ fontSize: 11, color: COLORS.textLight, fontWeight: 600 }}>纤维</div>
          <div style={{ fontFamily: fonts.title, fontSize: 22, fontWeight: 800, color: COLORS.green }}>{DIET_STANDARD.fiber}g</div>
        </div>
        <div style={{ ...card, flex: 1, textAlign: "center" }}>
          <div style={{ fontSize: 11, color: COLORS.textLight, fontWeight: 600 }}>喝水</div>
          <div style={{ fontFamily: fonts.title, fontSize: 22, fontWeight: 800, color: COLORS.blue }}>10 / 8 杯</div>
          <div style={{ fontSize: 10.5, color: COLORS.textLight }}>训练日 / 休息日</div>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {DIET_STANDARD.rules.map((r, i) => (
          <div key={i} style={card}>
            <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>{r.title}</div>
            <div style={{ fontSize: 13, color: COLORS.textSec, lineHeight: 1.7 }}>{r.text}</div>
          </div>
        ))}
      </div>
      <div style={{ fontSize: 11.5, color: COLORS.textLight, marginTop: 12, lineHeight: 1.6, textAlign: "center" }}>
        热量都是估算，差一两百不用在意。具体吃了多少，在「每日打卡」里拍照记录。
      </div>
    </div>
  );
}

function TrainingView() {
  const today = schedForDate(ymd(new Date())).day;
  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ fontFamily: fonts.title, fontSize: 22, fontWeight: 700, margin: "0 0 4px" }}>训练动作</h2>
        <p style={{ fontSize: 12, color: COLORS.textSec, margin: 0, lineHeight: 1.6 }}>
          8:00 开始 · 早上身体比较僵，先热身 8 到 10 分钟，第一组用轻一点的重量 · 先力量后爬坡 · 组间休息 60 到 90 秒。所有组都能做满上限次数，下次加一格配重。绿字是器械坏了时的替代。
        </p>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {trainingDetails.map((day, i) => {
          const isCardio = day.exercises.length === 0;
          const head = isCardio ? COLORS.green : COLORS.accent;
          let n = 0;
          return (
            <div key={i} style={{ background: COLORS.card, borderRadius: 16, overflow: "hidden", boxShadow: "0 1px 4px rgba(0,0,0,0.04)", outline: day.day === today ? `2px solid ${head}` : "none" }}>
              <div style={{ background: `linear-gradient(135deg, ${head}, ${head}DD)`, padding: "12px 18px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ color: "#fff", fontWeight: 700, fontSize: 15 }}>{day.day} · {day.title}</span>
                {day.day === today && <span style={{ color: "#fff", fontSize: 11, fontWeight: 700, background: "rgba(255,255,255,0.22)", padding: "2px 8px", borderRadius: 20 }}>今天</span>}
              </div>
              <div style={{ padding: "6px 18px 14px" }}>
                {day.exercises.map((ex, j) => {
                  if (ex.section) {
                    return (
                      <div key={j} style={{ fontSize: 11, fontWeight: 700, color: COLORS.textSec, letterSpacing: 1, padding: "12px 0 4px" }}>
                        {ex.section}
                      </div>
                    );
                  }
                  n += 1;
                  return (
                    <div key={j} style={{ padding: "10px 0", borderBottom: `1px solid ${COLORS.divider}` }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                          <span style={{ width: 22, height: 22, borderRadius: "50%", background: COLORS.accentSoft, color: COLORS.accent, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{n}</span>
                          <span style={{ fontSize: 13.5, fontWeight: 600, color: COLORS.text }}>{ex.name}</span>
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 600, color: COLORS.accent, whiteSpace: "nowrap" }}>{ex.sets}</span>
                      </div>
                      {ex.cue && <div style={{ fontSize: 12, color: COLORS.textSec, margin: "4px 0 0 32px", lineHeight: 1.55 }}>{ex.cue}</div>}
                      {ex.alt && <div style={{ fontSize: 12, color: COLORS.blue, margin: "3px 0 0 32px", lineHeight: 1.55 }}>{ex.alt}</div>}
                    </div>
                  );
                })}
                {day.cardio && (
                  <div style={{ marginTop: 12, background: COLORS.greenSoft, borderRadius: 12, padding: "10px 12px" }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: COLORS.green }}>{day.cardio.title}</div>
                    <div style={{ fontSize: 12.5, color: COLORS.text, marginTop: 3, lineHeight: 1.6 }}>{day.cardio.detail}</div>
                    <div style={{ fontSize: 11.5, color: COLORS.textSec, marginTop: 3 }}>燃脂心率 {FAT_BURN_HR} · 不扒扶手 · 脚掌全落地</div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        <div style={{ background: COLORS.card, borderRadius: 16, padding: "14px 18px", boxShadow: "0 1px 4px rgba(0,0,0,0.04)", fontSize: 12.5, color: COLORS.textSec, lineHeight: 1.7 }}>
          <b style={{ color: COLORS.text }}>周四、周日休息。</b> 喘到说不出话、头晕、膝盖或腰疼、动作变形，马上降坡度降速度。
        </div>
      </div>
    </div>
  );
}

const preSleepRoutine = [
  {
    title: "泡沫轴放松 · 大腿 + 小腿",
    detail: "大腿前侧 → 外侧 → 后侧 → 小腿后侧，慢慢滚，碰到酸的点停一下",
    duration: "每部位 30-60 秒",
  },
  {
    title: "足底筋膜放松",
    detail: "用球或泡沫轴踩着慢慢滚，松开脚底",
    duration: "每只脚 30 秒",
  },
  {
    title: "青蛙趴",
    detail: "跪姿打开髋部，放松骨盆（对骨盆前倾也有帮助）",
    duration: "1-2 分钟",
  },
  {
    title: "压脚背 + 压脚趾",
    detail: "跪坐压脚背，再坐姿压脚趾，松一下脚踝",
    duration: "各 30 秒",
  },
  {
    title: "仰卧慢呼吸",
    detail: "平躺，吸气 4 秒、呼气 6 秒，让身体慢慢进入睡眠状态",
    duration: "3-5 分钟",
  },
];

function RelaxView() {
  const accent = COLORS.purple;
  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ fontFamily: fonts.title, fontSize: 22, fontWeight: 700, margin: "0 0 4px" }}>每日睡前放松</h2>
        <p style={{ fontSize: 12, color: COLORS.textSec, margin: 0 }}>约 10-15 分钟 · 强度很低 · 帮助放松和入睡</p>
      </div>

      <div
        style={{
          background: `linear-gradient(135deg, ${accent}10, ${accent}1A)`,
          border: `1.5px solid ${accent}30`,
          borderRadius: 14,
          padding: "12px 16px",
          marginBottom: 16,
          fontSize: 12,
          color: accent,
          fontWeight: 600,
          lineHeight: 1.6,
        }}
      >
        🌙 睡前这套排得很轻，目的是放松、不是训练。在房间里做，从腿到脚再到呼吸收尾。
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {preSleepRoutine.map((s, i) => (
          <div
            key={i}
            style={{
              display: "flex",
              gap: 14,
              alignItems: "flex-start",
              background: COLORS.card,
              borderRadius: 16,
              padding: "16px 18px",
              boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
            }}
          >
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: "50%",
                background: `${accent}18`,
                color: accent,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 13,
                fontWeight: 700,
                flexShrink: 0,
                fontFamily: fonts.title,
              }}
            >
              {i + 1}
            </span>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.text, marginBottom: 3 }}>{s.title}</div>
              <div style={{ fontSize: 13, color: COLORS.textSec, lineHeight: 1.6, marginBottom: 6 }}>{s.detail}</div>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: accent,
                  background: `${accent}14`,
                  padding: "2px 10px",
                  borderRadius: 20,
                }}
              >
                {s.duration}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 16, fontSize: 12, color: COLORS.textLight, lineHeight: 1.7, textAlign: "center" }}>
        你之前有入睡的困扰 · 这套对睡眠是加分的，坚持做会越来越顺
      </div>
    </div>
  );
}

function NotesView() {
  const notes = [
    {
      icon: "🕐",
      title: "什么时候去练",
      content: "深水埗 chocoZAP 24 小时开，建议 8:00 开始。早上人少，跑步机不用抢。练完回家洗澡吃早餐，下午精力留给学习。早上去不成，下午补练也行，高强度的爬坡间歇最晚在睡前 3 到 4 小时结束。",
    },
    {
      icon: "⛰️",
      title: "爬坡要点",
      content: `不扒扶手，不踮脚尖，脚掌整个落地，身体从脚踝往前倾。燃脂心率 ${FAT_BURN_HR}，最舒服是 130 到 140，也就是微喘还能说短句。间歇冲到 150 左右没关系，降回来时让心率回到 140 以下。`,
    },
    {
      icon: "🏋️",
      title: "器械怎么加重",
      content: "每个动作先找一个能做满次数、最后两三下有点吃力的重量。每组都能轻松做满，下次就加一格。chocoZAP 的配重一格大多跳 5 公斤，加一格太重的话，先用原来的重量每组多做 2 到 3 次，做稳了再加。每台器械最多用 15 分钟。",
    },
    {
      icon: "🌙",
      title: "睡眠保护",
      content: "碳水的大头放在练完那一餐和晚饭；咖啡因放在下午两点前；目标 23:00 前入睡。",
    },
    {
      icon: "⚖️",
      title: "称重",
      content: "每周五早上称一次：起床上完厕所，没吃没喝，穿差不多的衣服。体脂秤受身体水分影响大，单次读数别当真，看三周平均往哪走。",
    },
    {
      icon: "🔧",
      title: "什么时候调整",
      content: "连续三周平均值都没往下走，才调一次，每次只动一点：每天少吃 100 大卡，或者每天多走 2000 步，二选一。体重涨了一点但训练重量也在涨，先别动。",
    },
    {
      icon: "⚠️",
      title: "先停一停的信号",
      content: "连续三晚睡不好，或者白天一直很累、训练重量一直往下掉：先把周三和周六的爬坡换成散步，再看看这几天是不是吃得太少。休息一两天不会前功尽弃。",
    },
    {
      icon: "🥦",
      title: "肠道",
      content: "纤维 25g、水喝够、油别压太低。便血、肚子疼得厉害，或者调整两周后还是三四天不排便、肚子胀，就去看医生。",
    },
    {
      icon: "📊",
      title: "合理预期",
      content: "每周减 0.4 到 0.5kg 是健康速度。体态变化往往比秤上的数字更早出现。",
    },
  ];

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ fontFamily: fonts.title, fontSize: 22, fontWeight: 700, margin: "0 0 4px" }}>注意事项</h2>
        <p style={{ fontSize: 12, color: COLORS.textSec, margin: 0 }}>新爬坡计划的关键提醒</p>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {notes.map((n, i) => (
          <div
            key={i}
            style={{
              background: COLORS.card,
              borderRadius: 16,
              padding: "16px 18px",
              boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
              <span style={{ fontSize: 20 }}>{n.icon}</span>
              <span style={{ fontSize: 15, fontWeight: 700, color: COLORS.text }}>{n.title}</span>
            </div>
            <p style={{ fontSize: 13, color: COLORS.textSec, margin: 0, lineHeight: 1.7 }}>{n.content}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============================================================
   每日打卡 + 体重记录（新增）
   数据通过 artifact 持久存储保存，刷新不丢，只有你看得到
   ============================================================ */

const ML_PER_CUP = 250; // 每杯约 250ml

// —— 日期工具 ——
export function ymd(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
export function parseYmd(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
export function schedForDate(dateStr) {
  const idx = (parseYmd(dateStr).getDay() + 6) % 7; // 0=周一 … 6=周日
  return weekSchedule[idx];
}
function isMenstrualDay(menstrualDays, dateStr) {
  return !!(menstrualDays && menstrualDays[dateStr]);
}
function getMenstrualDayNumber(menstrualDays, dateStr) {
  if (!isMenstrualDay(menstrualDays, dateStr)) return null;
  let count = 1;
  let cursor = addDays(parseYmd(dateStr), -1);
  while (isMenstrualDay(menstrualDays, ymd(cursor))) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}
function findSingleDayGap(menstrualDays, todayKey) {
  const dates = Object.keys(menstrualDays || {})
    .filter((date) => menstrualDays[date] && date <= todayKey)
    .sort();
  for (let i = 1; i < dates.length; i += 1) {
    const prev = parseYmd(dates[i - 1]);
    const next = parseYmd(dates[i]);
    const gapDays = Math.round((next - prev) / 86400000);
    if (gapDays === 2) return ymd(addDays(prev, 1));
  }
  return null;
}
function endCurrentMenstrualRun(menstrual, dateStr) {
  const days = { ...(menstrual.days || {}) };
  const restConfirmed = { ...(menstrual.restConfirmed || {}) };
  let cursor = parseYmd(dateStr);
  while (days[ymd(cursor)]) {
    const key = ymd(cursor);
    delete days[key];
    delete restConfirmed[key];
    cursor = addDays(cursor, 1);
  }
  return { days, restConfirmed };
}
function formatShortDate(dateStr) {
  const date = parseYmd(dateStr);
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}
function trainingPreviewForSchedule(sched) {
  if (sched.type === "cardio") return ["稳态爬坡 40 分钟", `心率 ${FAT_BURN_HR}`, "累了就走一万步"];
  if (sched.type === "rest") return ["完全休息", "让身体充分恢复"];
  const detail = trainingDetails.find((item) => item.day === sched.day);
  return detail ? detail.exercises.filter((item) => item.name).slice(0, 3).map((item) => item.name) : [];
}

// —— 打卡判定 ——
// 喝水目标：训练日 10 杯，休息日 8 杯
export function waterGoalFor(dateStr) {
  return schedForDate(dateStr).type === "rest" ? 8 : 10;
}
function emptyDay() {
  return { meals: { breakfast: false, lunch: false, dinner: false }, notes: {}, water: 0, trainingDone: false };
}
function dayQualifies(rec, dateStr) {
  const sched = schedForDate(dateStr);
  const trainingOK = sched.type === "rest" ? true : !!(rec && rec.trainingDone);
  const waterOK = (rec && rec.water ? rec.water : 0) >= waterGoalFor(dateStr);
  return trainingOK && waterOK;
}
function hasAnyData(rec) {
  if (!rec) return false;
  const m = rec.meals || {};
  return !!(m.breakfast || m.lunch || m.dinner || rec.water > 0 || rec.trainingDone || (rec.foods && rec.foods.length > 0));
}
function computeTotalCheckinDays(checkins, menstrualDays) {
  const dates = new Set(
    Object.keys(checkins || {}).filter((date) => hasAnyData(checkins[date]))
  );
  Object.keys(menstrualDays || {}).forEach((date) => {
    if (menstrualDays[date]) dates.add(date);
  });
  return dates.size;
}
function dayCountsAsCheckin(rec, dateStr, menstrualDays) {
  return isMenstrualDay(menstrualDays, dateStr) || dayQualifies(rec, dateStr);
}
function computeStreakEndingAt(checkins, menstrualDays, dateStr) {
  let cursor = parseYmd(dateStr);
  let streak = 0;
  while (dayCountsAsCheckin(checkins[ymd(cursor)], ymd(cursor), menstrualDays)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}
function computeStreak(checkins, menstrualDays) {
  let cursor = new Date();
  if (!dayCountsAsCheckin(checkins[ymd(cursor)], ymd(cursor), menstrualDays)) {
    cursor = addDays(cursor, -1);
  }
  return computeStreakEndingAt(checkins, menstrualDays, ymd(cursor));
}
function getCurrentMenstrualRun(menstrualDays, todayKey) {
  if (!isMenstrualDay(menstrualDays, todayKey)) return null;
  let cursor = parseYmd(todayKey);
  let start = cursor;
  let days = 0;
  while (isMenstrualDay(menstrualDays, ymd(cursor))) {
    start = cursor;
    days += 1;
    cursor = addDays(cursor, -1);
  }
  return {
    days,
    startKey: ymd(start),
    dayBeforeStartKey: ymd(addDays(start, -1)),
  };
}
function computeStreakWithCurrentMenstrual(checkins, menstrualDays, todayKey) {
  const normalStreak = computeStreak(checkins, menstrualDays);
  const currentRun = getCurrentMenstrualRun(menstrualDays, todayKey);
  if (!currentRun) return normalStreak;

  // 本次经期单独补进显示天数；经期前的非经期部分仍按原规则：
  // 训练完成（休息日自动完成）+ 饮水达标。
  const streakBeforeCurrentRun = computeStreakEndingAt(checkins, {}, currentRun.dayBeforeStartKey);
  return Math.max(normalStreak, streakBeforeCurrentRun + currentRun.days);
}
function mealSummary(rec) {
  if (rec && rec.foods && rec.foods.length) {
    return `${rec.foods.length} 样 · 约 ${Math.round(foodTotals(rec.foods).kcal)} 大卡`;
  }
  if (!rec || !rec.meals) return "未记录";
  const m = rec.meals;
  const done = [m.breakfast && "早", m.lunch && "午", m.dinner && "晚"].filter(Boolean);
  return done.length ? `${done.join(" / ")} 已打卡` : "未记录";
}

/* ====== MemFire 连接配置 ======
   在 MemFire 项目 设置 → API 里拿到下面两个值，填进来即可。
   anon key 是「公开匿名密钥」，前端可见没关系——数据由数据库 RLS 规则保护。
   注意：service_role key 是后台密钥，千万别填到前端，也别提交到 GitHub。 */
const SUPABASE_URL = "https://d7eb0h8g91hmdup7u4d0.baseapi.memfiredb.com";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImV4cCI6MzM1Mjg3MDcyNSwiaWF0IjoxNzc2MDcwNzI1LCJpc3MiOiJzdXBhYmFzZSJ9.POqHCgxmFPbP4epftN515TOYOpo_5_y35wAJLjAEbYw";

const isConfigured = !SUPABASE_URL.includes("你的") && !SUPABASE_ANON_KEY.includes("你的");
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// 识图接口要验证是你本人登录，取当前登录凭证
async function getAccessToken() {
  const { data } = await supabase.auth.getSession();
  return data && data.session ? data.session.access_token : "";
}
// 食物贴纸存在 MemFire 私有存储桶 food-stickers 里，每个人只能读写自己的文件夹
const stickerStore = {
  uid: null,
  async upload(name, blob) {
    if (!this.uid) return null;
    const path = `${this.uid}/${name}`;
    const { error } = await supabase.storage.from("food-stickers").upload(path, blob, { contentType: blob.type, upsert: true });
    return error ? null : path;
  },
  async urls(paths) {
    const { data, error } = await supabase.storage.from("food-stickers").createSignedUrls(paths, 7 * 24 * 3600);
    return error ? [] : data;
  },
  async remove(paths) {
    await supabase.storage.from("food-stickers").remove(paths);
  },
};
// 训练日 1500 大卡、休息日 1350 大卡
export function kcalTargetFor(sched) {
  return sched && sched.type === "rest" ? 1350 : 1500;
}
export function carbTargetFor(sched) {
  return sched && sched.type === "rest" ? 125 : 155;
}

/* —— 数据读写（按登录用户隔离，存到 MemFire 的 app_data 表）——
   全 app 只有这两个函数碰后端；以后换别的后端也只改这里。 */
async function loadKey(userId, key) {
  try {
    const { data, error } = await supabase
      .from("app_data")
      .select("v")
      .eq("user_id", userId)
      .eq("k", key)
      .maybeSingle();
    if (error) return null;
    return data ? data.v : null;
  } catch {
    return null;
  }
}
async function saveKey(userId, key, obj) {
  try {
    await supabase.from("app_data").upsert({ user_id: userId, k: key, v: obj }, { onConflict: "user_id,k" });
    return true;
  } catch {
    return false;
  }
}

function Loading({ text }) {
  return <div style={{ textAlign: "center", padding: "60px 0", color: COLORS.textLight, fontSize: 13 }}>{text || "同步中…"}</div>;
}

/* ---------------- 默认导出：账号门卫 ---------------- */
export default function FitnessPlan() {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(!isConfigured);

  useEffect(() => {
    if (!isConfigured) return undefined;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
  };

  if (!isConfigured) {
    return (
      <div style={{ minHeight: "100vh", background: COLORS.bg, fontFamily: fonts.body, color: COLORS.text, display: "flex", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}>
        <div style={{ maxWidth: 340, fontSize: 13, lineHeight: 1.8, color: COLORS.textSec }}>
          还没连上 MemFire。打开本文件顶部，把 <b>SUPABASE_URL</b> 和 <b>SUPABASE_ANON_KEY</b> 换成你 MemFire 项目里的值就能用。
        </div>
      </div>
    );
  }
  if (!authReady) return <div style={{ minHeight: "100vh", background: COLORS.bg }}><Loading text="加载中…" /></div>;
  if (!session) return <AuthScreen />;
  return <PlanScreen user={session.user} onSignOut={signOut} />;
}

/* ---------------- 登录 / 注册 ---------------- */
function AuthScreen() {
  const [mode, setMode] = useState("login"); // login | signup
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const submit = async () => {
    setMsg(null);
    if (!email || !password) {
      setMsg({ type: "err", text: "邮箱和密码都要填。" });
      return;
    }
    if (password.length < 6) {
      setMsg({ type: "err", text: "密码至少 6 位。" });
      return;
    }
    setBusy(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) setMsg({ type: "err", text: error.message });
        else setMsg({ type: "ok", text: "注册成功，正在进入…（若提示要验证邮箱，去 MemFire 后台关掉邮箱验证即可）" });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) setMsg({ type: "err", text: "登录失败：邮箱或密码不对。" });
      }
    } catch {
      setMsg({ type: "err", text: "网络出错了，稍后再试。" });
    }
    setBusy(false);
  };

  return (
    <div style={{ minHeight: "100vh", background: COLORS.bg, fontFamily: fonts.body, color: COLORS.text, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700;800&family=DM+Sans:wght@400;500;600;700&family=Noto+Sans+SC:wght@400;500;700&display=swap" rel="stylesheet" />
      <div style={{ width: "100%", maxWidth: 360, background: COLORS.card, borderRadius: 20, padding: "30px 26px", boxShadow: "0 8px 30px rgba(0,0,0,0.06)" }}>
        <div style={{ textAlign: "center", marginBottom: 22 }}>
          <div style={{ fontSize: 10, letterSpacing: 4, color: COLORS.accent, fontWeight: 700, marginBottom: 8 }}>CUSTOM FITNESS PLAN</div>
          <h1 style={{ fontFamily: fonts.title, fontSize: 26, fontWeight: 800, margin: "0 0 4px" }}>减脂塑形计划</h1>
          <p style={{ fontSize: 12.5, color: COLORS.textSec, margin: 0 }}>{mode === "login" ? "登录后看你自己的打卡和体重" : "注册一个账号，开始记录"}</p>
        </div>

        <label style={inputLabel}>邮箱</label>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" style={{ ...inputBox, marginBottom: 12 }} />
        <label style={inputLabel}>密码</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="至少 6 位"
          onKeyDown={(e) => {
            if (e.key === "Enter") submit();
          }}
          style={{ ...inputBox, marginBottom: 16 }}
        />

        {msg && <div style={{ fontSize: 12, lineHeight: 1.5, marginBottom: 14, color: msg.type === "err" ? "#C0625A" : COLORS.green }}>{msg.text}</div>}

        <button
          onClick={submit}
          disabled={busy}
          style={{ width: "100%", padding: "12px", borderRadius: 12, border: "none", background: COLORS.accent, color: "#fff", fontSize: 15, fontWeight: 700, cursor: busy ? "default" : "pointer", fontFamily: fonts.body, opacity: busy ? 0.7 : 1 }}
        >
          {busy ? "请稍候…" : mode === "login" ? "登录" : "注册"}
        </button>

        <div style={{ textAlign: "center", marginTop: 16, fontSize: 12.5, color: COLORS.textSec }}>
          {mode === "login" ? "还没有账号？" : "已经有账号了？"}
          <button
            onClick={() => {
              setMode(mode === "login" ? "signup" : "login");
              setMsg(null);
            }}
            style={{ border: "none", background: "none", color: COLORS.accent, fontWeight: 700, cursor: "pointer", fontSize: 12.5, fontFamily: fonts.body, padding: "0 4px" }}
          >
            {mode === "login" ? "去注册" : "去登录"}
          </button>
        </div>
      </div>
    </div>
  );
}

// —— 共用小样式 / 组件 ——
const navBtn = {
  width: 32,
  height: 32,
  borderRadius: 10,
  border: `1px solid ${COLORS.border}`,
  background: COLORS.card,
  cursor: "pointer",
  fontSize: 18,
  color: COLORS.textSec,
  lineHeight: 1,
};
const inputLabel = { display: "block", fontSize: 11, color: COLORS.textLight, fontWeight: 600, marginBottom: 5 };
const inputBox = {
  width: "100%",
  boxSizing: "border-box",
  padding: "9px 11px",
  borderRadius: 10,
  border: `1px solid ${COLORS.border}`,
  fontSize: 14,
  color: COLORS.text,
  background: COLORS.bg,
  fontFamily: fonts.body,
  outline: "none",
  height: 42,
};
const emptyCard = {
  background: COLORS.card,
  borderRadius: 16,
  padding: "22px 18px",
  boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
  fontSize: 13,
  color: COLORS.textLight,
  textAlign: "center",
  marginBottom: 16,
};
const ghostBtn = {
  padding: "6px 11px",
  borderRadius: 8,
  border: `1px solid ${COLORS.border}`,
  background: "transparent",
  color: COLORS.textSec,
  fontSize: 12,
  fontWeight: 600,
  cursor: "pointer",
  fontFamily: fonts.body,
};
function miniBtn(color) {
  return {
    padding: "6px 12px",
    borderRadius: 8,
    border: "none",
    background: color,
    color: "#fff",
    fontSize: 12,
    fontWeight: 700,
    cursor: "pointer",
    fontFamily: fonts.body,
  };
}

function SectionLabel({ children }) {
  return (
    <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1.5, color: COLORS.textLight, margin: "0 2px 10px", textTransform: "uppercase" }}>
      {children}
    </div>
  );
}

function Droplet({ filled }) {
  return (
    <svg width="30" height="34" viewBox="0 0 24 28" style={{ display: "block", transition: "transform .15s" }}>
      <path
        d="M12 2 C12 2 4 12 4 18 a8 8 0 0 0 16 0 C20 12 12 2 12 2 Z"
        fill={filled ? COLORS.blue : "none"}
        stroke={filled ? "none" : "#CBD9E5"}
        strokeWidth="1.6"
      />
    </svg>
  );
}

function MenstrualPetal({ size = 14, color = MENSTRUAL.main }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" style={{ display: "block", flexShrink: 0 }}>
      <ellipse cx="10" cy="5.5" rx="3.2" ry="5" fill={color} opacity="0.92" />
      <ellipse cx="14.5" cy="10" rx="5" ry="3.2" fill={color} opacity="0.78" />
      <ellipse cx="10" cy="14.5" rx="3.2" ry="5" fill={color} opacity="0.64" />
      <ellipse cx="5.5" cy="10" rx="5" ry="3.2" fill={color} opacity="0.78" />
      <circle cx="10" cy="10" r="2.1" fill={MENSTRUAL.deep} />
    </svg>
  );
}

function DetailRow({ label, value, ok }) {
  const color = ok === undefined ? COLORS.textSec : ok ? COLORS.green : COLORS.textSec;
  return (
    <div style={{ display: "flex", gap: 10 }}>
      <span style={{ minWidth: 34, fontWeight: 700, color: COLORS.textLight }}>{label}</span>
      <span style={{ color }}>{value}</span>
    </div>
  );
}

function StatBox({ label, value, unit, tone }) {
  const color = tone === "down" ? COLORS.green : tone === "up" ? "#C0625A" : COLORS.accent;
  return (
    <div style={{ flex: 1, background: COLORS.card, borderRadius: 14, padding: "14px 10px", textAlign: "center", boxShadow: "0 1px 4px rgba(0,0,0,0.04)" }}>
      <div style={{ fontSize: 10.5, color: COLORS.textLight, fontWeight: 600, letterSpacing: 0.5, marginBottom: 5 }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 800, fontFamily: fonts.title, color }}>
        {value}
        <span style={{ fontSize: 11, fontWeight: 600, color: COLORS.textLight, marginLeft: 2 }}>{unit}</span>
      </div>
    </div>
  );
}

function WeightTooltip({ active, payload, label, unit = "kg" }) {
  if (!active || !payload || !payload.length) return null;
  const w = payload.find((p) => p.name === "weight");
  const a = payload.find((p) => p.name === "avg");
  return (
    <div style={{ background: "#fff", border: `1px solid ${COLORS.border}`, borderRadius: 10, padding: "8px 12px", fontSize: 12, boxShadow: "0 2px 10px rgba(0,0,0,0.08)" }}>
      <div style={{ fontWeight: 700, marginBottom: 4, color: COLORS.text }}>{label}</div>
      {w && w.value != null && <div style={{ color: COLORS.blue }}>当周 {w.value}{unit}</div>}
      {a && a.value != null && <div style={{ color: COLORS.accent }}>三周平均 {a.value}{unit}</div>}
    </div>
  );
}

/* ---------------- 每日打卡 ---------------- */
function CheckinView({ checkins, onChange, menstrual, onMenstrualChange, onOpenTraining, daddyNotes = [] }) {
  const today = ymd(new Date());
  const WATER_GOAL = waterGoalFor(today);
  const rec = checkins[today] || emptyDay();
  const sched = schedForDate(today);
  const isRest = sched.type === "rest";
  const menstrualDay = getMenstrualDayNumber(menstrual.days, today);
  const isMenstrualToday = menstrualDay !== null;
  const restConfirmed = !!menstrual.restConfirmed[today];
  const totalCheckinDays = computeTotalCheckinDays(checkins, menstrual.days);
  const [undoMenstrual, setUndoMenstrual] = useState(null);

  useEffect(() => {
    if (!undoMenstrual) return undefined;
    const timer = window.setTimeout(() => setUndoMenstrual(null), 5000);
    return () => window.clearTimeout(timer);
  }, [undoMenstrual]);

  const setRec = (next) => onChange({ ...checkins, [today]: next });
  const toggleMeal = (k) => setRec({ ...rec, meals: { ...rec.meals, [k]: !(rec.meals && rec.meals[k]) } });
  const setNote = (k, v) => setRec({ ...rec, notes: { ...(rec.notes || {}), [k]: v } });
  const setWater = (n) => setRec({ ...rec, water: Math.max(0, Math.min(WATER_GOAL, n)) });
  const toggleTraining = () => setRec({ ...rec, trainingDone: !rec.trainingDone });
  const confirmMenstrualRest = () => {
    onMenstrualChange({
      ...menstrual,
      restConfirmed: { ...menstrual.restConfirmed, [today]: true },
    });
  };
  const finishMenstrual = () => {
    setUndoMenstrual(menstrual);
    onMenstrualChange(endCurrentMenstrualRun(menstrual, today));
  };
  const undoFinishMenstrual = () => {
    if (!undoMenstrual) return;
    onMenstrualChange(undoMenstrual);
    setUndoMenstrual(null);
  };

  const trainingOK = isMenstrualToday || isRest || rec.trainingDone;
  const waterOK = (rec.water || 0) >= WATER_GOAL;
  const doneToday = !isMenstrualToday && trainingOK && waterOK;
  const checkedToday = hasAnyData(rec) || isMenstrualToday;
  const trainingPreview = trainingPreviewForSchedule(sched);
  const tips = menstrualTips[menstrualDay] || menstrualTips.later;

  const meals = [
    { key: "breakfast", label: "早餐" },
    { key: "lunch", label: "午餐" },
    { key: "dinner", label: "晚餐" },
  ];

  return (
    <div>
      {undoMenstrual && (
        <div
          role="status"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            background: MENSTRUAL.deep,
            color: "#fff",
            borderRadius: 14,
            padding: "11px 14px",
            marginBottom: 14,
            boxShadow: "0 5px 16px rgba(136,66,88,0.22)",
            fontSize: 12.5,
          }}
        >
          <MenstrualPetal size={16} color="#fff" />
          <span style={{ flex: 1 }}>本次经期已结束，今日恢复训练。</span>
          <button
            onClick={undoFinishMenstrual}
            style={{
              border: "1px solid rgba(255,255,255,0.55)",
              background: "transparent",
              color: "#fff",
              borderRadius: 20,
              padding: "5px 10px",
              fontFamily: fonts.body,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            撤销
          </button>
        </div>
      )}

      {/* <DaddyNotesCard notes={daddyNotes.filter((n) => n.day === today)} /> */}

      <div
        style={{
          background: `linear-gradient(135deg, #933B5B, #B5728A)`,
          borderRadius: 20,
          padding: "22px",
          marginBottom: 18,
          boxShadow: "0 6px 20px rgba(147,59,91,0.25)",
          color: "#fff",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div style={{ position: "absolute", right: -8, top: -22, fontSize: 120, opacity: 0.14, lineHeight: 1 }}>🔥</div>
        <div style={{ fontSize: 11, letterSpacing: 3, fontWeight: 700, opacity: 0.9 }}>CHECK-IN · 累计打卡</div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 4 }}>
          <span style={{ fontFamily: fonts.title, fontSize: 52, fontWeight: 800, lineHeight: 1 }}>{totalCheckinDays}</span>
          <span style={{ fontSize: 16, fontWeight: 600, opacity: 0.95 }}>天</span>
        </div>
        <div style={{ fontSize: 12.5, opacity: 0.95, marginTop: 8, lineHeight: 1.5, position: "relative" }}>
          {checkedToday
            ? "今天已打卡，累计天数已包含这一天。"
            : totalCheckinDays > 0
            ? "今天任意记录训练、饮水、三餐或经期，就会多算 1 天。"
            : "完成第一次打卡后，这里会开始累计天数。"}
        </div>
      </div>

      {isMenstrualToday && (
        <>
          <SectionLabel>今日经期状态</SectionLabel>
          <div
            style={{
              background: `linear-gradient(145deg, ${MENSTRUAL.pale}, ${MENSTRUAL.soft})`,
              border: `1px solid ${MENSTRUAL.border}`,
              borderRadius: 18,
              padding: "18px",
              marginBottom: 18,
              boxShadow: "0 5px 18px rgba(181,114,138,0.10)",
              color: MENSTRUAL.deep,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: "50%",
                  background: "#fff",
                  display: "grid",
                  placeItems: "center",
                  boxShadow: "0 2px 8px rgba(181,114,138,0.12)",
                }}
              >
                <MenstrualPetal size={18} />
              </span>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1.4, color: MENSTRUAL.main }}>经期第 {menstrualDay} 天</div>
                <div style={{ fontFamily: fonts.title, fontSize: 19, fontWeight: 700, marginTop: 2 }}>
                  {menstrualDay <= 3 ? "今天适合放慢一点" : restConfirmed ? "今天先安心休息" : "先听听身体的感觉"}
                </div>
              </div>
            </div>

            <div style={{ display: "grid", gap: 7, marginTop: 14 }}>
              {tips.map((tip) => (
                <div key={tip} style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 12.5, lineHeight: 1.55 }}>
                  <span style={{ color: MENSTRUAL.main, fontWeight: 800 }}>·</span>
                  <span>{tip}</span>
                </div>
              ))}
            </div>

            {menstrualDay >= 4 && (
              <div style={{ marginTop: 16, paddingTop: 14, borderTop: `1px solid ${MENSTRUAL.border}` }}>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>今天身体感觉怎么样？</div>
                {restConfirmed ? (
                  <div>
                    <div
                      style={{
                        background: "#fff",
                        border: `1px solid ${MENSTRUAL.border}`,
                        borderRadius: 12,
                        padding: "10px 12px",
                        fontSize: 12.5,
                        lineHeight: 1.5,
                      }}
                    >
                      已选择需要休息。今天免训练，明天会再问你。
                    </div>
                    <button
                      onClick={finishMenstrual}
                      style={{
                        width: "100%",
                        marginTop: 9,
                        padding: "10px",
                        borderRadius: 12,
                        border: `1px solid ${MENSTRUAL.main}`,
                        background: "transparent",
                        color: MENSTRUAL.deep,
                        fontSize: 13,
                        fontWeight: 700,
                        fontFamily: fonts.body,
                        cursor: "pointer",
                      }}
                    >
                      改为可以训练
                    </button>
                  </div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 9 }}>
                    <button
                      onClick={confirmMenstrualRest}
                      style={{
                        padding: "11px 8px",
                        borderRadius: 12,
                        border: `1px solid ${MENSTRUAL.border}`,
                        background: "#fff",
                        color: MENSTRUAL.deep,
                        fontSize: 13,
                        fontWeight: 700,
                        fontFamily: fonts.body,
                        cursor: "pointer",
                      }}
                    >
                      需要休息
                    </button>
                    <button
                      onClick={finishMenstrual}
                      style={{
                        padding: "11px 8px",
                        borderRadius: 12,
                        border: "none",
                        background: MENSTRUAL.main,
                        color: "#fff",
                        fontSize: 13,
                        fontWeight: 700,
                        fontFamily: fonts.body,
                        cursor: "pointer",
                        boxShadow: "0 3px 10px rgba(181,114,138,0.20)",
                      }}
                    >
                      可以训练
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {!isMenstrualToday && (
        <>
          <SectionLabel>今日训练</SectionLabel>
          <div
            style={{
              background: COLORS.card,
              borderRadius: 18,
              padding: "17px 18px",
              boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
              marginBottom: 18,
              border: trainingOK ? `1.5px solid ${COLORS.green}40` : `1px solid ${COLORS.border}`,
            }}
          >
            {isRest ? (
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span style={{ fontSize: 28 }}>😴</span>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 700 }}>今天是休息日</div>
                  <div style={{ fontSize: 12, color: COLORS.textSec, marginTop: 2 }}>好好恢复 · 连续记录自动保留</div>
                </div>
                <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, color: COLORS.green, background: COLORS.greenLight, padding: "4px 10px", borderRadius: 20 }}>已完成</span>
              </div>
            ) : (
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <span style={{ fontSize: 28 }}>{sched.icon}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 15, fontWeight: 700 }}>{sched.title}</div>
                    <div style={{ fontSize: 12, color: COLORS.textSec, marginTop: 3 }}>
                      {sched.type === "cardio" ? "低强度有氧 · 约 40 分钟" : "力量训练 · 约 60–75 分钟"}
                    </div>
                  </div>
                  <TypeBadge type={sched.type} />
                </div>
                <div style={{ display: "grid", gap: 7, marginTop: 14, padding: "12px 13px", borderRadius: 12, background: dayColors[sched.type].bg }}>
                  {trainingPreview.map((item, index) => (
                    <div key={item} style={{ display: "flex", gap: 9, alignItems: "flex-start", fontSize: 12.5, color: COLORS.textSec, lineHeight: 1.45 }}>
                      <span style={{ color: dayColors[sched.type].accent, fontWeight: 800 }}>{String(index + 1).padStart(2, "0")}</span>
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: sched.type === "strength" ? "1fr 1.35fr" : "1fr", gap: 9, marginTop: 12 }}>
                  {sched.type === "strength" && (
                    <button
                      onClick={onOpenTraining}
                      style={{
                        padding: "10px 8px",
                        borderRadius: 12,
                        border: `1px solid ${COLORS.border}`,
                        background: COLORS.card,
                        color: COLORS.textSec,
                        fontSize: 12.5,
                        fontWeight: 700,
                        fontFamily: fonts.body,
                        cursor: "pointer",
                      }}
                    >
                      查看完整训练
                    </button>
                  )}
                  <button
                    onClick={toggleTraining}
                    style={{
                      padding: "10px 8px",
                      borderRadius: 12,
                      border: "none",
                      cursor: "pointer",
                      fontSize: 13,
                      fontWeight: 700,
                      fontFamily: fonts.body,
                      transition: "all .2s",
                      background: rec.trainingDone ? COLORS.green : COLORS.accentSoft,
                      color: rec.trainingDone ? "#fff" : COLORS.accent,
                    }}
                  >
                    {rec.trainingDone ? "✓ 已完成训练" : "标记训练完成"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      <SectionLabel>饮食记录</SectionLabel>
      <FoodLog
        foods={rec.foods || []}
        onChange={(foods) => setRec({ ...rec, foods })}
        target={kcalTargetFor(sched)}
        carbTarget={carbTargetFor(sched)}
        getToken={getAccessToken}
        store={stickerStore}
        isPastDay={false}
      />

      <SectionLabel>饮水</SectionLabel>
      <div style={{ background: COLORS.card, borderRadius: 16, padding: "18px", boxShadow: "0 1px 4px rgba(0,0,0,0.04)", marginBottom: 18 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
            <span style={{ fontFamily: fonts.title, fontSize: 26, fontWeight: 800, color: COLORS.blue }}>{rec.water || 0}</span>
            <span style={{ fontSize: 13, color: COLORS.textSec }}>/ {WATER_GOAL} 杯</span>
            <span style={{ fontSize: 12, color: COLORS.textLight, marginLeft: 6 }}>约 {(rec.water || 0) * ML_PER_CUP}ml</span>
          </div>
          {waterOK && (
            <span style={{ fontSize: 11, fontWeight: 700, color: COLORS.blue, background: COLORS.blueLight, padding: "4px 10px", borderRadius: 20 }}>✓ 达标</span>
          )}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {Array.from({ length: WATER_GOAL }).map((_, i) => {
            const filled = i < (rec.water || 0);
            return (
              <button
                key={i}
                onClick={() => setWater((rec.water || 0) === i + 1 ? i : i + 1)}
                aria-label={`${i + 1} 杯`}
                style={{ border: "none", background: "transparent", cursor: "pointer", padding: 0, lineHeight: 0 }}
              >
                <Droplet filled={filled} />
              </button>
            );
          })}
        </div>
      </div>

      <div
        style={{
          background: isMenstrualToday ? MENSTRUAL.pale : doneToday ? COLORS.greenSoft : COLORS.accentSoft,
          border: `1px solid ${isMenstrualToday ? MENSTRUAL.border : doneToday ? COLORS.green + "40" : COLORS.accentLight}`,
          borderRadius: 14,
          padding: "12px 16px",
          fontSize: 12.5,
          fontWeight: 600,
          color: isMenstrualToday ? MENSTRUAL.deep : doneToday ? COLORS.green : COLORS.accent,
          lineHeight: 1.5,
          marginBottom: 24,
        }}
      >
        {isMenstrualToday
          ? "今天经期已计入累计打卡；饮水和三餐仍然可以照常记录。"
          : checkedToday
          ? "今天已打卡，累计天数已包含这一天。"
          : "今天还没有打卡：训练、饮水、三餐或经期记录任意一项即可计入。"}
      </div>

      <CalendarBlock
        checkins={checkins}
        todayKey={today}
        menstrual={menstrual}
        onMenstrualChange={onMenstrualChange}
      />
    </div>
  );
}

/* ---------------- 训练 / 经期日历 ---------------- */
function CalendarBlock({ checkins, todayKey, menstrual, onMenstrualChange }) {
  const todayDate = parseYmd(todayKey);
  const [view, setView] = useState({ y: todayDate.getFullYear(), m: todayDate.getMonth() });
  const [selected, setSelected] = useState(todayKey);
  const [calendarMode, setCalendarMode] = useState("training");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(""), 1800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const startOffset = (new Date(view.y, view.m, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
  const weekdayHeads = ["一", "二", "三", "四", "五", "六", "日"];

  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const prevMonth = () => setView((v) => (v.m - 1 < 0 ? { y: v.y - 1, m: 11 } : { y: v.y, m: v.m - 1 }));
  const nextMonth = () => setView((v) => (v.m + 1 > 11 ? { y: v.y + 1, m: 0 } : { y: v.y, m: v.m + 1 }));
  const isCurrentOrLaterMonth =
    view.y > todayDate.getFullYear() ||
    (view.y === todayDate.getFullYear() && view.m >= todayDate.getMonth());
  const nextDisabled = calendarMode === "menstrual" && isCurrentOrLaterMonth;

  const selRec = checkins[selected];
  const selSched = schedForDate(selected);
  const selectedMenstrualDay = getMenstrualDayNumber(menstrual.days, selected);
  const selectedIsMenstrual = selectedMenstrualDay !== null;
  const selectedIsFuture = parseYmd(selected) > todayDate;
  const selectedHasData = hasAnyData(selRec) || selSched.type === "rest" || selectedIsMenstrual;
  const selectedWater = (selRec && selRec.water) || 0;
  const WATER_GOAL = waterGoalFor(selected);
  const gapDate = findSingleDayGap(menstrual.days, todayKey);

  const toggleMenstrualDate = (dateStr) => {
    if (parseYmd(dateStr) > todayDate) return;
    const days = { ...menstrual.days };
    const restConfirmed = { ...menstrual.restConfirmed };
    const wasSelected = !!days[dateStr];
    if (wasSelected) {
      delete days[dateStr];
      delete restConfirmed[dateStr];
    } else {
      days[dateStr] = true;
    }
    onMenstrualChange({ days, restConfirmed });
    setNotice(wasSelected ? `已取消 ${formatShortDate(dateStr)}` : `已记录 ${formatShortDate(dateStr)}`);
  };

  const fillGap = () => {
    if (!gapDate) return;
    onMenstrualChange({
      ...menstrual,
      days: { ...menstrual.days, [gapDate]: true },
    });
    setSelected(gapDate);
    setNotice(`已补记 ${formatShortDate(gapDate)}`);
  };

  return (
    <div>
      <SectionLabel>日历</SectionLabel>
      <div
        style={{
          background: calendarMode === "menstrual" ? MENSTRUAL.pale : COLORS.card,
          border: calendarMode === "menstrual" ? `1px solid ${MENSTRUAL.border}` : "1px solid transparent",
          borderRadius: 18,
          padding: "14px 14px 18px",
          boxShadow: calendarMode === "menstrual" ? "0 5px 18px rgba(181,114,138,0.08)" : "0 1px 4px rgba(0,0,0,0.04)",
          transition: "all .2s ease",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 4,
            background: calendarMode === "menstrual" ? MENSTRUAL.soft : COLORS.bg,
            borderRadius: 13,
            padding: 4,
            marginBottom: 14,
          }}
        >
          {[
            { id: "training", label: "训练日历" },
            { id: "menstrual", label: "经期日历" },
          ].map((item) => {
            const active = calendarMode === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setCalendarMode(item.id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 7,
                  padding: "9px 8px",
                  border: "none",
                  borderRadius: 10,
                  background: active ? (item.id === "menstrual" ? MENSTRUAL.main : COLORS.card) : "transparent",
                  color: active ? (item.id === "menstrual" ? "#fff" : COLORS.text) : item.id === "menstrual" ? MENSTRUAL.deep : COLORS.textSec,
                  boxShadow: active ? "0 2px 8px rgba(45,42,38,0.08)" : "none",
                  fontSize: 12.5,
                  fontWeight: 700,
                  fontFamily: fonts.body,
                  cursor: "pointer",
                  transition: "all .18s ease",
                }}
              >
                {item.id === "menstrual" && <MenstrualPetal size={13} color={active ? "#fff" : MENSTRUAL.main} />}
                {item.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
          <button
            onClick={prevMonth}
            style={{ ...navBtn, borderColor: calendarMode === "menstrual" ? MENSTRUAL.border : COLORS.border, color: calendarMode === "menstrual" ? MENSTRUAL.deep : COLORS.textSec }}
            aria-label="上个月"
          >
            ‹
          </button>
          <span style={{ fontSize: 15, fontWeight: 700, fontFamily: fonts.title, color: calendarMode === "menstrual" ? MENSTRUAL.deep : COLORS.text }}>
            {`${view.y}年${view.m + 1}月`}
          </span>
          <button
            onClick={nextMonth}
            disabled={nextDisabled}
            style={{
              ...navBtn,
              borderColor: calendarMode === "menstrual" ? MENSTRUAL.border : COLORS.border,
              color: calendarMode === "menstrual" ? MENSTRUAL.deep : COLORS.textSec,
              opacity: nextDisabled ? 0.3 : 1,
              cursor: nextDisabled ? "default" : "pointer",
            }}
            aria-label="下个月"
          >
            ›
          </button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", marginBottom: 6 }}>
          {weekdayHeads.map((w, i) => (
            <div key={i} style={{ textAlign: "center", fontSize: 11, fontWeight: 600, color: calendarMode === "menstrual" ? MENSTRUAL.main : COLORS.textLight }}>{w}</div>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 4 }}>
          {cells.map((d, i) => {
            if (d === null) return <div key={i} />;
            const ds = ymd(new Date(view.y, view.m, d));
            const rec = checkins[ds];
            const isFuture = parseYmd(ds) > todayDate;
            const isToday = ds === todayKey;
            const isSel = ds === selected;
            const isMenstrual = isMenstrualDay(menstrual.days, ds);
            const qual = !isFuture && dayQualifies(rec, ds);
            const partial = !isFuture && !qual && hasAnyData(rec);
            let bg = "transparent";
            let color = COLORS.textSec;
            let border = "none";
            if (calendarMode === "menstrual") {
              if (isMenstrual) {
                bg = MENSTRUAL.soft;
                color = MENSTRUAL.deep;
                border = `1.5px solid ${MENSTRUAL.ring}`;
              } else {
                color = MENSTRUAL.deep;
              }
            } else if (isMenstrual) {
              bg = MENSTRUAL.soft;
              color = MENSTRUAL.deep;
              border = `1.5px solid ${MENSTRUAL.ring}`;
            } else if (qual) {
                bg = COLORS.accent;
                color = "#fff";
              } else if (partial) {
                border = `2px solid ${COLORS.accentLight}`;
                color = COLORS.accent;
            }
            if (isFuture) color = COLORS.textLight;
            const selectedColor = calendarMode === "menstrual" || isMenstrual ? MENSTRUAL.main : COLORS.accent;
            const todayColor = calendarMode === "menstrual" ? MENSTRUAL.ring : COLORS.textLight;
            const finalBorder = isSel ? `2px solid ${selectedColor}` : isToday && !qual ? `2px solid ${todayColor}` : border;
            return (
              <button
                key={i}
                onClick={() => {
                  setSelected(ds);
                  if (calendarMode === "menstrual" && !isFuture) toggleMenstrualDate(ds);
                }}
                aria-label={`${formatShortDate(ds)}${isMenstrual ? "，已记录经期" : ""}`}
                aria-pressed={calendarMode === "menstrual" ? isMenstrual : undefined}
                disabled={calendarMode === "menstrual" && isFuture}
                style={{
                  aspectRatio: "1 / 1",
                  borderRadius: 10,
                  cursor: calendarMode === "menstrual" && isFuture ? "default" : "pointer",
                  fontSize: 13,
                  fontWeight: 600,
                  boxSizing: "border-box",
                  background: bg,
                  color,
                  border: finalBorder,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontFamily: fonts.body,
                  opacity: isFuture ? 0.45 : 1,
                  transition: "all .15s",
                  position: "relative",
                }}
              >
                {d}
                {isMenstrual && calendarMode === "training" && (
                  <span style={{ position: "absolute", top: 2, right: 2 }}>
                    <MenstrualPetal size={9} />
                  </span>
                )}
                {isToday && !isMenstrual && (
                  <span
                    style={{
                      position: "absolute",
                      bottom: 3,
                      width: 4,
                      height: 4,
                      borderRadius: "50%",
                      background: calendarMode === "menstrual" ? MENSTRUAL.main : qual ? "#fff" : COLORS.accent,
                    }}
                  />
                )}
              </button>
            );
          })}
        </div>

        {calendarMode === "training" ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 13, marginTop: 14, fontSize: 11, color: COLORS.textLight }}>
            <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <span style={{ width: 12, height: 12, borderRadius: 4, background: COLORS.accent, display: "inline-block" }} />达标
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <span style={{ width: 12, height: 12, borderRadius: 4, border: `2px solid ${COLORS.accentLight}`, display: "inline-block", boxSizing: "border-box" }} />有记录
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 5, color: MENSTRUAL.main }}>
              <MenstrualPetal size={11} />经期计入打卡
            </span>
          </div>
        ) : (
          <div style={{ marginTop: 13, fontSize: 11.5, lineHeight: 1.55, color: MENSTRUAL.main }}>
            点击今天或过去的日期即可记录，再点一次取消；修改会立即保存。
          </div>
        )}

        {notice && (
          <div
            role="status"
            style={{
              marginTop: 10,
              borderRadius: 10,
              background: MENSTRUAL.soft,
              color: MENSTRUAL.deep,
              fontSize: 11.5,
              fontWeight: 700,
              padding: "8px 10px",
              textAlign: "center",
            }}
          >
            {notice}
          </div>
        )}

        {calendarMode === "menstrual" && gapDate && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 9,
              marginTop: 10,
              padding: "10px 11px",
              borderRadius: 12,
              background: "#fff",
              border: `1px solid ${MENSTRUAL.border}`,
              color: MENSTRUAL.deep,
              fontSize: 11.5,
            }}
          >
            <MenstrualPetal size={13} />
            <span style={{ flex: 1 }}>{formatShortDate(gapDate)}未记录，需要补记吗？</span>
            <button
              onClick={fillGap}
              style={{
                border: "none",
                borderRadius: 20,
                background: MENSTRUAL.main,
                color: "#fff",
                padding: "5px 10px",
                fontSize: 11,
                fontWeight: 700,
                fontFamily: fonts.body,
                cursor: "pointer",
              }}
            >
              补记
            </button>
          </div>
        )}
      </div>

      <div
        style={{
          background: calendarMode === "menstrual" ? MENSTRUAL.pale : COLORS.card,
          border: calendarMode === "menstrual" ? `1px solid ${MENSTRUAL.border}` : "1px solid transparent",
          borderRadius: 16,
          padding: "16px 18px",
          boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
          marginTop: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8, fontSize: 13, fontWeight: 700, marginBottom: 10, color: calendarMode === "menstrual" || selectedIsMenstrual ? MENSTRUAL.deep : COLORS.text }}>
          {(calendarMode === "menstrual" || selectedIsMenstrual) && <MenstrualPetal size={14} />}
          <span>{selected === todayKey ? "今天" : selected.replace(/-/g, "/")} · {selSched.day}</span>
          {selectedIsMenstrual && (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                padding: "3px 8px",
                borderRadius: 999,
                background: MENSTRUAL.soft,
                color: MENSTRUAL.deep,
                fontSize: 10.5,
                fontWeight: 800,
              }}
            >
              <MenstrualPetal size={10} />
              经期第 {selectedMenstrualDay} 天
            </span>
          )}
        </div>
        {calendarMode === "menstrual" ? (
          selectedIsMenstrual ? (
            <div style={{ color: MENSTRUAL.deep }}>
              <div style={{ fontFamily: fonts.title, fontSize: 18, fontWeight: 700 }}>经期第 {selectedMenstrualDay} 天</div>
              <div style={{ fontSize: 11.5, color: MENSTRUAL.main, marginTop: 5 }}>这天已计入打卡天数。再次点击日期即可取消。</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 7, fontSize: 12.5, marginTop: 12 }}>
                <DetailRow label="训练" value={`经期免训练 · 原计划 ${selSched.title}`} />
                <DetailRow label="饮水" value={`${selectedWater} / ${WATER_GOAL} 杯`} ok={selectedWater >= WATER_GOAL} />
                <DetailRow label="饮食" value={mealSummary(selRec)} />
              </div>
            </div>
          ) : (
            <div style={{ fontSize: 12.5, color: MENSTRUAL.main }}>
              {selectedIsFuture ? "未来日期暂不记录。" : "这天没有经期记录，点击日期即可添加。"}
            </div>
          )
        ) : selectedIsMenstrual ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 7, fontSize: 12.5 }}>
            <DetailRow label="经期" value={`第 ${selectedMenstrualDay} 天 · 已计入打卡`} />
            <DetailRow label="训练" value={`经期免训练 · 原计划 ${selSched.title}`} />
            <DetailRow label="饮水" value={`${selectedWater} / ${WATER_GOAL} 杯`} ok={selectedWater >= WATER_GOAL} />
            <DetailRow label="饮食" value={mealSummary(selRec)} />
          </div>
        ) : selectedHasData ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 7, fontSize: 12.5, color: COLORS.textSec }}>
            <DetailRow
              label="训练"
              value={selSched.type === "rest" ? "休息日 · 自动完成" : selRec && selRec.trainingDone ? `已完成 · ${selSched.title}` : `未完成 · ${selSched.title}`}
              ok={selSched.type === "rest" || (selRec && selRec.trainingDone)}
            />
            <DetailRow label="饮水" value={`${selectedWater} / ${WATER_GOAL} 杯`} ok={selectedWater >= WATER_GOAL} />
            <DetailRow label="饮食" value={mealSummary(selRec)} />
          </div>
        ) : (
          <div style={{ fontSize: 12.5, color: COLORS.textLight }}>这天没有打卡记录。</div>
        )}
        {selRec && selRec.foods && selRec.foods.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <FoodJar key={selected} foods={selRec.foods} target={kcalTargetFor(selSched)} store={stickerStore} />
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------- 体重记录 ---------------- */
// 体重数据兼容旧格式：旧的是 { 日期: 体重 }，新的是 { 日期: { w: 体重, bf: 体脂率 } }
/* ============================================================
   本周：一周的大罐子 + 总结
   ============================================================ */
const WEEK_LABELS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

function WeekCard({ title, children }) {
  return (
    <div style={{ background: COLORS.card, borderRadius: 16, padding: "14px 16px", boxShadow: "0 1px 4px rgba(0,0,0,0.04)", marginBottom: 12 }}>
      {title && <div style={{ fontSize: 14, fontWeight: 700, color: COLORS.text, marginBottom: 10 }}>{title}</div>}
      {children}
    </div>
  );
}
function WeekStat({ big, unit, label, sub }) {
  return (
    <div style={{ flex: 1, minWidth: 0, background: COLORS.bg, borderRadius: 12, padding: "10px 8px", textAlign: "center" }}>
      <div style={{ fontFamily: fonts.title, fontSize: 22, fontWeight: 700, color: COLORS.text, lineHeight: 1.1 }}>
        {big}
        {unit && <span style={{ fontFamily: fonts.body, fontSize: 12, fontWeight: 600, color: COLORS.textSec, marginLeft: 2 }}>{unit}</span>}
      </div>
      <div style={{ fontSize: 11.5, color: COLORS.textSec, marginTop: 4 }}>{label}</div>
      {sub && <div style={{ fontSize: 10.5, color: COLORS.textLight, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

function WeekView({ checkins, weights, menstrual, notes, onNotesChange }) {
  const todayKey = ymd(new Date());
  const thisWeek = weekStartKey(todayKey);
  const [ws, setWs] = useState(thisWeek);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const isCurrent = ws === thisWeek;
  const endKey = ymd(addDays(parseYmd(ws), 6));
  const mDays = (menstrual && menstrual.days) || {};

  const days = WEEK_LABELS.map((lab, i) => {
    const key = ymd(addDays(parseYmd(ws), i));
    const rec = checkins[key];
    const fl = (rec && rec.foods) || [];
    const sched = schedForDate(key);
    return { key, lab, rec, sched, foods: fl, t: foodTotals(fl), target: kcalTargetFor(sched), past: key < todayKey, elapsed: key <= todayKey };
  });
  const foods = useMemo(() => {
    const out = [];
    days.forEach((d) => d.foods.forEach((f) => out.push({ ...f, dayLabel: d.lab })));
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkins, ws]);
  const weekTarget = days.reduce((a, d) => a + d.target, 0);
  const elapsed = days.filter((d) => d.elapsed);
  const recDays = days.filter((d) => d.foods.length > 0);
  const sum = (k) => recDays.reduce((a, d) => a + d.t[k], 0);
  const avg = (k) => (recDays.length ? sum(k) / recDays.length : 0);
  const totalKcal = Math.round(sum("kcal"));
  const proteinDays = recDays.filter((d) => d.t.protein >= 110).length;
  const lowDays = recDays.filter((d) => d.past && d.t.kcal < BMR);
  const planned = days.filter((d) => d.sched.type !== "rest");
  const trained = planned.filter((d) => d.rec && d.rec.trainingDone).length;
  const waterOK = elapsed.filter((d) => ((d.rec && d.rec.water) || 0) >= waterGoalFor(d.key)).length;
  const checked = elapsed.filter((d) => hasAnyData(d.rec) || mDays[d.key]).length;

  // 体重：这周的读数，以及三周平均和上一个三周平均
  const wKeys = Object.keys(weights || {}).filter((k) => k >= ws && k <= endKey && wOf(weights[k]) != null).sort();
  const wEntry = wKeys.length ? weights[wKeys[wKeys.length - 1]] : null;
  const avgRange = (from, to) => {
    const v = Object.keys(weights || {}).filter((k) => k >= from && k <= to).map((k) => wOf(weights[k])).filter((x) => x != null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const cur3 = avgRange(ymd(addDays(parseYmd(ws), -14)), endKey);
  const prev3 = avgRange(ymd(addDays(parseYmd(ws), -21)), ymd(addDays(parseYmd(ws), -1)));

  // 吃得最多的
  const counts = {};
  foods.forEach((f) => (f.parts && f.parts.length ? f.parts : [f]).forEach((x) => {
    const n = String(x.name || "").trim();
    if (n) counts[n] = (counts[n] || 0) + 1;
  }));
  const top = Object.entries(counts).filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const biggest = foods.slice().sort((a, b) => (b.kcal || 0) - (a.kcal || 0))[0];

  const maxBar = Math.max(1600, ...days.map((d) => d.t.kcal)) * 1.08;
  const BAR_H = 120;
  const barColor = (d) => {
    if (d.past && d.t.kcal < BMR) return COLORS.blue;
    if (d.t.kcal > d.target * 1.1) return "#C0503A";
    return COLORS.accent;
  };

  const note = notes && notes[ws];
  const writeComment = async () => {
    setBusy(true);
    setErr("");
    try {
      const lines = [
        `这一周：${formatShortDate(ws)} 到 ${formatShortDate(endKey)}，${isCurrent ? `今天是${WEEK_LABELS[(new Date().getDay() + 6) % 7]}，这周还没过完` : "已经过完"}。`,
        ...days.map((d) => {
          if (!d.elapsed) return `${d.lab}：还没到`;
          const type = d.sched.type === "rest" ? "休息日" : d.sched.type === "cardio" ? "爬坡日" : "力量日";
          const food = d.foods.length ? `吃了 ${Math.round(d.t.kcal)} 大卡（目标 ${d.target}），蛋白 ${Math.round(d.t.protein)}g、碳水 ${Math.round(d.t.carbs)}g、脂肪 ${Math.round(d.t.fat)}g，共 ${d.foods.length} 条：${d.foods.map((f) => f.name).join("、")}` : "没记饮食";
          const train = d.sched.type === "rest" ? "" : d.rec && d.rec.trainingDone ? "，训练完成" : "，训练没完成";
          const water = `，喝水 ${(d.rec && d.rec.water) || 0}/${waterGoalFor(d.key)} 杯`;
          const period = mDays[d.key] ? "，经期" : "";
          return `${d.lab}（${type}）：${food}${train}${water}${period}`;
        }),
        wEntry ? `本周称重：${wOf(wEntry)}kg${bfOf(wEntry) != null ? `，体脂 ${bfOf(wEntry)}%` : ""}` : "本周还没称重",
        cur3 != null && prev3 != null ? `三周平均体重：${r1w(cur3)}kg，上一个三周平均 ${r1w(prev3)}kg` : "三周平均体重数据还不够",
      ];
      const token = await getAccessToken();
      const r = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ weekly: lines.join("\n") }),
      });
      let j = {};
      try {
        j = await r.json();
      } catch {
        j = {};
      }
      if (!r.ok) throw new Error(j.error || `生成失败（${r.status}）`);
      if (!j.comment) throw new Error("没写出来，稍后再试");
      onNotesChange({ ...(notes || {}), [ws]: { text: j.comment, at: new Date().toISOString() } });
    } catch (ex) {
      setErr(ex.message || "生成失败，稍后再试");
    } finally {
      setBusy(false);
    }
  };

  const navBtn = (disabled) => ({
    width: 38,
    height: 38,
    borderRadius: 12,
    border: `1px solid ${COLORS.border}`,
    background: COLORS.card,
    color: disabled ? COLORS.border : COLORS.textSec,
    fontSize: 18,
    cursor: disabled ? "default" : "pointer",
    fontFamily: fonts.body,
  });

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
        <button style={navBtn(false)} onClick={() => setWs(ymd(addDays(parseYmd(ws), -7)))} aria-label="上一周">‹</button>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontFamily: fonts.title, fontSize: 18, fontWeight: 700 }}>
            {formatShortDate(ws)} 至 {formatShortDate(endKey)}
          </div>
          <div style={{ fontSize: 11.5, color: COLORS.textLight, marginTop: 2 }}>{isCurrent ? "本周" : "以前的周"}</div>
        </div>
        <button style={navBtn(isCurrent)} disabled={isCurrent} onClick={() => setWs(ymd(addDays(parseYmd(ws), 7)))} aria-label="下一周">›</button>
      </div>

      <WeekCard>
        {foods.length ? (
          <>
            <FoodJar key={ws} foods={foods} target={weekTarget} store={stickerStore} tall label="本周目标" />
            <div style={{ fontSize: 11.5, color: COLORS.textLight, textAlign: "center", marginTop: 8 }}>
              这周 {recDays.length} 天有饮食记录，一共 {foods.length} 条 · 装到虚线就是一周的目标
            </div>
          </>
        ) : (
          <div style={{ textAlign: "center", color: COLORS.textLight, fontSize: 13, padding: "40px 0" }}>这周还没有饮食记录</div>
        )}
      </WeekCard>

      <WeekCard title="热量">
        <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
          <WeekStat big={totalKcal} unit="大卡" label="这周一共" sub={`目标 ${weekTarget}`} />
          <WeekStat big={Math.round(avg("kcal"))} unit="大卡" label="每天平均" sub={`按 ${recDays.length} 天有记录算`} />
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: BAR_H + 22, marginTop: 18 }}>
          {days.map((d) => (
            <div key={d.key} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
              <div style={{ position: "relative", width: "100%", height: BAR_H, display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
                <div style={{ position: "absolute", left: 0, right: 0, bottom: (d.target / maxBar) * BAR_H, borderTop: `1.5px dashed ${COLORS.border}` }} />
                {d.foods.length > 0 && (
                  <div style={{ position: "absolute", left: -4, right: -4, textAlign: "center", bottom: Math.max(4, (d.t.kcal / maxBar) * BAR_H) + 3, fontSize: 10, color: COLORS.textSec }}>{Math.round(d.t.kcal)}</div>
                )}
                <div style={{ width: "70%", height: d.foods.length ? Math.max(4, (d.t.kcal / maxBar) * BAR_H) : 0, background: barColor(d), borderRadius: "6px 6px 3px 3px", opacity: d.key === todayKey ? 0.65 : 1 }} />
              </div>
              <div style={{ fontSize: 11, color: d.key === todayKey ? COLORS.accent : COLORS.textLight, fontWeight: d.key === todayKey ? 700 : 500 }}>{d.lab.slice(1)}</div>
            </div>
          ))}
        </div>
        <div style={{ fontSize: 11, color: COLORS.textLight, marginTop: 6, lineHeight: 1.6 }}>
          虚线是当天目标。<span style={{ color: COLORS.blue }}>绿色</span>是吃得低于基础代谢 {BMR}，<span style={{ color: "#C0503A" }}>红色</span>是超过目标一成以上。今天的柱子颜色浅一点，因为还没吃完。
        </div>
        {lowDays.length > 0 && (
          <div style={{ fontSize: 12.5, color: COLORS.blue, background: COLORS.blueLight, borderRadius: 10, padding: "8px 10px", marginTop: 10, lineHeight: 1.55 }}>
            {lowDays.map((d) => d.lab).join("、")}吃得比基础代谢还少。偶尔一天没关系，经常这样会掉肌肉、睡不好，下周记得吃够。
          </div>
        )}
      </WeekCard>

      <WeekCard title="营养（按有记录的天平均）">
        <div style={{ display: "flex", gap: 8 }}>
          <WeekStat big={Math.round(avg("protein"))} unit="g" label="蛋白质" sub={`${proteinDays}/${recDays.length} 天够 110g`} />
          <WeekStat big={Math.round(avg("carbs"))} unit="g" label="碳水" sub="目标 125 到 155" />
          <WeekStat big={Math.round(avg("fat"))} unit="g" label="脂肪" sub="目标 45" />
        </div>
      </WeekCard>

      <WeekCard title="打卡">
        <div style={{ display: "flex", gap: 8 }}>
          <WeekStat big={`${trained}/${planned.length}`} label="训练完成" />
          <WeekStat big={`${waterOK}/${elapsed.length}`} label="喝水达标" sub="按已过的天算" />
          <WeekStat big={`${checked}/${elapsed.length}`} label="打卡天数" sub="按已过的天算" />
        </div>
      </WeekCard>

      <WeekCard title="体重">
        {wEntry ? (
          <div style={{ fontSize: 13.5, color: COLORS.text, lineHeight: 1.7 }}>
            这周称的是 <b>{wOf(wEntry)} kg</b>
            {bfOf(wEntry) != null && <>，体脂 <b>{bfOf(wEntry)}%</b></>}。
          </div>
        ) : (
          <div style={{ fontSize: 13, color: COLORS.textSec }}>这周还没称。周五早上称一次就行。</div>
        )}
        {cur3 != null && prev3 != null ? (
          <div style={{ fontSize: 12.5, color: COLORS.textSec, marginTop: 4, lineHeight: 1.6 }}>
            三周平均 {r1w(cur3)} kg，上一个三周平均 {r1w(prev3)} kg，{cur3 < prev3 - 0.05 ? `往下走了 ${r1w(prev3 - cur3)} kg` : cur3 > prev3 + 0.05 ? `往上走了 ${r1w(cur3 - prev3)} kg，先别急，再看一两周` : "基本持平"}。
          </div>
        ) : (
          <div style={{ fontSize: 12, color: COLORS.textLight, marginTop: 4 }}>三周平均要多称几周才看得出来。</div>
        )}
      </WeekCard>

      {(top.length > 0 || biggest) && (
        <WeekCard title="这周吃得最多的">
          {top.length > 0 ? (
            <div style={{ fontSize: 13.5, color: COLORS.text, lineHeight: 1.8 }}>
              {top.map(([n, c]) => `${n} ${c} 次`).join(" · ")}
            </div>
          ) : (
            <div style={{ fontSize: 12.5, color: COLORS.textSec }}>没有重复吃的东西，挺多样的。</div>
          )}
          {biggest && (
            <div style={{ fontSize: 12.5, color: COLORS.textSec, marginTop: 6 }}>
              热量最高的一条：{biggest.dayLabel} {biggest.name} {Math.round(biggest.kcal)} 大卡
            </div>
          )}
        </WeekCard>
      )}

      <WeekCard title="Gemini 本周点评">
        {note ? (
          <div style={{ fontSize: 13.5, color: COLORS.text, lineHeight: 1.75, whiteSpace: "pre-wrap" }}>{note.text}</div>
        ) : (
          <div style={{ fontSize: 12.5, color: COLORS.textSec, lineHeight: 1.6 }}>点下面的按钮，让 Gemini 看完这周的记录写一段点评。写完会存下来，不会重复花额度。</div>
        )}
        {note && <div style={{ fontSize: 11, color: COLORS.textLight, marginTop: 6 }}>写于 {formatShortDate(ymd(new Date(note.at)))}</div>}
        {err && <div style={{ color: "#C0503A", fontSize: 12.5, marginTop: 8 }}>{err}</div>}
        <button
          onClick={writeComment}
          disabled={busy || recDays.length === 0}
          style={{ marginTop: 10, width: "100%", minHeight: 42, border: note ? `1px solid ${COLORS.border}` : "none", background: note ? COLORS.card : COLORS.accent, color: note ? COLORS.textSec : "#fff", borderRadius: 12, fontSize: 14, fontWeight: 700, cursor: busy ? "default" : "pointer", opacity: busy || recDays.length === 0 ? 0.6 : 1, fontFamily: fonts.body }}
        >
          {busy ? "正在写…" : note ? "按最新记录重新写一次" : "让 Gemini 写本周点评"}
        </button>
      </WeekCard>
    </div>
  );
}

export function wOf(v) {
  return typeof v === "number" ? v : v && typeof v.w === "number" ? v.w : null;
}
export function bfOf(v) {
  return v && typeof v === "object" && typeof v.bf === "number" ? v.bf : null;
}
function weekStartKey(dateStr) {
  const d = parseYmd(dateStr);
  return ymd(addDays(d, -((d.getDay() + 6) % 7)));
}
const r1w = (n) => Math.round(n * 10) / 10;

function WeightView({ weights, onChange }) {
  const today = ymd(new Date());
  const isFriday = new Date().getDay() === 5;
  const [date, setDate] = useState(today);
  const [val, setVal] = useState("");
  const [bf, setBf] = useState("");
  const [editKey, setEditKey] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);
  const [mode, setMode] = useState("w");

  const entries = Object.keys(weights)
    .sort()
    .map((k) => ({ date: k, w: wOf(weights[k]), bf: bfOf(weights[k]) }))
    .filter((e) => e.w != null);

  // 按周合并：同一周多次记录取平均（以前每天称的数据也会合成一个点）
  const weekMap = {};
  entries.forEach((e) => {
    const k = weekStartKey(e.date);
    (weekMap[k] = weekMap[k] || []).push(e);
  });
  const weeks = Object.keys(weekMap)
    .sort()
    .map((k) => {
      const list = weekMap[k];
      const ws = list.map((x) => x.w);
      const bfs = list.map((x) => x.bf).filter((x) => x != null);
      const last = parseYmd(list[list.length - 1].date);
      return {
        key: k,
        label: `${last.getMonth() + 1}/${last.getDate()}`,
        w: r1w(ws.reduce((a, x) => a + x, 0) / ws.length),
        bf: bfs.length ? r1w(bfs.reduce((a, x) => a + x, 0) / bfs.length) : null,
      };
    });
  const chartData = weeks.map((wk, i) => {
    const win = weeks.slice(Math.max(0, i - 2), i + 1);
    const bfWin = win.map((x) => x.bf).filter((x) => x != null);
    return {
      label: wk.label,
      weight: wk.w,
      avg: r1w(win.reduce((a, x) => a + x.w, 0) / win.length),
      bf: wk.bf,
      bfAvg: bfWin.length ? r1w(bfWin.reduce((a, x) => a + x, 0) / bfWin.length) : null,
    };
  });
  const last3 = weeks.slice(-3);
  const avg3 = last3.length ? r1w(last3.reduce((a, x) => a + x.w, 0) / last3.length) : null;
  const bf3list = last3.map((x) => x.bf).filter((x) => x != null);
  const bf3 = bf3list.length ? r1w(bf3list.reduce((a, x) => a + x, 0) / bf3list.length) : null;
  const prev3 = weeks.slice(-6, -3);
  const prevAvg = prev3.length === 3 ? r1w(prev3.reduce((a, x) => a + x.w, 0) / 3) : null;
  const trend = avg3 != null && prevAvg != null ? r1w(avg3 - prevAvg) : null;

  const nextFri = (() => {
    const d = new Date();
    const add = (5 - d.getDay() + 7) % 7;
    const n = addDays(d, add);
    return `${n.getMonth() + 1}月${n.getDate()}日`;
  })();

  const save = () => {
    const w = parseFloat(val);
    if (isNaN(w) || w <= 0) return;
    const b = parseFloat(bf);
    const next = { ...weights };
    if (editKey && editKey !== date) delete next[editKey];
    next[date] = isNaN(b) ? { w: r1w(w) } : { w: r1w(w), bf: r1w(b) };
    onChange(next);
    setVal("");
    setBf("");
    setDate(today);
    setEditKey(null);
  };
  const startEdit = (e) => {
    setEditKey(e.date);
    setDate(e.date);
    setVal(String(e.w));
    setBf(e.bf != null ? String(e.bf) : "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const del = (k) => {
    const next = { ...weights };
    delete next[k];
    onChange(next);
    setConfirmDel(null);
  };

  const showBf = mode === "bf";
  const series = chartData.filter((d) => (showBf ? d.bf != null : true));
  const vals = series.map((d) => (showBf ? d.bf : d.weight));
  const yMin = vals.length ? Math.floor(Math.min(...vals) - 1) : 50;
  const yMax = vals.length ? Math.ceil(Math.max(...vals) + 1) : 70;
  const segBtn = (on) => ({
    flex: 1,
    height: 36,
    borderRadius: 10,
    border: "none",
    fontWeight: 700,
    fontSize: 13,
    cursor: "pointer",
    fontFamily: fonts.body,
    background: on ? COLORS.accent : COLORS.accentSoft,
    color: on ? "#fff" : COLORS.accent,
  });

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ fontFamily: fonts.title, fontSize: 22, fontWeight: 700, margin: "0 0 4px" }}>每周称一次</h2>
        <p style={{ fontSize: 12, color: COLORS.textSec, margin: 0 }}>
          {isFriday ? "今天周五，是称重日。" : `下次称重：${nextFri} 周五早上。其他日子不用上秤。`}
        </p>
      </div>

      {avg3 != null && (
        <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
          <StatBox label="三周平均体重" value={`${avg3}`} unit="kg" />
          <StatBox label="三周平均体脂" value={bf3 != null ? `${bf3}` : "未记"} unit={bf3 != null ? "%" : ""} />
          <StatBox label="比前三周" value={trend == null ? "数据不够" : trend > 0 ? `+${trend}` : `${trend}`} unit={trend == null ? "" : "kg"} tone={trend == null ? "flat" : trend < 0 ? "down" : trend > 0 ? "up" : "flat"} />
        </div>
      )}

      <div style={{ background: COLORS.card, borderRadius: 16, padding: "16px 18px", boxShadow: "0 1px 4px rgba(0,0,0,0.04)", marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 130px", minWidth: 0 }}>
            <label style={inputLabel}>日期</label>
            <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} style={inputBox} />
          </div>
          <div style={{ flex: "1 1 90px", minWidth: 0 }}>
            <label style={inputLabel}>体重 (kg)</label>
            <input type="number" inputMode="decimal" step="0.1" value={val} onChange={(e) => setVal(e.target.value)} placeholder="67.2" style={inputBox} />
          </div>
          <div style={{ flex: "1 1 90px", minWidth: 0 }}>
            <label style={inputLabel}>体脂率 (%)</label>
            <input type="number" inputMode="decimal" step="0.1" value={bf} onChange={(e) => setBf(e.target.value)} placeholder="可不填" style={inputBox} />
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
          <button
            onClick={save}
            disabled={!val}
            style={{ flex: 1, height: 42, borderRadius: 12, border: "none", background: val ? COLORS.accent : COLORS.accentLight, color: "#fff", fontWeight: 700, fontSize: 14, cursor: val ? "pointer" : "default", fontFamily: fonts.body }}
          >
            {editKey ? "保存修改" : "保存这周的数"}
          </button>
          {editKey && (
            <button onClick={() => { setEditKey(null); setVal(""); setBf(""); setDate(today); }} style={{ ...ghostBtn, height: 42, padding: "0 16px" }}>
              取消
            </button>
          )}
        </div>
        {!editKey && weights[date] != null && (
          <div style={{ fontSize: 11.5, color: COLORS.textLight, marginTop: 8 }}>这天已有记录，保存会覆盖。</div>
        )}
        <div style={{ fontSize: 11.5, color: COLORS.textLight, marginTop: 8, lineHeight: 1.6 }}>
          起床上完厕所，没吃没喝，穿差不多的衣服。体脂秤受身体水分影响大，单次读数别当真。
        </div>
      </div>

      {chartData.length >= 2 ? (
        <div style={{ background: COLORS.card, borderRadius: 16, padding: "14px 10px 10px 0", boxShadow: "0 1px 4px rgba(0,0,0,0.04)", marginBottom: 16 }}>
          <div style={{ display: "flex", gap: 8, padding: "0 8px 10px 18px" }}>
            <button onClick={() => setMode("w")} style={segBtn(!showBf)}>体重</button>
            <button onClick={() => setMode("bf")} style={segBtn(showBf)}>体脂率</button>
          </div>
          {series.length >= 2 ? (
            <>
              <div style={{ display: "flex", gap: 16, padding: "0 0 8px 18px", fontSize: 11, color: COLORS.textSec }}>
                <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ width: 14, height: 2, background: "#9CC0DE", display: "inline-block" }} />每周
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ width: 14, height: 3, background: COLORS.accent, display: "inline-block", borderRadius: 2 }} />三周平均
                </span>
              </div>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={series} margin={{ top: 6, right: 16, bottom: 0, left: -12 }}>
                  <CartesianGrid stroke={COLORS.divider} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: COLORS.textLight }} axisLine={{ stroke: COLORS.border }} tickLine={false} minTickGap={20} />
                  <YAxis domain={[yMin, yMax]} tick={{ fontSize: 10, fill: COLORS.textLight }} axisLine={false} tickLine={false} width={36} />
                  <Tooltip content={<WeightTooltip unit={showBf ? "%" : "kg"} />} />
                  <Line type="monotone" dataKey={showBf ? "bf" : "weight"} name="weight" stroke="#9CC0DE" strokeWidth={2} dot={{ r: 3, fill: "#9CC0DE", strokeWidth: 0 }} activeDot={{ r: 4 }} />
                  <Line type="monotone" dataKey={showBf ? "bfAvg" : "avg"} name="avg" stroke={COLORS.accent} strokeWidth={2.6} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </>
          ) : (
            <div style={{ fontSize: 12.5, color: COLORS.textLight, padding: "10px 18px 14px" }}>体脂记满两周就能看到折线。</div>
          )}
        </div>
      ) : chartData.length === 1 ? (
        <div style={emptyCard}>已经记了 1 周 · 再记一周就能看到折线了。</div>
      ) : null}

      <div style={{ background: COLORS.card, borderRadius: 16, padding: "14px 18px", boxShadow: "0 1px 4px rgba(0,0,0,0.04)", marginBottom: 16, fontSize: 12.5, color: COLORS.textSec, lineHeight: 1.7 }}>
        <b style={{ color: COLORS.text }}>调整规则：</b>连续三周平均值都没往下走，才调一次。每次只动一点：每天少吃 100 大卡，或者每天多走 2000 步，二选一。
      </div>

      <SectionLabel>历史记录</SectionLabel>
      {entries.length === 0 ? (
        <div style={emptyCard}>还没有记录。周五早上称一下，填进去就开始画线了。</div>
      ) : (
        <div style={{ background: COLORS.card, borderRadius: 16, boxShadow: "0 1px 4px rgba(0,0,0,0.04)", overflow: "hidden" }}>
          {[...entries].reverse().map((e, i, arr) => (
            <div key={e.date} style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderBottom: i < arr.length - 1 ? `1px solid ${COLORS.divider}` : "none" }}>
              <span style={{ fontSize: 13, color: COLORS.textSec, minWidth: 78 }}>{e.date.replace(/-/g, "/")}</span>
              {confirmDel === e.date ? (
                <>
                  <span style={{ flex: 1, fontSize: 13, color: COLORS.accent }}>确认删除？</span>
                  <button onClick={() => del(e.date)} style={miniBtn("#C0625A")}>删除</button>
                  <button onClick={() => setConfirmDel(null)} style={miniBtn(COLORS.textLight)}>取消</button>
                </>
              ) : (
                <>
                  <span style={{ flex: 1, fontSize: 15, fontWeight: 700, fontFamily: fonts.title }}>
                    {e.w}
                    <span style={{ fontSize: 12, fontWeight: 400, color: COLORS.textLight, marginLeft: 2 }}>kg</span>
                    {e.bf != null && <span style={{ fontSize: 12, fontWeight: 600, color: COLORS.textSec, marginLeft: 8 }}>{e.bf}%</span>}
                  </span>
                  <button onClick={() => startEdit(e)} style={ghostBtn}>改</button>
                  <button onClick={() => setConfirmDel(e.date)} style={ghostBtn}>删</button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
      <div style={{ fontSize: 11.5, color: COLORS.textLight, marginTop: 12, lineHeight: 1.6, textAlign: "center" }}>
        以前每天记的数据也保留着，图上按周合并成一个点。
      </div>
    </div>
  );
}


/* ---------------- 分享给爸爸 ----------------
   分享链接里带一串随机口令，存在 app_data 的 share 键里。
   拿到链接的人通过数据库函数 get_shared 只读你的打卡、饮食、体重（不含经期），
   并能用 add_shared_note 留言，留言存在 daddy_notes 键里。 */
function newShareToken() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function DaddyNotesCard({ notes }) {
  if (!notes || !notes.length) return null;
  return (
    <div style={{ background: COLORS.card, border: `1px solid ${COLORS.accentLight}`, borderRadius: 18, padding: "14px 16px", marginBottom: 16, boxShadow: "0 4px 14px rgba(147,59,91,0.08)" }}>
      <div style={{ fontSize: 11, letterSpacing: 2, fontWeight: 700, color: COLORS.accent, marginBottom: 8 }}>爸爸的留言</div>
      {notes.map((n) => (
        <div key={n.id} style={{ fontSize: 13.5, lineHeight: 1.6, color: COLORS.text, padding: "6px 0", borderTop: `1px solid ${COLORS.divider}` }}>
          {n.text}
          <div style={{ fontSize: 10.5, color: COLORS.textLight, marginTop: 2 }}>{(n.at || "").replace("T", " ")}</div>
        </div>
      ))}
    </div>
  );
}

function SharePanel({ share, onShareChange, notes, onClose }) {
  const [copied, setCopied] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const link = share && share.token ? `${window.location.origin}/?share=${share.token}` : "";
  const make = () => {
    onShareChange({ token: newShareToken(), createdAt: new Date().toISOString() });
    setCopied(false);
    setConfirmStop(false);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  const recent = (notes || []).slice(-8).reverse();
  const btn = (bg, color) => ({ border: "none", borderRadius: 12, padding: "10px 14px", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: fonts.body, background: bg, color });

  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(59,42,49,0.35)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center", padding: 18 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 380, maxHeight: "85vh", overflowY: "auto", background: COLORS.bg, borderRadius: 20, padding: "22px 20px", boxShadow: "0 10px 40px rgba(0,0,0,0.18)" }}>
        <div style={{ display: "flex", alignItems: "center", marginBottom: 10 }}>
          <div style={{ fontFamily: fonts.title, fontSize: 20, fontWeight: 800, flex: 1 }}>分享给爸爸</div>
          <button onClick={onClose} style={{ border: "none", background: "none", fontSize: 20, color: COLORS.textSec, cursor: "pointer" }} aria-label="关闭">×</button>
        </div>
        <div style={{ fontSize: 12.5, color: COLORS.textSec, lineHeight: 1.7, marginBottom: 14 }}>
          打开链接能看到你每天的饮食、训练、喝水和体重，还能给你留言。经期记录不会分享。拿到链接的人都能看，只发给爸爸。
        </div>

        {link ? (
          <>
            <div style={{ background: COLORS.card, border: `1px solid ${COLORS.border}`, borderRadius: 12, padding: "10px 12px", fontSize: 12, wordBreak: "break-all", color: COLORS.text, marginBottom: 10 }}>{link}</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
              <button onClick={copy} style={btn(COLORS.accent, "#fff")}>{copied ? "已复制" : "复制链接"}</button>
              <button onClick={make} style={btn(COLORS.card, COLORS.textSec)}>换一个链接</button>
              {confirmStop ? (
                <button onClick={() => { onShareChange(null); setConfirmStop(false); }} style={btn("#C0625A", "#fff")}>确定关闭</button>
              ) : (
                <button onClick={() => setConfirmStop(true)} style={btn(COLORS.card, COLORS.textSec)}>关闭分享</button>
              )}
            </div>
            <div style={{ fontSize: 11, color: COLORS.textLight, lineHeight: 1.6 }}>换链接或关闭分享后，旧链接马上失效。</div>
          </>
        ) : (
          <button onClick={make} style={{ ...btn(COLORS.accent, "#fff"), width: "100%" }}>生成分享链接</button>
        )}

        <div style={{ fontSize: 11, letterSpacing: 2, fontWeight: 700, color: COLORS.accent, margin: "20px 0 8px" }}>最近的留言</div>
        {recent.length ? (
          recent.map((n) => (
            <div key={n.id} style={{ background: COLORS.card, borderRadius: 12, padding: "9px 12px", marginBottom: 6, fontSize: 13, lineHeight: 1.6 }}>
              {n.text}
              <div style={{ fontSize: 10.5, color: COLORS.textLight, marginTop: 2 }}>{n.day} · 留于 {(n.at || "").replace("T", " ")}</div>
            </div>
          ))
        ) : (
          <div style={{ fontSize: 12, color: COLORS.textLight }}>还没有留言。</div>
        )}
      </div>
    </div>
  );
}

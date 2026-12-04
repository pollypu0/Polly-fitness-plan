import { useState, useEffect } from "react";
import { createClient } from "@supabase/supabase-js";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { FoodLog, FoodJar, foodTotals } from "./FoodJar.jsx";

const COLORS = {
  bg: "#FDF6EF",
  card: "#FFFFFF",
  accent: "#E07A3A",
  accentLight: "#F5D5BF",
  accentSoft: "#FFF0E5",
  green: "#5A9E6F",
  greenLight: "#E8F5E9",
  greenSoft: "#F0F8F1",
  blue: "#5B8DB8",
  blueLight: "#E3EFF8",
  purple: "#8B7EC8",
  purpleLight: "#EDE8F8",
  rest: "#C4A882",
  restLight: "#F5EDE0",
  text: "#2D2A26",
  textSec: "#6B6560",
  textLight: "#9B9590",
  border: "#EDE6DD",
  divider: "#F0EAE2",
};

const MENSTRUAL = {
  main: "#B85F78",
  deep: "#884258",
  soft: "#F8E8ED",
  pale: "#FCF4F6",
  ring: "#D99AAA",
  border: "#EBC6D0",
};

const fonts = {
  title: "'Playfair Display', Georgia, serif",
  body: "'DM Sans', 'Noto Sans SC', sans-serif",
};

const dayColors = {
  strength: { bg: COLORS.accentSoft, accent: COLORS.accent, badge: COLORS.accentLight },
  cardio: { bg: COLORS.greenSoft, accent: COLORS.green, badge: COLORS.greenLight },
  rest: { bg: COLORS.restLight, accent: COLORS.rest, badge: "#EDE2D4" },
};

const weekSchedule = [
  { day: "周一", label: "MON", type: "strength", title: "胸 + 肩 + 三头", icon: "💪" },
  { day: "周二", label: "TUE", type: "cardio", title: "低强度有氧", icon: "🚶‍♀️" },
  { day: "周三", label: "WED", type: "strength", title: "全身 + 核心", icon: "💪" },
  { day: "周四", label: "THU", type: "strength", title: "背 + 二头", icon: "💪" },
  { day: "周五", label: "FRI", type: "cardio", title: "低强度有氧", icon: "🚶‍♀️" },
  { day: "周六", label: "SAT", type: "strength", title: "核心 + 体态", icon: "🧘‍♀️" },
  { day: "周日", label: "SUN", type: "rest", title: "完全休息", icon: "😴" },
];

const menstrualTips = {
  1: ["优先休息，给身体一点缓冲时间。", "温水少量多次，腹部注意保暖。", "如果疼痛或出血明显异常，及时就医。"],
  2: ["今天仍以恢复为主，不安排训练。", "可以适当补充富含铁和蛋白质的食物。", "困倦时早点休息，不必硬撑。"],
  3: ["继续观察身体感受，今天仍建议休息。", "保持补水，避免让自己过度疲劳。", "舒服的话可以做一点日常走动。"],
  later: ["先感受今天的精神和身体状态。", "需要休息就安心休息，不影响打卡。", "准备好恢复训练时，再选择“可以训练”。"],
};

const strengthDiet = [
  {
    time: "7:30",
    meal: "早餐",
    tag: "BREAKFAST",
    items: [
      { cat: "碳水", name: "燕麦 + 牛奶", amount: "30g 燕麦" },
      { cat: "水果", name: "蓝莓", amount: "50g" },
      { cat: "蛋白质", name: "鸡蛋", amount: "2 个" },
      { cat: "补剂", name: "鱼油", amount: "2 粒" },
      { cat: "碳水", name: "面包 / 红薯 / 紫薯 / 南瓜", amount: "任选适量" },
    ],
  },
  {
    time: "12:00",
    meal: "午餐",
    tag: "LUNCH",
    items: [
      { cat: "蛋白质", name: "鸡肉 / 牛肉 / 去皮鸡腿", amount: "100-150g" },
      { cat: "蔬菜", name: "绿叶菜", amount: "不限量" },
    ],
    note: "主食挪到傍晚 · 这餐只吃蛋白 + 蔬菜",
  },
  {
    time: "16:00",
    meal: "力量训练",
    tag: "TRAINING",
    items: [{ cat: "训练", name: "按当日训练计划执行", amount: "60-75 min" }],
    highlight: true,
  },
  {
    time: "17:30",
    meal: "训练后",
    tag: "POST-WORKOUT",
    items: [
      { cat: "碳水", name: "香蕉", amount: "2-3 根" },
      { cat: "补剂", name: "蛋白粉", amount: "1 勺" },
    ],
    note: "训练后 30 分钟内 · 快速碳水先补一波",
    highlight: true,
  },
  {
    time: "19:00",
    meal: "晚餐",
    tag: "DINNER",
    items: [
      { cat: "碳水", name: "米饭（熟重）", amount: "150-200g" },
      { cat: "蛋白质", name: "鱼肉 / 鸡胸 / 牛肉", amount: "150-200g" },
      { cat: "蔬菜", name: "绿叶菜", amount: "不限量" },
      { cat: "脂肪", name: "坚果", amount: "20g" },
    ],
    note: "全天主要碳水在此 · 晚上有碳水帮助入睡",
    highlight: true,
  },
];

const cardioDiet = [
  {
    time: "7:30",
    meal: "早餐",
    tag: "BREAKFAST",
    items: [
      { cat: "碳水", name: "燕麦 + 牛奶", amount: "30g 燕麦" },
      { cat: "水果", name: "蓝莓", amount: "50g" },
      { cat: "蛋白质", name: "鸡蛋", amount: "2 个" },
      { cat: "补剂", name: "鱼油", amount: "2 粒" },
    ],
  },
  {
    time: "12:00",
    meal: "午餐",
    tag: "LUNCH",
    items: [
      { cat: "蛋白质", name: "鸡肉 / 鱼肉 / 牛肉", amount: "100-150g" },
      { cat: "蔬菜", name: "绿叶菜", amount: "不限量" },
    ],
    note: "不吃主食",
  },
  {
    time: "16:00",
    meal: "有氧训练",
    tag: "CARDIO",
    items: [{ cat: "训练", name: "快走 / 椭圆机 / 骑车，心率 ≈130", amount: "40 min" }],
    highlight: true,
  },
  {
    time: "18:30",
    meal: "晚餐",
    tag: "DINNER",
    items: [
      { cat: "蛋白质", name: "鱼肉 / 鸡胸 / 牛肉", amount: "150-200g" },
      { cat: "碳水", name: "红薯 / 米饭", amount: "80-100g" },
      { cat: "蔬菜", name: "绿叶菜", amount: "不限量" },
      { cat: "脂肪", name: "坚果", amount: "20g" },
    ],
    note: "有氧日碳水比力量日少，但晚餐保留碳水帮助睡眠",
    highlight: true,
  },
];

const trainingDetails = [
  {
    day: "周一",
    title: "胸 + 肩 + 三头",
    exercises: [
      { name: "哑铃卧推 / 杠铃卧推", sets: "4 × 10-12" },
      { name: "上斜哑铃飞鸟", sets: "3 × 12" },
      { name: "坐姿哑铃推举", sets: "4 × 10-12" },
      { name: "侧平举", sets: "3 × 15" },
      { name: "绳索下压（三头）", sets: "3 × 12-15" },
      { name: "仰卧臂屈伸", sets: "3 × 12" },
    ],
  },
  {
    day: "周三",
    title: "全身 + 核心",
    exercises: [
      { section: "🏋️ 健身房" },
      { name: "高脚杯深蹲（轻，功能性）", sets: "4 × 12-15" },
      { name: "哑铃卧推", sets: "4 × 8-12" },
      { name: "坐姿划船", sets: "4 × 10-12" },
      { name: "哑铃推肩", sets: "3 × 10-12" },
      { section: "🏠 房间" },
      { name: "死虫", sets: "3 × 12 每侧" },
      { name: "平板支撑", sets: "3 × 45-60s" },
      { name: "反向卷腹", sets: "3 × 15" },
    ],
  },
  {
    day: "周四",
    title: "背 + 二头",
    exercises: [
      { name: "引体向上 / 高位下拉", sets: "4 × 8-12" },
      { name: "坐姿划船", sets: "4 × 10-12" },
      { name: "单臂哑铃划船", sets: "3 × 10 每侧" },
      { name: "直臂下压", sets: "3 × 12-15" },
      { name: "哑铃弯举", sets: "3 × 12" },
      { name: "锤式弯举", sets: "3 × 12" },
    ],
  },
  {
    day: "周六",
    title: "核心 + 体态",
    exercises: [
      { section: "🏋️ 健身房" },
      { name: "高位下拉", sets: "4 × 8-12" },
      { name: "面拉（改善圆肩）", sets: "3 × 15" },
      { name: "哑铃侧平举", sets: "3 × 12" },
      { section: "🏠 房间" },
      { name: "鸟狗", sets: "3 × 12 每侧" },
      { name: "徒手臀桥（纠正骨盆前倾）", sets: "3 × 15-20" },
      { name: "仰卧自行车卷腹", sets: "3 × 12-15 每侧" },
      { name: "卷腹", sets: "3 × 15" },
    ],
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
  const [activeTab, setActiveTab] = useState("checkin");
  const [checkins, setCheckins] = useState({});
  const [weights, setWeights] = useState({});
  const [menstrual, setMenstrual] = useState({ days: {}, restConfirmed: {} });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [c, w, m] = await Promise.all([
        loadKey(user.id, "checkins"),
        loadKey(user.id, "weights"),
        loadKey(user.id, "menstrual"),
      ]);
      if (!alive) return;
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

  const wKeys = Object.keys(weights).sort();
  const latestWeight = wKeys.length ? weights[wKeys[wKeys.length - 1]] : null;

  const tabs = [
    { id: "checkin", label: "每日打卡" },
    { id: "weight", label: "体重记录" },
    { id: "schedule", label: "周计划" },
    { id: "strength-diet", label: "力量日饮食" },
    { id: "cardio-diet", label: "有氧日饮食" },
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
          力量 4 天 · 有氧 2 天 · 休息 1 天
        </p>
        <p style={{ fontSize: 12, color: COLORS.textLight, margin: "4px 0 0" }}>
          {latestWeight ? `当前 ${latestWeight}kg · 目标 55kg` : "目标 55kg"} · 碳水集中训练后 · 保护睡眠
        </p>
      </div>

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
              boxShadow: activeTab === t.id ? "0 2px 12px rgba(224,122,58,0.3)" : "0 1px 3px rgba(0,0,0,0.06)",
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
            />
          ) : (
            <Loading />
          ))}
        {activeTab === "weight" && (loaded ? <WeightView weights={weights} onChange={updateWeights} /> : <Loading />)}
        {activeTab === "schedule" && <ScheduleView />}
        {activeTab === "strength-diet" && <DietView title="力量训练日饮食" subtitle="碳水总量不变 · 集中在傍晚（训练后 + 晚餐）" meals={strengthDiet} accent={COLORS.accent} />}
        {activeTab === "cardio-diet" && <DietView title="有氧日饮食" subtitle="碳水比力量日略少 · 晚餐保留碳水助眠" meals={cardioDiet} accent={COLORS.green} />}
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
                  <div style={{ fontSize: 12, color: COLORS.textSec, marginTop: 3 }}>快走 / 椭圆机 · 40min · 心率 ≈130</div>
                )}
                {d.type === "rest" && (
                  <div style={{ fontSize: 12, color: COLORS.textSec, marginTop: 3 }}>完全不练，身体恢复</div>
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
          { label: "训练时间", value: "16:00", sub: "下午 4 点开始" },
          { label: "训练后餐", value: "17:30", sub: "30 分钟内吃碳水" },
          { label: "每日热量", value: "1400-1500", sub: "力量日目标" },
          { label: "蛋白质", value: "112-140g", sub: "每公斤体重 1.6-2g" },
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

function DietView({ title, subtitle, meals, accent }) {
  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ fontFamily: fonts.title, fontSize: 22, fontWeight: 700, margin: "0 0 4px", color: COLORS.text }}>{title}</h2>
        <p style={{ fontSize: 12, color: COLORS.textSec, margin: 0 }}>{subtitle}</p>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {meals.map((m, i) => (
          <div
            key={i}
            style={{
              background: m.highlight ? `linear-gradient(135deg, ${accent}08, ${accent}15)` : COLORS.card,
              borderRadius: 16,
              padding: "16px 18px",
              boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
              border: m.highlight ? `1.5px solid ${accent}30` : `1px solid ${COLORS.border}`,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: accent,
                  background: `${accent}15`,
                  padding: "4px 10px",
                  borderRadius: 8,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {m.time}
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.text }}>{m.meal}</div>
              <div style={{ fontSize: 9, color: COLORS.textLight, fontWeight: 600, letterSpacing: 2, marginLeft: "auto" }}>{m.tag}</div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {m.items.map((item, j) => (
                <div key={j} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <CatBadge cat={item.cat} />
                  <span style={{ flex: 1, fontSize: 13, color: COLORS.text }}>{item.name}</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: COLORS.textSec, whiteSpace: "nowrap" }}>{item.amount}</span>
                </div>
              ))}
            </div>

            {m.note && (
              <div
                style={{
                  marginTop: 10,
                  padding: "8px 12px",
                  background: `${accent}10`,
                  borderRadius: 8,
                  fontSize: 11,
                  color: accent,
                  fontWeight: 600,
                  lineHeight: 1.5,
                }}
              >
                💡 {m.note}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function TrainingView() {
  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ fontFamily: fonts.title, fontSize: 22, fontWeight: 700, margin: "0 0 4px" }}>力量训练动作</h2>
        <p style={{ fontSize: 12, color: COLORS.textSec, margin: 0 }}>每个动作组间休息 60-90 秒 · 根据 PT 指导调整重量</p>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {trainingDetails.map((day, i) => (
          <div
            key={i}
            style={{
              background: COLORS.card,
              borderRadius: 16,
              overflow: "hidden",
              boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
            }}
          >
            <div
              style={{
                background: `linear-gradient(135deg, ${COLORS.accent}, ${COLORS.accent}DD)`,
                padding: "12px 18px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <span style={{ color: "#fff", fontWeight: 700, fontSize: 15 }}>{day.day} · {day.title}</span>
            </div>
            <div style={{ padding: "12px 18px" }}>
              {(() => {
                let n = 0;
                return day.exercises.map((ex, j) => {
                  if (ex.section) {
                    return (
                      <div
                        key={j}
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: COLORS.textSec,
                          letterSpacing: 1,
                          padding: "12px 0 6px",
                          marginTop: j === 0 ? 0 : 6,
                        }}
                      >
                        {ex.section}
                      </div>
                    );
                  }
                  n += 1;
                  return (
                    <div
                      key={j}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "10px 0",
                        borderBottom: j < day.exercises.length - 1 ? `1px solid ${COLORS.divider}` : "none",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span
                          style={{
                            width: 22,
                            height: 22,
                            borderRadius: "50%",
                            background: COLORS.accentSoft,
                            color: COLORS.accent,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 11,
                            fontWeight: 700,
                            flexShrink: 0,
                          }}
                        >
                          {n}
                        </span>
                        <span style={{ fontSize: 13, color: COLORS.text }}>{ex.name}</span>
                      </div>
                      <span style={{ fontSize: 12, fontWeight: 600, color: COLORS.accent, whiteSpace: "nowrap", marginLeft: 10 }}>{ex.sets}</span>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        ))}

        {/* Cardio days */}
        <div
          style={{
            background: COLORS.card,
            borderRadius: 16,
            overflow: "hidden",
            boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
          }}
        >
          <div
            style={{
              background: `linear-gradient(135deg, ${COLORS.green}, ${COLORS.green}DD)`,
              padding: "12px 18px",
            }}
          >
            <span style={{ color: "#fff", fontWeight: 700, fontSize: 15 }}>周二 & 周五 · 低强度有氧 LISS</span>
          </div>
          <div style={{ padding: "16px 18px" }}>
            {[
              { label: "方式", value: "快走 / 椭圆机 / 骑车（任选）" },
              { label: "时长", value: "40 分钟" },
              { label: "心率", value: "≈ 130 bpm（能聊天的强度）" },
              { label: "注意", value: "不做 HIIT，避免皮质醇升高" },
            ].map((r, j) => (
              <div
                key={j}
                style={{
                  display: "flex",
                  gap: 12,
                  padding: "8px 0",
                  borderBottom: j < 3 ? `1px solid ${COLORS.divider}` : "none",
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 700, color: COLORS.green, minWidth: 40 }}>{r.label}</span>
                <span style={{ fontSize: 13, color: COLORS.text }}>{r.value}</span>
              </div>
            ))}
          </div>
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
      icon: "🍚",
      title: "每周一次补碳日",
      content: "选一天力量日（建议周六），把碳水拉到接近正常水平：米饭吃够 + 加水果。注意是「干净的高碳水」——主食、水果可以多，但油和糖照常控制，不是放纵吃垃圾（油脂会抵消补碳的作用）。目的是重置瘦素和皮质醇，对你这种对低碳水敏感的体质是保护，避免重蹈上次睡不着的覆辙。",
    },
    {
      icon: "🌙",
      title: "睡眠保护",
      content: "碳水集中在训练后（约 17:30）吃，帮助夜间血清素和褪黑素分泌。如仍有入睡困难，睡前加餐加半根香蕉。目标 23:00 前入睡。",
    },
    {
      icon: "⚖️",
      title: "称重记录",
      content: "头两周认真用食物秤。米饭称熟重，肉类称生重。建立对份量的直觉后可以目测。每天早起空腹称体重，看周均值趋势，不要纠结单日波动。",
    },
    {
      icon: "🍳",
      title: "烹饪技巧",
      content: "用喷油壶控制油量（每次 3-5ml）。调味料随意用：生抽、醋、辣椒粉、花椒、蒜，热量极低。主要控制油和糖。",
    },
    {
      icon: "⚠️",
      title: "皮质醇监控",
      content: "如果出现：连续 2-3 天入睡困难、情绪明显烦躁、训练表现突然下降——立即加回碳水（每餐 50g 米饭），减少训练频率。不要硬撑。",
    },
    {
      icon: "📊",
      title: "合理预期",
      content: "每周减 0.4-0.5kg 脂肪是健康速度。两个月目标 3-5kg 纯脂肪。体态变化（塑形效果）会比秤上的数字更显著。",
    },
    {
      icon: "💬",
      title: "与 PT 沟通",
      content: "把这份计划带给教练看，让他根据你的实际训练水平调整动作和重量。训练动作仅供参考，以教练指导为准。",
    },
  ];

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ fontFamily: fonts.title, fontSize: 22, fontWeight: 700, margin: "0 0 4px" }}>注意事项</h2>
        <p style={{ fontSize: 12, color: COLORS.textSec, margin: 0 }}>执行过程中的关键提醒</p>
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

const WATER_GOAL = 8; // 每日目标杯数
const ML_PER_CUP = 250; // 每杯约 250ml

// —— 日期工具 ——
function ymd(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function parseYmd(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
function schedForDate(dateStr) {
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
  if (sched.type === "cardio") return ["快走 / 椭圆机 / 骑车", "保持舒适节奏，心率约 130"];
  if (sched.type === "rest") return ["完全休息", "让身体充分恢复"];
  const detail = trainingDetails.find((item) => item.day === sched.day);
  return detail ? detail.exercises.filter((item) => item.name).slice(0, 3).map((item) => item.name) : [];
}

// —— 打卡判定 ——
function emptyDay() {
  return { meals: { breakfast: false, lunch: false, dinner: false }, notes: {}, water: 0, trainingDone: false };
}
function dayQualifies(rec, dateStr) {
  const sched = schedForDate(dateStr);
  const trainingOK = sched.type === "rest" ? true : !!(rec && rec.trainingDone);
  const waterOK = (rec && rec.water ? rec.water : 0) >= WATER_GOAL;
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
const SUPABASE_URL = "https://d8pfas8g91hmdup84jdg.baseapi.memfiredb.com";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImV4cCI6MzM1ODUyNDUyOSwiaWF0IjoxNzgxNzI0NTI5LCJpc3MiOiJzdXBhYmFzZSJ9.hpo_zkjHDBSEFfUOn8FmEWRoWTfnM8ZUl0r61lvjO2Y";

const isConfigured = !SUPABASE_URL.includes("你的") && !SUPABASE_ANON_KEY.includes("你的");
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// 识图接口要验证是你本人登录，取当前登录凭证
async function getAccessToken() {
  const { data } = await supabase.auth.getSession();
  return data && data.session ? data.session.access_token : "";
}
// 训练日 1500 大卡、休息日 1350 大卡
function kcalTargetFor(sched) {
  return sched && sched.type === "rest" ? 1350 : 1500;
}
function carbTargetFor(sched) {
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

function WeightTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  const w = payload.find((p) => p.dataKey === "weight");
  const a = payload.find((p) => p.dataKey === "avg");
  return (
    <div style={{ background: "#fff", border: `1px solid ${COLORS.border}`, borderRadius: 10, padding: "8px 12px", fontSize: 12, boxShadow: "0 2px 10px rgba(0,0,0,0.08)" }}>
      <div style={{ fontWeight: 700, marginBottom: 4, color: COLORS.text }}>{label}</div>
      {w && <div style={{ color: COLORS.blue }}>每日 {w.value}kg</div>}
      {a && <div style={{ color: COLORS.accent }}>均值 {a.value}kg</div>}
    </div>
  );
}

/* ---------------- 每日打卡 ---------------- */
function CheckinView({ checkins, onChange, menstrual, onMenstrualChange, onOpenTraining }) {
  const today = ymd(new Date());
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

      <div
        style={{
          background: `linear-gradient(135deg, ${COLORS.accent}, #D9662A)`,
          borderRadius: 20,
          padding: "22px",
          marginBottom: 18,
          boxShadow: "0 6px 20px rgba(224,122,58,0.28)",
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
              boxShadow: "0 5px 18px rgba(184,95,120,0.10)",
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
                  boxShadow: "0 2px 8px rgba(184,95,120,0.12)",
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
                        boxShadow: "0 3px 10px rgba(184,95,120,0.20)",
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
          boxShadow: calendarMode === "menstrual" ? "0 5px 18px rgba(184,95,120,0.08)" : "0 1px 4px rgba(0,0,0,0.04)",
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
            <FoodJar key={selected} foods={selRec.foods} target={kcalTargetFor(selSched)} height={280} />
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------- 体重记录 ---------------- */
function WeightView({ weights, onChange }) {
  const today = ymd(new Date());
  const [date, setDate] = useState(today);
  const [val, setVal] = useState("");
  const [editKey, setEditKey] = useState(null);
  const [editVal, setEditVal] = useState("");
  const [confirmDel, setConfirmDel] = useState(null);

  const keys = Object.keys(weights).sort();
  const entries = keys.map((k) => ({ date: k, weight: weights[k] }));

  const save = () => {
    const num = parseFloat(val);
    if (isNaN(num) || num <= 0) return;
    onChange({ ...weights, [date]: Math.round(num * 10) / 10 });
    setVal("");
    setDate(today);
  };
  const saveEdit = (k) => {
    const num = parseFloat(editVal);
    if (isNaN(num) || num <= 0) {
      setEditKey(null);
      return;
    }
    onChange({ ...weights, [k]: Math.round(num * 10) / 10 });
    setEditKey(null);
  };
  const del = (k) => {
    const next = { ...weights };
    delete next[k];
    onChange(next);
    setConfirmDel(null);
  };

  const chartData = entries.map((e) => {
    const dEnd = parseYmd(e.date);
    const windowStart = addDays(dEnd, -6);
    const inWindow = entries.filter((x) => {
      const dx = parseYmd(x.date);
      return dx >= windowStart && dx <= dEnd;
    });
    const avg = inWindow.reduce((s, x) => s + x.weight, 0) / inWindow.length;
    return { date: e.date, label: `${dEnd.getMonth() + 1}/${dEnd.getDate()}`, weight: e.weight, avg: Math.round(avg * 100) / 100 };
  });

  const latest = entries.length ? entries[entries.length - 1].weight : null;
  const first = entries.length ? entries[0].weight : null;
  const delta = latest != null && first != null ? Math.round((latest - first) * 10) / 10 : null;

  const ws = entries.map((e) => e.weight);
  const yMin = ws.length ? Math.floor(Math.min(...ws) - 1) : 50;
  const yMax = ws.length ? Math.ceil(Math.max(...ws) + 1) : 70;

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ fontFamily: fonts.title, fontSize: 22, fontWeight: 700, margin: "0 0 4px" }}>体重记录</h2>
        <p style={{ fontSize: 12, color: COLORS.textSec, margin: 0 }}>每天早起空腹称一次 · 看趋势线，别纠结单日</p>
      </div>

      {latest != null && (
        <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
          <StatBox label="当前体重" value={`${latest}`} unit="kg" />
          <StatBox label="较起始" value={delta > 0 ? `+${delta}` : `${delta}`} unit="kg" tone={delta < 0 ? "down" : delta > 0 ? "up" : "flat"} />
          <StatBox label="记录天数" value={`${entries.length}`} unit="天" />
        </div>
      )}

      <div style={{ background: COLORS.card, borderRadius: 16, padding: "16px 18px", boxShadow: "0 1px 4px rgba(0,0,0,0.04)", marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 130px", minWidth: 0 }}>
            <label style={inputLabel}>日期</label>
            <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} style={inputBox} />
          </div>
          <div style={{ flex: "1 1 110px", minWidth: 0 }}>
            <label style={inputLabel}>体重 (kg)</label>
            <input type="number" inputMode="decimal" step="0.1" value={val} onChange={(e) => setVal(e.target.value)} placeholder="例如 67.2" style={inputBox} />
          </div>
          <button
            onClick={save}
            disabled={!val}
            style={{
              flex: "0 0 auto",
              padding: "0 20px",
              height: 42,
              borderRadius: 12,
              border: "none",
              background: val ? COLORS.accent : COLORS.accentLight,
              color: "#fff",
              fontWeight: 700,
              fontSize: 14,
              cursor: val ? "pointer" : "default",
              fontFamily: fonts.body,
            }}
          >
            保存
          </button>
        </div>
        {weights[date] != null && (
          <div style={{ fontSize: 11.5, color: COLORS.textLight, marginTop: 8 }}>这天已有记录 {weights[date]}kg，保存会覆盖。</div>
        )}
      </div>

      {chartData.length >= 2 ? (
        <div style={{ background: COLORS.card, borderRadius: 16, padding: "18px 10px 10px 0", boxShadow: "0 1px 4px rgba(0,0,0,0.04)", marginBottom: 16 }}>
          <div style={{ display: "flex", gap: 16, padding: "0 0 8px 18px", fontSize: 11, color: COLORS.textSec }}>
            <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ width: 14, height: 2, background: "#9CC0DE", display: "inline-block" }} />每日
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ width: 14, height: 3, background: COLORS.accent, display: "inline-block", borderRadius: 2 }} />7 天均值
            </span>
          </div>
          <ResponsiveContainer width="100%" height={230}>
            <LineChart data={chartData} margin={{ top: 6, right: 16, bottom: 0, left: -12 }}>
              <CartesianGrid stroke={COLORS.divider} vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: COLORS.textLight }} axisLine={{ stroke: COLORS.border }} tickLine={false} minTickGap={20} />
              <YAxis domain={[yMin, yMax]} tick={{ fontSize: 10, fill: COLORS.textLight }} axisLine={false} tickLine={false} width={36} />
              <Tooltip content={<WeightTooltip />} />
              <Line type="monotone" dataKey="weight" stroke="#9CC0DE" strokeWidth={2} dot={{ r: 2.5, fill: "#9CC0DE", strokeWidth: 0 }} activeDot={{ r: 4 }} />
              <Line type="monotone" dataKey="avg" stroke={COLORS.accent} strokeWidth={2.6} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : chartData.length === 1 ? (
        <div style={emptyCard}>已经记了 1 天 · 再记一天就能看到趋势线了。</div>
      ) : null}

      <SectionLabel>历史记录</SectionLabel>
      {entries.length === 0 ? (
        <div style={emptyCard}>还没有记录。早上空腹称一下，填进去就开始画线了。</div>
      ) : (
        <div style={{ background: COLORS.card, borderRadius: 16, boxShadow: "0 1px 4px rgba(0,0,0,0.04)", overflow: "hidden" }}>
          {[...entries].reverse().map((e, i, arr) => (
            <div
              key={e.date}
              style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderBottom: i < arr.length - 1 ? `1px solid ${COLORS.divider}` : "none" }}
            >
              <span style={{ fontSize: 13, color: COLORS.textSec, minWidth: 78 }}>{e.date.replace(/-/g, "/")}</span>
              {editKey === e.date ? (
                <>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    value={editVal}
                    onChange={(ev) => setEditVal(ev.target.value)}
                    autoFocus
                    style={{ ...inputBox, width: 90, height: 34 }}
                  />
                  <button onClick={() => saveEdit(e.date)} style={miniBtn(COLORS.green)}>保存</button>
                  <button onClick={() => setEditKey(null)} style={miniBtn(COLORS.textLight)}>取消</button>
                </>
              ) : confirmDel === e.date ? (
                <>
                  <span style={{ flex: 1, fontSize: 13, color: COLORS.accent }}>确认删除？</span>
                  <button onClick={() => del(e.date)} style={miniBtn("#C0625A")}>删除</button>
                  <button onClick={() => setConfirmDel(null)} style={miniBtn(COLORS.textLight)}>取消</button>
                </>
              ) : (
                <>
                  <span style={{ flex: 1, fontSize: 15, fontWeight: 700, fontFamily: fonts.title }}>
                    {e.weight}
                    <span style={{ fontSize: 12, fontWeight: 400, color: COLORS.textLight, marginLeft: 2 }}>kg</span>
                  </span>
                  <button onClick={() => { setEditKey(e.date); setEditVal(String(e.weight)); }} style={ghostBtn}>改</button>
                  <button onClick={() => setConfirmDel(e.date)} style={ghostBtn}>删</button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
      <div style={{ fontSize: 11.5, color: COLORS.textLight, marginTop: 12, lineHeight: 1.6, textAlign: "center" }}>
        橙线是 7 天均值，体重每天会有水分波动，看这条更准。
      </div>
    </div>
  );
}

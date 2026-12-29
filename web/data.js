/* 马卡龙课表 · 内置默认数据（电子科技大学 2026-2027 学年第二学期） */
window.MACARON_COLORS = {
  pink:       { name: "樱花粉",   bg: "#F6A6B8", deep: "#EA7F9B" },
  rose:       { name: "玫瑰",     bg: "#F59CA8", deep: "#E27C8B" },
  coral:      { name: "珊瑚",     bg: "#F79A8F", deep: "#E8776B" },
  peach:      { name: "蜜桃",     bg: "#F7B183", deep: "#EC8F5E" },
  butter:     { name: "奶油黄",   bg: "#F1CC76", deep: "#DDAE4A" },
  sage:       { name: "抹茶",     bg: "#9FD3A8", deep: "#79B986" },
  mint:       { name: "薄荷",     bg: "#7FD8C3", deep: "#50BEA6" },
  aqua:       { name: "湖水蓝",   bg: "#86D6DE", deep: "#54BCC7" },
  sky:        { name: "晴空蓝",   bg: "#8FC7F5", deep: "#5FA9EA" },
  periwinkle: { name: "长春花蓝", bg: "#A6B4F7", deep: "#7E92EE" },
  teal:       { name: "青瓷",     bg: "#72C7C9", deep: "#45ADB0" },
  lavender:   { name: "薰衣草",   bg: "#C2A6F2", deep: "#A17FE4" },
  lilac:      { name: "丁香紫",   bg: "#D7A8E8", deep: "#BB80D4" },
  sand:       { name: "燕麦",     bg: "#E3B98E", deep: "#C99763" }
};

window.DEFAULT_DATA = {
  meta: { version: 2, preset: "uestc-2026-2027-2", updatedAt: "2026-12-29" },
  settings: { showInactive: true, showTeacher: false },
  calendar: {
    name: "2026-2027 学年第二学期",
    school: "电子科技大学",
    startDate: "2027-03-01",
    totalWeeks: 19,
    examWeeks: [17],
    holidays: [
      { name: "清明节", start: "2027-04-03", end: "2027-04-05" },
      { name: "劳动节", start: "2027-05-01", end: "2027-05-05" },
      { name: "端午节", start: "2027-06-09", end: "2027-06-09" }
    ],
    notes: [
      "教学周：第 1–16 周（2027-03-01 至 2027-06-20）",
      "第 17 周（06-21 至 06-27）为考试周",
      "第 18–19 周（06-28 至 07-11）为创新实践与国际教育周",
      "第一学期 2026-08-31 至 2027-01-17；寒假 2027-01-18 至 02-28；暑假 2027-07-12 至 08-29"
    ]
  },
  periods: [
    { start: "08:30", end: "09:15" }, { start: "09:20", end: "10:05" },
    { start: "10:20", end: "11:05" }, { start: "11:10", end: "11:55" },
    { start: "14:30", end: "15:15" }, { start: "15:20", end: "16:05" },
    { start: "16:20", end: "17:05" }, { start: "17:10", end: "17:55" },
    { start: "19:00", end: "19:45" }, { start: "19:50", end: "20:35" },
    { start: "20:40", end: "21:25" }, { start: "21:30", end: "22:15" }
  ],
  todos: [],
  courses: [
    {
      id: "c01", name: "电路分析与电子线路A", code: "G0200950.03", teacher: "童爱军", color: "sky",
      sessions: [
        { day: 1, start: 1, end: 2, weeks: "1-5,7-14", room: "品学楼A106" },
        { day: 3, start: 3, end: 4, weeks: "1-14", room: "品学楼A106" },
        { day: 5, start: 1, end: 2, weeks: "1-13", room: "品学楼A106" }
      ]
    },
    {
      id: "c02", name: "微积分II", code: "D1100250.20", teacher: "李红", color: "pink",
      sessions: [
        { day: 1, start: 3, end: 4, weeks: "1-5,7-14", room: "品学楼B309" },
        { day: 3, start: 1, end: 2, weeks: "1-14", room: "品学楼B309" },
        { day: 5, start: 5, end: 6, weeks: "1-13", room: "品学楼B309" }
      ]
    },
    {
      id: "c03", name: "专业写作基础", code: "A6200810.51", teacher: "万中全", color: "butter",
      sessions: [ { day: 1, start: 5, end: 6, weeks: "1-5,7-9", room: "品学楼C204" } ]
    },
    {
      id: "c04", name: "无源集成技术及应用", code: "U0201310.02", teacher: "苏桦", color: "mint",
      sessions: [ { day: 1, start: 7, end: 8, weeks: "1-5,7-9", room: "品学楼C313" } ]
    },
    {
      id: "c05", name: "ACM-ICPC 算法与程序设计", code: "A1111520.03", teacher: "杨鹏", color: "periwinkle",
      sessions: [
        { day: 1, start: 9, end: 10, weeks: "1-5,7-16", room: "品学楼A107" },
        { day: 1, start: 11, end: 12, weeks: "15-16", room: "品学楼A107" }
      ]
    },
    {
      id: "c06", name: "大学物理I", code: "D1200340.12", teacher: "张修明", color: "aqua",
      sessions: [
        { day: 2, start: 1, end: 2, weeks: "1-16", room: "立人楼B103" },
        { day: 4, start: 3, end: 4, weeks: "1-16", room: "立人楼B103" }
      ]
    },
    {
      id: "c07", name: "理解当代中国综合英语", code: "M1706220.70", teacher: "刘雄姿", color: "rose",
      sessions: [ { day: 2, start: 3, end: 4, weeks: "1-16", room: "品学楼C214" } ]
    },
    {
      id: "c08", name: "健美操B", code: "B2005710.02", teacher: "邓陈亮", color: "peach",
      sessions: [ { day: 2, start: 5, end: 6, weeks: "1-16", room: "" } ]
    },
    {
      id: "c09", name: "习近平新时代中国特色社会主义思想概论", code: "M1801830.12", teacher: "丁科", color: "lavender",
      sessions: [
        { day: 3, start: 5, end: 6, weeks: "1-12", room: "品学楼A304" },
        { day: 5, start: 3, end: 4, weeks: "1-12", room: "品学楼A304" }
      ]
    },
    {
      id: "c10", name: "电装实习", code: "L0201210.17", teacher: "尹世荣", color: "sand",
      sessions: [
        { day: 3, start: 9, end: 10, weeks: "9-14,16", room: "研究院大楼4楼电装基地" },
        { day: 3, start: 11, end: 12, weeks: "16", room: "研究院大楼4楼电装基地" }
      ]
    },
    {
      id: "c11", name: "烟幕弹数控引爆分系统（新生项目课程）", code: "F0200710.01", teacher: "王军", color: "coral",
      sessions: [
        { day: 3, start: 9, end: 10, weeks: "2-4", room: "基础实验大楼333" },
        { day: 3, start: 11, end: 12, weeks: "2-4", room: "基础实验大楼333" },
        { day: 6, start: 1, end: 10, weeks: "4", room: "基础实验大楼333" }
      ]
    },
    {
      id: "c12", name: "素养", code: "M1802120.04", teacher: "王红云", color: "sage",
      sessions: [ { day: 4, start: 1, end: 2, weeks: "1-16", room: "品学楼A405" } ]
    },
    {
      id: "c13", name: "人类文明经典赏析", code: "A7302210.14", teacher: "王晓川", color: "lilac",
      sessions: [ { day: 4, start: 5, end: 6, weeks: "1-8", room: "品学楼C216" } ]
    },
    {
      id: "c14", name: "电子电路实验I", code: "K0200210.67", teacher: "谢建志", color: "teal",
      sessions: [ { day: 4, start: 9, end: 10, weeks: "2-16双", room: "基础实验大楼429" } ]
    }
  ]
};

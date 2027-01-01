/**
 * 🗓️ 我的值班日历（改自 iBL3ND 的 Sched-Widget 排班组件）
 *
 * 规则（按刘书宇的实际情况定制）：
 *   - 周一到周五：上班；周六周日：休息（双休）
 *   - 国家法定假日：休息；调休补班日：上班
 *     （假日数据写在下方 HOLIDAY_REST / MAKEUP_WORK 里，2026 年内剩余日期无法定假日；
 *       已含 2027 年全年安排（国办发明电〔2026〕10号）。今后新一年的安排公布后，在这两处增补即可。）
 *   - 值班：在模块设置里填完整日期（DUTY_DATES），值班优先于一切：
 *     哪天值班就显示「值班」，不管那天是周末还是假日。
 *   - 临时调整（可选）：EXTRA_REST 额外休息、EXTRA_WORK 额外上班，同样填完整日期。
 *
 * Env 示例：DUTY_DATES = 2026-11-17,2026-11-25（可跨月一次填多个月）
 */

export default async function (ctx) {
  return handleWidget(ctx);
}

async function handleWidget(ctx) {
  const safeCtx = ctx || {};
  const env = safeCtx.env || {};
  const family = safeCtx.widgetFamily || 'systemLarge';

  // ---------- 日期工具 ----------
  const pad2 = (n) => String(n).padStart(2, '0');
  const keyOfParts = (y, m, d) => `${y}-${pad2(m + 1)}-${pad2(d)}`;
  const keyOfDate = (dt) => keyOfParts(dt.getFullYear(), dt.getMonth(), dt.getDate());

  function parseDateSet(str) {
    const out = new Set();
    if (str == null) return out;
    String(str)
      .split(/[^0-9-]+/)
      .forEach((t) => {
        const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
        if (m) out.add(`${m[1]}-${pad2(+m[2])}-${pad2(+m[3])}`);
      });
    return out;
  }

  // ---------- 法定假日数据（休息日 / 调休补班日，完整日期） ----------
  // 2026 年 11 月之后无法定假日、无调休补班。
  // 2027 年全年（国办发明电〔2026〕10号，2026-11-05 发布）：
  //   元旦 1/1–1/3；春节 2/5–2/13（1/31、2/14 补班）；清明 4/3–4/5；
  //   劳动节 5/1–5/5（5/8 补班）；端午 6/9；中秋 9/15；
  //   国庆 10/1–10/7（9/26、10/9 补班）。
  const HOLIDAY_REST = new Set([
    '2027-01-01', '2027-01-02', '2027-01-03',
    '2027-02-05', '2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09',
    '2027-02-10', '2027-02-11', '2027-02-12', '2027-02-13',
    '2027-04-03', '2027-04-04', '2027-04-05',
    '2027-05-01', '2027-05-02', '2027-05-03', '2027-05-04', '2027-05-05',
    '2027-06-09',
    '2027-09-15',
    '2027-10-01', '2027-10-02', '2027-10-03', '2027-10-04',
    '2027-10-05', '2027-10-06', '2027-10-07',
  ]);
  const MAKEUP_WORK = new Set([
    '2027-01-31', '2027-02-14', '2027-05-08', '2027-09-26', '2027-10-09',
  ]);

  // ---------- 用户在 Env 里填的日期 ----------
  const DUTY = parseDateSet(env.DUTY_DATES);
  const EXTRA_REST = parseDateSet(env.EXTRA_REST);
  const EXTRA_WORK = parseDateSet(env.EXTRA_WORK);

  // ---------- 日期类型 ----------
  const TYPE_DUTY = { name: '值班', color: '#D94F30' };
  const TYPE_WORK = { name: '上班', color: '#3A7BD5' };
  const TYPE_REST = { name: '休息', color: '#3E9B5F' };

  function typeOf(dt) {
    const key = keyOfDate(dt);
    if (DUTY.has(key)) return TYPE_DUTY;
    if (EXTRA_REST.has(key)) return TYPE_REST;
    if (EXTRA_WORK.has(key)) return TYPE_WORK;
    if (HOLIDAY_REST.has(key)) return TYPE_REST;
    if (MAKEUP_WORK.has(key)) return TYPE_WORK;
    const dow = dt.getDay();
    if (dow === 0 || dow === 6) return TYPE_REST;
    return TYPE_WORK;
  }

  // ---------- 当前时间 ----------
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const today = now.getDate();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const weekRows = Math.ceil((startOffset + daysInMonth) / 7);

  const WEEK_CHARS = ['一', '二', '三', '四', '五', '六', '日'];
  const weekCharOf = (dt) => WEEK_CHARS[(dt.getDay() + 6) % 7];
  const typeOfDayNum = (d) => typeOf(new Date(year, month, d));
  const typeOfOffset = (off) => typeOf(new Date(year, month, today + off));

  const next = new Date(now.getTime() + 36 * 3600 * 1000);
  const refreshAfter = new Date(next.getFullYear(), next.getMonth(), next.getDate(), 0, 5).toISOString();

  // ---------- 颜色 ----------
  const textMain = { light: '#1C1C1E', dark: '#F2F2F7' };
  const textSub = { light: '#8A8A8E', dark: '#98989F' };
  const textWeekend = { light: '#B9B9A8', dark: '#6E6E66' };
  const todayBg = { light: '#0000000D', dark: '#FFFFFF14' };
  const todayBorder = { light: '#A3B899', dark: '#7A9A72' };
  const capsuleColor = (hex) => ({ light: hex + 'E6', dark: hex + 'E6' });

  // ---------- 本月统计 ----------
  const counts = {};
  for (let d = 1; d <= daysInMonth; d++) {
    const t = typeOfDayNum(d);
    counts[t.name] = (counts[t.name] || 0) + 1;
  }
  const statsText = [TYPE_DUTY, TYPE_WORK, TYPE_REST]
    .filter((t) => counts[t.name])
    .map((t) => `${t.name} ${counts[t.name]}`)
    .join(' · ');

  // ---------- 组件小部件 ----------
  function capsule(type, big) {
    return {
      type: 'stack',
      direction: 'row',
      backgroundColor: capsuleColor(type.color),
      borderRadius: big ? 8 : 5,
      padding: big ? [3, 8, 3, 8] : [2, 7, 2, 7],
      children: [
        { type: 'text', text: type.name, font: { size: big ? 12 : 10, weight: 'bold' }, textColor: '#FFFFFF' },
      ],
    };
  }

  function dayCell(dayNum, isToday, isWeekend, dateSize) {
    const cell = {
      type: 'stack',
      direction: 'column',
      alignItems: 'center',
      flex: 1,
      padding: [3, 0, 3, 0],
      children: [
        {
          type: 'text',
          text: String(dayNum),
          font: { size: dateSize, weight: isToday ? 'bold' : 'medium' },
          textColor: isWeekend ? textWeekend : textMain,
        },
        { type: 'spacer', length: 2 },
        capsule(typeOfDayNum(dayNum), false),
      ],
    };
    if (isToday) {
      cell.backgroundColor = todayBg;
      cell.borderRadius = 8;
      cell.borderWidth = 1;
      cell.borderColor = todayBorder;
    }
    return cell;
  }

  function emptyCell() {
    return { type: 'stack', direction: 'column', flex: 1, children: [{ type: 'spacer' }] };
  }

  function weekRow(rowIdx, dateSize) {
    const cells = [];
    for (let c = 0; c < 7; c++) {
      const dayNum = rowIdx * 7 + c - startOffset + 1;
      if (dayNum < 1 || dayNum > daysInMonth) cells.push(emptyCell());
      else cells.push(dayCell(dayNum, dayNum === today, c >= 5, dateSize));
    }
    return { type: 'stack', direction: 'row', children: cells };
  }

  function weekdayHeader(size) {
    return {
      type: 'stack',
      direction: 'row',
      children: WEEK_CHARS.map((w, i) => ({
        type: 'stack',
        direction: 'column',
        alignItems: 'center',
        flex: 1,
        children: [
          { type: 'text', text: w, font: { size: size, weight: 'medium' }, textColor: i >= 5 ? textWeekend : textSub },
        ],
      })),
    };
  }

  function headerRow(titleSize) {
    return {
      type: 'stack',
      direction: 'row',
      alignItems: 'center',
      children: [
        { type: 'text', text: '我的班表', font: { size: titleSize, weight: 'bold' }, textColor: textMain },
        { type: 'spacer' },
        {
          type: 'text',
          text: `今日 ${typeOfOffset(0).name} · 明日 ${typeOfOffset(1).name}`,
          font: { size: titleSize - 3, weight: 'bold' },
          textColor: textMain,
        },
        { type: 'spacer' },
        { type: 'text', text: `${year}年${month + 1}月`, font: { size: titleSize - 3, weight: 'medium' }, textColor: textSub },
      ],
    };
  }

  // ---------- 锁屏小尺寸 ----------
  if (family === 'accessoryCircular') {
    return {
      type: 'widget',
      padding: 0,
      children: [
        {
          type: 'stack', direction: 'column', alignItems: 'center',
          children: [
            { type: 'text', text: typeOfOffset(0).name, font: { size: 13, weight: 'bold' } },
            { type: 'text', text: `${month + 1}/${today}`, font: { size: 9 } },
          ],
        },
      ],
      refreshAfter,
    };
  }

  if (family === 'accessoryInline') {
    return {
      type: 'widget',
      padding: 0,
      children: [
        { type: 'text', text: `今日${typeOfOffset(0).name} · 明日${typeOfOffset(1).name}`, font: { size: 12 } },
      ],
      refreshAfter,
    };
  }

  if (family && family.indexOf('accessory') === 0) {
    return {
      type: 'widget',
      padding: [4, 8, 4, 8],
      children: [
        {
          type: 'stack', direction: 'column',
          children: [
            { type: 'text', text: `今日 ${typeOfOffset(0).name}`, font: { size: 13, weight: 'bold' } },
            {
              type: 'text',
              text: `明日 ${typeOfOffset(1).name} · ${month + 1}月${today}日 周${weekCharOf(now)}`,
              font: { size: 11 },
            },
          ],
        },
      ],
      refreshAfter,
    };
  }

  // ---------- 小号：今天 + 未来 4 天 ----------
  if (family === 'systemSmall') {
    const rows = [1, 2, 3, 4].map((off) => {
      const d = new Date(year, month, today + off);
      const label = off === 1 ? '明日' : off === 2 ? '后日' : `周${weekCharOf(d)}`;
      return {
        type: 'stack',
        direction: 'row',
        alignItems: 'center',
        children: [
          { type: 'text', text: `${label} ${d.getMonth() + 1}/${d.getDate()}`, font: { size: 12, weight: 'medium' }, textColor: textSub },
          { type: 'spacer' },
          capsule(typeOf(d), true),
        ],
      };
    });

    const kids = [
      {
        type: 'stack', direction: 'row', alignItems: 'center',
        children: [
          { type: 'text', text: `${month + 1}月${today}日`, font: { size: 14, weight: 'bold' }, textColor: textMain },
          { type: 'spacer' },
          { type: 'text', text: `今日${typeOfOffset(0).name}`, font: { size: 11, weight: 'bold' }, textColor: textMain },
          { type: 'spacer' },
          { type: 'text', text: `周${weekCharOf(now)}`, font: { size: 11, weight: 'medium' }, textColor: textSub },
        ],
      },
      { type: 'spacer', length: 8 },
    ];
    rows.forEach((r, i) => {
      kids.push(r);
      if (i < rows.length - 1) kids.push({ type: 'spacer', length: 6 });
    });
    kids.push({ type: 'spacer' });
    kids.push({ type: 'text', text: statsText, font: { size: 9 }, textColor: textSub, maxLines: 1 });

    return {
      type: 'widget',
      padding: [12, 14, 12, 14],
      children: [{ type: 'stack', direction: 'column', children: kids }],
      refreshAfter,
    };
  }

  // ---------- 中号：本周 + 下周 ----------
  if (family === 'systemMedium') {
    const todayRow = Math.floor((startOffset + today - 1) / 7);
    const rowB = todayRow + 1 < weekRows ? todayRow + 1 : todayRow - 1;
    const firstRow = Math.min(todayRow, rowB);
    const secondRow = Math.max(todayRow, rowB);
    return {
      type: 'widget',
      padding: [10, 14, 8, 14],
      children: [
        {
          type: 'stack', direction: 'column',
          children: [
            headerRow(14),
            { type: 'spacer', length: 6 },
            weekdayHeader(10),
            { type: 'spacer', length: 4 },
            weekRow(firstRow, 13),
            weekRow(secondRow, 13),
            { type: 'spacer' },
          ],
        },
      ],
      refreshAfter,
    };
  }

  // ---------- 大号：整月 ----------
  const gridRows = [];
  for (let r = 0; r < weekRows; r++) {
    gridRows.push(Object.assign(weekRow(r, 15), { flex: 1 }));
  }
  return {
    type: 'widget',
    padding: [12, 14, 10, 14],
    children: [
      {
        type: 'stack', direction: 'column',
        children: [
          headerRow(16),
          { type: 'spacer', length: 8 },
          weekdayHeader(11),
          { type: 'spacer', length: 6 },
          { type: 'stack', direction: 'column', flex: 1, children: gridRows },
          { type: 'spacer', length: 4 },
          { type: 'text', text: statsText, font: { size: 10, weight: 'medium' }, textColor: textSub, maxLines: 1 },
        ],
      },
    ],
    refreshAfter,
  };
}

export const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];
export const CATEGORY_OPTIONS = ["美式", "拿铁", "澳白", "风味奶咖", "Dirty", "冷萃", "手冲"];
export const BRAND_OPTIONS = ["瑞幸", "星巴克", "Manner", "M Stand", "Seesaw", "Tims", "库迪"];
export const STATUS_OPTIONS = [
  "上午提神",
  "下午茶小憩",
  "coffee chat",
  "通勤路上",
  "工作续航",
  "饭后散步",
  "独处放空"
];

export function toDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function buildMonthDays(year, monthIndex) {
  const firstDay = new Date(year, monthIndex, 1);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const leading = (firstDay.getDay() + 6) % 7;

  return [
    ...Array.from({ length: leading }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1)
  ];
}

export function countMonthRecords(records, year, monthIndex) {
  const prefix = `${year}-${String(monthIndex + 1).padStart(2, "0")}-`;
  return records.filter((record) => record.date.startsWith(prefix)).length;
}

export function estimateCaffeine(type) {
  const values = {
    美式: 110,
    拿铁: 75,
    澳白: 85,
    风味奶咖: 80,
    Dirty: 90,
    手冲: 100,
    浓缩: 65,
    冷萃: 140
  };
  return values[type] ?? 90;
}

export function suggestTags(filename = "", capturedAt = new Date()) {
  const normalized = filename.toLowerCase();
  let category = "";
  if (/americano|美式/.test(normalized)) category = "美式";
  else if (/flat|澳白/.test(normalized)) category = "澳白";
  else if (/dirty/.test(normalized)) category = "Dirty";
  else if (/pour|filter|手冲/.test(normalized)) category = "手冲";
  else if (/cold|冰|冷萃/.test(normalized)) category = "冷萃";
  else if (/flavou?r|风味/.test(normalized)) category = "风味奶咖";
  else if (/latte|拿铁/.test(normalized)) category = "拿铁";

  let brand = "";
  if (/m\\s*stand|mstand/.test(normalized)) brand = "M Stand";
  else if (/manner/.test(normalized)) brand = "Manner";
  else if (/starbucks|star|星巴克/.test(normalized)) brand = "星巴克";
  else if (/luckin|瑞幸/.test(normalized)) brand = "瑞幸";
  else if (/seesaw/.test(normalized)) brand = "Seesaw";
  else if (/tims|timhortons/.test(normalized)) brand = "Tims";
  else if (/cotti|库迪/.test(normalized)) brand = "库迪";

  const hour = capturedAt.getHours();
  const status = hour < 12 ? "上午提神" : hour < 17 ? "下午茶小憩" : "工作续航";

  return { category, brand, status };
}

export function formatMonthLabel(year, monthIndex) {
  return `${year} 年 ${monthIndex + 1} 月`;
}

function mostFrequent(records, field) {
  const counts = new Map();
  records.forEach((record) => {
    const value = record[field];
    if (!value) return;
    counts.set(value, (counts.get(value) || 0) + 1);
  });
  return (
    [...counts.entries()]
      .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0], "zh-CN"))
      .map(([label, count]) => ({ label, count }))[0] || null
  );
}

export function buildMonthlySummary(records, year, monthIndex) {
  const prefix = `${year}-${String(monthIndex + 1).padStart(2, "0")}-`;
  const monthly = records.filter((record) => record.date.startsWith(prefix));
  const categoryCounts = new Map();

  monthly.forEach((record) => {
    if (!record.type) return;
    categoryCounts.set(record.type, (categoryCounts.get(record.type) || 0) + 1);
  });

  const sortedCategories = [...categoryCounts.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0], "zh-CN"))
    .map(([label, count]) => ({ label, count }));

  let categoryRows = sortedCategories;
  if (sortedCategories.length > 3) {
    categoryRows = [
      ...sortedCategories.slice(0, 2),
      {
        label: "其他",
        count: sortedCategories.slice(2).reduce((total, item) => total + item.count, 0)
      }
    ];
  }

  return {
    total: monthly.length,
    categoryRows,
    favoriteBrand: mostFrequent(monthly, "brand"),
    favoriteStatus: mostFrequent(monthly, "status")
  };
}

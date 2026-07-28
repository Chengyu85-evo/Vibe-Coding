export const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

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
    手冲: 100,
    浓缩: 65,
    冷萃: 140
  };
  return values[type] ?? 90;
}

export function suggestTags(filename = "") {
  const normalized = filename.toLowerCase();
  let type = "拿铁";
  if (/americano|美式/.test(normalized)) type = "美式";
  if (/pour|filter|手冲/.test(normalized)) type = "手冲";
  if (/cold|冰|冷萃/.test(normalized)) type = "冷萃";
  if (/flat|澳白/.test(normalized)) type = "澳白";

  let brand = "独立咖啡店";
  if (/manner/.test(normalized)) brand = "M Stand";
  if (/star|星巴克/.test(normalized)) brand = "星巴克";
  if (/luckin|瑞幸/.test(normalized)) brand = "瑞幸咖啡";

  return [type, brand, "下午咖啡"];
}

export function formatMonthLabel(year, monthIndex) {
  return `${year}年 ${monthIndex + 1}月`;
}

// Duration calculation utilities
export function durationBetween(startStr, endStr) {
  if (!startStr) return null;
  const start = new Date(startStr);
  const end = endStr ? new Date(endStr) : new Date();
  if (isNaN(start) || isNaN(end) || end < start) return null;
  let years = end.getFullYear() - start.getFullYear();
  let months = end.getMonth() - start.getMonth();
  let days = end.getDate() - start.getDate();
  if (days < 0) {
    months -= 1;
    const prevMonth = new Date(end.getFullYear(), end.getMonth(), 0);
    days += prevMonth.getDate();
  }
  if (months < 0) { years -= 1; months += 12; }
  const totalDays = Math.floor((end - start) / (24 * 60 * 60 * 1000));
  return { years, months, days, totalDays };
}

export function durationLabel(startStr, endStr) {
  const d = durationBetween(startStr, endStr);
  if (!d) return "—";
  const parts = [];
  if (d.years) parts.push(`${d.years}y`);
  if (d.months) parts.push(`${d.months}m`);
  if (d.days || parts.length === 0) parts.push(`${d.days}d`);
  return parts.join(" ");
}

export const categories = {
  water: { title: 'Water', unit: 'ml', min: 1, max: 10000 },
  workout: { title: 'Workout', unit: 'min', min: 1, max: 1440 },
  meal: { title: 'Meal energy', unit: 'kcal', min: 0, max: 100000 },
  weight: { title: 'Weight', unit: 'kg', min: 1, max: 800 },
};
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export function dailyValue(rows, kind) {
  const matching = rows.filter(row => row.kind === kind);
  if (!matching.length) return null;
  return kind === 'weight' ? matching[0].value : matching.reduce((sum, row) => sum + row.value, 0);
}

export function weekEnding(date) {
  const end = new Date(date + 'T00:00:00Z');
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(end);
    day.setUTCDate(end.getUTCDate() + index - 6);
    return day.toISOString().slice(0, 10);
  });
}

// The shared starting layout. Nothing personal belongs in this file.
type Seed = { id: string; type: string; data: Record<string, any> };

export const AREAS = [
  ["learn", "Learn", "#1fb6f5"], ["earn", "Earn", "#32d74b"], ["return", "Return", "#ff6482"],
  ["health", "Health", "#63e6e2"], ["family", "Family", "#3d6bff"],
] as const;

export const SECTIONS = [
  ["home", "Home"], ["tasks", "Tasks"], ["calendar", "Calendar"], ["goals", "Goals"], ["habits", "Habits"],
  ["workouts", "Workouts"], ["sleep", "Sleep"], ["business", "Business"], ["money", "Money"], ["reading", "Reading"],
  ["learning", "Learning"], ["travel", "Travel"], ["vision", "Vision board"], ["bucket", "Bucket list"],
  ["review", "Review"], ["settings", "Settings"],
] as const;
export const LOCKED = ["home", "settings"];

export const CARDS = [
  ["collage", "Vision"], ["rings", "Areas"], ["top3", "Today"], ["habits", "Today's habits"],
  ["calendar", "Today's calendar"], ["goals", "Goals and countdowns"],
] as const;

const WEEKLY = ["What did I finish that mattered?", "Where was I busy instead of productive?", "Did screen time take something from me?", "What is the one thing for next week?"];
const MONTHLY = ["What changed this month?", "Which goal needs a different number or date?", "What will I stop doing?"];

export const SETTINGS_ID = "settings";

export function templateRecords(): Seed[] {
  const out: Seed[] = [];
  AREAS.forEach(([k, name, color], i) => out.push({ id: `area-${k}`, type: "area", data: { name, color, order: i } }));
  SECTIONS.forEach(([key, name], i) => out.push({ id: `section-${key}`, type: "section", data: { key, name, order: i } }));
  CARDS.forEach(([key, name], i) => out.push({ id: `card-${key}`, type: "card", data: { key, name, order: i } }));
  const cats: Record<string, string[]> = {
    expense: ["Rent", "Food", "Transport", "Travel", "Health", "Fun", "Other"], income: ["Salary", "Side business", "Other income"],
    business: ["Sales", "Software", "Marketing", "Other costs"],
  };
  for (const [scope, names] of Object.entries(cats))
    names.forEach((name, i) => out.push({ id: `cat-${scope}-${i}`, type: "category", data: { name, scope, order: i } }));
  WEEKLY.forEach((text, i) => out.push({ id: `q-w-${i}`, type: "question", data: { text, review: "weekly", order: i } }));
  MONTHLY.forEach((text, i) => out.push({ id: `q-m-${i}`, type: "question", data: { text, review: "monthly", order: i } }));
  out.push({ id: SETTINGS_ID, type: "settings", data: { name: "", accent: "#f2702e", background: "#0a0a12", text: "#f5f5fa", screenLimit: null, sleepTarget: null, setupDone: false } });
  return out;
}

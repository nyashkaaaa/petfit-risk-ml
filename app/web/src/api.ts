export type Freq = "never" | "rarely" | "sometimes" | "often";
export type CatColor = "black" | "grey" | "white" | "ginger" | "cream";

export interface Survey {
  age_years: number;
  sex: "male" | "female";
  neutered: boolean;
  breed: "mixed" | "purebred";
  source: "shelter" | "breeder" | "friends" | "street" | "petshop" | "other";
  outdoor: "indoor" | "yard" | "street";
  diet_type: "dry" | "wet" | "mixed" | "other";
  feeding: "free" | "1" | "2" | "3+";
  treats: Freq;
  human_food: Freq;
  begs: Freq;
  gives_in: boolean;
  play: "daily" | "weekly" | "rarely";
  chubby_ok: number;
}

/**
 * Survey answers plus three fields the model never sees: the weight (used only for the portion),
 * the cat's name and its fur colour (used only by the website).
 */
export type Answers = Survey & { weight_kg: number; cat_name: string; cat_color: CatColor };

export interface Factor {
  feature: string;
  label: string;
  value: string;
  impact: number;
}

export interface Prediction {
  probability: number;
  at_risk: boolean;
  threshold: number;
  baseline: number;
  factors: Factor[];
  model_version: string;
  level: "low" | "medium" | "high";
}

export interface Food {
  food_id: string;
  brand: string;
  product: string;
  product_en: string;
  form: "dry" | "wet";
  kcal_per_100g: number;
  kcal_source: "label" | "atwater";
  carb_pct_me: number;
  protein_pct_me: number;
  fat_pct_me: number;
  shop: string;
}

export interface Meal {
  time: string;
  grams: number;
}

export interface Portion {
  food_id: string;
  kcal_per_100g: number;
  kcal_per_day: number;
  grams_per_day: number;
  factor: number;
  factor_note: string;
  meals: Meal[];
}

export interface FeederEvent {
  uid: string;
  type: "schedule" | "dispensed" | "refill" | "low" | "empty" | "limit";
  /** Owner's local time, ISO without a time zone. */
  at: string;
  grams: number | null;
  count: number | null;
}

export interface FeederState {
  id: string;
  /** true: the device runs inside the API; false: a separate program (app/feeder_sim.py) is connected. */
  builtin: boolean;
  online: boolean;
  /** The device has confirmed the latest schedule. */
  synced: boolean;
  pending_commands: number;
  schedule: { version: string; food_id: string; food: string; meals: Meal[] } | null;
  device: {
    hopper_g: number;
    capacity_g: number;
    given_today_g: number;
    next_meal: { at: string; grams: number } | null;
    low: boolean;
  } | null;
  events: FeederEvent[];
}

async function call<T>(path: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}

export const api = {
  predict: ({ weight_kg: _w, cat_name: _n, cat_color: _c, ...survey }: Answers) => call<Prediction>("/predict", survey),
  foods: () => call<Food[]>("/foods"),
  portion: (body: {
    weight_kg: number;
    age_years: number;
    neutered: boolean;
    at_risk: boolean;
    food_id: string;
    meals: number;
  }) => call<Portion>("/portion", body),
  feeder: (id: string) => call<FeederState>(`/feeder/${id}`),
  feederSchedule: (id: string, food_id: string, meals: Meal[]) =>
    call<FeederState>(`/feeder/${id}/schedule`, { food_id, meals, utc_offset_min: -new Date().getTimezoneOffset() }, "PUT"),
  feederCommand: (id: string, type: "feed_now" | "refill") => call<FeederState>(`/feeder/${id}/command`, { type }),
};

/** Product name in the site language (the food database has Russian and English names). */
export const productName = (f: Food, lang: string) => (lang === "en" ? f.product_en || f.product : f.product);

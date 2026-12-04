import mongoose from 'mongoose';
import { collectionValidator } from './validation.js';

const { Schema } = mongoose;
mongoose.set('runValidators', true);
const embedded = (fields) => new Schema(fields, { _id: false, strict: 'throw' });
const documentSchema = (fields) => new Schema(fields, { timestamps: true, strict: 'throw' });
const reference = (ref, required = true) => ({ type: Schema.Types.ObjectId, ref, required });
const text = (maxlength, required = true) => ({ type: String, trim: true, maxlength, required });
const quantity = (min, max, required = true) => ({ type: Number, min, max, required });
const integer = (min, max, required = true) => ({
  ...quantity(min, max, required),
  wholeNumber: true,
  validate: { validator: Number.isInteger, message: 'Use a whole number.' },
});
const choice = (values, required = true) => ({ type: String, enum: values, required });
const list = (item, maximum, minimum = 0) => ({
  type: [item],
  minItems: minimum, maxItems: maximum,
  default: () => [],
  validate: {
    validator: (items) => items.length >= minimum && items.length <= maximum,
    message: 'Invalid number of items.',
  },
});

export const diets = ['vegetarian', 'vegan', 'eggetarian', 'non_vegetarian'];
export const goals = ['weight_loss', 'muscle_gain', 'maintenance', 'general_fitness'];
export const meals = ['breakfast', 'lunch', 'dinner', 'snack'];
const sources = ['manual', 'health_connect', 'pedometer'];
const instant = { type: Date, required: true };
const day = {
  type: String,
  required: true,
  validate: {
    validator(value) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const date = new Date(value);
      return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
    },
    message: 'Use a valid ISO calendar date.',
  },
};

const nutrients = embedded({
  caloriesKcal: quantity(0, 100_000),
  proteinG: quantity(0, 10_000),
  carbsG: quantity(0, 10_000),
  fatG: quantity(0, 10_000),
  fibreG: quantity(0, 10_000, false),
  calciumMg: quantity(0, 100_000, false),
  ironMg: quantity(0, 10_000, false),
  vitaminCMg: quantity(0, 10_000, false),
});
const provenance = embedded({
  source: text(120),
  reference: text(500, false),
  estimated: { type: Boolean, required: true },
});
const serving = embedded({ label: text(60), grams: quantity(0.1, 10_000) });
const targets = embedded({
  caloriesKcal: quantity(1, 20_000),
  proteinG: quantity(1, 2_000),
  carbsG: quantity(0, 3_000),
  fatG: quantity(0, 1_000),
  waterMl: integer(1, 25_000),
  steps: integer(0, 100_000),
  sleepMinutes: integer(1, 1_440),
});
const profile = embedded({
  goal: choice([...goals, 'weight_gain'], false),
  targetWeightKg: quantity(1, 800, false),
  allergies: text(500, false),
  equipment: text(200, false),
  workoutPreference: text(100, false),
  age: integer(1, 120, false),
  heightCm: quantity(20, 300, false),
  weightKg: quantity(1, 800, false),
  calculationSex: choice(['female', 'male', 'unspecified'], false),
  activityLevel: choice(['sedentary', 'light', 'moderate', 'high', 'very_high'], false),
  experience: choice(['beginner', 'intermediate', 'advanced'], false),
  diet: choice(diets, false),
  regionPreferences: list(text(60), 20),
  foodPreferences: list(text(80), 30),
  routine: text(1_000, false),
  bedtime: { type: String, match: /^(?:[01]\d|2[0-3]):[0-5]\d$/ },
  wakeTime: { type: String, match: /^(?:[01]\d|2[0-3]):[0-5]\d$/ },
});
const user = documentSchema({
  name: text(120),
  email: { ...text(254), lowercase: true, match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
  lastAdviceAt: { type: Date, select: false },
  resetDigest: { type: String, select: false, match: /^[a-f0-9]{64}$/ },
  resetExpiresAt: { type: Date, select: false },
  passwordHash: { ...text(512), select: false, match: /^(?:\$2[ab]\$\d{2}\$[./A-Za-z0-9]{53}|(?:scrypt-v2:)?[a-f0-9]{32}\.[a-f0-9]{128})$/ },
  sessionDigest: { type: String, select: false, match: /^[a-f0-9]{64}$/ },
  sessionExpiresAt: { type: Date, select: false },
  role: { ...choice(['user', 'admin']), default: 'user' },
  profile,
  preferences: embedded({
    aiDataConsent: { type: Boolean, default: false },
    theme: { ...choice(['system', 'light', 'dark'], false), default: 'system' },
    hydrationReminderTimes: list({ type: String, match: /^(?:[01]\d|2[0-3]):[0-5]\d$/ }, 12),
  }),
  onboardedAt: Date,
});
user.index({ sessionDigest: 1 }, { sparse: true });
user.index({ email: 1 }, { unique: true });
user.set('toJSON', { transform(_doc, data) {
  for (const key of ['passwordHash', 'resetDigest', 'resetExpiresAt', 'sessionDigest', 'sessionExpiresAt', 'lastAdviceAt']) delete data[key];
  return data;
} });

export const photoSlots = ['before', 'after'];
const progressPhoto = documentSchema({
  userId: reference('User'),
  slot: choice(photoSlots),
  image: { type: Buffer, required: true, select: false, validate(bytes) {
    const length = bytes instanceof mongoose.mongo.Binary ? bytes.length() : bytes.length;
    return length > 0 && length <= 2 * 1024 * 1024;
  } },
});
progressPhoto.index({ userId: 1, slot: 1 }, { unique: true });

const rateBucket = new Schema({
  _id: { type: String, required: true, match: /^[a-f0-9]{64}$/ },
  count: integer(1, Number.MAX_SAFE_INTEGER),
  expiresAt: { type: Date, required: true, expires: 0 },
}, { strict: 'throw', versionKey: false });

const fitnessGoal = documentSchema({
  userId: reference('User'),
  type: choice(goals),
  targetWeightKg: quantity(1, 800, false),
  targets: { type: targets, required: true },
});
fitnessGoal.index({ userId: 1 }, { unique: true });

const foodItem = documentSchema({
  slug: { ...text(120), lowercase: true, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
  name: text(120),
  aliases: list(text(120), 30),
  diet: choice(diets),
  regions: list(text(60), 20),
  servings: list(serving, 30, 1),
  per100g: { type: nutrients, required: true },
  provenance: { type: provenance, required: true },
});
foodItem.index({ slug: 1 }, { unique: true });
foodItem.index({ name: 'text', aliases: 'text' });

function ownedHistory(fields, dateField) {
  const schema = documentSchema({ userId: reference('User'), ...fields });
  schema.index({ userId: 1, [dateField]: -1, _id: -1 });
  return schema;
}

const foodLog = ownedHistory({
  foodItemId: reference('FoodItem', false),
  occurredAt: instant,
  meal: choice(meals),
  foodName: text(120),
  serving: { type: serving, required: true },
  servings: quantity(0.01, 100),
  consumed: { type: nutrients, required: true },
  provenance: { type: provenance, required: true },
}, 'occurredAt');

const nutritionLog = documentSchema({
  userId: reference('User'),
  date: day,
  consumed: { type: nutrients, required: true },
  waterMl: integer(0, 100_000),
  calculatedAt: instant,
});
nutritionLog.index({ userId: 1, date: -1 }, { unique: true });

const sourceFields = {
  origin: {
    ...text(180, false),
    required() { return this.source !== 'manual'; },
  },
  externalId: {
    ...text(240, false),
    required() { return this.source !== 'manual'; },
  },
};

function importedHistory(fields, allowedSources = sources) {
  const schema = ownedHistory({
    startedAt: instant,
    endedAt: {
      ...instant,
      validate: {
        validator(value) { return !this.startedAt || value > this.startedAt; },
        message: 'End must be after start.',
      },
    },
    source: { ...choice(allowedSources), default: 'manual' },
    ...sourceFields,
    ...fields,
  }, 'startedAt');
  schema.index({ userId: 1, source: 1, origin: 1, externalId: 1 }, {
    unique: true,
    partialFilterExpression: { externalId: { $type: 'string' } },
  });
  return schema;
}

const activity = importedHistory({
  kind: choice(['walking', 'running', 'cycling', 'other']),
  steps: integer(0, 500_000, false),
  distanceM: quantity(0, 1_000_000, false),
  activeMinutes: integer(0, 1_440, false),
  caloriesBurnedKcal: quantity(0, 30_000, false),
  caloriesEstimated: Boolean,
});

const sleep = importedHistory({
  quality: choice(['poor', 'fair', 'good'], false),
  timeAsleepMinutes: {
    ...integer(0, 1_440, false),
    validate: {
      validator(value) {
        if (!Number.isInteger(value)) return false;
        return !this.startedAt || !this.endedAt || value <= (this.endedAt - this.startedAt) / 60_000;
      },
      message: 'Time asleep must be a whole number of minutes within the session.',
    },
  },
}, ['manual', 'health_connect']);

const workout = ownedHistory({
  occurredAt: instant,
  type: text(80),
  durationMinutes: integer(1, 1_440),
  exercises: list(embedded({
    name: text(120),
    sets: list(embedded({
      reps: integer(1, 10_000),
      weightKg: quantity(0, 1_000, false),
      restSeconds: integer(0, 14_400, false),
    }), 100, 1),
  }), 50),
}, 'occurredAt');

const waterLog = ownedHistory({
  occurredAt: instant,
  volumeMl: integer(1, 10_000),
}, 'occurredAt');

const weightRecord = ownedHistory({
  occurredAt: instant,
  weightKg: quantity(1, 800),
  heightCm: quantity(20, 300, false),
  waistCm: quantity(1, 400, false),
  hipCm: quantity(1, 400, false),
  chestCm: quantity(1, 400, false),
  bodyFatPercent: quantity(0, 100, false),
}, 'occurredAt');

const recipe = documentSchema({
  slug: { ...text(120), lowercase: true, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
  name: text(120),
  imageUrl: { ...text(500), match: /^https:\/\// },
  diet: choice(diets),
  categories: list(choice([...meals, 'high_protein', 'muscle_gain', 'weight_loss', 'post_workout', 'budget']), 12, 1),
  ingredients: list(embedded({ name: text(100), amount: text(80), substitutions: list(text(120), 8) }), 50, 1),
  instructions: list(text(1_000), 50, 1),
  serving: { type: serving, required: true },
  preparationMinutes: integer(1, 1_440),
  costInr: quantity(0, 100_000),
  perServing: { type: nutrients, required: true },
  provenance: { type: provenance, required: true },
});
recipe.index({ slug: 1 }, { unique: true });
recipe.index({ diet: 1, categories: 1, preparationMinutes: 1 });

const recovery = documentSchema({
  userId: reference('User'),
  date: day,
  restDay: { type: Boolean, default: false },
  energy: integer(1, 5, false),
  soreness: integer(1, 5, false),
  notes: text(1_000, false),
});
recovery.index({ userId: 1, date: -1 }, { unique: true });

const conversation = ownedHistory({
  title: text(150, false),
  lastMessageAt: instant,
  messages: list(embedded({
    role: choice(['user', 'assistant']),
    content: text(8_000),
    sentAt: instant,
  }), 100, 1),
}, 'lastMessageAt');

export const schemas = Object.freeze({
  User: user,
  ProgressPhoto: progressPhoto,
  RateBucket: rateBucket,
  WorkoutPlan: ownedHistory({ scheduledAt: instant, title: text(100), durationMinutes: integer(1, 1440), completed: { type: Boolean, default: false } }, 'scheduledAt'),
  FitnessGoal: fitnessGoal,
  FoodItem: foodItem,
  FoodLog: foodLog,
  NutritionLog: nutritionLog,
  Activity: activity,
  SleepRecord: sleep,
  Workout: workout,
  WaterLog: waterLog,
  WeightRecord: weightRecord,
  Recipe: recipe,
  RecoveryLog: recovery,
  AIConversation: conversation,
});

export function registerModels(connection = mongoose.connection) {
  return Object.fromEntries(Object.entries(schemas).map(([name, schema]) => [
    name,
    connection.models[name] ?? connection.model(name, schema),
  ]));
}

for (const [name, schema] of Object.entries(schemas)) {
  schema.set('collectionOptions', { validator: collectionValidator(schema, name) });
}


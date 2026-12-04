import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import mongoose from 'mongoose';
import { registerModels } from '../src/models/index.js';

const profile = { name: 'Database test', email: 'Test@Example.com', passwordHash: '0'.repeat(32) + '.' + '1'.repeat(128) };
const start = new Date('2025-01-01T05:00:00Z');
const end = new Date('2025-01-01T06:00:00Z');
const serving = { label: 'katori', grams: 120 };
const macros = { caloriesKcal: 100, proteinG: 5, carbsG: 15, fatG: 2 };
const provenance = { source: 'Test fixture', estimated: true };
const stepImport = {
  kind: 'walking', startedAt: start, endedAt: end, steps: 1200,
  source: 'health_connect', origin: 'test-pedometer', externalId: 'test-key',
};

test('models validate calendar dates, time intervals, imports, and nutrition provenance', async () => {
  const { User, Activity, SleepRecord, NutritionLog, FoodItem } = registerModels();
  const userId = new mongoose.Types.ObjectId();
  const user = new User(profile);
  assert.equal(user.email, 'test@example.com');
  assert.equal(user.role, 'user');
  await user.validate();
  await assert.rejects(new Activity({ ...stepImport, userId, endedAt: start }).validate(), { name: 'ValidationError' });
  await assert.rejects(new Activity({ ...stepImport, userId, externalId: undefined }).validate(), { name: 'ValidationError' });
  await assert.rejects(new SleepRecord({ userId, startedAt: start, endedAt: end, timeAsleepMinutes: 61 }).validate(), { name: 'ValidationError' });
  await assert.rejects(new SleepRecord({ userId, startedAt: start, endedAt: end, source: 'pedometer', origin: 'test', externalId: 'test' }).validate(), { name: 'ValidationError' });
  await assert.rejects(new NutritionLog({ userId, date: '2025-02-29', consumed: macros, waterMl: 0, calculatedAt: end }).validate(), { name: 'ValidationError' });
  const item = new FoodItem({ name: 'Test food', slug: 'test-food', diet: 'vegan', servings: [serving], per100g: macros, provenance });
  await item.validate();
  assert.equal(item.per100g.fibreG, undefined);
  await assert.rejects(new FoodItem({ name: 'Test food', slug: 'test-food', diet: 'vegan', servings: [], per100g: macros }).validate(), { name: 'ValidationError' });
});

const uri = process.env.PEAKFIT_TEST_MONGODB_URI;

test('MongoDB persists each domain model and enforces account and import indexes', { skip: !uri, timeout: 45_000 }, async (t) => {
  const dbName = 'peakfit_test_' + randomUUID().replaceAll('-', '');
  const connection = mongoose.createConnection(uri, { dbName, serverSelectionTimeoutMS: 5000 });
  t.after(async () => {
    try {
      if (connection.readyState === 1) await connection.dropDatabase();
    } finally {
      await connection.close();
    }
  });
  await connection.asPromise();
  const models = registerModels(connection);
  await Promise.all(Object.values(models).map((model) => model.init()));

  const first = await models.User.create(profile);
  const second = await models.User.create({ ...profile, email: 'other@example.com' });
  await assert.rejects(models.User.create(profile), { code: 11000 });
  assert.equal((await models.User.findById(first.id)).passwordHash, undefined);
  const userId = first.id;
  const testFood = await models.FoodItem.create({ name: 'Test food', slug: 'test-food', diet: 'vegan', servings: [serving], per100g: macros, provenance });

  const fixtures = {
    FitnessGoal: {
      userId, type: 'maintenance',
      targets: { ...macros, waterMl: 2000, steps: 6000, sleepMinutes: 480 },
    },
    FoodLog: { userId, foodItemId: testFood.id, foodName: testFood.name, occurredAt: start, meal: 'breakfast', serving, servings: 1, consumed: macros, provenance },
    NutritionLog: { userId, date: '2025-01-01', consumed: macros, waterMl: 250, calculatedAt: end },
    Activity: { userId, ...stepImport },
    SleepRecord: { userId, startedAt: start, endedAt: end, timeAsleepMinutes: 45 },
    Workout: { userId, occurredAt: start, type: 'resistance', durationMinutes: 40, exercises: [{ name: 'Test exercise', sets: [{ reps: 10 }] }] },
    WaterLog: { userId, occurredAt: start, volumeMl: 250 },
    WeightRecord: { userId, occurredAt: start, weightKg: 70 },
    Recipe: {
      slug: 'test-recipe', name: 'Test recipe', imageUrl: 'https://example.com/test.png', diet: 'vegan',
      categories: ['breakfast'], ingredients: [{ name: 'Test ingredient', amount: '1 cup' }],
      instructions: ['Test instruction'], serving, preparationMinutes: 15, costInr: 20, perServing: macros, provenance,
    },
    RecoveryLog: { userId, date: '2025-01-01', restDay: true },
    AIConversation: { userId, lastMessageAt: end, messages: [{ role: 'user', content: 'Test message', sentAt: end }] },
  };

  await Promise.all(Object.entries(fixtures).map(async ([name, fixture]) => {
    const record = await models[name].create(fixture);
    const stored = await models[name].findById(record.id).lean();
    assert.ok(stored.createdAt instanceof Date, name);
    if (fixture.userId) {
      assert.equal(stored.userId.toString(), userId, name);
      assert.equal(await models[name].findOne({ _id: record.id, userId: second.id }), null, name);
    }
  }));

  await assert.rejects(models.Activity.create({ userId, ...stepImport }), { code: 11000 });
  await models.Activity.create({ userId: second.id, ...stepImport });
  await assert.rejects(models.NutritionLog.create(fixtures.NutritionLog), { code: 11000 });
});


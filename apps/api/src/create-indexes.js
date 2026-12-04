import mongoose from 'mongoose';
import { registerModels } from './models/index.js';
import { applyCollectionValidator } from './models/validation.js';

const uri = process.env.MONGODB_URI?.trim();
if (!uri) throw new Error('MONGODB_URI is required');

try {
  await mongoose.connect(uri, { autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 5000 });
  const models = registerModels();
  for (const model of Object.values(models)) {
    await applyCollectionValidator(model);
    await model.createIndexes();
  }
  console.log('PeakFit collection validators and indexes are present.');
} catch (error) {
  console.error('PeakFit database preparation failed.', error.name, error.code ?? '');
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}

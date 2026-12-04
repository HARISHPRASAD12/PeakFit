// Use the model's BSON types and enums, then copy constraints Mongoose enforces in JS.
function addConstraints(rule, path) {
  const options = path.options;
  if (options.min != null) rule.minimum = options.min;
  if (options.max != null) rule.maximum = options.max;
  if (options.wholeNumber) rule.multipleOf = 1;
  if (options.maxlength != null) rule.maxLength = options.maxlength;
  if (options.match) rule.pattern = options.match.source;
  if (path.instance === 'String' && options.required === true) rule.minLength = 1;
  if (options.minItems != null) rule.minItems = options.minItems;
  if (options.maxItems != null) rule.maxItems = options.maxItems;
  if (rule.items && path.$embeddedSchemaType) addConstraints(rule.items, path.$embeddedSchemaType);
  if (rule.properties && path.schema) addFields(rule, path.schema);
}

function addFields(rule, schema) {
  rule.additionalProperties = false;
  for (const [field, property] of Object.entries(rule.properties)) {
    const path = schema.path(field);
    if (path) addConstraints(property, path);
  }
}

export function collectionValidator(schema, modelName) {
  const rule = schema.toJSONSchema({ useBsonType: true });
  rule.title = 'PeakFit ' + modelName;
  rule.bsonType = 'object';
  if (schema.options.versionKey) rule.properties[schema.options.versionKey] = { bsonType: 'number', minimum: 0 };
  addFields(rule, schema);
  return { $jsonSchema: rule };
}

export async function applyCollectionValidator(model) {
  const db = model.db.db;
  const name = model.collection.name;
  const validator = model.schema.options.collectionOptions.validator;
  const existing = await db.listCollections({ name }).next();
  if (!existing) {
    await model.createCollection();
    return;
  }
  // Preserve independently managed validation rules alongside PeakFit's rule.
  const previous = existing.options?.validator;
  const clauses = previous?.$and && Object.keys(previous).length === 1 ? previous.$and : [previous];
  const others = clauses.filter(rule => rule && Object.keys(rule).length && rule.$jsonSchema?.title !== validator.$jsonSchema.title);
  await db.command({ collMod: name, validator: others.length ? { $and: [...others, validator] } : validator, validationLevel: 'strict', validationAction: 'error' });
}

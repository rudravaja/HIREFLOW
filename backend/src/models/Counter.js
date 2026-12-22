import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

export const Counter = mongoose.model('Counter', counterSchema);

export const getNextCode = async (prefix, key, session = null) => {
  const options = { new: true, upsert: true };
  if (session) options.session = session;
  const counter = await Counter.findByIdAndUpdate(
    key,
    { $inc: { seq: 1 } },
    options
  );
  return `${prefix}-${String(counter.seq).padStart(4, '0')}`;
};

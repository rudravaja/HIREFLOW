import mongoose from 'mongoose';

const internEvaluationSchema = new mongoose.Schema(
  {
    internshipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Internship',
      required: true,
      index: true,
    },
    internId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    mentorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    periodLabel: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    qualityScore: { type: Number, min: 1, max: 5, required: true },
    productivityScore: { type: Number, min: 1, max: 5, required: true },
    communicationScore: { type: Number, min: 1, max: 5, required: true },
    learningScore: { type: Number, min: 1, max: 5, required: true },
    overallScore: { type: Number, min: 1, max: 5, required: true },
    strengths: { type: String, trim: true, default: '' },
    areasForImprovement: { type: String, trim: true, default: '' },
    comments: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

internEvaluationSchema.index({ internshipId: 1, createdAt: -1 });

export const InternEvaluation = mongoose.model('InternEvaluation', internEvaluationSchema);

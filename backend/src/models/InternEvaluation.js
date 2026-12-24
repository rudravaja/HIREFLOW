import mongoose from 'mongoose';

const internEvaluationSchema = new mongoose.Schema(
  {
    internshipId: { type: mongoose.Schema.Types.ObjectId, ref: 'Internship', required: true, index: true },
    mentorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    periodLabel: { type: String, required: true, trim: true, maxlength: 80 },
    qualityScore: { type: Number, required: true, min: 1, max: 5 },
    productivityScore: { type: Number, required: true, min: 1, max: 5 },
    communicationScore: { type: Number, required: true, min: 1, max: 5 },
    learningScore: { type: Number, required: true, min: 1, max: 5 },
    overallScore: { type: Number, required: true, min: 1, max: 5 },
    strengths: { type: String, trim: true, default: '' },
    areasForImprovement: { type: String, trim: true, default: '' },
    comments: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

internEvaluationSchema.index({ internshipId: 1, createdAt: -1 });

export const InternEvaluation = mongoose.model('InternEvaluation', internEvaluationSchema);

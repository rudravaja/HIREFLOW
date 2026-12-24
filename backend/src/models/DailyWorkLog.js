import mongoose from 'mongoose';

const attachmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    url: { type: String, required: true },
    publicId: { type: String, default: '' },
    mimeType: { type: String, default: '' },
  },
  { _id: false }
);

const dailyWorkLogSchema = new mongoose.Schema(
  {
    internshipId: { type: mongoose.Schema.Types.ObjectId, ref: 'Internship', required: true, index: true },
    internId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    mentorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    reportDate: { type: String, required: true, trim: true, index: true }, // YYYY-MM-DD
    workSummary: { type: String, required: true, trim: true },
    tasksWorkedOn: [{ type: mongoose.Schema.Types.ObjectId, ref: 'InternTask' }],
    importantTopics: { type: String, trim: true, default: '' },
    technologiesUsed: { type: [String], default: [] },
    problemsFaced: { type: String, trim: true, default: '' },
    solutionsImplemented: { type: String, trim: true, default: '' },
    blockers: { type: String, trim: true, default: '' },
    newThingsLearned: { type: String, trim: true, default: '' },
    learningOutcomes: { type: String, trim: true, default: '' },
    timeSpentHours: { type: Number, default: 0, min: 0, max: 24 },
    tomorrowsPlan: { type: String, trim: true, default: '' },
    referenceLinks: { type: [String], default: [] },
    attachments: { type: [attachmentSchema], default: [] },
    status: {
      type: String,
      enum: ['Draft', 'Submitted', 'Reviewed', 'Needs Improvement'],
      default: 'Draft',
      index: true,
    },
    submittedAt: { type: Date, default: null },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    mentorComment: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

dailyWorkLogSchema.index({ internshipId: 1, reportDate: 1 });
dailyWorkLogSchema.index({ mentorId: 1, status: 1, reportDate: -1 });

export const DailyWorkLog = mongoose.model('DailyWorkLog', dailyWorkLogSchema);

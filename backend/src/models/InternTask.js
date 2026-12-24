import mongoose from 'mongoose';

export const TASK_STATUSES = [
  'Assigned',
  'Accepted',
  'In Progress',
  'Submitted for Review',
  'Revision Requested',
  'Resubmitted',
  'Approved',
  'Completed',
];

export const TASK_PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];

const attachmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    url: { type: String, required: true },
    publicId: { type: String, default: '' },
    mimeType: { type: String, default: '' },
    size: { type: Number, default: 0 },
  },
  { _id: false }
);

const internTaskSchema = new mongoose.Schema(
  {
    taskCode: { type: String, required: true, unique: true, trim: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true },
    instructions: { type: String, trim: true, default: '' },
    expectedDeliverables: { type: String, trim: true, default: '' },
    category: { type: String, trim: true, default: 'Development' },
    priority: { type: String, enum: TASK_PRIORITIES, default: 'Medium', index: true },
    status: { type: String, enum: TASK_STATUSES, default: 'Assigned', index: true },
    internshipId: { type: mongoose.Schema.Types.ObjectId, ref: 'Internship', required: true, index: true },
    internId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    mentorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    startDate: { type: Date, required: true },
    dueDate: { type: Date, required: true, index: true },
    estimatedHours: { type: Number, default: 4, min: 0.5 },
    progressPercent: { type: Number, default: 0, min: 0, max: 100 },
    recurrence: { type: String, enum: ['None', 'Daily', 'Weekly'], default: 'None' },
    referenceLinks: { type: [String], default: [] },
    attachments: { type: [attachmentSchema], default: [] },
    completedAt: { type: Date, default: null },
    comments: [
      {
        authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        authorName: { type: String, required: true },
        authorRole: { type: String, required: true },
        message: { type: String, required: true, trim: true },
        isBlocker: { type: Boolean, default: false },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    history: [
      {
        action: { type: String, required: true },
        actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        actorName: { type: String, default: '' },
        details: { type: String, default: '' },
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

internTaskSchema.index({ internshipId: 1, status: 1 });
internTaskSchema.index({ mentorId: 1, dueDate: 1 });

export const InternTask = mongoose.model('InternTask', internTaskSchema);

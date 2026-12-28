import mongoose from 'mongoose';

const interviewSchema = new mongoose.Schema(
  {
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Candidate',
      required: true,
      index: true,
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      required: true,
      index: true,
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: true,
      index: true,
    },
    interviewerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    roundName: {
      type: String,
      enum: [
        'HR Round',
        'Technical Round',
        'Practical Round',
        'Managerial Round',
        'Final Round',
        'Custom Round',
      ],
      required: true,
    },
    customRoundName: {
      type: String,
      trim: true,
      default: '',
    },
    scheduledAt: {
      type: Date,
      required: true,
      index: true,
    },
    endAt: {
      type: Date,
      required: true,
    },
    meetingPlatform: {
      type: String,
      enum: ['Google Meet', 'Zoom', 'Microsoft Teams', 'Other'],
      default: 'Google Meet',
    },
    meetingLink: {
      type: String,
      trim: true,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: ['scheduled', 'completed', 'cancelled'],
      default: 'scheduled',
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

interviewSchema.index({ interviewerId: 1, status: 1, scheduledAt: 1, endAt: 1 });
interviewSchema.index({ candidateId: 1, status: 1, scheduledAt: 1, endAt: 1 });

export const Interview = mongoose.model('Interview', interviewSchema);

import mongoose from 'mongoose';

const internshipSchema = new mongoose.Schema(
  {
    internshipCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Candidate',
      required: true,
      index: true,
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: true,
      index: true,
    },
    positionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InternshipPosition',
      required: true,
      index: true,
    },
    mentorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    internUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    accountCreatedAt: {
      type: Date,
      default: null,
    },
    credentialsEmailStatus: {
      type: String,
      enum: ['not_sent', 'sent', 'failed'],
      default: 'not_sent',
    },
    credentialsEmailSentAt: {
      type: Date,
      default: null,
    },
    credentialsEmailError: {
      type: String,
      trim: true,
      default: '',
    },
    startDate: {
      type: Date,
      required: true,
      index: true,
    },
    endDate: {
      type: Date,
      required: true,
      index: true,
    },
    duration: {
      type: String,
      trim: true,
      default: '',
    },
    stipend: {
      type: Number,
      default: null,
      min: 0,
    },
    workMode: {
      type: String,
      enum: ['Onsite', 'Remote', 'Hybrid'],
      default: 'Onsite',
    },
    status: {
      type: String,
      enum: ['Upcoming', 'Active', 'On Leave', 'Completed', 'Converted to Full-Time', 'Terminated', 'Discontinued'],
      default: 'Active',
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    progressNotes: [
      {
        note: { type: String, required: true, trim: true },
        addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        addedAt: { type: Date, default: Date.now },
      },
    ],
    performanceReviews: [
      {
        rating: { type: Number, min: 1, max: 5, required: true },
        summary: { type: String, required: true, trim: true },
        reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        reviewedAt: { type: Date, default: Date.now },
      },
    ],
    completionReview: {
      approved: { type: Boolean, default: false },
      approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      approvedAt: { type: Date, default: null },
      remarks: { type: String, trim: true, default: '' },
      outcome: {
        type: String,
        enum: ['pending', 'convert', 'extend', 'completed_no_conversion', 'terminated'],
        default: 'pending',
      },
      terminationReason: { type: String, trim: true, default: '' },
    },
  },
  { timestamps: true }
);

internshipSchema.index({ departmentId: 1, status: 1 });
internshipSchema.index({ endDate: 1, status: 1 });

export const Internship = mongoose.model('Internship', internshipSchema);

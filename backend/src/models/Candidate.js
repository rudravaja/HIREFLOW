import mongoose from 'mongoose';

export const CANDIDATE_STAGES = [
  'Applied',
  'Screening',
  'Interview',
  'Offer',
  'Hired',
  'Rejected',
];

const candidateSchema = new mongoose.Schema(
  {
    candidateCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      lowercase: true,
      trim: true,
      index: true,
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
    },
    alternatePhone: {
      type: String,
      trim: true,
      default: '',
    },
    gender: {
      type: String,
      enum: ['', 'Male', 'Female', 'Other', 'Prefer not to say'],
      default: '',
    },
    location: {
      type: String,
      trim: true,
      default: '',
    },
    linkedinUrl: {
      type: String,
      trim: true,
      default: '',
    },
    portfolioUrl: {
      type: String,
      trim: true,
      default: '',
    },
    resumeUrl: {
      type: String,
      default: '',
    },
    resumePublicId: {
      type: String,
      default: '',
    },
    resumeOriginalName: {
      type: String,
      default: '',
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: [true, 'Department is required'],
      index: true,
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      required: [true, 'Job position is required'],
      index: true,
    },
    experienceLevel: {
      type: String,
      enum: ['Fresher', 'Junior', 'Mid-Level', 'Senior', 'Lead'],
      default: 'Fresher',
    },
    skills: {
      type: [String],
      default: [],
    },
    education: {
      type: String,
      trim: true,
      default: '',
    },
    coverNote: {
      type: String,
      trim: true,
      default: '',
    },
    stage: {
      type: String,
      enum: CANDIDATE_STAGES,
      default: 'Applied',
      index: true,
    },
    source: {
      type: String,
      enum: ['website', 'manual'],
      default: 'manual',
      index: true,
    },
    applicationType: {
      type: String,
      enum: ['Job', 'Internship'],
      default: 'Job',
      index: true,
    },
    college: {
      type: String,
      trim: true,
      default: '',
    },
    availability: {
      type: String,
      trim: true,
      default: '',
    },
    emailVerified: {
      type: Boolean,
      default: false,
      index: true,
    },
    emailVerifiedAt: {
      type: Date,
      default: null,
    },
    emailVerificationStatus: {
      type: String,
      enum: ['Verified', 'Not Verified', 'Verification Pending'],
      default: 'Not Verified',
    },
    assignedRecruiterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    appliedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { timestamps: true }
);

// Prevent duplicate active applications for the same job using normalized email + jobId
candidateSchema.index(
  { email: 1, jobId: 1 },
  { unique: true, partialFilterExpression: { isArchived: false } }
);
candidateSchema.index({ stage: 1, departmentId: 1, isArchived: 1 });
candidateSchema.index({ source: 1, isArchived: 1, appliedAt: -1 });

export const Candidate = mongoose.model('Candidate', candidateSchema);

import mongoose from 'mongoose';

export const DEFAULT_ONBOARDING_CHECKLIST = [
  { key: 'personal_details_verified', label: 'Personal Details Verified', required: true },
  { key: 'documents_submitted', label: 'Documents Submitted', required: true },
  { key: 'identity_documents', label: 'Identity Documents', required: true },
  { key: 'offer_letter_uploaded', label: 'Offer Letter Uploaded', required: true },
  { key: 'agreement_signed', label: 'Agreement Signed', required: true },
  { key: 'bank_details_submitted', label: 'Bank Details Submitted', required: true },
  { key: 'company_email_created', label: 'Company Email Created', required: true },
  { key: 'system_access_provided', label: 'System Access Provided', required: true },
  { key: 'reporting_manager_assigned', label: 'Reporting Manager Assigned', required: true },
  { key: 'joining_confirmed', label: 'Joining Confirmed', required: true },
];

const checklistItemSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    required: { type: Boolean, default: true },
    completed: { type: Boolean, default: false },
    waived: { type: Boolean, default: false },
    waivedReason: { type: String, trim: true, default: '' },
    completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    completedAt: { type: Date, default: null },
  },
  { _id: false }
);

const onboardingSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
      unique: true,
    },
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Candidate',
      default: null,
    },
    internshipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Internship',
      default: null,
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: true,
    },
    designation: {
      type: String,
      trim: true,
      default: '',
    },
    joiningDate: {
      type: Date,
      required: true,
    },
    checklist: {
      type: [checklistItemSchema],
      default: () => DEFAULT_ONBOARDING_CHECKLIST.map((item) => ({ ...item, completed: false, waived: false })),
    },
    progress: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    status: {
      type: String,
      enum: ['Pending', 'In Progress', 'Completed'],
      default: 'Pending',
      index: true,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

export const Onboarding = mongoose.model('Onboarding', onboardingSchema);

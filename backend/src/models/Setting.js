import mongoose from 'mongoose';

const settingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    companyName: { type: String, default: 'HireFlow Technologies' },
    companyEmail: { type: String, default: 'hr@hireflow.local' },
    internshipAlertDaysBeforeEnd: { type: Number, default: 7, min: 1, max: 60 },
    interviewReminderHoursBefore: { type: Number, default: 24, min: 1, max: 168 },
    defaultCurrency: { type: String, default: 'INR' },
    enableEmailNotifications: { type: Boolean, default: true },
    maxInternsPerMentor: { type: Number, default: 0, min: 0, max: 100 },
    allowMultipleDailyLogsPerDay: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Setting = mongoose.model('Setting', settingSchema);

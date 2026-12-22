import mongoose from 'mongoose';

const internshipPositionSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Position title is required'],
      trim: true,
      maxlength: 120,
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: [true, 'Department is required'],
      index: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  { timestamps: true }
);

internshipPositionSchema.index({ title: 1, departmentId: 1 }, { unique: true });

export const InternshipPosition = mongoose.model('InternshipPosition', internshipPositionSchema);

import mongoose, { Schema, Document } from 'mongoose';

export interface IUser extends Document {
  id?: string;
  name: string;
  email: string;
  password?: string;
  role: 'student' | 'mentor' | 'college_admin' | 'super_admin' | 'admin';
  phone?: string;
  college?: string;
  degree?: string;
  year?: string;
  avatar?: string;
  bio?: string;
  githubUsername?: string;
  targetGoal?: string;
  fieldOfInterest?: string;
  verificationStatus?: 'approved' | 'pending' | 'rejected';
  mentorExpertise?: string[];
  mentorOrganization?: string;
  mentorExperienceYears?: number;
  mentorLinkedin?: string;
  streakDays?: number;
  totalPoints?: number;
  skillsCompleted?: number;
  isEmailVerified?: boolean;
  isOnboarded: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String },
    role: {
      type: String,
      enum: ['student', 'mentor', 'college_admin', 'super_admin', 'admin'],
      default: 'student',
    },
    phone: { type: String, default: '' },
    college: { type: String, default: '' },
    degree: { type: String, default: '' },
    year: { type: String, default: '' },
    avatar: { type: String, default: '' },
    bio: { type: String, default: '' },
    githubUsername: { type: String, default: '' },
    targetGoal: { type: String, default: '' },
    fieldOfInterest: { type: String, default: '' },
    verificationStatus: {
      type: String,
      enum: ['approved', 'pending', 'rejected'],
      default: 'approved',
    },
    mentorExpertise: [{ type: String }],
    mentorOrganization: { type: String, default: '' },
    mentorExperienceYears: { type: Number, default: 0 },
    mentorLinkedin: { type: String, default: '' },
    streakDays: { type: Number, default: 0 },
    totalPoints: { type: Number, default: 0 },
    skillsCompleted: { type: Number, default: 0 },
    isEmailVerified: { type: Boolean, default: false },
    isOnboarded: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>('User', UserSchema);

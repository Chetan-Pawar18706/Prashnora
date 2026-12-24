import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    password: {
      type: String,
      required: true,
      minlength: 6
    },
    role: {
      type: String,
      enum: ['admin', 'player'],
      default: 'player'
    },
    teamNumber: {
      type: Number,
      min: 1,
      max: 9999,
      validate: {
        validator: Number.isInteger,
        message: 'Team number must be a whole number.'
      }
    },
    // Internal slot key ("<teamNumber>:0" or "<teamNumber>:1"). The unique
    // index below guarantees at most two players per team, even under
    // concurrent registrations. Legacy users and admins have no teamSlot.
    teamSlot: {
      type: String,
      select: false
    }
  },
  { timestamps: true }
);

userSchema.index(
  { teamSlot: 1 },
  { unique: true, partialFilterExpression: { teamSlot: { $exists: true } } }
);

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) {
    return next();
  }

  this.password = await bcrypt.hash(this.password, 10);
  next();
});

userSchema.methods.comparePassword = function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

export const User = mongoose.model('User', userSchema);

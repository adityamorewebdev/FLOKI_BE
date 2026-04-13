const mongoose = require('mongoose');

/**
 * User Schema for MongoDB
 * Stores Firebase-authenticated user data
 * Passwords are NOT stored — Firebase handles authentication
 */
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [3, 'Name must be at least 3 characters'],
      validate: {
        validator: function (value) {
          return /^[a-zA-Z ]{3,}$/.test(value);
        },
        message: 'Name can only contain alphabets and spaces',
      },
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      validate: {
        validator: function (value) {
          return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(value);
        },
        message: 'Please provide a valid email address',
      },
    },
    firebaseUID: {
      type: String,
      required: [true, 'Firebase UID is required'],
      unique: true,
    },
    provider: {
      type: String,
      required: [true, 'Provider is required'],
      enum: {
        values: ['email', 'google'],
        message: 'Provider must be either email or google',
      },
    },
  },
  {
    timestamps: true, // Adds createdAt and updatedAt automatically
  }
);

const User = mongoose.model('User', userSchema);

module.exports = User;

const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema(
  {
    sequenceNumber: {
      type: Number,
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 4000,
    },
    images: {
      type: [
        new mongoose.Schema(
          {
            publicId: {
              type: String,
              required: true,
              trim: true,
            },
            secureUrl: {
              type: String,
              required: true,
              trim: true,
            },
            resourceType: {
              type: String,
              trim: true,
              default: 'image',
            },
            format: {
              type: String,
              trim: true,
              default: '',
            },
            bytes: {
              type: Number,
              default: 0,
              min: 0,
            },
            width: {
              type: Number,
              default: 0,
              min: 0,
            },
            height: {
              type: Number,
              default: 0,
              min: 0,
            },
            originalName: {
              type: String,
              trim: true,
              default: '',
            },
            uploadedAt: {
              type: Date,
              default: Date.now,
            },
          },
          { _id: false }
        ),
      ],
      default: [],
      validate: {
        validator: (value) => Array.isArray(value) && value.length <= 3,
        message: 'A report can contain at most 3 images.',
      },
    },
    status: {
      type: String,
      enum: ['pending', 'resolved'],
      default: 'pending',
      index: true,
    },
    resolutionMessage: {
      type: String,
      trim: true,
      default: '',
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'reports',
    timestamps: true,
  }
);

reportSchema.index({ userId: 1, createdAt: -1 });

reportSchema.pre('validate', function ensureResolutionFields() {
  if (this.status === 'resolved') {
    const message =
      typeof this.resolutionMessage === 'string' ? this.resolutionMessage.trim() : '';

    if (!message) {
      this.invalidate(
        'resolutionMessage',
        'resolutionMessage is required when the report status is resolved.'
      );
    } else {
      this.resolutionMessage = message;
    }

    if (!this.resolvedAt) {
      this.resolvedAt = new Date();
    }
  } else {
    this.resolvedAt = null;
  }
});

module.exports = mongoose.models.Report || mongoose.model('Report', reportSchema);

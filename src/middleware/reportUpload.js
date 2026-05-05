const multer = require('multer');

const MAX_REPORT_IMAGES = 3;
const MAX_REPORT_IMAGE_BYTES = 5 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_REPORT_IMAGE_BYTES,
    files: MAX_REPORT_IMAGES,
  },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype || !file.mimetype.startsWith('image/')) {
      cb(new Error('Only image files are allowed for report attachments.'));
      return;
    }
    cb(null, true);
  },
});

const uploadReportImages = (req, res, next) => {
  upload.array('images', MAX_REPORT_IMAGES)(req, res, (error) => {
    if (!error) {
      next();
      return;
    }

    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          message: 'Each report image must be 5 MB or smaller.',
        });
      }

      if (error.code === 'LIMIT_FILE_COUNT') {
        return res.status(400).json({
          success: false,
          message: 'You can attach up to 3 images per report.',
        });
      }
    }

    return res.status(400).json({
      success: false,
      message: error.message || 'Could not process report attachments.',
    });
  });
};

module.exports = {
  MAX_REPORT_IMAGES,
  MAX_REPORT_IMAGE_BYTES,
  uploadReportImages,
};

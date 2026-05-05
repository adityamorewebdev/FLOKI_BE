const mongoose = require('mongoose');
const Report = require('../models/Report');
const { cloudinary, isCloudinaryConfigured } = require('../config/cloudinary');

const normalizeEmail = (email) =>
  (typeof email === 'string' ? email.toLowerCase().trim() : '');

const REPORT_UPLOAD_FOLDER = process.env.CLOUDINARY_REPORTS_FOLDER || 'floki/reports';

const buildListItem = (report) => ({
  id: report._id.toString(),
  sequenceNumber: report.sequenceNumber,
  email: report.email,
  description: report.description,
  images: report.images || [],
  status: report.status,
  createdAt: report.createdAt || null,
  resolutionMessage: report.resolutionMessage || '',
});

const buildDetails = (report) => ({
  id: report._id.toString(),
  email: report.email,
  description: report.description,
  images: report.images || [],
  status: report.status,
  createdAt: report.createdAt || null,
  updatedAt: report.updatedAt || null,
  resolvedAt: report.resolvedAt || null,
  resolutionMessage: report.resolutionMessage || '',
});

const uploadReportImage = (file, reportSequence) => new Promise((resolve, reject) => {
  const publicIdBase = `report-${reportSequence}-${Date.now()}`;

  const stream = cloudinary.uploader.upload_stream(
    {
      folder: REPORT_UPLOAD_FOLDER,
      resource_type: 'image',
      public_id: publicIdBase,
      use_filename: false,
      unique_filename: true,
    },
    (error, result) => {
      if (error) {
        reject(error);
        return;
      }

      resolve({
        publicId: result.public_id,
        secureUrl: result.secure_url,
        resourceType: result.resource_type,
        format: result.format || '',
        bytes: result.bytes || 0,
        width: result.width || 0,
        height: result.height || 0,
        originalName: file.originalname || '',
        uploadedAt: new Date(),
      });
    }
  );

  stream.end(file.buffer);
});

const destroyUploadedImages = async (images = []) => {
  await Promise.allSettled(
    images
      .filter((image) => image?.publicId)
      .map((image) => cloudinary.uploader.destroy(image.publicId, {
        resource_type: image.resourceType || 'image',
      }))
  );
};

const submitReport = async (req, res, next) => {
  let uploadedImages = [];

  try {
    const email = normalizeEmail(req.user?.email || req.firebaseUser?.email);
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const userId = req.user?._id;
    const files = Array.isArray(req.files) ? req.files : [];

    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Authenticated user email is required.',
      });
    }

    if (!description) {
      return res.status(400).json({
        success: false,
        message: 'Description is required.',
      });
    }

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authenticated user record is missing.',
      });
    }

    const reportCount = await Report.countDocuments();
    const nextSequence = reportCount + 1;

    if (files.length > 0) {
      if (!isCloudinaryConfigured()) {
        return res.status(500).json({
          success: false,
          message: 'Report image uploads are not configured on the server.',
        });
      }

      for (const file of files) {
        const uploadedImage = await uploadReportImage(file, nextSequence);
        uploadedImages.push(uploadedImage);
      }
    }

    const reportPayload = {
      sequenceNumber: nextSequence,
      userId,
      email,
      description,
      images: uploadedImages,
      status: 'pending',
    };

    const report = await Report.create(reportPayload);

    return res.status(201).json({
      success: true,
      message: 'Report submitted successfully.',
      report: buildDetails(report),
    });
  } catch (error) {
    if (uploadedImages.length > 0) {
      await destroyUploadedImages(uploadedImages);
    }

    console.error('[REPORT] submitReport failed:', {
      name: error.name,
      message: error.message,
      code: error.code,
    });
    if (typeof next === 'function') {
      return next(error);
    }

    return res.status(500).json({
      success: false,
      message: error.message || 'Could not submit report.',
    });
  }
};

const fetchMyReports = async (req, res, next) => {
  try {
    const reports = await Report.find({ userId: req.user._id })
      .sort({ createdAt: -1, _id: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      reports: reports.map(buildListItem),
    });
  } catch (error) {
    if (typeof next === 'function') {
      return next(error);
    }

    return res.status(500).json({
      success: false,
      message: error.message || 'Could not load reports.',
    });
  }
};

const fetchReportDetails = async (req, res, next) => {
  try {
    const { reportId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(reportId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid report id.',
      });
    }

    const report = await Report.findOne({
      _id: reportId,
      userId: req.user._id,
    });

    if (!report) {
      return res.status(404).json({
        success: false,
        message: 'Report not found.',
      });
    }

    return res.status(200).json({
      success: true,
      report: buildDetails(report),
    });
  } catch (error) {
    if (typeof next === 'function') {
      return next(error);
    }

    return res.status(500).json({
      success: false,
      message: error.message || 'Could not load report details.',
    });
  }
};

module.exports = {
  submitReport,
  fetchMyReports,
  fetchReportDetails,
};

// @desc    Upload a custom-requirement attachment (photo or PDF)
// @route   POST /api/uploads/requirement
// @access  Private
export const uploadRequirementFile = (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: 'No file uploaded' });
  }

  res.status(201).json({
    url: `/api/uploads/requirements/${req.file.filename}`,
    originalName: req.file.originalname,
    size: req.file.size,
  });
};

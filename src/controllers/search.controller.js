// ua: контролер для глобального пошуку по документам та категоріям

const searchService = require('../services/search.service');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/appError');

// ua: контролер глобального пошуку
exports.globalSearch = asyncHandler(async (req, res) => {
  const { query, types, workspaceId, limit } = req.query;

  const userId = req.user.id;

  if (!query) {
    throw new AppError('Query parameter is required', 400);
  }

  // ua: перетворення списку типів із query-параметра на масив
  const selectedTypes = types
    ? types.split(',').map((type) => type.trim())
    : undefined;

  const results = await searchService.globalSearch(userId, query, {
    types: selectedTypes,
    workspaceId,
    limit: limit ? Number(limit) : undefined,
  });

  res.status(200).json({
    success: true,
    data: results,
  });
});

// ua: валідація для глобального пошуку (upd)

const Joi = require('joi');

// ua: доступні типи сутностей для глобального пошуку
const allowedSearchTypes = [
  'workspaces',
  'documents',
  'categories',
  'taskCategories',
  'tasks',
  'files',
];

// ua: схема валідації глобального пошуку
exports.globalSearchSchema = Joi.object({
  query: Joi.string().trim().min(2).required().messages({
    'string.empty': 'Search query is required',
    'string.min': 'Search query must contain at least 2 characters',
    'any.required': 'Query parameter is required',
  }),

  types: Joi.string()
    .custom((value, helpers) => {
      const types = value.split(',').map((type) => type.trim());

      if (types.some((type) => !allowedSearchTypes.includes(type))) {
        return helpers.error('any.invalid');
      }

      if (new Set(types).size !== types.length) {
        return helpers.error('any.invalid');
      }

      return value;
    })
    .optional()
    .messages({
      'any.invalid': 'One or more search types are invalid',
    }),

  workspaceId: Joi.string().trim().optional(),

  limit: Joi.number().integer().min(1).max(20).default(10).optional(),
}).unknown(false);

// ua: валідація для глобального пошуку (upd) - фікс на зод

const { z } = require('zod');

// ua: доступні типи сутностей для пошуку
const allowedSearchTypes = [
  'workspaces',
  'documents',
  'categories',
  'taskCategories',
  'tasks',
  'files',
];

exports.globalSearchSchema = z.object({
  query: z.object({
    query: z
      .string()
      .trim()
      .min(2, 'Search query must be at least 2 characters long'),

    types: z
      .string()
      .optional()
      .refine((value) => {
        if (!value) return true;

        const types = value.split(',').map((type) => type.trim());

        return (
          types.every((type) => allowedSearchTypes.includes(type)) &&
          new Set(types).size === types.length
        );
      }, 'Invalid search types'),

    workspaceId: z.string().trim().optional(),

    limit: z.coerce.number().int().min(1).max(20).optional(),
  }),

  body: z.object({}).optional(),
  params: z.object({}).optional(),
});

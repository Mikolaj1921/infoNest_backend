const { z } = require('zod');

// ua: Валідація зміни ролі учасника
const updateMemberRoleSchema = z.object({
  body: z.object({
    role: z.enum(['Admin', 'Editor', 'Viewer', 'Guest']),
  }),
  params: z.object({
    id: z.string().cuid(),
    userId: z.string().cuid(),
  }),
});

module.exports = {
  updateMemberRoleSchema,
};

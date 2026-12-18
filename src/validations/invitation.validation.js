// validation schemas for invitation routes

const { z } = require('zod');

// ua: Дозволені ролі для нового учасника
const INVITABLE_ROLES = ['Admin', 'Editor', 'Viewer', 'Guest'];

// ua: Створення запрошення
const createInvitationSchema = z.object({
  body: z.object({
    email: z.string().trim().email().max(254),
    role: z.enum(INVITABLE_ROLES),
  }),
  params: z.object({
    id: z.string().cuid(),
  }),
});

// ua: Перевірка параметрів workspace
const workspaceInvitationsSchema = z.object({
  params: z.object({
    id: z.string().cuid(),
  }),
});

// ua: Перевірка параметрів скасування запрошення
const cancelInvitationSchema = z.object({
  params: z.object({
    id: z.string().cuid(),
    invitationId: z.string().cuid(),
  }),
});

// ua: Перевірка токена запрошення
const invitationTokenSchema = z.object({
  params: z.object({
    token: z.string().regex(/^[a-f0-9]{64}$/i),
  }),
});

module.exports = {
  createInvitationSchema,
  workspaceInvitationsSchema,
  cancelInvitationSchema,
  invitationTokenSchema,
};

const express = require('express');

const workspaceController = require('../controllers/workspace.controller');

const memberController = require('../controllers/member.controller');
const invitationController = require('../controllers/invitation.controller');
const activityController = require('../controllers/activity.controller');

const validate = require('../middlewares/validate.middleware');
const { protect } = require('../middlewares/auth.middleware');
const { restrictTo } = require('../middlewares/role.middleware');

const {
  createWorkspaceSchema,
  updateWorkspaceSchema,
} = require('../validations/workspace.validation');

const { updateMemberRoleSchema } = require('../validations/member.validation');

const {
  createInvitationSchema,
  workspaceInvitationsSchema,
  cancelInvitationSchema,
} = require('../validations/invitation.validation');

const {
  getWorkspaceActivitySchema,
} = require('../validations/activity.validation');

const router = express.Router();

// ua: Усі workspace routes доступні лише авторизованим користувачам
router.use(protect);

// ua: Створення та отримання workspace
router.post(
  '/',
  validate(createWorkspaceSchema),
  workspaceController.createWorkspace,
);

router.get('/', workspaceController.getAllWorkspaces);

// ua: Активність workspace
router.get(
  '/:id/activity',
  restrictTo('Owner', 'Admin', 'Editor', 'Viewer'),
  validate(getWorkspaceActivitySchema),
  activityController.getWorkspaceActivity,
);

// ua: Структура workspace
router.get('/:id/structure', workspaceController.getWorkspaceStructure);

// ua: Оновлення та видалення workspace
router.patch(
  '/:id',
  validate(updateWorkspaceSchema),
  workspaceController.updateWorkspace,
);

router.delete('/:id', workspaceController.deleteWorkspace);

// ua: Отримання учасників workspace
router.get(
  '/:id/members',
  restrictTo('Owner', 'Admin', 'Editor', 'Viewer', 'Guest'),
  memberController.getWorkspaceMembers,
);

// ua: Самостійний вихід з workspace — перед динамічним маршрутом userId
router.delete(
  '/:id/members/leave',
  restrictTo('Admin', 'Editor', 'Viewer', 'Guest'),
  memberController.leaveWorkspace,
);

// ua: Створення запрошення замість прямого додавання учасника
router.post(
  '/:id/invitations',
  restrictTo('Owner', 'Admin'),
  validate(createInvitationSchema),
  invitationController.createInvitation,
);

// ua: Отримання активних запрошень
router.get(
  '/:id/invitations',
  restrictTo('Owner', 'Admin'),
  validate(workspaceInvitationsSchema),
  invitationController.getWorkspaceInvitations,
);

// ua: Скасування запрошення
router.delete(
  '/:id/invitations/:invitationId',
  restrictTo('Owner', 'Admin'),
  validate(cancelInvitationSchema),
  invitationController.cancelInvitation,
);

// ua: Зміна ролі учасника
router.patch(
  '/:id/members/:userId',
  restrictTo('Owner', 'Admin'),
  validate(updateMemberRoleSchema),
  memberController.updateMemberRole,
);

// ua: Видалення учасника
router.delete(
  '/:id/members/:userId',
  restrictTo('Owner', 'Admin'),
  memberController.removeMember,
);

module.exports = router;

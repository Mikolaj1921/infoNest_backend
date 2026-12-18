const express = require('express');

// ua: Контролери
const workspaceController = require('../controllers/workspace.controller');
const categoryController = require('../controllers/category.controller');
const memberController = require('../controllers/member.controller');
const activityController = require('../controllers/activity.controller'); // ua: контролер для стрічки активності

// ua: Middleware
const validate = require('../middlewares/validate.middleware');
const { protect } = require('../middlewares/auth.middleware'); // ua: Middleware для захисту маршрутів
const { restrictTo } = require('../middlewares/role.middleware'); // ua: Middleware для обмеження доступу за ролями

// ua: Валідації
const {
  createWorkspaceSchema,
  updateWorkspaceSchema,
} = require('../validations/workspace.validation'); // ua: Схеми валідації для створення та оновлення воркспейсу

const {
  addMemberSchema,
  updateMemberRoleSchema,
} = require('../validations/member.validation'); // ua: Схеми валідації для додавання учасника та оновлення ролі учасника

const {
  getWorkspaceActivitySchema,
} = require('../validations/activity.validation'); // ua: Схема валідації для отримання активності

const router = express.Router();

// ua: Всі маршрути нижче вимагають авторизації
router.use(protect);

// ua: Створення та отримання списку воркспейсів
router
  .route('/')
  .post(validate(createWorkspaceSchema), workspaceController.createWorkspace)
  .get(workspaceController.getAllWorkspaces);

// ua: Отримання стрічки активності конкретного воркспейсу
router.get(
  '/:id/activity',
  restrictTo('Owner', 'Admin', 'Editor', 'Viewer'),
  validate(getWorkspaceActivitySchema),
  activityController.getWorkspaceActivity,
);

// ua: Отримання структури конкретного воркспейсу
router.get('/:id/structure', categoryController.getWorkspaceStructure);

// ua: Отримання, оновлення та видалення конкретного воркспейсу
router
  .route('/:id')
  .patch(validate(updateWorkspaceSchema), workspaceController.updateWorkspace)
  .delete(workspaceController.deleteWorkspace);

// ua: Керування учасниками та Membership RBAC

// ua: Отримання списку учасників доступне всім ролям workspace
router.get(
  '/:id/members',
  restrictTo('Owner', 'Admin', 'Editor', 'Viewer', 'Guest'),
  memberController.getWorkspaceMembers,
);

// ua: Самостійний вихід доступний усім, крім Owner
// ua: Маршрут розміщений перед /:userId, щоб leave не сприймався як ID користувача
router.delete(
  '/:id/members/leave',
  restrictTo('Admin', 'Editor', 'Viewer', 'Guest'),
  memberController.leaveWorkspace,
);

// ua: Додавання учасника доступне Owner та Admin
router.post(
  '/:id/members',
  restrictTo('Owner', 'Admin'),
  validate(addMemberSchema),
  memberController.addMember,
);

// ua: Оновлення ролі учасника доступне Owner та Admin
router.patch(
  '/:id/members/:userId',
  restrictTo('Owner', 'Admin'),
  validate(updateMemberRoleSchema),
  memberController.updateMemberRole,
);

// ua: Видалення іншого учасника доступне Owner та Admin
router.delete(
  '/:id/members/:userId',
  restrictTo('Owner', 'Admin'),
  memberController.removeMember,
);

module.exports = router;

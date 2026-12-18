const express = require('express');

const invitationController = require('../controllers/invitation.controller');
const { protect } = require('../middlewares/auth.middleware');
const validate = require('../middlewares/validate.middleware');

const {
  invitationTokenSchema,
} = require('../validations/invitation.validation');

const router = express.Router();

// ua: Публічний перегляд запрошення за токеном
router.get(
  '/:token',
  validate(invitationTokenSchema),
  invitationController.getInvitationByToken,
);

// ua: Для прийняття та відхилення потрібен авторизований користувач
router.use(protect);

router.post(
  '/:token/accept',
  validate(invitationTokenSchema),
  invitationController.acceptInvitation,
);

router.post(
  '/:token/decline',
  validate(invitationTokenSchema),
  invitationController.declineInvitation,
);

module.exports = router;

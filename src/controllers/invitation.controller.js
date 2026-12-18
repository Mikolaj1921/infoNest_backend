// ua: Контролер для обробки запрошень до workspace

const invitationService = require('../services/invitation.service');
const asyncHandler = require('../utils/asyncHandler');

class InvitationController {
  // ua: Створення запрошення до workspace
  createInvitation = asyncHandler(async (req, res) => {
    const invitation = await invitationService.createInvitation(
      req.params.id,
      req.body.email,
      req.body.role,
      req.user.id,
    );

    res.status(201).json({
      success: true,
      message: 'Workspace invitation created successfully',
      data: {
        invitation,
      },
    });
  });

  // ua: Отримання активних запрошень workspace
  getWorkspaceInvitations = asyncHandler(async (req, res) => {
    const invitations = await invitationService.getWorkspaceInvitations(
      req.params.id,
      req.user.id,
    );

    res.status(200).json({
      success: true,
      results: invitations.length,
      data: {
        invitations,
      },
    });
  });

  // ua: Скасування запрошення
  cancelInvitation = asyncHandler(async (req, res) => {
    const invitation = await invitationService.cancelInvitation(
      req.params.id,
      req.params.invitationId,
      req.user.id,
    );

    res.status(200).json({
      success: true,
      message: 'Invitation cancelled successfully',
      data: {
        invitation,
      },
    });
  });

  // ua: Публічне отримання інформації про запрошення
  getInvitationByToken = asyncHandler(async (req, res) => {
    const invitation = await invitationService.getInvitationByToken(
      req.params.token,
    );

    res.status(200).json({
      success: true,
      data: {
        invitation,
      },
    });
  });

  // ua: Прийняття запрошення авторизованим користувачем
  acceptInvitation = asyncHandler(async (req, res) => {
    const membership = await invitationService.acceptInvitation(
      req.params.token,
      req.user,
    );

    res.status(200).json({
      success: true,
      message: 'Workspace invitation accepted successfully',
      data: {
        membership,
      },
    });
  });

  // ua: Відхилення запрошення авторизованим користувачем
  declineInvitation = asyncHandler(async (req, res) => {
    const invitation = await invitationService.declineInvitation(
      req.params.token,
      req.user,
    );

    res.status(200).json({
      success: true,
      message: 'Workspace invitation declined',
      data: {
        invitation,
      },
    });
  });
}

module.exports = new InvitationController();

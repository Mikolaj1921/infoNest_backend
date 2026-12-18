const memberService = require('../services/member.service');
const asyncHandler = require('../utils/asyncHandler');

class MemberController {
  // ua: Отримання списку учасників workspace
  getWorkspaceMembers = asyncHandler(async (req, res) => {
    const members = await memberService.getWorkspaceMembers(
      req.params.id,
      req.user.id,
    );

    res.status(200).json({
      success: true,
      results: members.length,
      data: {
        members,
      },
    });
  });

  // ua: Оновлення ролі учасника
  updateMemberRole = asyncHandler(async (req, res) => {
    const member = await memberService.updateMemberRole(
      req.params.id,
      req.params.userId,
      req.body.role,
      req.user.id,
    );

    res.status(200).json({
      success: true,
      message: 'Member role updated successfully',
      data: {
        member,
      },
    });
  });

  // ua: Видалення учасника
  removeMember = asyncHandler(async (req, res) => {
    await memberService.removeMember(
      req.params.id,
      req.params.userId,
      req.user.id,
    );

    res.status(204).send();
  });

  // ua: Самостійний вихід користувача з workspace
  leaveWorkspace = asyncHandler(async (req, res) => {
    await memberService.leaveWorkspace(req.params.id, req.user.id);

    res.status(204).send();
  });
}

module.exports = new MemberController();

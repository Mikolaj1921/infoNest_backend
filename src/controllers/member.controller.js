// ua: тзв контролер - диспетчер який отримує запити від роутів,
// викликає відповідні сервіси і повертає відповіді клієнту

const memberService = require('../services/member.service');
const asyncHandler = require('../utils/asyncHandler');

// ua: Отримання списку учасників воркспейсу
exports.getWorkspaceMembers = asyncHandler(async (req, res) => {
  const members = await memberService.getWorkspaceMembers(
    req.params.id,
    req.user.id,
  );

  res.status(200).json({
    success: true,
    results: members.length,
    data: { members },
  });
});

// ua: Додавання учасника до воркспейсу за email
exports.addMember = asyncHandler(async (req, res) => {
  const membership = await memberService.addMember(
    req.params.id,
    req.body.email,
    req.body.role,
    req.user.id,
  );

  res.status(201).json({
    success: true,
    message: `User with email ${req.body.email} added to workspace`,
    data: { membership },
  });
});

// ua: Оновлення ролі учасника у воркспейсі
exports.updateMemberRole = asyncHandler(async (req, res) => {
  const updatedMembership = await memberService.updateMemberRole(
    req.params.id,
    req.params.userId,
    req.body.role,
    req.user.id,
  );

  res.status(200).json({
    success: true,
    message: `User role updated to ${req.body.role}`,
    data: { membership: updatedMembership },
  });
});

// ua: Видалення учасника з воркспейсу
exports.removeMember = asyncHandler(async (req, res) => {
  await memberService.removeMember(
    req.params.id,
    req.params.userId,
    req.user.id,
  );

  // ua: 204 No Content не повинен повертати JSON
  res.status(204).send();
});

// ua: Самостійний вихід користувача з воркспейсу
exports.leaveWorkspace = asyncHandler(async (req, res) => {
  await memberService.leaveWorkspace(req.params.id, req.user.id);

  // ua: 204 No Content не повинен повертати JSON
  res.status(204).send();
});

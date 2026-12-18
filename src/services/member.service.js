const prisma = require('../config/db');
const AppError = require('../utils/appError');
const notificationService = require('./notification.service');
const logger = require('../utils/logger');

// ua: Ролі, які дозволено призначати через керування учасниками
const ASSIGNABLE_ROLES = ['Admin', 'Editor', 'Viewer', 'Guest'];

class MemberService {
  // ua: Перевірка допустимості ролі для призначення
  assertAssignableRole(role) {
    if (!ASSIGNABLE_ROLES.includes(role)) {
      throw new AppError('Invalid or non-assignable workspace role', 400);
    }
  }

  // ua: Отримання контексту workspace та перевірка прав користувача
  async getActorContext(workspaceId, actorId) {
    const workspace = await prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { id: true, name: true, ownerId: true },
    });

    if (!workspace) {
      throw new AppError('Workspace not found', 404);
    }

    // ua: Перевірка membership фактичного власника workspace
    const ownerMembership = await prisma.userWorkspace.findUnique({
      where: {
        userId_workspaceId: {
          userId: workspace.ownerId,
          workspaceId,
        },
      },
    });

    if (!ownerMembership || ownerMembership.role !== 'Owner') {
      throw new AppError('Invalid workspace ownership data', 500);
    }

    const membership = await prisma.userWorkspace.findUnique({
      where: {
        userId_workspaceId: {
          userId: actorId,
          workspaceId,
        },
      },
    });

    if (!membership) {
      throw new AppError('You are not a member of this workspace', 403);
    }

    // ua: Owner визначається за фактичним ownerId workspace
    if (membership.role === 'Owner' && workspace.ownerId !== actorId) {
      throw new AppError('Invalid workspace ownership data', 500);
    }

    // ua: Фактичний власник повинен мати роль Owner у membership
    if (workspace.ownerId === actorId && membership.role !== 'Owner') {
      throw new AppError('Invalid workspace ownership data', 500);
    }

    const actorRole = workspace.ownerId === actorId ? 'Owner' : membership.role;

    return { workspace, membership, actorRole };
  }

  // ua: Перевірка права керування учасниками
  async assertCanManageMembers(workspaceId, actorId) {
    const context = await this.getActorContext(workspaceId, actorId);

    if (!['Owner', 'Admin'].includes(context.actorRole)) {
      throw new AppError(
        'You do not have permission to manage workspace members',
        403,
      );
    }

    return context;
  }

  // ua: Отримання списку учасників workspace
  async getWorkspaceMembers(workspaceId, actorId) {
    await this.getActorContext(workspaceId, actorId);

    return prisma.userWorkspace.findMany({
      where: { workspaceId },
      select: {
        id: true,
        userId: true,
        workspaceId: true,
        role: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  // ua: Додавання учасника до workspace
  async addMember(workspaceId, email, role, actorId) {
    // ua: Додаткова сервісна перевірка допустимої ролі
    this.assertAssignableRole(role);

    const { workspace } = await this.assertCanManageMembers(
      workspaceId,
      actorId,
    );

    const normalizedEmail = email.trim().toLowerCase();

    const userToAdd = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (!userToAdd) {
      throw new AppError('User with this email does not exist', 404);
    }

    const existingMembership = await prisma.userWorkspace.findUnique({
      where: {
        userId_workspaceId: {
          userId: userToAdd.id,
          workspaceId,
        },
      },
    });

    if (existingMembership) {
      throw new AppError('User is already a member of this workspace', 400);
    }

    try {
      const newMembership = await prisma.userWorkspace.create({
        data: {
          userId: userToAdd.id,
          workspaceId,
          role,
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      // ua: Сповіщення не повинно скасовувати успішне додавання учасника
      try {
        await notificationService.createNotification(userToAdd.id, {
          title: 'New Workspace Invitation',
          message: `You have been added to the workspace "${workspace.name}" as ${role}`,
          type: 'INVITE',
        });
      } catch (err) {
        logger.error(
          `[Notification Error]: Failed to send invite notification to user ${userToAdd.id}`,
          {
            error: err.message,
            workspaceId,
          },
        );
      }

      return newMembership;
    } catch (err) {
      // ua: Обробка конфлікту унікальності при паралельному додаванні
      if (err.code === 'P2002') {
        throw new AppError('User is already a member of this workspace', 400);
      }

      throw err;
    }
  }

  // ua: Оновлення ролі учасника
  async updateMemberRole(workspaceId, userId, newRole, actorId) {
    // ua: Додаткова сервісна перевірка допустимої ролі
    this.assertAssignableRole(newRole);

    const { workspace, actorRole } = await this.assertCanManageMembers(
      workspaceId,
      actorId,
    );

    if (userId === actorId) {
      throw new AppError('You cannot change your own workspace role', 400);
    }

    const targetMembership = await prisma.userWorkspace.findUnique({
      where: {
        userId_workspaceId: {
          userId,
          workspaceId,
        },
      },
    });

    if (!targetMembership) {
      throw new AppError('Member not found in this workspace', 404);
    }

    // ua: Owner не можна змінювати через звичайне керування учасниками
    if (userId === workspace.ownerId || targetMembership.role === 'Owner') {
      throw new AppError('Cannot change the Owner role', 403);
    }

    // ua: Admin не може змінювати роль інших Admin
    if (actorRole === 'Admin' && targetMembership.role === 'Admin') {
      throw new AppError('Admins cannot manage other Admins', 403);
    }

    // ua: Admin може призначати Admin під час додавання нового учасника,
    // але не може підвищувати наявного учасника до Admin
    if (actorRole === 'Admin' && newRole === 'Admin') {
      throw new AppError(
        'Only the Owner can promote an existing member to Admin',
        403,
      );
    }

    try {
      const updatedMembership = await prisma.userWorkspace.update({
        where: {
          userId_workspaceId: {
            userId,
            workspaceId,
          },
        },
        data: { role: newRole },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          workspace: {
            select: { name: true },
          },
        },
      });

      // ua: Сповіщення про зміну ролі
      try {
        await notificationService.createNotification(userId, {
          title: 'Role Updated',
          message: `Your role in workspace "${workspace.name}" has been changed to ${newRole}`,
          type: 'ROLE_CHANGE',
        });
      } catch (err) {
        logger.error(
          `[Notification Error]: Failed to send role update notification to user ${userId}`,
          {
            error: err.message,
            workspaceId,
          },
        );
      }

      return updatedMembership;
    } catch (err) {
      if (err.code === 'P2025') {
        throw new AppError('Member not found in this workspace', 404);
      }

      throw err;
    }
  }

  // ua: Видалення іншого учасника Owner або Admin
  async removeMember(workspaceId, userId, actorId) {
    const { workspace, actorRole } = await this.assertCanManageMembers(
      workspaceId,
      actorId,
    );

    if (userId === actorId) {
      throw new AppError(
        'Use the leave workspace action to remove yourself',
        400,
      );
    }

    const targetMembership = await prisma.userWorkspace.findUnique({
      where: {
        userId_workspaceId: {
          userId,
          workspaceId,
        },
      },
    });

    if (!targetMembership) {
      throw new AppError('Member not found in this workspace', 404);
    }

    // ua: Заборона видалення Owner
    if (userId === workspace.ownerId || targetMembership.role === 'Owner') {
      throw new AppError('Cannot remove the Owner of the workspace', 403);
    }

    // ua: Admin не може видаляти інших Admin
    if (actorRole === 'Admin' && targetMembership.role === 'Admin') {
      throw new AppError('Admins cannot remove other Admins', 403);
    }

    try {
      await prisma.userWorkspace.delete({
        where: {
          userId_workspaceId: {
            userId,
            workspaceId,
          },
        },
      });
    } catch (err) {
      if (err.code === 'P2025') {
        throw new AppError('Member not found in this workspace', 404);
      }

      throw err;
    }
  }

  // ua: Самостійний вихід користувача з workspace
  async leaveWorkspace(workspaceId, actorId) {
    const { workspace, actorRole } = await this.getActorContext(
      workspaceId,
      actorId,
    );

    // ua: Owner повинен передати власність перед виходом
    if (actorRole === 'Owner' || workspace.ownerId === actorId) {
      throw new AppError(
        'Workspace Owner cannot leave before transferring ownership',
        400,
      );
    }

    try {
      await prisma.userWorkspace.delete({
        where: {
          userId_workspaceId: {
            userId: actorId,
            workspaceId,
          },
        },
      });
    } catch (err) {
      if (err.code === 'P2025') {
        throw new AppError('Membership not found', 404);
      }

      throw err;
    }
  }
}

module.exports = new MemberService();

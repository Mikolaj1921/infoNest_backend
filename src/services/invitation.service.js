// ua: Сервіс для управління запрошеннями до workspace

const crypto = require('crypto');

const prisma = require('../config/db');
const config = require('../config');
const AppError = require('../utils/appError');
const logger = require('../utils/logger');

const memberService = require('./member.service');
const emailService = require('./email.service');
const notificationService = require('./notification.service');

const INVITABLE_ROLES = ['Admin', 'Editor', 'Viewer', 'Guest'];

class InvitationService {
  // ua: Перевірка ролі, яку можна призначити новому учаснику
  assertInvitableRole(role) {
    if (!INVITABLE_ROLES.includes(role)) {
      throw new AppError('Invalid or non-assignable workspace role', 400);
    }
  }

  // ua: Нормалізація email для порівняння та збереження
  normalizeEmail(email) {
    return email.trim().toLowerCase();
  }

  // ua: Формування посилання на сторінку запрошення
  getInvitationUrl(token) {
    return `${config.CLIENT_URL.replace(/\/$/, '')}/invitations/${token}`;
  }

  // ua: Перевірка строку дії та оновлення статусу простроченого запрошення
  async expireInvitationIfNeeded(invitation) {
    if (
      invitation.status === 'PENDING' &&
      new Date(invitation.expiresAt).getTime() <= Date.now()
    ) {
      await prisma.workspaceInvitation.updateMany({
        where: {
          id: invitation.id,
          status: 'PENDING',
        },
        data: {
          status: 'EXPIRED',
        },
      });

      return {
        ...invitation,
        status: 'EXPIRED',
      };
    }

    return invitation;
  }

  // ua: Створення нового запрошення
  async createInvitation(workspaceId, email, role, actorId) {
    this.assertInvitableRole(role);

    const { workspace } = await memberService.assertCanManageMembers(
      workspaceId,
      actorId,
    );

    const normalizedEmail = this.normalizeEmail(email);

    // ua: Перевірка, чи користувач уже є учасником workspace
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, name: true, email: true },
    });

    if (existingUser) {
      const existingMembership = await prisma.userWorkspace.findUnique({
        where: {
          userId_workspaceId: {
            userId: existingUser.id,
            workspaceId,
          },
        },
      });

      if (existingMembership) {
        throw new AppError('User is already a member of this workspace', 409);
      }
    }

    // ua: Перевірка активного запрошення для цього email
    const existingInvitations = await prisma.workspaceInvitation.findMany({
      where: {
        workspaceId,
        email: normalizedEmail,
        status: 'PENDING',
      },
      orderBy: { createdAt: 'desc' },
    });

    for (const invitation of existingInvitations) {
      const currentInvitation = await this.expireInvitationIfNeeded(invitation);

      if (currentInvitation.status === 'PENDING') {
        throw new AppError(
          'A pending invitation already exists for this email',
          409,
        );
      }
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(
      Date.now() + config.INVITATION_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
    );

    const invitation = await prisma.workspaceInvitation.create({
      data: {
        workspaceId,
        email: normalizedEmail,
        role,
        token,
        invitedById: actorId,
        expiresAt,
      },
      include: {
        invitedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    const invitationUrl = this.getInvitationUrl(token);

    // ua: Надсилання email не повинно видаляти створене запрошення
    const emailSent = await emailService.sendWorkspaceInvitation({
      email: normalizedEmail,
      inviterName: invitation.invitedBy.name,
      workspaceName: workspace.name,
      role,
      invitationUrl,
      expiresAt,
    });

    // ua: Внутрішнє сповіщення створюється лише для зареєстрованого користувача
    if (existingUser) {
      try {
        await notificationService.createNotification(existingUser.id, {
          title: 'Workspace Invitation',
          message: `${invitation.invitedBy.name} invited you to join "${workspace.name}" as ${role}.`,
          type: 'INVITE',
        });
      } catch (error) {
        logger.error(
          '[Notification Error]: Failed to create workspace invitation notification',
          {
            userId: existingUser.id,
            workspaceId,
            error: error.message,
          },
        );
      }
    }

    return {
      id: invitation.id,
      workspaceId: invitation.workspaceId,
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      createdAt: invitation.createdAt,
      invitationUrl,
      emailSent,
    };
  }

  // ua: Отримання списку активних запрошень workspace
  async getWorkspaceInvitations(workspaceId, actorId) {
    await memberService.assertCanManageMembers(workspaceId, actorId);

    const invitations = await prisma.workspaceInvitation.findMany({
      where: {
        workspaceId,
        status: 'PENDING',
      },
      include: {
        invitedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    const result = [];

    for (const invitation of invitations) {
      const currentInvitation = await this.expireInvitationIfNeeded(invitation);

      if (currentInvitation.status === 'PENDING') {
        result.push({
          id: currentInvitation.id,
          workspaceId: currentInvitation.workspaceId,
          email: currentInvitation.email,
          role: currentInvitation.role,
          status: currentInvitation.status,
          expiresAt: currentInvitation.expiresAt,
          createdAt: currentInvitation.createdAt,
          invitedBy: currentInvitation.invitedBy,
        });
      }
    }

    return result;
  }

  // ua: Скасування запрошення Owner або Admin
  async cancelInvitation(workspaceId, invitationId, actorId) {
    await memberService.assertCanManageMembers(workspaceId, actorId);

    const invitation = await prisma.workspaceInvitation.findFirst({
      where: {
        id: invitationId,
        workspaceId,
      },
    });

    if (!invitation) {
      throw new AppError('Invitation not found', 404);
    }

    const currentInvitation = await this.expireInvitationIfNeeded(invitation);

    if (currentInvitation.status !== 'PENDING') {
      throw new AppError('Only pending invitations can be cancelled', 409);
    }

    const result = await prisma.workspaceInvitation.updateMany({
      where: {
        id: invitationId,
        workspaceId,
        status: 'PENDING',
      },
      data: {
        status: 'CANCELLED',
      },
    });

    if (result.count !== 1) {
      throw new AppError('Invitation is no longer pending', 409);
    }

    return {
      id: invitationId,
      status: 'CANCELLED',
    };
  }

  // ua: Публічне отримання інформації про запрошення за токеном
  async getInvitationByToken(token) {
    const invitation = await prisma.workspaceInvitation.findUnique({
      where: { token },
      include: {
        workspace: {
          select: {
            id: true,
            name: true,
          },
        },
        invitedBy: {
          select: {
            name: true,
          },
        },
      },
    });

    if (!invitation) {
      throw new AppError('Invitation not found or invalid token', 404);
    }

    const currentInvitation = await this.expireInvitationIfNeeded(invitation);

    return {
      id: currentInvitation.id,
      email: currentInvitation.email,
      role: currentInvitation.role,
      status: currentInvitation.status,
      expiresAt: currentInvitation.expiresAt,
      workspace: currentInvitation.workspace,
      invitedBy: currentInvitation.invitedBy,
    };
  }

  // ua: Перевірка власника запрошення за email авторизованого користувача
  assertInvitationEmail(invitation, userEmail) {
    if (
      this.normalizeEmail(invitation.email) !== this.normalizeEmail(userEmail)
    ) {
      throw new AppError(
        'This invitation belongs to a different email address',
        403,
      );
    }
  }

  // ua: Перевірка можливості прийняти або відхилити запрошення
  async getPendingInvitation(token, userEmail) {
    const invitation = await prisma.workspaceInvitation.findUnique({
      where: { token },
      include: {
        workspace: {
          select: {
            id: true,
            name: true,
          },
        },
        invitedBy: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!invitation) {
      throw new AppError('Invitation not found or invalid token', 404);
    }

    this.assertInvitationEmail(invitation, userEmail);

    const currentInvitation = await this.expireInvitationIfNeeded(invitation);

    if (currentInvitation.status === 'EXPIRED') {
      throw new AppError('This invitation has expired', 410);
    }

    if (currentInvitation.status !== 'PENDING') {
      throw new AppError('This invitation is no longer active', 409);
    }

    return currentInvitation;
  }

  // ua: Прийняття запрошення та створення membership в одній транзакції
  async acceptInvitation(token, user) {
    const invitation = await this.getPendingInvitation(token, user.email);

    let membership;

    try {
      membership = await prisma.$transaction(async (transaction) => {
        const existingMembership = await transaction.userWorkspace.findUnique({
          where: {
            userId_workspaceId: {
              userId: user.id,
              workspaceId: invitation.workspaceId,
            },
          },
        });

        if (existingMembership) {
          throw new AppError('You are already a member of this workspace', 409);
        }

        // ua: Умовне оновлення захищає від повторного прийняття токена
        const updateResult = await transaction.workspaceInvitation.updateMany({
          where: {
            id: invitation.id,
            status: 'PENDING',
            expiresAt: {
              gt: new Date(),
            },
          },
          data: {
            status: 'ACCEPTED',
          },
        });

        if (updateResult.count !== 1) {
          throw new AppError('Invitation is no longer available', 409);
        }

        return transaction.userWorkspace.create({
          data: {
            userId: user.id,
            workspaceId: invitation.workspaceId,
            role: invitation.role,
          },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
            workspace: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        });
      });
    } catch (error) {
      if (error.code === 'P2002') {
        throw new AppError('You are already a member of this workspace', 409);
      }

      throw error;
    }

    // ua: Сповіщення запрошувачу після успішного прийняття
    try {
      await notificationService.createNotification(invitation.invitedBy.id, {
        title: 'Workspace Invitation Accepted',
        message: `${user.name} accepted the invitation to "${invitation.workspace.name}".`,
        type: 'INVITE',
      });
    } catch (error) {
      logger.error('[Notification Error]: Failed to notify invitation sender', {
        invitationId: invitation.id,
        error: error.message,
      });
    }

    return membership;
  }

  // ua: Відхилення запрошення
  async declineInvitation(token, user) {
    const invitation = await this.getPendingInvitation(token, user.email);

    const result = await prisma.workspaceInvitation.updateMany({
      where: {
        id: invitation.id,
        status: 'PENDING',
        expiresAt: {
          gt: new Date(),
        },
      },
      data: {
        status: 'DECLINED',
      },
    });

    if (result.count !== 1) {
      throw new AppError('Invitation is no longer available', 409);
    }

    // ua: Сповіщення запрошувачу про відмову
    try {
      await notificationService.createNotification(invitation.invitedBy.id, {
        title: 'Workspace Invitation Declined',
        message: `${user.name} declined the invitation to "${invitation.workspace.name}".`,
        type: 'INVITE',
      });
    } catch (error) {
      logger.error('[Notification Error]: Failed to notify invitation sender', {
        invitationId: invitation.id,
        error: error.message,
      });
    }

    return {
      id: invitation.id,
      status: 'DECLINED',
    };
  }
}

module.exports = new InvitationService();

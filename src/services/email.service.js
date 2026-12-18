// email service
// ua: сервіс для надсилання електронних листів - мейл з запрошенням до workspace

const nodemailer = require('nodemailer');
const config = require('../config');
const logger = require('../utils/logger');

class EmailService {
  constructor() {
    this.transporter = nodemailer.createTransport({
      host: config.EMAIL_HOST,
      port: config.EMAIL_PORT,
      secure: config.EMAIL_PORT === 465,
      auth: {
        user: config.EMAIL_USER,
        pass: config.EMAIL_PASS,
      },
    });
  }

  // ua: Надсилання запрошення до workspace
  async sendWorkspaceInvitation({
    email,
    inviterName,
    workspaceName,
    role,
    invitationUrl,
    expiresAt,
  }) {
    const formattedExpiry = new Date(expiresAt).toLocaleString('en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'UTC',
    });

    const subject = `Invitation to join ${workspaceName} on infoNest`;

    const text = [
      `Hello,`,
      '',
      `${inviterName} has invited you to join the workspace "${workspaceName}" on infoNest.`,
      `Assigned role: ${role}.`,
      '',
      `Accept or decline the invitation using this link:`,
      invitationUrl,
      '',
      `This invitation expires on ${formattedExpiry} (UTC).`,
      '',
      `If you were not expecting this invitation, you can ignore this email.`,
    ].join('\n');

    const html = `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #222;">
        <h2>You're invited to infoNest</h2>
        <p>
          <strong>${this.escapeHtml(inviterName)}</strong>
          has invited you to join the workspace
          <strong>${this.escapeHtml(workspaceName)}</strong>.
        </p>
        <p>Assigned role: <strong>${this.escapeHtml(role)}</strong></p>
        <p>
          <a
            href="${this.escapeHtml(invitationUrl)}"
            style="display:inline-block;padding:12px 20px;background:#2563eb;color:#fff;text-decoration:none;border-radius:6px;"
          >
            View invitation
          </a>
        </p>
        <p>
          This invitation expires on
          <strong>${this.escapeHtml(formattedExpiry)} UTC</strong>.
        </p>
        <p>If you were not expecting this invitation, you can ignore this email.</p>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from: config.EMAIL_FROM,
        to: email,
        subject,
        text,
        html,
      });

      return true;
    } catch (error) {
      logger.error('[Email Error]: Failed to send workspace invitation', {
        email,
        error: error.message,
      });

      return false;
    }
  }

  // ua: Екранування значень перед вставленням у HTML листа
  escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => {
      const entities = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      };

      return entities[character];
    });
  }
}

module.exports = new EmailService();

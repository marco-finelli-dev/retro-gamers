import { Resend } from 'resend';
import { escapeEmailHtml, renderRetroGamersEmail } from '../email-template';
import { supabaseAdmin } from './server';

type NewReaderRegistrationPayload = {
  userId: string;
  email?: string | null;
  username: string;
  displayName: string;
  createdAt?: string | null;
};

const resend = import.meta.env.RESEND_API_KEY
  ? new Resend(import.meta.env.RESEND_API_KEY)
  : null;

const fallbackNotifyEmail = String(import.meta.env.COMMENTS_NOTIFY_EMAIL || '').trim();
const fromEmail = String(import.meta.env.COMMENTS_FROM_EMAIL || 'Retro-Gamers <noreply@retro-gamers.it>');
const siteUrl = String(import.meta.env.PUBLIC_SITE_URL || 'https://www.retro-gamers.it').replace(/\/$/, '');

const formatDate = (value?: string | null) => {
  if (!value) return new Date().toLocaleString('it-IT');

  return new Intl.DateTimeFormat('it-IT', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
};

export async function getAdminNotificationRecipients() {
  const recipients = new Set<string>();

  const { data: profiles, error } = await supabaseAdmin
    .from('profiles')
    .select('user_id')
    .eq('role', 'admin')
    .eq('status', 'active');

  if (error) {
    console.error('Admin recipient lookup failed:', error);
  }

  for (const profile of profiles ?? []) {
    const userId = String(profile.user_id || '');
    if (!userId) continue;

    const { data, error: userError } = await supabaseAdmin.auth.admin.getUserById(userId);

    if (userError) {
      console.error('Admin auth user lookup failed:', userError);
      continue;
    }

    const email = data.user?.email?.trim().toLowerCase();

    if (email) {
      recipients.add(email);
    }
  }

  if (recipients.size === 0 && fallbackNotifyEmail) {
    fallbackNotifyEmail
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean)
      .forEach((email) => recipients.add(email));
  }

  return [...recipients];
}

export async function sendNewReaderRegistrationAdminEmail({
  userId,
  email,
  username,
  displayName,
  createdAt,
}: NewReaderRegistrationPayload) {
  // Recheck authoritative confirmation even if another server caller is added.
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (error || !data.user?.email_confirmed_at) return false;

  const recipients = await getAdminNotificationRecipients();

  if (recipients.length === 0) {
    console.warn('New reader registration email skipped: no admin recipients found.');
    return false;
  }

  if (!resend) {
    console.warn('New reader registration email skipped: RESEND_API_KEY not configured.');
    return false;
  }

  const adminUsersUrl = `${siteUrl}/admin/users/`;
  const subject = 'Nuovo utente registrato su Retro-Gamers.it';
  const html = renderRetroGamersEmail({
    title: 'Nuovo utente registrato',
    intro: 'Un nuovo lettore ha confermato la propria email ed effettuato l’accesso a Retro-Gamers.it.',
    bodyHtml: `
      <table role="presentation" cellspacing="0" cellpadding="0" style="width:100%; table-layout:fixed; border-collapse:collapse; margin:0;">
        <tr>
          <td class="rg-email-muted rg-email-data-label" style="padding:8px 0; vertical-align:top; color:#506276; width:30%;">Email</td>
          <td class="rg-email-value" style="padding:8px 0; vertical-align:top; overflow-wrap:anywhere; word-break:break-word; color:#092547;"><strong style="color:inherit;">${escapeEmailHtml(email || 'Non disponibile')}</strong></td>
        </tr>
        <tr>
          <td class="rg-email-muted rg-email-data-label" style="padding:8px 0; vertical-align:top; color:#506276;">Username</td>
          <td class="rg-email-value" style="padding:8px 0; vertical-align:top; overflow-wrap:anywhere; word-break:break-word; color:#092547;"><strong style="color:inherit;">${escapeEmailHtml(username)}</strong></td>
        </tr>
        <tr>
          <td class="rg-email-muted rg-email-data-label" style="padding:8px 0; vertical-align:top; color:#506276;">Display name</td>
          <td class="rg-email-value" style="padding:8px 0; vertical-align:top; overflow-wrap:anywhere; word-break:break-word; color:#092547;"><strong style="color:inherit;">${escapeEmailHtml(displayName)}</strong></td>
        </tr>
        <tr>
          <td class="rg-email-muted rg-email-data-label" style="padding:8px 0; vertical-align:top; color:#506276;">Data registrazione</td>
          <td class="rg-email-value" style="padding:8px 0; vertical-align:top; overflow-wrap:anywhere; word-break:break-word; color:#092547;"><strong style="color:inherit;">${escapeEmailHtml(formatDate(createdAt))}</strong></td>
        </tr>
      </table>
      <p class="rg-email-muted" style="margin:18px 0 0 0; color:#506276;">
        Puoi gestire ruolo e stato dal pannello utenti.
      </p>
    `,
    ctaLabel: 'Apri gestione utenti',
    ctaUrl: adminUsersUrl,
    language: 'it',
    previewText: 'Nuovo utente registrato su Retro-Gamers.it.',
  });

  try {
    const result = await resend.emails.send({
      from: fromEmail,
      to: recipients,
      subject,
      html,
    }, { idempotencyKey: `confirmed-registration/${userId}` });

    return !result.error;
  } catch (error) {
    console.error('New reader registration email failed.');
    return false;
  }
}

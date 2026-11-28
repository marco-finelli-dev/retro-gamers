import { supabaseAdmin } from './server';
import { sendNewReaderRegistrationAdminEmail } from './account-emails';

const enabled = import.meta.env.AUTH_REGISTRATION_NOTIFICATIONS_ENABLED === 'true';

// Only new registrations enter this ledger; existing users are never backfilled.
export async function queueRegistrationNotification(userId: string) {
  if (!enabled) return;
  try {
    const { error } = await supabaseAdmin.from('auth_registration_notifications').upsert(
      { user_id: userId }, { onConflict: 'user_id', ignoreDuplicates: true },
    );
    if (error) console.error('Registration notification queue unavailable.', { code: error.code });
  } catch { console.error('Registration notification queue unavailable.'); }
}

// Called only after a successful password login or OAuth callback. No public
// mail endpoint, no metadata/client claim of verification, no recipient input.
export async function notifyConfirmedRegistration(userId: string) {
  if (!enabled) return;
  try {
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (error || !data.user?.email_confirmed_at) return;
    const user = data.user;
    const { data: profile, error: profileError } = await supabaseAdmin.from('profiles')
      .select('username, display_name, status').eq('user_id', user.id).maybeSingle();
    if (profileError || !profile || profile.status !== 'active') return;

    // Atomic compare-and-set: only one concurrent login may claim the row.
    // Never reset a claimed row automatically: delivery could have succeeded
    // even if the process died before recording the receipt.
    const { data: claimed, error: claimError } = await supabaseAdmin.from('auth_registration_notifications')
      .update({ state: 'sending', claimed_at: new Date().toISOString() })
      .eq('user_id', user.id).eq('state', 'pending').select('user_id').maybeSingle();
    if (claimError || !claimed) return;
    const sent = await sendNewReaderRegistrationAdminEmail({
      userId: user.id, email: user.email, username: profile.username,
      displayName: profile.display_name, createdAt: user.created_at,
    });
    const { error: receiptError } = await supabaseAdmin.from('auth_registration_notifications')
      .update({ state: sent ? 'sent' : 'failed', completed_at: new Date().toISOString() })
      .eq('user_id', user.id).eq('state', 'sending');
    if (receiptError) console.error('Registration notification receipt unavailable.', { code: receiptError.code });
  } catch { console.error('Confirmed registration notification unavailable.'); }
}

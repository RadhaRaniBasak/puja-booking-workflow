import crypto from 'node:crypto';

type SendResult =
  | { status: 'SENT'; providerMessageId: string }
  | { status: 'FAILED'; error: string };

interface SendOptions {
  simulateFailure?: boolean;
}

export async function send(
  to: string,
  text: string,
  options?: SendOptions,
): Promise<SendResult> {
  if (!to.trim() || !text.trim()) {
    return { status: 'FAILED', error: 'Recipient and message text are required' };
  }

  if (options?.simulateFailure) {
    return { status: 'FAILED', error: 'Simulated WhatsApp provider timeout (503)' };
  }

  const suffix = crypto.randomBytes(4).toString('hex');
  return {
    status: 'SENT',
    providerMessageId: `mock_wamid_${suffix}`,
  };
}

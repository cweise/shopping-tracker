import { signState } from '../../../server/crypto';
import { requireUser } from '../../../server/firebase';
import { body, handler } from '../../../server/http';
import { authUrl } from '../../../server/mail/gmail';

// POST /api/auth/google/start → { url } – die App leitet dorthin weiter (Google-Freigabe).
export default handler(['POST'], async (req) => {
  const uid = await requireUser(req);
  const { loginHint, returnTo } = body<{ loginHint?: string; returnTo?: string }>(req);
  const state = signState({ uid, returnTo: returnTo ?? null });
  return { url: authUrl(state, loginHint) };
});

import { z } from 'zod';
import { sealUrlToken } from '@/lib/url-hash';
import { errorResponse, json, readBody, sameOrigin } from '@/server/http';

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const d = z
      .object({
        email: z.string().trim().email(),
        next: z.enum(['/', '/setup-gym', '/personal']).optional(),
      })
      .parse(await readBody(request));
    const ref = sealUrlToken('verify-account', JSON.stringify(d));
    return json({ url: `/verify-account?ref=${encodeURIComponent(ref)}` });
  } catch (error) {
    return errorResponse(error);
  }
}

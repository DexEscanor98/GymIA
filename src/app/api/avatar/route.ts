import { headers } from 'next/headers';
import sharp from 'sharp';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { AppError, ensure } from '@/lib/domain';
import { openUrlToken, sealUrlToken } from '@/lib/url-hash';
import { errorResponse, json, sameOrigin } from '@/server/http';

export const runtime = 'nodejs';
const MAX_AVATAR_INPUT = 5 * 1024 * 1024;
const MAX_AVATAR_STORED = 256 * 1024;

export async function GET(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    ensure(session, 'Inicia sesión para ver esta imagen.', 401);

    const ref = new URL(request.url).searchParams.get('ref');
    let targetUserId = session.user.id;
    if (ref) {
      const opened = openUrlToken('avatar', ref);
      ensure(opened, 'Enlace de foto inválido.', 400);
      targetUserId = opened;
    }

    if (targetUserId !== session.user.id) {
      // Allow gym staff (OWNER/RECEPTION/TRAINER) to view avatars of members linked to their gym
      const staffTenants = await db.access.findMany({
        where: {
          userId: session.user.id,
          active: true,
          role: { in: ['OWNER', 'RECEPTION', 'TRAINER'] },
        },
        select: { tenantId: true },
      });
      const sharedMember = staffTenants.length
        ? await db.member.findFirst({
            where: {
              tenantId: { in: staffTenants.map((t) => t.tenantId) },
              userId: targetUserId,
            },
            select: { id: true },
          })
        : null;
      ensure(sharedMember, 'No tienes permiso para ver esta foto.', 403);
    }

    const avatar = await db.userAvatar.findUnique({ where: { userId: targetUserId } });
    ensure(avatar, 'Sin foto de perfil.', 404);
    return new Response(new Uint8Array(avatar.data), {
      headers: {
        'Content-Type': 'image/webp',
        'Content-Length': String(avatar.data.length),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    sameOrigin(request, { allowNonJson: true });
    const session = await auth.api.getSession({ headers: await headers() });
    ensure(session, 'Inicia sesión para continuar.', 401);

    const contentType = request.headers.get('content-type') || '';
    ensure(
      ['image/jpeg', 'image/png', 'image/webp'].includes(contentType),
      'Usa una foto en formato JPG, PNG o WebP.',
      415,
    );

    const reader = request.body?.getReader();
    ensure(reader, 'Selecciona una imagen.');
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_AVATAR_INPUT) {
          await reader.cancel();
          throw new AppError('La foto debe pesar máximo 5 MB.', 413);
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }

    const input = Buffer.concat(chunks);
    ensure(input.length > 0, 'Archivo vacío.');

    let output: Buffer;
    try {
      const pipeline = sharp(input, { limitInputPixels: 25_000_000, failOn: 'warning' });
      const meta = await pipeline.metadata();
      ensure(['jpeg', 'png', 'webp'].includes(meta.format || ''), 'Formato de imagen no válido.');
      output = await pipeline
        .rotate()
        .resize(360, 360, { fit: 'cover', position: 'attention' })
        .webp({ quality: 86, effort: 5 })
        .toBuffer();
      ensure(output.length <= MAX_AVATAR_STORED, 'La foto pesa demasiado tras optimizarla.', 413);
    } catch (e) {
      if (e instanceof AppError) throw e;
      throw new AppError('No se pudo leer la foto. Prueba con otra imagen JPG, PNG o WebP.');
    }

    const saved = await db.userAvatar.upsert({
      where: { userId: session.user.id },
      create: { userId: session.user.id, data: new Uint8Array(output) },
      update: { data: new Uint8Array(output) },
    });
    const imageUrl = `/api/avatar?ref=${encodeURIComponent(sealUrlToken('avatar', session.user.id))}&v=${saved.updatedAt.getTime()}`;
    await db.user.update({
      where: { id: session.user.id },
      data: { image: imageUrl },
    });

    return json({ imageUrl, message: 'Foto de perfil guardada.' });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request) {
  try {
    sameOrigin(request);
    const session = await auth.api.getSession({ headers: await headers() });
    ensure(session, 'Inicia sesión para continuar.', 401);
    await db.userAvatar.deleteMany({ where: { userId: session.user.id } });
    await db.user.update({ where: { id: session.user.id }, data: { image: null } });
    return json({ imageUrl: null, message: 'Foto de perfil eliminada.' });
  } catch (error) {
    return errorResponse(error);
  }
}

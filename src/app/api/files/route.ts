import { type NextRequest, NextResponse } from 'next/server';
import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';

const MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.srt': 'text/plain',
};

export async function GET(req: NextRequest) {
  const path = req.nextUrl.searchParams.get('path');
  if (!path) {
    return NextResponse.json({ error: 'Missing path' }, { status: 400 });
  }

  // Security: only serve from data directory
  const dataDir = resolve(process.cwd(), 'data');
  const resolved = resolve(path);
  if (!resolved.startsWith(dataDir)) {
    return NextResponse.json({ error: 'Access denied' }, { status: 403 });
  }

  try {
    const fileStat = await stat(resolved);
    const buffer = await readFile(resolved);
    const ext = resolved.substring(resolved.lastIndexOf('.'));
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(fileStat.size),
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch {
    return NextResponse.json({ error: 'File not found' }, { status: 404 });
  }
}

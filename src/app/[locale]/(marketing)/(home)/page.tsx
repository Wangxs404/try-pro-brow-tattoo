import { constructMetadata } from '@/lib/metadata';
import type { Metadata } from 'next';
import BrowTool from '@/components/brow-tool';

export async function generateMetadata(): Promise<Metadata> {
  return constructMetadata({
    title: 'Try Pro | AI brow Tattoo',
    description: 'Virtually try an eyebrow tattoo before doing it for real.',
  });
}

export default function HomePage() {
  return <BrowTool />;
}

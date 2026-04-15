import { Routes } from '@/routes';
import { redirect } from 'next/navigation';

export default function SecurityPage() {
  redirect(Routes.SettingsProfile);
}

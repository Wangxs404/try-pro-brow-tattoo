import { SignIn } from '@clerk/nextjs';
import { AuthCard } from '@/components/auth/auth-card';
import { LocaleLink } from '@/i18n/navigation';
import { constructMetadata } from '@/lib/metadata';
import { getPathWithLocale } from '@/lib/urls';
import { DEFAULT_LOGIN_REDIRECT, Routes } from '@/routes';
import type { Metadata } from 'next';
import type { Locale } from 'next-intl';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata | undefined> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Metadata' });
  const pt = await getTranslations({ locale, namespace: 'AuthPage.login' });

  return constructMetadata({
    title: pt('title') + ' | ' + t('title'),
    description: t('description'),
    locale,
    pathname: '/auth/login',
  });
}

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const { locale } = await params;
  const { callbackUrl } = await searchParams;
  const t = await getTranslations('AuthPage.common');
  const fallbackRedirectUrl =
    callbackUrl || getPathWithLocale(DEFAULT_LOGIN_REDIRECT, locale);
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

  return (
    <div className="flex flex-col gap-4">
      {publishableKey ? (
        <SignIn
          routing="hash"
          signUpUrl={getPathWithLocale(Routes.Register, locale)}
          forceRedirectUrl={fallbackRedirectUrl}
          fallbackRedirectUrl={fallbackRedirectUrl}
        />
      ) : (
        <AuthCard
          headerLabel="Clerk is not configured"
          bottomButtonHref={Routes.Root}
          bottomButtonLabel="Back to home"
          className="border-none"
        >
          <p className="text-sm text-muted-foreground">
            Set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` in
            the root `.env` before using auth pages.
          </p>
        </AuthCard>
      )}
      <div className="text-balance text-center text-xs text-muted-foreground">
        {t('byClickingContinue')}
        <LocaleLink
          href={Routes.TermsOfService}
          className="underline underline-offset-4 hover:text-primary"
        >
          {t('termsOfService')}
        </LocaleLink>{' '}
        {t('and')}{' '}
        <LocaleLink
          href={Routes.PrivacyPolicy}
          className="underline underline-offset-4 hover:text-primary"
        >
          {t('privacyPolicy')}
        </LocaleLink>
      </div>
    </div>
  );
}

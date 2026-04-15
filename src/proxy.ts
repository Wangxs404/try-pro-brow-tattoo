import { clerkMiddleware } from '@clerk/nextjs/server';
import { isMarkdownPreferred } from 'fumadocs-core/negotiation';
import createMiddleware from 'next-intl/middleware';
import { type NextRequest, NextResponse } from 'next/server';
import {
  DEFAULT_LOCALE,
  LOCALES,
  LOCALE_COOKIE_NAME,
  routing,
} from './i18n/routing';
import {
  DEFAULT_LOGIN_REDIRECT,
  protectedRoutes,
  routesNotAllowedByLoggedInUsers,
} from './routes';

const intlMiddleware = createMiddleware(routing);

function getPathnameWithoutLocale(pathname: string, locales: string[]): string {
  const localePattern = new RegExp(`^/(${locales.join('|')})(?=/|$)`);
  return pathname.replace(localePattern, '') || '/';
}

function getRequestedLocale(pathname: string) {
  const match = pathname.match(new RegExp(`^/(${LOCALES.join('|')})(?=/|$)`));
  return match?.[1];
}

function withLocale(pathname: string, locale?: string) {
  if (!locale || locale === DEFAULT_LOCALE) {
    return pathname;
  }

  return `/${locale}${pathname}`;
}

export default clerkMiddleware(async (auth, req: NextRequest) => {
  const { nextUrl } = req;

  if (isMarkdownPreferred(req)) {
    const localeDocsMatch = nextUrl.pathname.match(
      /^\/([^/]+)\/docs\/(.+\.mdx)$/
    );
    if (localeDocsMatch) {
      const [, locale, restPath] = localeDocsMatch;
      if (LOCALES.includes(locale)) {
        const pathWithoutMdx = restPath.replace(/\.mdx$/, '');
        return NextResponse.rewrite(
          new URL(`/${locale}/docs/llms.mdx/${pathWithoutMdx}`, nextUrl)
        );
      }
    }
  }

  if (nextUrl.pathname.startsWith('/docs/') || nextUrl.pathname === '/docs') {
    const preferredLocale = req.cookies.get(LOCALE_COOKIE_NAME)?.value;
    if (
      preferredLocale &&
      preferredLocale !== DEFAULT_LOCALE &&
      LOCALES.includes(preferredLocale)
    ) {
      return NextResponse.redirect(
        new URL(
          `/${preferredLocale}${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`,
          nextUrl
        )
      );
    }
  }

  const { userId } = await auth();
  const isLoggedIn = !!userId;
  const locale = getRequestedLocale(nextUrl.pathname);
  const pathnameWithoutLocale = getPathnameWithoutLocale(
    nextUrl.pathname,
    LOCALES
  );

  const isProtectedRoute = protectedRoutes.some((route) =>
    new RegExp(`^${route}$`).test(pathnameWithoutLocale)
  );
  const isNotAllowedRoute = routesNotAllowedByLoggedInUsers.some((route) =>
    new RegExp(`^${route}$`).test(pathnameWithoutLocale)
  );

  if (isLoggedIn && isNotAllowedRoute) {
    return NextResponse.redirect(
      new URL(withLocale(DEFAULT_LOGIN_REDIRECT, locale), nextUrl)
    );
  }

  if (!isLoggedIn && isProtectedRoute) {
    let callbackUrl = nextUrl.pathname;
    if (nextUrl.search) {
      callbackUrl += nextUrl.search;
    }

    const loginPath = withLocale('/auth/login', locale);
    return NextResponse.redirect(
      new URL(
        `${loginPath}?callbackUrl=${encodeURIComponent(callbackUrl)}`,
        nextUrl
      )
    );
  }

  if (nextUrl.pathname.startsWith('/api')) {
    return NextResponse.next();
  }

  return intlMiddleware(req);
});

export const config = {
  matcher: ['/((?!_next|_vercel|.*\\..*).*)', '/(api|trpc)(.*)'],
};

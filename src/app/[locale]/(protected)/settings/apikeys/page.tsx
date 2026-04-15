import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

/**
 * API Keys settings page
 *
 * This page allows users to manage their API keys for authentication.
 */
export default function ApiKeysPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>API keys unavailable</CardTitle>
        <CardDescription>
          This feature is currently disabled in the Clerk-based auth stack.
        </CardDescription>
      </CardHeader>
      <CardContent>
        Rebuild API keys on top of your own database or Clerk machine tokens
        later.
      </CardContent>
    </Card>
  );
}

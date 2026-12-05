// The old password page is gone: sign-in lives in the Workspace. Keep the URL working for old links and bookmarks.
import { redirect } from 'next/navigation'

export default function LoginPage() {
  redirect('/auth/login')
}

export function AdminMenu({ user }) {
  // Only admins see the admin menu.
  if (user.role !== 'admin') return null;
  return <a href="/admin">Admin</a>;
}

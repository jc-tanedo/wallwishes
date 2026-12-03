import { Dashboard } from '@/components/Dashboard';
import { DashboardLogin } from '@/components/DashboardLogin';
import { getDashboardRole, isDashboardConfigured } from '@/lib/dashboard-auth';

export default async function HomePage() {
  const role = await getDashboardRole();

  return role
    ? <Dashboard key={role} role={role} />
    : <DashboardLogin configured={isDashboardConfigured()} />;
}

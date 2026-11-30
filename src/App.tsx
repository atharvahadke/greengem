import { useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { SidebarLayout } from './components/SidebarLayout';
import { ClubProvider } from './context/ClubContext';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { DashboardPage } from './pages/DashboardPage';
import { FastingLogPage } from './pages/FastingLogPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { SettingsPage } from './pages/SettingsPage';
import { StudentsPage } from './pages/StudentsPage';
import type { NavigationSection } from './types';

function AppShell() {
  const [section, setSection] = useState<NavigationSection>('dashboard');

  return (
    <>
      <SidebarLayout
        activeSection={section}
        onNavigate={setSection}
        onQuickLog={() => setSection('log')}
      >
        {section === 'dashboard' && <DashboardPage onNavigate={setSection} />}
        {section === 'log' && (
          <FastingLogPage onGoToStudents={() => setSection('students')} />
        )}
        {section === 'students' && <StudentsPage />}
        {section === 'analytics' && <AnalyticsPage />}
        {section === 'leaderboard' && <LeaderboardPage />}
        {section === 'settings' && <SettingsPage />}
      </SidebarLayout>
      <AuthModal />
    </>
  );
}

export default function App() {
  return (
    <ClubProvider>
      <AppShell />
    </ClubProvider>
  );
}

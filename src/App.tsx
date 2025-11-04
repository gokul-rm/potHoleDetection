import React, { useState, useEffect, useCallback } from 'react';
import { UserRole } from './types';
import { Dashboard } from './components/Dashboard';
import { LoginPage } from './components/LoginPage';
import { ReportsDashboard } from './components/ReportsDashboard';
import { Spinner } from './components/ui';


// --- Main App Component ---
function App() {
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'light');
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [authorityOrg, setAuthorityOrg] = useState<string | null>(null);
  const [authorityDistrict, setAuthorityDistrict] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [view, setView] = useState<'dashboard' | 'reports'>('dashboard');

  useEffect(() => {
    setTimeout(() => {
        const storedRole = localStorage.getItem('userRole') as UserRole | null;
        if (storedRole) {
            setUserRole(storedRole);
            if (storedRole === UserRole.AUTHORITY) {
                const storedOrg = localStorage.getItem('authorityOrg');
                const storedDistrict = localStorage.getItem('authorityDistrict');
                if (storedOrg) {
                    setAuthorityOrg(storedOrg);
                }
                if (storedDistrict) {
                    setAuthorityDistrict(storedDistrict);
                }
            }
        }
        setIsLoading(false);
    }, 1000);
  }, []);

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prevTheme => (prevTheme === 'light' ? 'dark' : 'light'));
  };

  const handleLogin = (role: UserRole) => {
    setUserRole(role);
    localStorage.setItem('userRole', role);
    if (role === UserRole.AUTHORITY) {
      // Simulate a specific authority user logging in.
      // In a real app, this data would come from the backend after authentication.
      const userAuthorityOrg = 'urbanRoads';
      const userDistrict = 'Chennai';
      setAuthorityOrg(userAuthorityOrg);
      setAuthorityDistrict(userDistrict);
      localStorage.setItem('authorityOrg', userAuthorityOrg);
      localStorage.setItem('authorityDistrict', userDistrict);
    }
    setView('dashboard');
  };

  const handleLogout = useCallback(() => {
    setUserRole(null);
    setAuthorityOrg(null);
    setAuthorityDistrict(null);
    localStorage.removeItem('userRole');
    localStorage.removeItem('authorityOrg');
    localStorage.removeItem('authorityDistrict');
    setView('dashboard');
  }, []);
  
  if (isLoading) {
    return (
        <div className="flex flex-col items-center justify-center min-h-screen bg-background">
            <Spinner className="w-12 h-12" />
            <p className="mt-4 text-muted-foreground">Loading Application...</p>
        </div>
    );
  }

  if (!userRole) {
    return <LoginPage onLogin={handleLogin} />;
  }
  
  if (userRole === UserRole.AUTHORITY && view === 'reports') {
    return (
      <ReportsDashboard
        onLogout={handleLogout}
        theme={theme}
        toggleTheme={toggleTheme}
        onBack={() => setView('dashboard')}
        authorityOrg={authorityOrg!}
        authorityDistrict={authorityDistrict!}
      />
    );
  }

  return (
    <Dashboard
        userRole={userRole}
        authorityOrg={authorityOrg}
        authorityDistrict={authorityDistrict}
        onLogout={handleLogout}
        theme={theme}
        toggleTheme={toggleTheme}
        onNavigateToReports={() => setView('reports')}
    />
  );
}

export default App;
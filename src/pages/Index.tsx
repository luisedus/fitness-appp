import { useState, useEffect } from 'react';
import { getSession, onAuthStateChange, type AuthUser } from '../lib/auth';
import { LoginScreen } from '../components/LoginScreen';
import { Dashboard } from '../components/Dashboard';
import { AdminDashboard } from '../components/AdminDashboard';
import { ToastContainer, useToasts } from '../components/ToastSystem';
import { SocialLinks } from '../components/SocialLinks';

const Index = () => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const { toasts, addToast, removeToast } = useToasts();

  useEffect(() => {
    const { data: { subscription } } = onAuthStateChange((authUser) => {
      setUser(authUser);
      setLoading(false);
      // If a next URL is present (e.g. OAuth consent flow), navigate there after sign-in.
      if (authUser) {
        const params = new URLSearchParams(window.location.search);
        const next = params.get("next");
        if (next && next.startsWith("/") && !next.startsWith("//")) {
          window.location.replace(next);
        }
      }
    });

    getSession()
      .then((session) => setUser(session))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));

    // Red de seguridad: si algo tarda demasiado, se muestra el login en vez de quedarse cargando.
    const timeout = setTimeout(() => setLoading(false), 6000);

    return () => {
      clearTimeout(timeout);
      subscription.unsubscribe();
    };
  }, []);

  const handleLogin = async () => {
    const session = await getSession();
    setUser(session);
  };

  const handleLogout = () => {
    setUser(null);
  };

  if (loading) {
    return (
      <div style={{
        minHeight: '100vh',
        background: 'hsl(var(--carbon))',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{
            fontFamily: "'Bebas Neue', sans-serif",
            fontSize: '2rem',
            letterSpacing: '0.08em',
            marginBottom: '1rem',
          }}>
            <span style={{ color: 'hsl(var(--foreground))' }}>GYMBRO</span>
            <span style={{ color: 'hsl(var(--neon))' }}>'S</span>
          </div>
          <div style={{ color: 'hsl(var(--smoke))', fontSize: '0.9rem' }}>Cargando...</div>
        </div>
      </div>
    );
  }

  return (
    <>
      {user ? (
        user.isAdminMaster ? (
          <AdminDashboard user={user} onLogout={handleLogout} addToast={addToast} />
        ) : (
          <Dashboard user={user} onLogout={handleLogout} addToast={addToast} />
        )
      ) : (
        <LoginScreen onLogin={handleLogin} addToast={addToast} />
      )}
      <SocialLinks />
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </>
  );
};

export default Index;

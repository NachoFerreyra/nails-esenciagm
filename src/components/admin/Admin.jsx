import { useEffect, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import studioLogo from "@/assets/logo/logo.jpg";
import { isPortfolioAdmin } from "@/services/adminPortfolio";
import { supabase } from "@/services/supabase";
import PortfolioEditor from "./PortfolioEditor";
import styles from "./Admin.module.scss";

function AccessCard({ title, children }) {
  return (
    <section className={styles.access} aria-labelledby="admin-title">
      <img src={studioLogo} alt="Nails EsenciaGM" width="64" height="64" />
      <h1 id="admin-title">{title}</h1>
      {children}
      <Link to="/">Volver a la galería</Link>
    </section>
  );
}

function Login() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signIn(event) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: fields.get("email").trim(),
        password: fields.get("password"),
      });
      if (authError) {
        setError(authError.code === "invalid_credentials"
          ? "El correo o la contraseña son incorrectos."
          : "No pudimos iniciar sesión. Volvé a intentar.");
      }
    } catch {
      setError("No pudimos conectar con el servicio de acceso.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AccessCard title="Acceso al panel">
      <form method="post" className={styles.form} onSubmit={signIn}>
        <label htmlFor="email">Correo electrónico</label>
        <input id="email" name="email" type="email" autoComplete="username" required />
        <label htmlFor="password">Contraseña</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required />
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? "Ingresando…" : "Ingresar"}</button>
      </form>
    </AccessCard>
  );
}

function SetPassword({ onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function savePassword(event) {
    event.preventDefault();
    if (busy) return;
    const password = new FormData(event.currentTarget).get("password");
    setBusy(true);
    setError("");
    try {
      const { error: authError } = await supabase.auth.updateUser({ password });
      if (authError) {
        setError(authError.code === "weak_password"
          ? "Elegí una contraseña más difícil de adivinar."
          : "No pudimos guardar la contraseña. Volvé a intentar.");
      } else {
        onDone();
      }
    } catch {
      setError("No pudimos conectar con el servicio de acceso.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AccessCard title="Definí tu contraseña">
      <form method="post" className={styles.form} onSubmit={savePassword}>
        <label htmlFor="new-password">Contraseña nueva</label>
        <input id="new-password" name="password" type="password" autoComplete="new-password"
          minLength={10} aria-describedby="password-help" required />
        <small id="password-help">Usá al menos 10 caracteres.</small>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar contraseña"}</button>
      </form>
    </AccessCard>
  );
}

function AdminSession() {
  const { pathname } = useLocation();
  const [session, setSession] = useState(undefined);
  const [permission, setPermission] = useState(null);
  const [signOutError, setSignOutError] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const userId = session?.user?.id;

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId) return undefined;
    const controller = new AbortController();
    isPortfolioAdmin(userId, controller.signal).then((granted) => {
      if (!controller.signal.aborted) setPermission({ userId, granted });
    }).catch(() => {
      if (!controller.signal.aborted) setPermission({ userId, error: true });
    });
    return () => controller.abort();
  }, [userId]);

  async function signOut() {
    setSignOutError(false);
    try {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
      setPermission(null);
      setPasswordSaved(false);
    } catch {
      setSignOutError(true);
    }
  }

  if (session === undefined || (userId && permission?.userId !== userId)) {
    return <AccessCard title="Acceso al panel"><p role="status">Validando sesión…</p></AccessCard>;
  }

  if (!userId) {
    if (pathname === "/admin/activar") {
      return (
        <AccessCard title="Activación del acceso">
          <p>El enlace de acceso venció o ya fue utilizado.</p>
          <Link to="/admin/login">Ir al inicio de sesión</Link>
        </AccessCard>
      );
    }
    return pathname === "/admin/login" ? <Login /> : <Navigate replace to="/admin/login" />;
  }

  if (!permission.granted) {
    return (
      <AccessCard title="Acceso al panel">
        <p role="alert" className={styles.error}>
          {permission.error
            ? "No pudimos validar los permisos. Volvé a iniciar sesión."
            : "Esta cuenta no tiene acceso al panel."}
        </p>
        <button type="button" onClick={signOut}>Cerrar sesión</button>
        {signOutError && <p role="alert">No pudimos cerrar sesión.</p>}
      </AccessCard>
    );
  }

  if (pathname === "/admin/activar" && !passwordSaved) {
    return <SetPassword onDone={() => setPasswordSaved(true)} />;
  }
  if (pathname !== "/admin") return <Navigate replace to="/admin" />;
  return <PortfolioEditor signOut={signOut} signOutError={signOutError} />;
}

export default function Admin() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Panel | Nails EsenciaGM";
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex";
    document.head.append(robots);
    return () => {
      document.title = previousTitle;
      robots.remove();
    };
  }, []);

  return supabase
    ? <AdminSession />
    : <AccessCard title="Acceso al panel"><p>El panel todavía no está conectado.</p></AccessCard>;
}

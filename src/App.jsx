import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import NailsCard from "@/components/presentation/NailsCard/NailsCard";
import styles from "./App.module.scss";

const Admin = lazy(() => import("@/components/admin/Admin"));

const App = () => {
  return (
    <main className={styles["app-shell"]}>
      <BrowserRouter>
        <Suspense fallback={<p role="status">Cargando…</p>}>
          <Routes>
            <Route path="/admin/*" element={<Admin />} />
            <Route path="*" element={<NailsCard />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </main>
  );
};

export default App;

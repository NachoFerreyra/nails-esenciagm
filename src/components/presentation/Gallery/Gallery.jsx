import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { getPortfolio } from "@/services/portfolio";
import styles from "./Gallery.module.scss";

const loadPortfolio = import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  ? getPortfolio
  : async () => (await import("@/data/bundledGallery")).bundledGallery;

const Gallery = () => {
  const [activeCategory, setActiveCategory] = useState("all");
  const [selectedImage, setSelectedImage] = useState(null);
  const [portfolio, setPortfolio] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const dialogRef = useRef(null);
  const pressedBackdrop = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    loadPortfolio(controller.signal).then((data) => {
      if (!controller.signal.aborted) setPortfolio(data);
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError(true);
    });
    return () => controller.abort();
  }, [attempt]);

  useLayoutEffect(() => {
    if (!selectedImage) return undefined;
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, [selectedImage]);

  const closePreview = () => {
    dialogRef.current?.close();
    setSelectedImage(null);
  };

  if (!portfolio) {
    return (
      <section className={styles.gallery} aria-label="Galería de trabajos">
        <p role="status">{loadError ? "No se pudo cargar la galería." : "Cargando galería…"}</p>
        {loadError && (
          <button
            className={styles["gallery__filter-btn"]}
            type="button"
            onClick={() => {
              setLoadError(false);
              setAttempt((value) => value + 1);
            }}
          >
            Reintentar
          </button>
        )}
      </section>
    );
  }

  const categories = [{ id: "all", name: "Todos" }, ...portfolio.categories];
  const categoryLabels = Object.fromEntries(categories.map(({ id, name }) => [id, name]));
  const images = activeCategory === "all"
    ? portfolio.photos
    : portfolio.photos.filter((image) => image.categoryId === activeCategory);

  return (
    <section className={styles.gallery} aria-label="Galería de trabajos">
      <div
        className={styles["gallery__filters"]}
        role="group"
        aria-label="Filtrar trabajos por servicio"
      >
        {categories.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            className={styles["gallery__filter-btn"]}
            aria-pressed={activeCategory === id}
            onClick={() => setActiveCategory((current) => current === id ? null : id)}
          >
            {name}
          </button>
        ))}
      </div>

      {activeCategory && (
        <div key={activeCategory} className={styles["gallery__grid"]} aria-live="polite">
          {images.length === 0 && <p>No hay fotos en esta categoría todavía.</p>}
          {images.map((image, index) => {
            const service = categoryLabels[image.categoryId] || "Manicura";
            const description = `Diseño de ${service} - Trabajo ${index + 1}`;
            return (
              <button
                type="button"
                key={image.id}
                className={styles["gallery__item"]}
                onClick={() => setSelectedImage({ ...image, description })}
                aria-label={`Ampliar ${description}`}
              >
                <img
                  src={image.src}
                  alt={description}
                  loading="lazy"
                  decoding="async"
                  className={styles["gallery__image"]}
                />
              </button>
            );
          })}
        </div>
      )}

      {selectedImage && (
        <dialog
          ref={dialogRef}
          className={styles["gallery__modal"]}
          aria-label="Vista previa ampliada de imagen"
          onCancel={(event) => {
            event.preventDefault();
            closePreview();
          }}
          onPointerDown={(event) => {
            pressedBackdrop.current = event.target === event.currentTarget;
          }}
          onClick={(event) => {
            if (pressedBackdrop.current && event.target === event.currentTarget) closePreview();
          }}
        >
          <button
            type="button"
            className={styles["gallery__modal-close"]}
            onClick={closePreview}
            aria-label="Cerrar vista previa"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>

          <div className={styles["gallery__modal-container"]}>
            <img
              src={selectedImage.src}
              alt={selectedImage.description}
              className={styles["gallery__modal-image"]}
            />
          </div>
        </dialog>
      )}
    </section>
  );
};

export default Gallery;

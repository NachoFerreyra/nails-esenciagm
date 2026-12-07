import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getPortfolio } from "@/services/portfolio";
import {
  acceptedFormats,
  maxOriginalPhotoMB,
  deleteCategory,
  removePhotoFiles,
  reorderPhotos,
  saveCategory,
  unpublishPhoto,
  uploadPhoto,
} from "@/services/adminPortfolio";
import styles from "./Admin.module.scss";

const emptyForm = { id: null, name: "" };

function DeleteDialog({ target, onClose }) {
  const ref = useRef(null);
  const isCategory = target.type === "category";

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog ref={ref} className={styles.confirm} aria-labelledby="delete-title"
      aria-describedby="delete-detail" onClose={(event) => onClose(event.currentTarget.returnValue === "delete")}>
      <h2 id="delete-title">{isCategory ? `¿Eliminar “${target.item.name}”?` : "¿Eliminar esta foto?"}</h2>
      <p id="delete-detail">
        {isCategory
          ? target.ids.length
            ? `Se quitarán la categoría y ${target.ids.length === 1 ? "su foto" : `sus ${target.ids.length} fotos`} de la galería pública.`
            : "Se quitará el filtro de la galería pública."
          : "La foto se quitará de la galería pública."}
      </p>
      <form method="dialog" className={styles.confirmActions}>
        <button value="cancel" className={styles.secondary} autoFocus>Cancelar</button>
        <button value="delete" className={styles.danger}>{isCategory ? "Eliminar categoría" : "Eliminar foto"}</button>
      </form>
    </dialog>
  );
}

export default function PortfolioEditor({ signOut, signOutError }) {
  const [portfolio, setPortfolio] = useState(null);
  const [categoryId, setCategoryId] = useState("");
  const [categoryForm, setCategoryForm] = useState(emptyForm);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState("");
  const [feedback, setFeedback] = useState("");
  const [errors, setErrors] = useState([]);
  const [pendingFiles, setPendingFiles] = useState([]);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const draggedPhoto = useRef(null);
  const pending = useRef(false);
  const nameInput = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    getPortfolio(controller.signal).then((data) => {
      if (!controller.signal.aborted) setPortfolio(data);
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError(true);
    });
    return () => controller.abort();
  }, [attempt]);

  async function run(label, action) {
    if (pending.current) return;
    pending.current = true;
    setBusy(label);
    setFeedback("");
    setErrors([]);
    try {
      await action();
    } catch (error) {
      setErrors([error.message || "No se pudo completar la operación."]);
    }
    try {
      setPortfolio(await getPortfolio());
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      pending.current = false;
      setBusy("");
    }
  }

  function submitCategory(event) {
    event.preventDefault();
    const name = categoryForm.name.trim();
    if (!name) {
      nameInput.current.setCustomValidity("Escribí el nombre de la categoría.");
      nameInput.current.reportValidity();
      return;
    }

    run("Guardando categoría…", async () => {
      const saved = await saveCategory(name, categoryForm.id);
      setCategoryId(saved.id);
      setCategoryForm(emptyForm);
      setFeedback(categoryForm.id ? "Categoría actualizada." : "Categoría creada.");
    });
  }

  function startEditing(category) {
    nameInput.current.setCustomValidity("");
    setCategoryForm(category);
    setCategoryId(category.id);
    nameInput.current.focus();
  }

  function submitPhotos(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const files = Array.from(form.elements.photos.files);
    if (!category || files.length === 0) return;
    run("Preparando fotos…", async () => {
      const failures = [];
      for (const [index, file] of files.entries()) {
        setBusy(`Subiendo foto ${index + 1} de ${files.length}…`);
        try {
          await uploadPhoto(category.id, file);
        } catch (error) {
          failures.push(`${file.name} — ${error.message}`);
        }
      }
      form.reset();
      const published = files.length - failures.length;
      if (published > 0) {
        setFeedback(published === 1 ? "1 foto publicada." : `${published} fotos publicadas.`);
      }
      setErrors(failures);
    });
  }

  function finishDeletion(confirmed) {
    const target = deleteTarget;
    setDeleteTarget(null);
    if (!confirmed) return;

    const isCategory = target.type === "category";
    run(isCategory ? "Eliminando categoría…" : "Eliminando foto…", async () => {
      let paths;
      if (isCategory) {
        paths = await deleteCategory(target.item.id, target.ids);
        if (categoryForm.id === target.item.id) setCategoryForm(emptyForm);
      } else {
        await unpublishPhoto(target.item.id);
        paths = [target.item.path];
      }
      try {
        await removePhotoFiles(paths);
        setFeedback(isCategory ? "Categoría eliminada." : "Foto eliminada.");
      } catch (error) {
        setPendingFiles(paths);
        throw error;
      }
    });
  }

  function retryFileRemoval() {
    run("Limpiando el almacenamiento…", async () => {
      await removePhotoFiles(pendingFiles);
      setPendingFiles([]);
      setFeedback("Almacenamiento actualizado.");
    });
  }

  function movePhoto(from, to) {
    if (from < 0 || to < 0 || to >= photos.length || from === to) return;
    const previous = photos.map(({ id }) => id);
    const next = [...previous];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    run("Guardando el orden…", async () => {
      await reorderPhotos(category.id, previous, next);
      setFeedback(`Foto movida a la posición ${to + 1}. Orden guardado.`);
    });
  }

  const categories = portfolio?.categories ?? [];
  const category = categories.find(({ id }) => id === categoryId) || categories[0];
  const photoCount = new Map();
  for (const photo of portfolio?.photos ?? []) {
    photoCount.set(photo.categoryId, (photoCount.get(photo.categoryId) ?? 0) + 1);
  }
  const photos = (portfolio?.photos ?? []).filter((photo) => photo.categoryId === category?.id);
  const disabled = Boolean(busy) || loadError;

  return (
    <div className={styles.dashboard}>
      <header className={styles.header}>
        <h1>Nails EsenciaGM</h1>
        <nav aria-label="Acciones del panel">
          <Link to="/" className={styles.galleryLink}>Ver galería</Link>
          <button type="button" className={styles.secondary} disabled={Boolean(busy)} onClick={signOut}>
            Cerrar sesión
          </button>
        </nav>
      </header>
      {signOutError && <p className={styles.error} role="alert">No pudimos cerrar sesión.</p>}

      <div className={styles.feedback} role="status">{busy || feedback}</div>
      {errors.length > 0 && (
        <ul className={styles.errors} role="alert">
          {errors.map((error, index) => <li key={index}>{error}</li>)}
        </ul>
      )}
      {pendingFiles.length > 0 && (
        <button type="button" className={styles.secondary} disabled={Boolean(busy)} onClick={retryFileRemoval}>
          Reintentar la limpieza
        </button>
      )}
      {loadError && (
        <div className={styles.notice} role="alert">
          <p>No pudimos actualizar el portfolio.</p>
          <button type="button" onClick={() => {
            setLoadError(false);
            setAttempt((value) => value + 1);
          }}>Reintentar</button>
        </div>
      )}
      {!portfolio && !loadError && <p role="status">Cargando el portfolio…</p>}

      {portfolio && (
        <div className={styles.columns} aria-busy={Boolean(busy)}>
          <section className={styles.panel} aria-labelledby="categories-heading">
            <h2 id="categories-heading">Categorías</h2>
            {categories.length === 0 && <p>Creá una categoría para empezar a subir fotos.</p>}
            <ul className={styles.categories}>
              {categories.map((item) => {
                const count = photoCount.get(item.id) ?? 0;
                return (
                  <li key={item.id}>
                    <button type="button" className={styles.categoryChoice}
                      aria-pressed={item.id === category?.id}
                      disabled={Boolean(busy)} onClick={() => setCategoryId(item.id)}>
                      <strong>{item.name}</strong>
                      <small>{count} {count === 1 ? "foto" : "fotos"}</small>
                    </button>
                    <div className={styles.categoryActions}>
                      <button type="button" className={styles.textAction} disabled={Boolean(busy)}
                        aria-label={`Editar ${item.name}`} onClick={() => startEditing(item)}>Editar</button>
                      <button type="button" className={`${styles.textAction} ${styles.remove}`}
                        disabled={disabled || pendingFiles.length > 0}
                        aria-label={`Eliminar ${item.name}`} onClick={() => setDeleteTarget({
                          type: "category", item,
                          ids: portfolio.photos.filter((photo) => photo.categoryId === item.id).map(({ id }) => id),
                        })}>Eliminar</button>
                    </div>
                  </li>
                );
              })}
            </ul>

            <form method="post" className={styles.form} onSubmit={submitCategory}>
              <label htmlFor="category-name">{categoryForm.id ? "Editar nombre" : "Nueva categoría"}</label>
              <input id="category-name" name="name" ref={nameInput} value={categoryForm.name}
                maxLength={60} required disabled={Boolean(busy) || loadError}
                onChange={(event) => {
                  event.target.setCustomValidity("");
                  setCategoryForm({ ...categoryForm, name: event.target.value });
                }}
              />
              <button type="submit" disabled={Boolean(busy) || loadError}>
                {categoryForm.id ? "Guardar nombre" : "Crear categoría"}
              </button>
              {categoryForm.id && (
                <button type="button" className={styles.secondary} disabled={Boolean(busy)}
                  onClick={() => setCategoryForm(emptyForm)}>Cancelar</button>
              )}
            </form>
          </section>

          <section className={styles.panel} aria-labelledby="photos-heading">
            <h2 id="photos-heading">Fotos{category ? ` de ${category.name}` : ""}</h2>
            {category && (
              <>
                <form key={category.id} method="post" className={styles.upload} onSubmit={submitPhotos}>
                  <label htmlFor="photos">Elegir fotos</label>
                  <input id="photos" name="photos" type="file" accept={acceptedFormats}
                    multiple required aria-describedby="formats" disabled={Boolean(busy) || loadError} />
                  <small id="formats">JPG, PNG, WebP o AVIF, hasta {maxOriginalPhotoMB} MB por archivo.</small>
                  <button type="submit" disabled={Boolean(busy) || loadError}>Publicar fotos</button>
                </form>
                {photos.length === 0 && <p>Todavía no hay fotos en esta categoría.</p>}
                {photos.length > 1 && <p className={styles.orderHelp}>Arrastrá las fotos o usá las flechas para cambiar su orden en la galería.</p>}
                {photos.length > 0 && (
                  <ul className={styles.photos}>
                    {photos.map((photo, index) => (
                      <li key={photo.id}
                        onDragOver={(event) => {
                          if (draggedPhoto.current && !disabled) event.preventDefault();
                        }}
                        onDrop={(event) => {
                          if (!draggedPhoto.current || disabled) return;
                          event.preventDefault();
                          movePhoto(photos.findIndex(({ id }) => id === draggedPhoto.current), index);
                          draggedPhoto.current = null;
                        }}>
                        <img src={photo.src} alt={`Diseño de ${category.name} ${index + 1}`}
                          loading="lazy" decoding="async" draggable={!disabled && photos.length > 1}
                          onDragStart={(event) => {
                            draggedPhoto.current = photo.id;
                            event.dataTransfer.effectAllowed = "move";
                            event.dataTransfer.setData("text/plain", photo.id);
                          }} onDragEnd={() => { draggedPhoto.current = null; }} />
                        <div className={styles.photoActions}>
                          {photos.length > 1 && (
                            <div className={styles.moveActions}>
                              <button type="button" className={styles.secondary} disabled={disabled || index === 0}
                                aria-label={`Adelantar foto ${index + 1}`} onClick={() => movePhoto(index, index - 1)}>←</button>
                              <button type="button" className={styles.secondary} disabled={disabled || index === photos.length - 1}
                                aria-label={`Atrasar foto ${index + 1}`} onClick={() => movePhoto(index, index + 1)}>→</button>
                            </div>
                          )}
                          <button type="button" className={`${styles.textAction} ${styles.remove}`}
                            aria-label={`Eliminar foto ${index + 1}`}
                            disabled={disabled || pendingFiles.length > 0}
                            onClick={() => setDeleteTarget({ type: "photo", item: photo })}>Eliminar</button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </section>
        </div>
      )}
      {deleteTarget && <DeleteDialog target={deleteTarget} onClose={finishDeletion} />}
    </div>
  );
}

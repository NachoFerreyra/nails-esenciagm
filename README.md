# Nails EsenciaGM

Portfolio público y panel de gestión de categorías y fotos con React, Vite y Supabase.

## Scripts

```bash
npm install
npm run dev
npm run build
```

## Conexión con Supabase

1. Aplicá en orden las [migraciones](supabase/migrations) a un proyecto de Supabase. Crean las tablas, las categorías iniciales, el bucket público `nails-portfolio` y las políticas que restringen su edición.
2. Configurá `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` usando [.env.example](.env.example) como guía. En Vercel, cargá las mismas variables de producción. El archivo `vercel.json` habilita el ingreso directo a `/admin/login`.
3. Creá el usuario en Supabase Auth y agregá su UUID a `nails_admin_users`. Usá el correo y la contraseña de ese usuario para ingresar al panel. Las credenciales de gestión del proyecto quedan fuera del código y del navegador.
4. Para la puesta en marcha, importá las fotos del repositorio desde el entorno local. Definí `NAILS_ADMIN_EMAIL` y `NAILS_ADMIN_PASSWORD` en el entorno del proceso y ejecutá `node --env-file=.env.local scripts/import-gallery.mjs`. Se puede repetir la importación inicial si se interrumpe.

El panel de [administración](/admin) permite crear, editar y eliminar categorías, publicar varias fotos juntas y cambiar su orden. Las fotos nuevas se optimizan a WebP. Eliminar una categoría quita también sus fotos de la galería. Sin las variables de entorno, la web local carga la galería incluida en el repositorio.

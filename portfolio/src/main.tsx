import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

const root = document.getElementById('root')!
const pageSlug = document.documentElement.dataset.page ?? window.location.pathname.split('/').filter(Boolean).at(-1)
const page = <StrictMode><App pageSlug={pageSlug} /></StrictMode>

if (root.hasChildNodes()) hydrateRoot(root, page)
else createRoot(root).render(page)

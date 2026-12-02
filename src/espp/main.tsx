import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import EsppApp from './EsppApp';
import '../styles.css';

createRoot(document.getElementById('root')!).render(<StrictMode><EsppApp /></StrictMode>);

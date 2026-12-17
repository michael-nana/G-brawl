import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './react/App';
import './styles/base.css';
import './styles/layout.css';

createRoot(document.getElementById('app')!).render(<React.StrictMode><App /></React.StrictMode>);

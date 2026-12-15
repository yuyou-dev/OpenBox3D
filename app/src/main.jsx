import './ui/fonts.js';
import './ui/workspace.css';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';
import { NotificationsProvider } from './status/Notifications.jsx';

const displayId = !product.live && new URLSearchParams(location.search).get('display');
const Showroom=React.lazy(()=>import('./ui/Showroom.jsx'));
import {product} from './config/product.js';

createRoot(document.getElementById('root')).render(<NotificationsProvider>{displayId
  ? <React.Suspense fallback={null}><Showroom id={displayId}/></React.Suspense>
  : <App />}</NotificationsProvider>);

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  // React.StrictMode causes double render which can mess up WebRTC signaling
  // For a simple WebRTC app, it's sometimes easier to disable StrictMode during dev
  <App />
);

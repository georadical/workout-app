import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';

window.addEventListener('unhandledrejection', (e) => e.preventDefault());
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

export default mount(App, { target: document.getElementById('app')! });

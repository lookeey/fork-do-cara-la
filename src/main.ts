import './styles.css';
import { initDebug } from './platform/debug';
import { App } from './ui/app';

// A fonte ativa vem do localStorage. VITE_XTREAM_BASE e apenas um atalho
// opcional para testes automatizados com uma URL Xtream completa.
initDebug();
const root = document.getElementById('app');
if (root) new App(root).start();

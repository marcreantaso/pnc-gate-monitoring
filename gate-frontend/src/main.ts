import { createPinia } from 'pinia';
import { createApp } from 'vue';
import App from './App.vue';
import { useTheme } from './composables/useTheme';
import './index.css';
import router from './router';

useTheme();
createApp(App).use(createPinia()).use(router).mount('#root');

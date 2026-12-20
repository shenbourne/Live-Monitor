import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import App from './App.vue'
import OverviewView from './views/OverviewView.vue'
import DashboardView from './views/DashboardView.vue'
import ChannelsView from './views/ChannelsView.vue'
import SessionsView from './views/SessionsView.vue'
import SettingsView from './views/SettingsView.vue'
import StreamerHistoryView from './views/StreamerHistoryView.vue'
import { initTheme } from './stores/workbench'
import './styles/main.css'

initTheme()

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/rooms' },
    { path: '/overview', component: OverviewView },
    { path: '/rooms', component: DashboardView },
    { path: '/rooms/:id/history', component: StreamerHistoryView },
    { path: '/channels', component: ChannelsView },
    { path: '/sessions', component: SessionsView },
    { path: '/settings', component: SettingsView },
    { path: '/:pathMatch(.*)*', redirect: '/rooms' },
  ],
})

createApp(App).use(router).mount('#app')

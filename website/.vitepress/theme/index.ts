import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import LandingPage from './components/LandingPage.vue'
import ComposeGenerator from './components/ComposeGenerator.vue'
import MiniProgramShowcase from './components/MiniProgramShowcase.vue'
import FnosShowcase from './components/FnosShowcase.vue'
import './style.css'
import './styles/landing.css'

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('LandingPage', LandingPage)
    app.component('ComposeGenerator', ComposeGenerator)
    app.component('MiniProgramShowcase', MiniProgramShowcase)
    app.component('FnosShowcase', FnosShowcase)
  },
} satisfies Theme

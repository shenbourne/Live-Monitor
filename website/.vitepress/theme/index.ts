import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import LandingPage from './components/LandingPage.vue'
import ComposeGenerator from './components/ComposeGenerator.vue'
import MiniProgramShowcase from './components/MiniProgramShowcase.vue'
import MiniProgramQrCard from './components/MiniProgramQrCard.vue'
import FnosShowcase from './components/FnosShowcase.vue'
import GuideIntroVisuals from './components/GuideIntroVisuals.vue'
import GuideUsageVisuals from './components/GuideUsageVisuals.vue'
import GuideBackupVisuals from './components/GuideBackupVisuals.vue'
import NotifWecomAppGuide from './components/NotifWecomAppGuide.vue'
import NotifChannelsGuide from './components/NotifChannelsGuide.vue'
import ExtensionGuideVisuals from './components/ExtensionGuideVisuals.vue'
import './style.css'
import './styles/landing.css'

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('LandingPage', LandingPage)
    app.component('ComposeGenerator', ComposeGenerator)
    app.component('MiniProgramShowcase', MiniProgramShowcase)
    app.component('MiniProgramQrCard', MiniProgramQrCard)
    app.component('FnosShowcase', FnosShowcase)
    app.component('GuideIntroVisuals', GuideIntroVisuals)
    app.component('GuideUsageVisuals', GuideUsageVisuals)
    app.component('GuideBackupVisuals', GuideBackupVisuals)
    app.component('NotifWecomAppGuide', NotifWecomAppGuide)
    app.component('NotifChannelsGuide', NotifChannelsGuide)
    app.component('ExtensionGuideVisuals', ExtensionGuideVisuals)
  },
} satisfies Theme

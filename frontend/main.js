import './src/style.css'
import { createApp, h } from 'vue'
import { createInertiaApp } from '@inertiajs/vue3'

createInertiaApp({
  resolve: name => {
  if (name.startsWith('Escalated/')) {
    const escalatedPages = import.meta.glob(
      '../node_modules/@escalated-dev/escalated/src/pages/**/*.vue',
      { eager: true }
    )
    const pageName = name.replace('Escalated/', '')
    // 用 endsWith 匹配，避免大小写或路径前缀差异
    const key = Object.keys(escalatedPages).find(k =>
      k.endsWith(`/${pageName}.vue`) || k.endsWith(`\\${pageName}.vue`)
    )
    if (key) {
      return escalatedPages[key]
    }
    console.warn('[Escalated] Page not found:', name, 'Available keys:', Object.keys(escalatedPages).slice(0, 5))
    return undefined
  }
  const pages = import.meta.glob('./pages/**/*.vue', { eager: true })
  return pages[`./pages/${name}.vue`]
},
})
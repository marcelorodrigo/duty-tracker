import '~/assets/css/main.css'
import ui from '@nuxt/ui/vue-plugin'
import { PiniaColada } from '@pinia/colada'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from '~/App.vue'
import { readColorScheme } from '~/color-scheme'
import { createAppRouter } from '~/router'

const app = createApp(App)

app.use(createPinia())
app.use(PiniaColada)
app.use(createAppRouter())
app.use(ui)
app.mount('#app')

// The first frame is already correct: main set nativeTheme from the same store before this read.
void readColorScheme().catch((error: unknown) => {
  console.error('[theme] the appearance preference could not be read', error)
})

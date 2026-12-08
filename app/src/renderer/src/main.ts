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

// The stored preference becomes the attribute CSS switches on. The read is asynchronous but the
// first frame is already correct: main set nativeTheme from the same store before the window was
// created (#597). A failed read leaves the stylesheet's own system floor in place.
void readColorScheme().catch((error: unknown) => {
  console.error('[theme] the appearance preference could not be read', error)
})

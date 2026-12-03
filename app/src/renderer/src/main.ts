import '~/assets/css/main.css'
import ui from '@nuxt/ui/vue-plugin'
import { PiniaColada } from '@pinia/colada'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from '~/App.vue'
import { createAppRouter } from '~/router'

const app = createApp(App)

app.use(createPinia())
app.use(PiniaColada)
app.use(createAppRouter())
app.use(ui)
app.mount('#app')

import 'vant/lib/index.css';
import '@/styles/theme.css';

import {
  ActionSheet,
  Button,
  Cell,
  CellGroup,
  ConfigProvider,
  Dialog,
  Field,
  Icon,
  NavBar,
  Popup,
  PullRefresh,
  Search,
  Slider,
  Switch,
  Tabbar,
  TabbarItem,
} from 'vant';
import { createPinia } from 'pinia';
import { createApp } from 'vue';
import App from './App.vue';
import { router } from './router';

const app = createApp(App);
app.use(createPinia());
app.use(router);

app
  .use(ActionSheet)
  .use(Button)
  .use(Cell)
  .use(CellGroup)
  .use(ConfigProvider)
  .use(Dialog)
  .use(Field)
  .use(Icon)
  .use(NavBar)
  .use(Popup)
  .use(PullRefresh)
  .use(Search)
  .use(Slider)
  .use(Switch)
  .use(Tabbar)
  .use(TabbarItem);

app.mount('#app');

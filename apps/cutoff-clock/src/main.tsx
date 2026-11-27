import {
  Bell,
  CalendarOff,
  Compass,
  Gauge,
  History,
  Info,
  KeyRound,
} from 'lucide-react';
import { mountApp } from '@x10/shared/runtime';

import { App } from './App';
import { config } from './app.config';
import './index.css';

const icons: Record<string, React.ReactNode> = {
  '/': <Compass className="h-4 w-4" />,
  '/winding-key': <KeyRound className="h-4 w-4" />,
  '/escapement': <Gauge className="h-4 w-4" />,
  '/chime': <Bell className="h-4 w-4" />,
  '/almanac': <CalendarOff className="h-4 w-4" />,
  '/rewind': <History className="h-4 w-4" />,
  '/about': <Info className="h-4 w-4" />,
};

mountApp(
  {
    ...config,
    nav: config.nav.map((item) => ({ ...item, icon: icons[item.to] })),
  },
  <App />,
);

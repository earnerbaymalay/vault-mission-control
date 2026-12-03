import {Theme} from '@astryxdesign/core/theme';

import {defaultThemeSlug, themes} from './astryx-themes';
import MissionControl from './pages/MissionControl';

export default function App() {
  return (
    <Theme theme={themes[defaultThemeSlug]}>
      <MissionControl />
    </Theme>
  );
}

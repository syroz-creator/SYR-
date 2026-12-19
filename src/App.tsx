import { LibraryProvider } from './context/LibraryContext';
import { PlayerProvider } from './context/PlayerContext';
import { Mobile } from './mobile/Mobile';

export default function App() {
  return (
    <LibraryProvider>
      <PlayerProvider>
        <Mobile />
      </PlayerProvider>
    </LibraryProvider>
  );
}

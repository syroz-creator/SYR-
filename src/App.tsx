import { LibraryProvider } from './context/LibraryContext';
import { PlayerProvider } from './context/PlayerContext';
import { Mobile } from './mobile/Mobile';

export default function App(props: {accountName?: string; onSignOut?: () => Promise<void>; iphone?: boolean}) {
  return (
    <LibraryProvider>
      <PlayerProvider>
        <Mobile accountName={props.accountName} onSignOut={props.onSignOut} />
      </PlayerProvider>
    </LibraryProvider>
  );
}

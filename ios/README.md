# Install SYRO on your iPhone

1. Extract the ZIP on your Mac and open `SYRO.xcodeproj` in Xcode.
2. Connect your iPhone by USB, unlock it, and accept the **Trust This Computer** prompt if it appears.
3. In **Xcode → Settings → Apple Accounts** (called **Accounts** in some versions), sign in with your Apple Account.
4. Select the **SYRO** project and the **SYRO** target. Under **Signing & Capabilities**, leave **Automatically manage signing** on and pick your team. For a free account, choose your **Personal Team**. If Xcode says the bundle identifier is unavailable, change it to something unique such as `com.yourname.syromusic`.
5. Choose your iPhone as the run destination and press **Run ▶**. Follow Xcode's prompts if your iPhone asks you to enable Developer Mode. After it installs, open **SYRO** from your Home Screen.
6. Tap **Import**, pick audio files from Files, and tap a song to play it. Tap the mini-player to open Now Playing.

SYRO requires iOS 17 or later. Use an Xcode version that supports the iOS version on your phone. A free Personal Team installation expires after seven days. Run from Xcode again to renew it.

The app stores imported music on the iPhone. It works without a server, and Home, Search, Library, and Favorites use the music you import.

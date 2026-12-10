import Foundation
import SwiftUI
import UniformTypeIdentifiers

private let accent = Color(red: 0.69, green: 0.61, blue: 1)
private let canvas = Color(red: 0.075, green: 0.065, blue: 0.105)
private let panel = Color(red: 0.15, green: 0.13, blue: 0.21)

@main
@MainActor
struct SYROApp: App {
    @StateObject private var library = MusicLibrary()

    var body: some Scene {
        WindowGroup {
            MusicHome()
                .environmentObject(library)
                .preferredColorScheme(.dark)
                .tint(accent)
        }
    }
}

private enum MusicTab: String, CaseIterable {
    case home = "Home"
    case search = "Search"
    case library = "Library"

    var icon: String {
        switch self {
        case .home: "house"
        case .search: "magnifyingglass"
        case .library: "books.vertical"
        }
    }
}

private struct MusicHome: View {
    @EnvironmentObject private var library: MusicLibrary
    @State private var tab = MusicTab.home
    @State private var query = ""
    @State private var favoritesOnly = false
    @State private var importing = false
    @State private var nowPlaying = false
    @FocusState private var searchFocused: Bool

    var body: some View {
        VStack(spacing: 0) {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    header
                    switch tab {
                    case .home: home
                    case .search: search
                    case .library: collection
                    }
                }
                .padding(20)
                .frame(maxWidth: 640)
                .frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.interactively)

            if let track = library.current {
                HStack(spacing: 6) {
                    Button {
                        searchFocused = false
                        nowPlaying = true
                    } label: {
                        HStack(spacing: 10) {
                            Artwork(track: track, size: 40)
                            trackLabel(track)
                            Spacer(minLength: 0)
                        }
                        .contentShape(Rectangle())
                    }
                    .accessibilityHint("Opens Now Playing")
                    .buttonStyle(.plain)
                    playbackButton(library.isPlaying ? "pause.fill" : "play.fill",
                                   label: library.isPlaying ? "Pause" : "Play", action: library.togglePlayback)
                    playbackButton("forward.end.fill", label: "Next track", action: library.next)
                }
                .padding(.leading, 10)
                .padding(.trailing, 4)
                .padding(.vertical, 6)
                .background(panel, in: RoundedRectangle(cornerRadius: 16))
                .padding(.horizontal, 12)
            }

            HStack(spacing: 0) {
                ForEach(MusicTab.allCases, id: \.self) { item in
                    Button {
                        searchFocused = false
                        tab = item
                    } label: {
                        VStack(spacing: 5) {
                            Image(systemName: item.icon).font(.system(size: 21, weight: .semibold))
                            Text(item.rawValue).font(.caption.weight(.medium))
                        }
                        .frame(maxWidth: .infinity, minHeight: 54)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .foregroundStyle(tab == item ? accent : Color.secondary)
                    .accessibilityAddTraits(tab == item ? .isSelected : [])
                }
            }
        }
        .background(canvas.ignoresSafeArea())
        .fileImporter(isPresented: $importing, allowedContentTypes: [.audio], allowsMultipleSelection: true) { result in
            Task { await library.importFiles(result) }
        }
        .sheet(isPresented: $nowPlaying) { NowPlaying() }
        .alert("SYRO", isPresented: Binding(
            get: { library.error != nil },
            set: { if !$0 { library.error = nil } }
        )) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(library.error ?? "")
        }
    }

    private var header: some View {
        HStack {
            Text(tab == .home ? "SYRO" : tab.rawValue)
                .font(.largeTitle.bold())
                .tracking(tab == .home ? 4 : 0)
                .accessibilityAddTraits(.isHeader)
            Spacer()
            Button {
                searchFocused = false
                importing = true
            } label: {
                if library.isImporting {
                    ProgressView().accessibilityLabel("Importing music")
                } else {
                    Label("Import", systemImage: "plus")
                }
            }
            .buttonStyle(.bordered)
            .buttonBorderShape(.capsule)
            .disabled(library.isImporting)
        }
    }

    @ViewBuilder private var home: some View {
        if library.tracks.isEmpty {
            VStack(alignment: .leading, spacing: 14) {
                Image(systemName: "waveform").font(.system(size: 42)).accessibilityHidden(true)
                Text("Your music starts here").font(.title2.bold())
                Text("Add audio from Files to start listening.")
            }
            .frame(maxWidth: .infinity, minHeight: 210, alignment: .leading)
            .padding(22)
            .background(
                LinearGradient(colors: [panel, accent.opacity(0.35)], startPoint: .bottomLeading, endPoint: .topTrailing),
                in: RoundedRectangle(cornerRadius: 26)
            )
        } else {
            if !library.recent.isEmpty {
                Text("Recently played").font(.title2.bold()).accessibilityAddTraits(.isHeader)
                ScrollView(.horizontal) {
                    HStack(alignment: .top, spacing: 14) {
                        ForEach(Array(library.recent.prefix(8))) { track in
                            Button {
                                library.play(track, in: library.recent)
                            } label: {
                                VStack(alignment: .leading, spacing: 8) {
                                    Artwork(track: track, size: 118)
                                    trackLabel(track)
                                }
                                .frame(width: 118)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
                .scrollIndicators(.hidden)
            }
            Text("Songs").font(.title2.bold()).accessibilityAddTraits(.isHeader)
            trackList(library.tracks)
        }
    }

    private var search: some View {
        let term = query.trimmingCharacters(in: .whitespacesAndNewlines)
        let results = term.isEmpty ? library.tracks : library.tracks.filter {
            $0.title.localizedStandardContains(term) || $0.artist.localizedStandardContains(term)
        }
        return VStack(alignment: .leading, spacing: 14) {
            HStack {
                Image(systemName: "magnifyingglass").accessibilityHidden(true)
                TextField("Search songs and artists", text: $query)
                    .focused($searchFocused)
                    .submitLabel(.search)
                if !query.isEmpty {
                    Button { query = "" } label: { Image(systemName: "xmark.circle.fill") }
                        .accessibilityLabel("Clear search")
                }
            }
            .padding(13)
            .background(panel, in: RoundedRectangle(cornerRadius: 14))
            if results.isEmpty {
                Text(term.isEmpty ? "Import songs to search your library." : "No songs found.")
                    .foregroundStyle(.secondary)
            }
            trackList(results)
        }
    }

    private var collection: some View {
        let selection = favoritesOnly ? library.tracks.filter(\.favorite) : library.tracks
        return VStack(alignment: .leading, spacing: 14) {
            Picker("Library filter", selection: $favoritesOnly) {
                Text("All songs").tag(false)
                Text("Favorites").tag(true)
            }
            .pickerStyle(.segmented)
            if selection.isEmpty {
                Text(favoritesOnly ? "Favorite a song to find it here." : "Import songs to fill your library.")
                    .foregroundStyle(.secondary)
            }
            trackList(selection)
        }
    }

    private func trackList(_ selection: [Track]) -> some View {
        LazyVStack(spacing: 2) {
            ForEach(selection) { track in
                HStack {
                    Button {
                        searchFocused = false
                        library.play(track, in: selection)
                    } label: {
                        HStack(spacing: 12) {
                            Artwork(track: track, size: 48)
                            trackLabel(track)
                            Spacer(minLength: 0)
                            if library.current?.id == track.id && library.isPlaying {
                                Image(systemName: "waveform").foregroundStyle(accent)
                                    .accessibilityLabel("Playing")
                            }
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    Button {
                        library.toggleFavorite(track)
                    } label: {
                        Image(systemName: track.favorite ? "heart.fill" : "heart")
                            .foregroundStyle(track.favorite ? accent : Color.secondary)
                            .frame(width: 44, height: 44)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(track.favorite ? "Remove from favorites" : "Add to favorites")
                }
                .padding(.vertical, 4)
            }
        }
    }
}

private struct NowPlaying: View {
    @EnvironmentObject private var library: MusicLibrary
    @Environment(\.dismiss) private var dismiss
    @State private var seekPosition: TimeInterval?

    var body: some View {
        GeometryReader { geometry in
            ScrollView {
                if let track = library.current {
                    VStack(spacing: 23) {
                        HStack {
                            Button { dismiss() } label: {
                                Image(systemName: "chevron.down")
                                    .frame(width: 44, height: 44)
                                    .contentShape(Rectangle())
                            }
                            .accessibilityLabel("Close Now Playing")
                            Spacer()
                            Text("Now Playing").font(.headline)
                            Spacer()
                            Button { library.toggleFavorite(track) } label: {
                                Image(systemName: track.favorite ? "heart.fill" : "heart")
                                    .frame(width: 44, height: 44)
                                    .contentShape(Rectangle())
                            }
                            .accessibilityLabel(track.favorite ? "Remove from favorites" : "Add to favorites")
                        }
                        Artwork(track: track, size: min(max(geometry.size.width - 48, 0), 380))
                        trackLabel(track, prominent: true)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        TimelineView(.periodic(from: .now, by: 0.3)) { _ in
                            let elapsed = seekPosition ?? library.position
                            VStack {
                                Slider(value: Binding(
                                    get: { elapsed },
                                    set: { seekPosition = $0 }
                                ), in: 0...max(library.duration, 0.01)) { editing in
                                    if !editing, let seekPosition {
                                        library.seek(to: seekPosition)
                                        self.seekPosition = nil
                                    }
                                }
                                .accessibilityLabel("Playback position")
                                HStack {
                                    Text(timeLabel(elapsed))
                                    Spacer()
                                    Text(timeLabel(library.duration))
                                }
                                .font(.caption.monospacedDigit())
                                .foregroundStyle(.secondary)
                            }
                        }
                        HStack(spacing: 27) {
                            playbackButton("backward.end.fill", label: "Previous track", action: library.previous)
                            Button(action: library.togglePlayback) {
                                Image(systemName: library.isPlaying ? "pause.fill" : "play.fill")
                                    .font(.system(size: 28, weight: .bold))
                                    .foregroundStyle(canvas)
                                    .frame(width: 70, height: 70)
                                    .background(accent, in: Circle())
                            }
                            .accessibilityLabel(library.isPlaying ? "Pause" : "Play")
                            playbackButton("forward.end.fill", label: "Next track", action: library.next)
                        }
                    }
                    .padding(24)
                    .frame(maxWidth: 440)
                    .frame(maxWidth: .infinity)
                }
            }
        }
        .background(canvas.ignoresSafeArea())
        .onChange(of: library.current?.id) { _, _ in seekPosition = nil }
    }
}

private struct Artwork: View {
    let track: Track
    let size: CGFloat

    var body: some View {
        let hue = Double(track.id.uuid.0) / 255
        RoundedRectangle(cornerRadius: size * 0.18)
            .fill(
                LinearGradient(colors: [Color(hue: hue, saturation: 0.68, brightness: 0.72), panel],
                               startPoint: .topTrailing, endPoint: .bottomLeading)
            )
            .overlay {
                Image(systemName: "waveform")
                    .font(.system(size: max(size * 0.32, 1), weight: .medium))
                    .foregroundStyle(.white)
            }
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}

private func trackLabel(_ track: Track, prominent: Bool = false) -> some View {
    VStack(alignment: .leading, spacing: 3) {
        Text(track.title)
            .font(prominent ? .title2.bold() : .subheadline.weight(.semibold))
            .lineLimit(prominent ? 2 : 1)
        Text(track.artist)
            .font(prominent ? .subheadline : .caption)
            .foregroundStyle(.secondary)
            .lineLimit(1)
    }
}

private func playbackButton(_ icon: String, label: String, action: @escaping () -> Void) -> some View {
    Button(action: action) {
        Image(systemName: icon)
            .font(.system(size: 18, weight: .semibold))
            .frame(width: 44, height: 44)
            .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityLabel(label)
}

private func timeLabel(_ seconds: TimeInterval) -> String {
    let wholeSeconds = Int(seconds.rounded(.down))
    return String(format: "%d:%02d", wholeSeconds / 60, wholeSeconds % 60)
}

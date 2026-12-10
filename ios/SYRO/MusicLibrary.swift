import AVFoundation
import Combine
import Foundation

struct Track: Codable, Identifiable {
    let id: UUID
    let filename: String
    let title: String
    let artist: String
    var favorite = false
    var lastPlayed: Date?
}

@MainActor
final class MusicLibrary: NSObject, ObservableObject, AVAudioPlayerDelegate {
    @Published private(set) var tracks: [Track] = []
    @Published private(set) var currentID: UUID?
    @Published private(set) var isPlaying = false
    @Published private(set) var isImporting = false
    @Published var error: String?

    private let directory: URL
    private var player: AVAudioPlayer?
    private var queue: [UUID] = []
    private var canSave = true

    var current: Track? { tracks.first { $0.id == currentID } }
    var duration: TimeInterval { player?.duration ?? 0 }
    var position: TimeInterval { player?.currentTime ?? 0 }
    var recent: [Track] {
        tracks.filter { $0.lastPlayed != nil }
            .sorted { ($0.lastPlayed ?? .distantPast) > ($1.lastPlayed ?? .distantPast) }
    }

    override init() {
        directory = URL.applicationSupportDirectory.appendingPathComponent("Music", isDirectory: true)
        super.init()
        do {
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            if FileManager.default.fileExists(atPath: catalog.path) {
                tracks = try JSONDecoder().decode([Track].self, from: Data(contentsOf: catalog))
            }
        } catch {
            canSave = false
            self.error = "Your library could not be opened. \(error.localizedDescription)"
        }
    }

    private var catalog: URL { directory.appendingPathComponent("Library.json") }

    private func commit(_ updated: [Track]) throws {
        guard canSave else { throw CocoaError(.fileWriteUnknown) }
        try JSONEncoder().encode(updated).write(to: catalog, options: .atomic)
        tracks = updated
    }

    func importFiles(_ result: Result<[URL], Error>) async {
        guard !isImporting else { return }
        isImporting = true
        defer { isImporting = false }

        do {
            var failures: [String] = []
            for source in try result.get() {
                do {
                    let track = try await Self.copyTrack(from: source, into: directory)
                    do {
                        try commit(tracks + [track])
                    } catch {
                        try? FileManager.default.removeItem(at: directory.appendingPathComponent(track.filename))
                        throw error
                    }
                } catch {
                    failures.append(source.lastPathComponent)
                }
            }
            if !failures.isEmpty {
                error = "Could not import \(failures.joined(separator: ", "))."
            }
        } catch {
            self.error = error.localizedDescription
        }
    }

    private nonisolated static func copyTrack(from source: URL, into directory: URL) async throws -> Track {
        let hasAccess = source.startAccessingSecurityScopedResource()
        defer {
            if hasAccess { source.stopAccessingSecurityScopedResource() }
        }

        let id = UUID()
        let filename = source.pathExtension.isEmpty ? id.uuidString : "\(id.uuidString).\(source.pathExtension)"
        let destination = directory.appendingPathComponent(filename)
        do {
            try FileManager.default.copyItem(at: source, to: destination)
            _ = try AVAudioPlayer(contentsOf: destination)
            let metadata = (try? await AVURLAsset(url: destination).load(.commonMetadata)) ?? []
            let title = await metadataValue(.commonIdentifierTitle, in: metadata)
            let artist = await metadataValue(.commonIdentifierArtist, in: metadata)
            return Track(id: id, filename: filename,
                         title: title ?? source.deletingPathExtension().lastPathComponent,
                         artist: artist ?? "Unknown artist")
        } catch {
            try? FileManager.default.removeItem(at: destination)
            throw error
        }
    }

    private nonisolated static func metadataValue(_ identifier: AVMetadataIdentifier, in items: [AVMetadataItem]) async -> String? {
        guard let item = AVMetadataItem.metadataItems(from: items, filteredByIdentifier: identifier).first,
              let value = try? await item.load(.stringValue) else { return nil }
        let trimmed = value.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? nil : trimmed
    }

    func play(_ track: Track, in selection: [Track]) {
        do {
            let replacement = try AVAudioPlayer(contentsOf: directory.appendingPathComponent(track.filename))
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback)
            try session.setActive(true)
            replacement.delegate = self
            guard replacement.play() else {
                error = "Could not play \(track.title)."
                return
            }
            player?.stop()
            player = replacement
            currentID = track.id
            queue = selection.map(\.id)
            isPlaying = true

            if let index = tracks.firstIndex(where: { $0.id == track.id }) {
                var updated = tracks
                updated[index].lastPlayed = Date()
                try commit(updated)
            }
        } catch {
            self.error = error.localizedDescription
        }
    }

    func togglePlayback() {
        guard let player else { return }
        if player.isPlaying {
            player.pause()
            isPlaying = false
        } else {
            isPlaying = player.play()
            if !isPlaying { error = "Could not resume playback." }
        }
    }

    func seek(to time: TimeInterval) {
        player?.currentTime = min(max(time, 0), duration)
    }

    func previous() {
        if position > 3 {
            seek(to: 0)
        } else if !skip(by: -1) {
            seek(to: 0)
        }
    }

    func next() { _ = skip(by: 1) }

    private func skip(by offset: Int) -> Bool {
        let selection = queue.compactMap { id in tracks.first { $0.id == id } }
        guard let index = selection.firstIndex(where: { $0.id == currentID }),
              selection.indices.contains(index + offset) else { return false }
        play(selection[index + offset], in: selection)
        return true
    }

    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        let finished = ObjectIdentifier(player)
        Task { @MainActor [weak self] in
            guard let self, let player = self.player, ObjectIdentifier(player) == finished else { return }
            self.isPlaying = false
            if flag { self.next() }
        }
    }

    func toggleFavorite(_ track: Track) {
        guard let index = tracks.firstIndex(where: { $0.id == track.id }) else { return }
        var updated = tracks
        updated[index].favorite.toggle()
        do {
            try commit(updated)
        } catch {
            self.error = error.localizedDescription
        }
    }
}

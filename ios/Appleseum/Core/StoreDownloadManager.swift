import Foundation

struct StoreDownloadProgress: Sendable {
    let received: Int64
    let total: Int64
    let speedBps: Double
    let elapsedSec: Double
}

final class StoreDownloadManager: NSObject, URLSessionDownloadDelegate, @unchecked Sendable {
    private let lock = NSLock()
    private var session: URLSession!
    private var activeTasks: [Int: UUID] = [:]
    private var taskById: [UUID: URLSessionDownloadTask] = [:]
    private var destinations: [UUID: URL] = [:]
    private var state: [UUID: (started: Date, lastAt: Date, lastBytes: Int64, speed: Double)] = [:]
    private var onProgress: (@Sendable (UUID, StoreDownloadProgress) -> Void)?
    private var onFinish: (@Sendable (UUID, Result<URL, Error>) -> Void)?

    init(
        onProgress: @escaping @Sendable (UUID, StoreDownloadProgress) -> Void,
        onFinish: @escaping @Sendable (UUID, Result<URL, Error>) -> Void
    ) {
        self.onProgress = onProgress
        self.onFinish = onFinish
        super.init()

        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 30
        config.timeoutIntervalForResource = 600
        config.waitsForConnectivity = true
        config.httpAdditionalHeaders = ["User-Agent": "Appleseum-StoreClient"]
        self.session = URLSession(configuration: config, delegate: self, delegateQueue: nil)
    }

    func start(id: UUID, url: URL, destination: URL) {
        let task = session.downloadTask(with: url)
        let now = Date()
        lock.lock()
        activeTasks[task.taskIdentifier] = id
        taskById[id] = task
        destinations[id] = destination
        state[id] = (started: now, lastAt: now, lastBytes: 0, speed: 0)
        lock.unlock()
        task.resume()
    }

    func cancel(id: UUID) {
        lock.lock()
        let task = taskById[id]
        lock.unlock()
        task?.cancel()
    }

    func urlSession(
        _ session: URLSession,
        downloadTask: URLSessionDownloadTask,
        didWriteData bytesWritten: Int64,
        totalBytesWritten: Int64,
        totalBytesExpectedToWrite: Int64
    ) {
        lock.lock()
        guard let id = activeTasks[downloadTask.taskIdentifier],
              var entry = state[id] else {
            lock.unlock()
            return
        }
        let now = Date()
        let dt = now.timeIntervalSince(entry.lastAt)
        let elapsed = now.timeIntervalSince(entry.started)
        if dt >= 0.2 {
            let instant = Double(max(0, totalBytesWritten - entry.lastBytes)) / dt
            entry.speed = entry.speed <= 0 ? instant : (entry.speed * 0.65 + instant * 0.35)
            entry.lastAt = now
            entry.lastBytes = totalBytesWritten
            state[id] = entry
            let callback = onProgress
            let snap = StoreDownloadProgress(
                received: totalBytesWritten,
                total: totalBytesExpectedToWrite > 0 ? totalBytesExpectedToWrite : 0,
                speedBps: entry.speed,
                elapsedSec: elapsed
            )
            lock.unlock()
            callback?(id, snap)
            return
        }
        lock.unlock()
    }

    func urlSession(
        _ session: URLSession,
        downloadTask: URLSessionDownloadTask,
        didFinishDownloadingTo location: URL
    ) {
        lock.lock()
        guard let id = activeTasks[downloadTask.taskIdentifier],
              let dst = destinations[id] else {
            lock.unlock()
            return
        }
        let callback = onFinish
        lock.unlock()

        if let http = downloadTask.response as? HTTPURLResponse,
           !(200...299).contains(http.statusCode) {
            cleanup(taskId: downloadTask.taskIdentifier, id: id)
            callback?(id, .failure(EngineCallError(
                code: "http_error",
                message: "Сервер вернул HTTP \(http.statusCode) при скачивании IPA."
            )))
            return
        }

        do {
            try FileManager.default.createDirectory(
                at: dst.deletingLastPathComponent(),
                withIntermediateDirectories: true
            )
            if FileManager.default.fileExists(atPath: dst.path) {
                try FileManager.default.removeItem(at: dst)
            }
            try FileManager.default.moveItem(at: location, to: dst)
            cleanup(taskId: downloadTask.taskIdentifier, id: id)
            callback?(id, .success(dst))
        } catch {
            cleanup(taskId: downloadTask.taskIdentifier, id: id)
            callback?(id, .failure(error))
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard let error else { return }
        lock.lock()
        guard let id = activeTasks[task.taskIdentifier] else {
            lock.unlock()
            return
        }
        let callback = onFinish
        lock.unlock()
        cleanup(taskId: task.taskIdentifier, id: id)
        callback?(id, .failure(error))
    }

    private func cleanup(taskId: Int, id: UUID) {
        lock.lock()
        activeTasks.removeValue(forKey: taskId)
        taskById.removeValue(forKey: id)
        destinations.removeValue(forKey: id)
        state.removeValue(forKey: id)
        lock.unlock()
    }
}

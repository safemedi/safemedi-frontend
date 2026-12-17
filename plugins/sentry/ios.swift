import Sentry
import RNSentry

private func startSafeMediSentry(dsn: String, environment: String) {
    RNSentrySDK.start { options in
        // 이전 정책으로 저장된 전송 대기 파일은 다시 읽지 않는다. 앱 업데이트 간에는 경로를 유지한다.
        options.cacheDirectoryPath = (options.cacheDirectoryPath as NSString)
            .appendingPathComponent("safemedi-sentry-v1")
        options.dsn = dsn
        options.environment = environment
        options.sendDefaultPii = false
        options.enableAutoSessionTracking = true
        options.enableAutoPerformanceTracing = true
        options.enableNetworkTracking = false
        options.enableAutoBreadcrumbTracking = false
        options.enableNetworkBreadcrumbs = false
        options.attachScreenshot = false
        options.attachViewHierarchy = false
        options.maxAttachmentSize = 0
        options.beforeBreadcrumb = { _ in nil }
        options.beforeSend = sanitizeNativeEvent
    }
}

private func sanitizeNativeEvent(_ event: Event) -> Event? {
    // RN의 JS 계층에서 성능 이벤트를 정제한다.
    guard event.type != "transaction" else { return nil }
    event.user = nil
    event.request = nil
    event.error = nil
    event.message = nil
    event.logger = nil
    event.serverName = nil
    event.transaction = nil
    event.fingerprint = nil
    event.tags = nil
    event.extra = nil
    var context: [String: [String: Any]] = [:]
    if let model = event.context?["device"]?["model"] as? String {
        context["device"] = ["model": model]
    }
    if let version = event.context?["os"]?["version"] as? String {
        context["os"] = ["name": "iOS", "version": version]
    }
    event.context = context
    event.breadcrumbs = nil
    event.debugMeta?.forEach { image in
        image.codeFile = image.codeFile.map { ($0 as NSString).lastPathComponent }
    }
    event.exceptions?.forEach { exception in
        exception.value = "[redacted]"
        exception.mechanism?.desc = nil
        exception.mechanism?.helpLink = nil
        exception.mechanism?.data = nil
        exception.mechanism?.meta = nil
        sanitizeNativeStack(exception.stacktrace)
    }
    event.threads?.forEach { thread in
        thread.name = nil
        sanitizeNativeStack(thread.stacktrace)
    }
    sanitizeNativeStack(event.stacktrace)
    return event
}

private func sanitizeNativeStack(_ stack: SentryStacktrace?) {
    stack?.registers = [:]
    stack?.frames.forEach { frame in
        frame.fileName = nil
        frame.package = frame.package.map { ($0 as NSString).lastPathComponent }
        frame.vars = nil
        frame.contextLine = nil
        frame.preContext = nil
        frame.postContext = nil
    }
}

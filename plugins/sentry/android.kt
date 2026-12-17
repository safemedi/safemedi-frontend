private fun startSafeMediSentry(context: android.content.Context, dsn: String, environment: String) {
    io.sentry.react.RNSentrySDK.init(context) { options ->
        // 이전 정책으로 저장된 전송 대기 파일은 다시 읽지 않는다. 앱 업데이트 간에는 경로를 유지한다.
        options.setCacheDirPath(java.io.File(context.cacheDir, "safemedi-sentry-v1").absolutePath)
        options.dsn = dsn
        options.environment = environment
        options.isSendDefaultPii = false
        options.isEnableAutoSessionTracking = true
        options.isAnrEnabled = true
        // 원본 메모리와 스레드 덤프는 이벤트 필터를 거치지 않는다.
        options.isEnableNdk = false
        options.isTombstoneEnabled = true
        options.isAttachRawTombstone = false
        options.isAttachAnrThreadDump = false
        options.isAttachScreenshot = false
        options.isAttachViewHierarchy = false
        options.maxAttachmentSize = 0L
        options.setBeforeBreadcrumb { _, _ -> null }
        // 성능 이벤트는 RN의 JS 필터를 통해서만 보낸다.
        options.setBeforeSendTransaction { _, _ -> null }
        options.setBeforeSend { event, hint ->
            // 필터가 실패할 때 원본 이벤트로 폴백하지 않는다.
            runCatching { sanitizeNativeEvent(event, hint) }.getOrNull()
        }
    }
}

private fun sanitizeNativeEvent(event: io.sentry.SentryEvent, hint: io.sentry.Hint): io.sentry.SentryEvent {
    hint.clearAttachments()
    hint.setThreadDump(null)
    hint.setTombstone(null)
    hint.setScreenshot(null)
    hint.setViewHierarchy(null)
    event.user = null
    event.request = null
    event.message = null
    event.logger = null
    event.serverName = null
    event.transaction = null
    event.fingerprints = null
    event.tags = null
    event.extras = null
    event.breadcrumbs = null
    event.unknown = null
    val model = event.contexts.device?.model
    val version = event.contexts.operatingSystem?.version
    event.contexts.keys().toList().forEach { event.contexts.remove(it) }
    if (model != null) event.contexts.setDevice(io.sentry.protocol.Device().apply { this.model = model })
    if (version != null) event.contexts.setOperatingSystem(io.sentry.protocol.OperatingSystem().apply {
        name = "Android"
        this.version = version
    })
    event.exceptions?.forEach { exception ->
        exception.value = "[redacted]"
        exception.unknown = null
        exception.mechanism?.apply {
            description = null
            helpLink = null
            data = null
            meta = null
            unknown = null
        }
        sanitizeNativeStack(exception.stacktrace)
    }
    event.threads?.forEach { thread ->
        thread.name = null
        thread.heldLocks = null
        thread.unknown = null
        sanitizeNativeStack(thread.stacktrace)
    }
    return event
}

private fun sanitizeNativeStack(stack: io.sentry.protocol.SentryStackTrace?) {
    stack?.registers = null
    stack?.unknown = null
    stack?.frames?.forEach { frame ->
        frame.absPath = null
        frame.filename = frame.filename?.substringAfterLast('/')
        frame.vars = null
        frame.contextLine = null
        frame.preContext = null
        frame.postContext = null
        frame.lock = null
        frame.unknown = null
    }
}

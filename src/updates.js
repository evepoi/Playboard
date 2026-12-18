// Preserve the revision marker and session keys understood by pre-Vite clients.
export function watchUpdates(app) {
  const revision = document.querySelector(
    'meta[name="playboard-revision"]',
  ).content
  if (/^[a-f0-9]{40}$/.test(revision) && /^https?:$/.test(location.protocol)) {
    const resumeKey = 'playboard.update.resume'
    const url = new URL(location.href)
    const target = url.searchParams.get('pb-update')
    const attempts = Number(url.searchParams.get('pb-try')) || 0
    let busy = false,
      lastCheck = 0,
      pausedUntil = 0
    const attemptedAt = Number(url.searchParams.get('pb-t')) || Date.now()
    const retryAfter = Math.min(attemptedAt, Date.now()) + 300000
    if (target) {
      try {
        const state = JSON.parse(sessionStorage.getItem(resumeKey))
        if (state?.target === target) {
          if (state.page === 'new') {
            app.page = 'new'
            app.name = state.name
          } else if (state.page === 'story' && app.save) app.page = 'story'
        }
        sessionStorage.removeItem(resumeKey)
      } catch {}
      if (target === revision) {
        url.searchParams.delete('pb-update')
        url.searchParams.delete('pb-try')
        url.searchParams.delete('pb-t')
        history.replaceState(history.state, '', url)
      }
    }

    async function checkUpdate(force = false) {
      if (
        busy ||
        document.hidden ||
        !navigator.onLine ||
        Date.now() < pausedUntil
      )
        return
      if (!force && Date.now() - lastCheck < 3000) return
      busy = true
      lastCheck = Date.now()
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 6000)
      try {
        const options = { cache: 'no-store', signal: controller.signal }
        const res = await fetch('./revision.txt?t=' + lastCheck, options)
        if (!res.ok) return
        const latest = (await res.text()).trim()
        if (!/^[a-f0-9]{40}$/.test(latest) || latest === revision) return
        // Back off after three stale navigations, then retry without interrupting play.
        const tries =
          target === latest && Date.now() < retryAfter ? attempts : 0
        if (tries >= 3) return
        const next = new URL(location.href)
        next.searchParams.set('pb-update', latest)
        next.searchParams.set('pb-try', tries + 1)
        next.searchParams.set('pb-t', Date.now())
        // Avoid navigating to an error page or a stale CDN copy.
        const html = await fetch(next, options)
        if (
          !html.ok ||
          !(await html.text()).includes(
            '<meta name="playboard-revision" content="' + latest + '">',
          )
        )
          return
        if (
          document.hidden ||
          !navigator.onLine ||
          !app.persist ||
          document.activeElement?.matches('input,textarea,[contenteditable]')
        )
          return
        try {
          sessionStorage.setItem(
            resumeKey,
            JSON.stringify({ target: latest, page: app.page, name: app.name }),
          )
        } catch {
          if (app.page !== 'home') return
        }
        pausedUntil = Date.now() + 15000
        location.replace(next.href)
      } catch {
        /* Stay on the playable version until the next successful check. */
      } finally {
        clearTimeout(timeout)
        busy = false
      }
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) checkUpdate(true)
    })
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) checkUpdate(true)
    })
    window.addEventListener('online', () => checkUpdate(true))
    document.addEventListener('focusout', (e) => {
      if (e.target.matches('input,textarea'))
        setTimeout(() => checkUpdate(true), 500)
    })
    setInterval(checkUpdate, 60000)
    checkUpdate()
  }
}

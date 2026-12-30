import http from 'node:http'
import { fileURLToPath } from 'node:url'
import { rollup } from 'rollup'
import { nodeResolve } from '@rollup/plugin-node-resolve'
import commonjs from '@rollup/plugin-commonjs'
import wpw from 'w-playwright'


//以真瀏覽器(無頭)與真howler測src: 打包src注入頁面, 音源由本機伺服器或data URL供給, 不連外


//genWav, 產生8000Hz、8位元、單聲道之正弦波WAV
function genWav(ms) {
    let rate = 8000
    let n = Math.round(rate * ms / 1000)
    let b = Buffer.alloc(44 + n)
    b.write('RIFF', 0)
    b.writeUInt32LE(36 + n, 4)
    b.write('WAVEfmt ', 8)
    b.writeUInt32LE(16, 16)
    b.writeUInt16LE(1, 20)
    b.writeUInt16LE(1, 22)
    b.writeUInt32LE(rate, 24)
    b.writeUInt32LE(rate, 28)
    b.writeUInt16LE(1, 32)
    b.writeUInt16LE(8, 34)
    b.write('data', 36)
    b.writeUInt32LE(n, 40)
    for (let i = 0; i < n; i++) {
        b[44 + i] = 128 + Math.round(20 * Math.sin(i / 5))
    }
    return b
}


//genMp3, 產生128kbps、44100Hz、單聲道之無聲MP3(MPEG1 Layer3, 各框之內容皆為0), 時長進位至整框(約26毫秒)
function genMp3(ms) {
    let n = Math.ceil(ms / (1152 / 44100 * 1000))
    let b = Buffer.alloc(417 * n)
    for (let i = 0; i < n; i++) {
        b.set([0xFF, 0xFB, 0x90, 0xC4], 417 * i)
    }
    return b
}


//bundleSrc, 打包src, 預設為全域變數WHowler; 給out者改依其格式與名稱
async function bundleSrc(out = { format: 'iife', name: 'WHowler' }) {
    let bundle = await rollup({
        input: fileURLToPath(new URL('../../src/WHowler.mjs', import.meta.url)),
        plugins: [nodeResolve({ browser: true }), commonjs()],
        onwarn: () => {},
    })
    let { output } = await bundle.generate(out)
    await bundle.close()
    return output[0].code
}


//startServer, 路徑: /空白頁, /wav?ms=音源, /hold與/cut扣住回應至呼叫release(前者給音源, 後者中斷連線, 惟<audio>之請求一律給音源, 並支援Range, 否則瀏覽器不能跳轉), /bad非音訊內容, 其餘404
async function startServer() {
    let helds = []
    let send = (res, st, type, body) => {
        res.writeHead(st, { 'Content-Type': type, 'Content-Length': body.length })
        res.end(body)
    }
    let sv = http.createServer((req, res) => {
        let u = new URL(req.url, 'http://127.0.0.1')
        let wav = () => {
            let b = genWav(Number(u.searchParams.get('ms') ?? 300))
            let m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '')
            if (m === null) {
                send(res, 200, 'audio/wav', b)
                return
            }
            let i0 = Number(m[1])
            let i1 = m[2] === '' ? b.length - 1 : Math.min(Number(m[2]), b.length - 1)
            res.setHeader('Content-Range', `bytes ${i0}-${i1}/${b.length}`)
            send(res, 206, 'audio/wav', b.subarray(i0, i1 + 1))
        }
        if (u.pathname === '/') {
            send(res, 200, 'text/html', Buffer.from('<!doctype html><meta charset="utf-8"><title>test</title>'))
        }
        else if (u.pathname === '/wav' || req.headers['sec-fetch-dest'] === 'audio') {
            wav()
        }
        else if (u.pathname === '/hold') {
            helds.push(wav)
        }
        else if (u.pathname === '/cut') {
            helds.push(() => req.socket.destroy())
        }
        else if (u.pathname === '/bad') {
            send(res, 200, 'audio/wav', Buffer.from('not audio'))
        }
        else {
            send(res, 404, 'text/plain', Buffer.from('none'))
        }
    })
    await new Promise((resolve) => sv.listen(0, '127.0.0.1', resolve))
    return {
        base: `http://127.0.0.1:${sv.address().port}`,
        held: () => helds.length,
        release: () => helds.splice(0).forEach((f) => f()),
        close: () => new Promise((resolve) => {
            sv.close(resolve)
            sv.closeAllConnections()
        }),
    }
}


//setPage, 於頁內設定全域: urlWav(ms)、record(wh)、nStart(瀏覽器實際起播次數)
function setPage(kpWav) {
    window.urlWav = (ms) => kpWav[ms]
    window.nStart = 0
    for (let [o, k] of [[AudioBufferSourceNode.prototype, 'start'], [HTMLMediaElement.prototype, 'play']]) {
        let f = o[k]
        o[k] = function(...args) {
            if (k === 'start' ? this.buffer.length > 1 : this.src !== '') { //不計howler之試播: 使用者操作時以長度1之緩衝解鎖, 取用audio元素前以無音源者試播
                window.nStart++
            }
            return f.apply(this, args)
        }
    }
    //record, 收集事件, 回傳{ ls, until }, until(name)等待該事件首次發生
    window.record = (wh) => {
        let ls = []
        let waits = []
        for (let k of ['refresh', 'end', 'error']) {
            wh.on(k, (m) => {
                ls.push(k === 'error' ? { k, isError: m.err instanceof Error, message: m.err.message, cause: String(m.err.cause) } : { k, ...m })
                waits = waits.filter((w) => w.name !== k || w.resolve())
            })
        }
        let until = (name) => new Promise((resolve, reject) => {
            let t = setTimeout(() => reject(new Error(`no event ${name} in 10s: ${JSON.stringify(ls.slice(-3))}`)), 10000)
            let done = () => {
                clearTimeout(t)
                resolve()
            }
            waits.push({ name, resolve: done })
        })
        return { ls, until, count: (k) => ls.filter((v) => v.k === k).length }
    }
}


//openBrowser, 開瀏覽器與伺服器, 回傳{ sv, newPage, newQuietPage, close }
//  newPage, 開新分頁並注入WHowler與setPage所設之全域, 播放不需使用者操作
//  newQuietPage(script), 另以瀏覽器預設(使用者操作前不得出聲)開新分頁, 載入時即執行script; 頁內以console.log(JSON字串)回報, until(k)等待其含鍵k者並回傳其值
//    不得對此分頁呼叫evaluate: 其執行視同使用者操作, 會解除出聲之限制
async function openBrowser() {
    let code = await bundleSrc()
    let sv = await startServer()
    let br = await wpw.launchChromium({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] })
    let brQuiet = null
    let kpWav = Object.fromEntries([300, 1500].map((ms) => [ms, `data:audio/wav;base64,${genWav(ms).toString('base64')}`]))
    let newPage = async () => {
        let page = await br.newPage()
        let errs = [] //未捕捉之例外
        page.on('pageerror', (err) => errs.push(err.message))
        await page.goto(`${sv.base}/`)
        await page.addScriptTag({ content: code })
        await page.evaluate(setPage, kpWav)
        return { page, errs }
    }
    let newQuietPage = async (script) => {
        if (brQuiet === null) {
            brQuiet = await wpw.launchChromium({ headless: true, args: ['--autoplay-policy=document-user-activation-required'] })
        }
        let page = await brQuiet.newPage()
        let msgs = {}
        let waits = {}
        page.on('console', (m) => {
            let r = null
            try {
                r = JSON.parse(m.text())
            }
            catch (err) {
                return
            }
            for (let k in r) {
                msgs[k] = r[k]
                waits[k] && waits[k]()
            }
        })
        let until = async (k) => {
            if (!(k in msgs)) {
                await new Promise((resolve) => {
                    waits[k] = resolve
                })
            }
            return msgs[k]
        }
        await page.addInitScript({ content: `${code}\n;(${setPage})(${JSON.stringify(kpWav)});\n(${script})()` })
        await page.goto(`${sv.base}/`)
        return { page, until }
    }
    let close = async () => {
        await br.close()
        if (brQuiet !== null) {
            await brQuiet.close()
        }
        await sv.close()
    }
    return { sv, newPage, newQuietPage, close }
}


//openExample, 開瀏覽器以執行示範頁, 回傳{ newPage, close }
//  newPage(html), 開新分頁顯示html, 其所載入之w-howler.umd.js(不論網址)改由src打包供給: 既有之dist可能為舊版; 其餘對外之請求一律中止並記於outs
//    頁內另設opts(各次建立howler之格式)、live()(尚未清除之計時器中, 延遲為整秒者之毫秒數: 示範所用者皆為整秒, howler與本套件者否; howler之30秒閒置計時器不計)
//    與fire(ms)(立即執行延遲為ms之計時器之內容, 免等待)
async function openExample() {
    let code = await bundleSrc({ format: 'umd', name: 'w-howler' })
    let br = await wpw.launchChromium({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] })
    let base = 'http://example.test'
    let setExample = () => {
        window.opts = []
        window.kpLive = new Map()
        for (let [set, clear, once] of [['setTimeout', 'clearTimeout', true], ['setInterval', 'clearInterval', false]]) {
            let fSet = window[set]
            let fClear = window[clear]
            window[set] = (f, ms, ...args) => {
                let id = fSet(() => {
                    once && window.kpLive.delete(id)
                    f(...args)
                }, ms)
                window.kpLive.set(id, { ms, f })
                return id
            }
            window[clear] = (id) => {
                window.kpLive.delete(id)
                fClear(id)
            }
        }
        window.live = () => [...window.kpLive.values()].map((v) => v.ms).filter((ms) => ms >= 1000 && ms % 1000 === 0 && ms !== 30000).sort((a, b) => a - b)
        window.fire = (ms) => [...window.kpLive.values()].filter((v) => v.ms === ms).forEach((v) => v.f())
    }
    let hookHowl = () => {
        let init = window.Howl.prototype.init
        window.Howl.prototype.init = function(o) {
            window.opts.push(o.format)
            return init.call(this, o)
        }
    }
    let newPage = async (html) => {
        let page = await br.newPage()
        let errs = [] //未捕捉之例外
        let outs = [] //對外之請求
        page.on('pageerror', (err) => errs.push(err.message))
        await page.addInitScript(setExample)
        await page.route('**/*', (route) => {
            let url = route.request().url()
            if (url === `${base}/`) {
                return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html })
            }
            if (url.endsWith('/dist/w-howler.umd.js')) {
                return route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: `${code}\n;(${hookHowl})()` })
            }
            outs.push(url)
            return route.abort()
        })
        await page.goto(`${base}/`)
        return { page, errs, outs }
    }
    return { newPage, close: () => br.close() }
}


export { openBrowser, openExample, startServer, genMp3, genWav }

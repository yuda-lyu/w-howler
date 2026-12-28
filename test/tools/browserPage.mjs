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


//bundleSrc, 打包src為全域變數WHowler
async function bundleSrc() {
    let bundle = await rollup({
        input: fileURLToPath(new URL('../../src/WHowler.mjs', import.meta.url)),
        plugins: [nodeResolve({ browser: true }), commonjs()],
        onwarn: () => {},
    })
    let { output } = await bundle.generate({ format: 'iife', name: 'WHowler' })
    await bundle.close()
    return output[0].code
}


//startServer, 路徑: /空白頁, /wav?ms=音源, /hold與/cut扣住回應至呼叫release(前者給音源, 後者中斷連線, 惟<audio>之請求一律給音源), /bad非音訊內容, 其餘404
async function startServer() {
    let helds = []
    let send = (res, st, type, body) => {
        res.writeHead(st, { 'Content-Type': type, 'Content-Length': body.length })
        res.end(body)
    }
    let sv = http.createServer((req, res) => {
        let u = new URL(req.url, 'http://127.0.0.1')
        let wav = () => send(res, 200, 'audio/wav', genWav(Number(u.searchParams.get('ms') ?? 300)))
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


export { openBrowser, startServer }

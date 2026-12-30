/* global WHowler, Howl, Howler, record, urlWav */
import assert from 'node:assert/strict'
import { openBrowser, startServer } from './tools/browserPage.mjs'


//規則帳本R1~R6: 以真瀏覽器與真howler播放程式產生之短音源, 驗播放、暫停、續播、跳轉、播畢、換曲、停止與各種失敗
describe('unit-browser-play', function() {

    let bw = null
    let page
    let errs

    before(async function() {
        bw = await openBrowser()
    })

    after(async function() {
        if (bw !== null) {
            await bw.close()
        }
    })

    beforeEach(async function() {
        ({ page, errs } = await bw.newPage())
    })

    afterEach(async function() {
        await page.close()
        assert.deepEqual(errs, [], '頁面不得有未捕捉之例外')
    })

    it('播放至結束: 百分比遞增, end一次, 其後為無音源且不再有事件', async function() {
        let r = await page.evaluate(async () => {
            let wh = new WHowler()
            let rec = record(wh)
            let pm = rec.until('end')
            wh.play(urlWav(300), 'wav')
            await rec.until('refresh')
            await pm
            let n = rec.ls.length
            let end = { state: wh.getState(), seek: wh.getSeek() }
            await new Promise((resolve) => setTimeout(resolve, 200))
            return { ls: rec.ls, n, end, howls: Howler._howls.length }
        })
        let progs = r.ls.filter((v) => v.k === 'refresh').map((v) => v.prog)
        assert.ok(progs.length >= 2)
        assert.ok(progs.every((v, i) => Number.isFinite(v) && v >= 0 && (i === 0 || v >= progs[i - 1])), JSON.stringify(progs))
        assert.ok(progs.at(-1) > 0)
        assert.equal(r.ls.at(-1).k, 'end')
        assert.equal(r.ls.filter((v) => v.k !== 'refresh').length, 1)
        assert.equal(r.ls.length, r.n)
        assert.deepEqual(r.end, { state: null, seek: null })
        assert.equal(r.howls, 0)
    })

    it('暫停時秒數不動, 續播後前進, 跳轉至比例處, 停止後為無音源', async function() {
        let r = await page.evaluate(async () => {
            let wh = new WHowler()
            let rec = record(wh)
            let wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
            //until, 等待秒數大於t
            let until = async (t) => {
                for (let i = 0; i < 500 && !(wh.getSeek().t > t); i++) {
                    await wait(10)
                }
                return wh.getSeek().t
            }
            wh.play(urlWav(1500), 'wav')
            let state0 = wh.getState()
            await until(0.05)
            let state1 = wh.getState()
            wh.pause()
            let t1 = wh.getSeek().t
            await wait(120)
            let t2 = wh.getSeek().t
            wh.seek(0.4)
            let t3 = wh.getSeek().t
            wh.resume()
            let t4 = await until(t3)
            wh.stop()
            return { state0, state1, t1, t2, t3, t4, state: wh.getState(), seek: wh.getSeek(), ends: rec.count('end'), errors: rec.count('error') }
        })
        assert.equal(r.state0, 'loading')
        assert.equal(r.state1, 'loaded')
        assert.ok(r.t1 > 0.05)
        assert.equal(r.t2, r.t1)
        assert.ok(Math.abs(r.t3 - 0.6) < 1e-9, String(r.t3))
        assert.ok(r.t4 > r.t3 && r.t4 < 1.5, String(r.t4))
        assert.deepEqual([r.state, r.seek, r.ends, r.errors], [null, null, 0, 0])
    })

    it('播放中跳至大於1之比例即播畢', async function() {
        let r = await page.evaluate(async () => {
            let wh = new WHowler()
            let rec = record(wh)
            let pm = rec.until('end')
            wh.play(urlWav(1500), 'wav')
            await rec.until('refresh')
            while (!(wh.getSeek().t > 0)) {
                await new Promise((resolve) => setTimeout(resolve, 10))
            }
            wh.seek(1.0001)
            await pm
            return { state: wh.getState(), errors: rec.count('error') }
        })
        assert.deepEqual(r, { state: null, errors: 0 })
    })

    it('跳轉之秒數恰等於howler之聲音代號者照常跳轉', async function() {
        let r = await page.evaluate(async () => {
            let counter = Howler._counter
            Howler._counter = -1 //使聲音代號為1, 短音源亦可跳至
            let wh = new WHowler()
            wh.play(urlWav(1500), 'wav')
            while (!(wh.getSeek().t > 0)) {
                await new Promise((resolve) => setTimeout(resolve, 10))
            }
            let id = Howler._howls[0]._sounds[0]._id
            let { tall } = wh.getSeek()
            wh.seek(id / tall)
            let { t } = wh.getSeek()
            wh.stop()
            Howler._counter = counter
            return { id, tall, t }
        })
        assert.equal(r.tall, 1.5)
        assert.equal(r.id, 1, '對照: 跳轉之目標秒數等於聲音代號')
        assert.ok(r.t >= 1 && r.t <= 1.5, JSON.stringify(r))
    })

    it('音源結尾時主執行緒忙碌而晚於結尾才取秒數者, 秒數不超過時長, 百分比不超過100', async function() {
        let r = await page.evaluate(async () => {
            let wh = new WHowler()
            let rec = record(wh)
            let pm = rec.until('end')
            wh.play(urlWav(300), 'wav')
            while (!(wh.getSeek().t > 0)) {
                await new Promise((resolve) => setTimeout(resolve, 5))
            }
            let howl = Howler._howls[0]
            let t0 = performance.now()
            let raw = 0
            while (raw <= 1 && performance.now() - t0 < 5000) { //占用主執行緒至howler之秒數大於時長
                raw = howl.seek() / howl.duration()
            }
            let s = wh.getSeek()
            await pm
            return { raw, s, progs: rec.ls.filter((v) => v.k === 'refresh').map((v) => v.prog), ends: rec.count('end') }
        })
        assert.ok(r.raw > 1, `前提: howler之秒數大於時長(${r.raw})`)
        assert.deepEqual(r.s, { t: r.s.tall, tall: r.s.tall, r: 1 })
        assert.ok(Math.max(...r.progs) <= 100, JSON.stringify(r.progs))
        assert.equal(r.ends, 1)
    })

    for (let nm of ['data URL', '網址']) {
        it(`載入中換曲(前一首為${nm}): 後一首播至結束, 只有一次end而無error`, async function() {
            await page.evaluate(async (url) => {
                window.wh = new WHowler()
                window.rec = record(window.wh)
                window.pm = window.rec.until('end')
                window.wh.play(url || urlWav(300), 'wav')
            }, nm === '網址' ? `${bw.sv.base}/hold` : '')
            if (nm === '網址') {
                while (bw.sv.held() === 0) {
                    await page.waitForTimeout(5)
                }
            }
            await page.evaluate(() => window.wh.play(urlWav(1500), 'wav'))
            bw.sv.release()
            let r = await page.evaluate(async () => {
                await window.pm
                let ts = window.rec.ls.filter((v) => v.k === 'refresh')
                return { ends: window.rec.count('end'), errors: window.rec.count('error'), last: ts.at(-1).timeEnd }
            })
            assert.deepEqual(r, { ends: 1, errors: 0, last: '00:01' })
        })
    }

    it('載入中停止: 立即為無音源, 回應送達後不發任何事件, 亦不留howler', async function() {
        await page.evaluate((url) => {
            window.wh = new WHowler()
            window.rec = record(window.wh)
            window.wh.play(url, 'wav')
        }, `${bw.sv.base}/hold`)
        while (bw.sv.held() === 0) {
            await page.waitForTimeout(5)
        }
        let r = await page.evaluate(() => {
            window.wh.stop()
            window.rec.ls.length = 0
            return { state: window.wh.getState(), seek: window.wh.getSeek() }
        })
        assert.deepEqual(r, { state: null, seek: null })
        let pm = page.waitForResponse(/\/hold/)
        bw.sv.release()
        await (await pm).finished()
        await page.waitForTimeout(200)
        assert.deepEqual(await page.evaluate(() => ({ ls: window.rec.ls, howls: Howler._howls.length, state: window.wh.getState() })), { ls: [], howls: 0, state: null })
    })

    it('載入中停止而其後連線中斷: howler改以HTML5重新載入者亦被卸載', async function() {
        await page.evaluate((url) => {
            let init = Howl.prototype.init
            Howl.prototype.init = function(o) {
                window.howl = this
                return init.call(this, o)
            }
            let load = Howl.prototype.load
            window.nLoad = 0
            Howl.prototype.load = function() {
                window.nLoad++
                return load.call(this)
            }
            window.wh = new WHowler()
            window.rec = record(window.wh)
            window.wh.play(url, 'wav')
        }, `${bw.sv.base}/cut`)
        while (bw.sv.held() === 0) {
            await page.waitForTimeout(5)
        }
        await page.evaluate(() => {
            window.wh.stop()
            window.rec.ls.length = 0
        })
        //瀏覽器可能自行重試中斷之連線, 故持續中斷至howler重新載入
        for (let i = 0; i < 500 && await page.evaluate(() => window.nLoad) < 2; i++) {
            bw.sv.release()
            await page.waitForTimeout(10)
        }
        assert.equal(await page.evaluate(() => window.nLoad), 2, '前提: howler已重新載入')
        await page.waitForFunction(() => window.howl.state() === 'unloaded' && window.howl._sounds.length === 0, null, { timeout: 10000 })
        assert.deepEqual(await page.evaluate(() => window.rec.ls), [])
    })

    it('播放中續播不疊播: 只有一個聲音, 秒數照常前進', async function() {
        let r = await page.evaluate(async () => {
            let wh = new WHowler()
            let rec = record(wh)
            let pm = rec.until('end')
            wh.play(urlWav(300), 'wav')
            wh.resume()
            await rec.until('refresh')
            wh.resume()
            let howl = Howler._howls[0]
            await pm
            return { start: window.nStart, sounds: howl._sounds.length, ends: rec.count('end') }
        })
        assert.deepEqual(r, { start: 1, sounds: 0, ends: 1 })
    })

    it('載入中暫停者載入後不出聲, 續播後播至結束', async function() {
        let r = await page.evaluate(async () => {
            let wh = new WHowler()
            let rec = record(wh)
            wh.play(urlWav(300), 'wav')
            wh.pause()
            while (wh.getState() !== 'loaded') {
                await new Promise((resolve) => setTimeout(resolve, 5))
            }
            await new Promise((resolve) => setTimeout(resolve, 150))
            let a = { start: window.nStart, t: wh.getSeek().t }
            let pm = rec.until('end')
            wh.resume()
            await pm
            return { a, start: window.nStart }
        })
        assert.deepEqual(r, { a: { start: 0, t: 0 }, start: 1 })
    })

    it('不同網域而伺服器未允許跨網域讀取者, 以HTML5播至結束', async function() {
        let sv = await startServer()
        try {
            let r = await page.evaluate(async (url) => {
                let wh = new WHowler()
                let rec = record(wh)
                let pm = rec.until('end')
                wh.play(url, 'wav')
                await pm
                let progs = rec.ls.filter((v) => v.k === 'refresh').map((v) => v.prog)
                return { start: window.nStart, errors: rec.count('error'), moved: Math.max(...progs) > 0 }
            }, `${sv.base}/wav?ms=600`)
            assert.deepEqual(r, { start: 1, errors: 0, moved: true })
        }
        finally {
            await sv.close()
        }
    })

    it('載入時連線中斷者, 以HTML5播至結束; 其間之暫停與續播照常', async function() {
        await page.evaluate((url) => {
            window.wh = new WHowler()
            window.rec = record(window.wh)
            window.pm = window.rec.until('end')
            window.wh.play(url, 'wav')
            window.wh.pause()
            window.wh.resume()
        }, `${bw.sv.base}/cut?ms=600`)
        let r = null
        for (let i = 0; i < 500 && r === null; i++) {
            bw.sv.release()
            r = await Promise.race([
                page.evaluate(() => window.pm.then(() => ({ start: window.nStart, errors: window.rec.count('error'), state: window.wh.getState() }))),
                page.waitForTimeout(20).then(() => null),
            ])
        }
        assert.deepEqual(r, { start: 1, errors: 0, state: null })
    })

    //seekBefore, 載入中即暫停, 載入完成後跳轉至0.4再續播, 回傳各時之位置; 由頁面執行
    let seekBefore = async () => {
        let { wh, rec } = window
        let wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
        while (wh.getState() !== 'loaded') {
            await wait(5)
        }
        let t0 = wh.getSeek().t
        wh.seek(0.4)
        let t1 = wh.getSeek().t
        await wait(80)
        let t2 = wh.getSeek().t
        let start = window.nStart
        let ts = []
        wh.on('refresh', () => ts.push(wh.getSeek().t))
        let pm = rec.until('end')
        let tm = performance.now()
        wh.resume()
        await pm
        return { t0, t1, t2, start, ts, ms: performance.now() - tm, errors: rec.count('error'), starts: window.nStart }
    }

    //chkSeekBefore, 總長1.5秒而由0.6秒處起播
    let chkSeekBefore = (r) => {
        assert.equal(r.t0, 0)
        assert.equal(r.start, 0, '前提: 跳轉時尚未播放過')
        assert.ok(Math.abs(r.t1 - 0.6) < 1e-3, String(r.t1))
        assert.equal(r.t2, r.t1, '續播前位置不變')
        assert.ok(r.ts.length > 0 && r.ts.every((t) => t >= r.t1 - 0.01), JSON.stringify(r.ts))
        assert.ok(r.ms < 1450, `由0.6秒處起播者應約0.9秒播畢, 實得${Math.round(r.ms)}毫秒`)
        assert.equal(r.errors, 0)
    }

    it('載入中暫停而尚未播放過者, 載入後跳轉, 續播時由該處起播', async function() {
        await page.evaluate(() => {
            window.wh = new WHowler()
            window.rec = record(window.wh)
            window.wh.play(urlWav(1500), 'wav')
            window.wh.pause()
        })
        chkSeekBefore(await page.evaluate(seekBefore))
    })

    it('以HTML5播放而載入中暫停、尚未播放過者, 載入後跳轉, 續播時由該處起播', async function() {
        await page.evaluate((url) => {
            window.wh = new WHowler()
            window.rec = record(window.wh)
            window.wh.play(url, 'wav')
            window.wh.pause()
        }, `${bw.sv.base}/cut?ms=1500`)
        let tmRelease = setInterval(() => bw.sv.release(), 20)
        let r = null
        try {
            r = await page.evaluate(seekBefore)
            assert.equal(await page.evaluate(() => Howler._howls.length), 0)
        }
        finally {
            clearInterval(tmRelease)
        }
        chkSeekBefore(r)
    })

    for (let kind of ['Web Audio', 'HTML5']) {

        //playSeek, 播放總長1.5秒之音源, 開始前進後執行act(於頁面內), 隨即、200毫秒後及再續播前進後各取一次位置
        let playSeek = async (act) => {
            let tmRelease = setInterval(() => bw.sv.release(), 20)
            let r = null
            try {
                r = await page.evaluate(async ({ url, act }) => {
                    let wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
                    let wh = new WHowler()
                    let rec = record(wh)
                    wh.play(url === '' ? urlWav(1500) : url, 'wav')
                    while (!(wh.getSeek().t > 0.05)) {
                        await wait(10)
                    }
                    if (act === 'seek-pause') {
                        wh.seek(0.4)
                        wh.pause()
                    }
                    else if (act === 'pause-seeks') {
                        wh.pause()
                        await wait(100)
                        for (let r of [0.4, 0.1, 0.4]) {
                            wh.seek(r)
                        }
                    }
                    else {
                        wh.pause()
                        await wait(100)
                        wh.resume()
                        wh.seek(0.4)
                    }
                    let t1 = wh.getSeek().t
                    await wait(200)
                    let t2 = wh.getSeek().t
                    let html5 = Howler._howls[0]._html5
                    wh.resume()
                    for (let i = 0; i < 300 && !(wh.getSeek().t > t2 + 0.05); i++) {
                        await wait(10)
                    }
                    let t3 = wh.getSeek().t
                    wh.stop()
                    return { html5, t1, t2, t3, errors: rec.count('error') }
                }, { act, url: kind === 'HTML5' ? `${bw.sv.base}/cut?ms=1500` : '' })
            }
            finally {
                clearInterval(tmRelease)
            }
            assert.equal(r.html5, kind === 'HTML5', '前提: 播放方式')
            assert.ok(Math.abs(r.t1 - 0.6) < 1e-3, JSON.stringify(r))
            assert.ok(r.t3 > r.t2 + 0.05 && r.t3 <= 1.5, JSON.stringify(r))
            assert.equal(r.errors, 0)
            return r
        }

        it(`${kind}: 播放中跳轉後隨即暫停者, 停在新位置不再前進, 續播後前進`, async function() {
            let r = await playSeek('seek-pause')
            assert.ok(Math.abs(r.t2 - 0.6) < 1e-3, JSON.stringify(r))
        })

        it(`${kind}: 暫停中連續跳轉者, 停在最後一次之位置, 續播後由該處前進`, async function() {
            let r = await playSeek('pause-seeks')
            assert.ok(Math.abs(r.t2 - 0.6) < 1e-3, JSON.stringify(r))
        })

        it(`${kind}: 暫停中續播後隨即跳轉者, 由新位置前進`, async function() {
            let r = await playSeek('resume-seek')
            assert.ok(r.t2 > 0.6, JSON.stringify(r))
        })

    }

    it('HTML5: 暫停中連續跳轉後續播者, 同時12個音源皆由最後一次之位置前進', async function() {
        //瀏覽器之audio元素於前一次跳轉完成前連續跳轉者, 時有時無地停在跳轉中而不能播放, 故以多個音源同時驗
        let tmRelease = setInterval(() => bw.sv.release(), 20)
        let rs = null
        try {
            rs = await page.evaluate(async (url) => {
                let wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
                let one = async (i) => {
                    let wh = new WHowler()
                    let rec = record(wh)
                    wh.play(`${url}&i=${i}`, 'wav')
                    while (!(wh.getSeek().t > 0.05)) {
                        await wait(10)
                    }
                    wh.pause()
                    await wait(20)
                    for (let r of [0.4, 0.1, 0.4]) {
                        wh.seek(r)
                    }
                    await wait(200)
                    let t1 = wh.getSeek().t
                    wh.resume()
                    for (let i = 0; i < 100 && !(wh.getSeek().t > t1 + 0.05); i++) {
                        await wait(10)
                    }
                    let t2 = wh.getSeek().t
                    wh.stop()
                    return { t1, t2, errors: rec.count('error') }
                }
                return Promise.all(Array.from({ length: 12 }, (_, i) => one(i)))
            }, `${bw.sv.base}/cut?ms=1500`)
        }
        finally {
            clearInterval(tmRelease)
        }
        assert.equal(rs.length, 12)
        for (let r of rs) {
            assert.ok(Math.abs(r.t1 - 0.6) < 1e-3 && r.t2 > 0.65 && r.t2 <= 1.5 && r.errors === 0, JSON.stringify(rs))
        }
    })

    it('瀏覽器尚未允許出聲時播放並重複續播, 於使用者點擊後只起播一次並播至結束', async function() {
        let { page, until } = await bw.newQuietPage(async () => {
            let wh = new WHowler()
            let rec = record(wh)
            wh.play(urlWav(300), 'wav')
            while (wh.getState() !== 'loaded') {
                await new Promise((resolve) => setTimeout(resolve, 5))
            }
            wh.resume()
            wh.pause()
            wh.resume()
            await new Promise((resolve) => setTimeout(resolve, 100))
            console.log(JSON.stringify({ before: { start: window.nStart, t: wh.getSeek().t } }))
            wh.on('end', () => console.log(JSON.stringify({ end: { start: window.nStart, errors: rec.count('error') } })))
        })
        assert.deepEqual(await until('before'), { start: 0, t: 0 }, '前提: 點擊前未出聲')
        await page.mouse.click(50, 50)
        assert.deepEqual(await until('end'), { start: 1, errors: 0 })
        await page.close()
    })

    it('以HTML5播放而瀏覽器不允許者, 發playerror一次並釋放音源', async function() {
        let sv = await startServer()
        try {
            let { page, until } = await bw.newQuietPage(`async () => {
                let wh = new WHowler()
                let rec = record(wh)
                let pm = rec.until('error')
                wh.play('${sv.base}/wav?ms=300', 'wav')
                await pm
                console.log(JSON.stringify({ r: { ls: rec.ls.filter((v) => v.k !== 'refresh').map((v) => [v.k, v.message, v.isError]), state: wh.getState() } }))
            }`)
            assert.deepEqual(await until('r'), { ls: [['error', 'playerror', true]], state: null })
            await page.close()
        }
        finally {
            await sv.close()
        }
    })

    let kpFail = {
        '網址不存在': ['/none.wav', 'wav', 'loaderror', /404/],
        '內容非音訊': ['/bad', 'wav', 'loaderror', /Decoding/],
        '格式不支援': ['/wav', 'xyz', 'loaderror', /codec/i],
        'base64不合法': ['data:audio/wav;base64,@@@', 'wav', 'can not play', /./],
    }
    for (let nm in kpFail) {
        it(`${nm}: error一次, err為Error並附原因, 其後為無音源`, async function() {
            let [src, format, message, cause] = kpFail[nm]
            let r = await page.evaluate(async ([src, format]) => {
                let wh = new WHowler()
                let rec = record(wh)
                let pm = rec.until('error')
                wh.play(src, format)
                await pm
                let state = wh.getState()
                await new Promise((resolve) => setTimeout(resolve, 120))
                return { ls: rec.ls.filter((v) => v.k !== 'refresh'), last: rec.ls.at(-1).k, state }
            }, [src.startsWith('/') ? `${bw.sv.base}${src}` : src, format])
            assert.equal(r.ls.length, 1)
            assert.equal(r.last, 'error')
            assert.equal(r.ls[0].isError, true)
            assert.equal(r.ls[0].message, message)
            assert.match(r.ls[0].cause, cause)
            assert.equal(r.state, null)
        })
    }

})
